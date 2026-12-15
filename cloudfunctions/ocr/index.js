// cloudfunctions/ocr/index.js —— 通用印刷体 OCR 云函数
// 接收小程序上传的凭证 fileID，换取临时 URL 后调用微信云调用 ocr.printedText，
// 从识别出的文字中定位「实付款/合计」等金额，返回结构化结果给前端核对。
const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

// 从 OCR 文字行中定位金额：关键词行（实付款/合计等）优先，其次带 ¥/￥ 的行
function pickAmount(lines) {
  const strongKw = /(实付款?|合计|总计|应付|付款金额|订单金额|支付金额|订单总额|总额|amount|total)/i;
  const hasYen = /(¥|￥)/;
  let weakAmt = null;
  let strongAmt = null;
  for (const raw of lines) {
    const t = String(raw || '').replace(/,/g, '');
    const nums = [];
    const re = /[¥￥]?\s*(\d+(?:\.\d{1,2})?)/g;
    let m;
    while ((m = re.exec(t)) !== null) {
      const v = parseFloat(m[1]);
      if (isFinite(v) && v > 0 && v < 10000000) nums.push(v);
    }
    if (!nums.length) continue;
    const lineMax = Math.max.apply(null, nums);
    if (strongKw.test(t)) {
      strongAmt = strongAmt === null ? lineMax : Math.max(strongAmt, lineMax);
    } else if (hasYen.test(t) && weakAmt === null) {
      weakAmt = lineMax;
    }
  }
  return strongAmt !== null ? strongAmt : weakAmt;
}

exports.main = async (event) => {
  const fileID = event.fileID || '';
  const imgUrl = event.imgUrl || '';
  try {
    let url = imgUrl;
    // 云调用 ocr.printedText 需要公网可访问的图片 URL；用 fileID 换取临时 URL
    if (fileID && !url) {
      const r = await cloud.getTempFileURL({ fileList: [fileID] });
      const f = r.fileList && r.fileList[0];
      url = f && f.tempFileURL;
    }
    if (!url) return { ok: false, err: '缺少图片地址（fileID / imgUrl）' };

    const res = await cloud.openapi.ocr.printedText({ imgUrl: url });
    const lines = (res.items || []).map(function (x) { return x.text; }).filter(Boolean);
    const amt = pickAmount(lines);
    return {
      ok: true,
      lines: lines,
      amount: amt === null || amt === undefined ? null : Number(amt.toFixed(2)),
      imgSize: res.imgSize || null
    };
  } catch (e) {
    return { ok: false, err: (e && (e.errMsg || e.message)) || String(e) };
  }
};
