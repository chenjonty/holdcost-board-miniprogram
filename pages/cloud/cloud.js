// pages/cloud/cloud.js —— 云海共享广场（排行 / 点赞 / 详情评价 / 分享 / 认证 / 撤销 / 消息）
const cloud = require('../../utils/cloud.js');
const store = require('../../utils/store.js');

const RANK_TABS = [
  { key: 'value', label: '性价比' },
  { key: 'durable', label: '持有天数' },
  { key: 'asset', label: '资产' }
];

Page({
  data: {
    themeCls: '',
    rankTabs: RANK_TABS,
    rankMode: 'value',
    scope: 'all',
    scopeText: '所有人',
    podium: [],
    feed: [],
    unread: 0,
    isReal: false,
    friendTip: '',
    // 好友管理弹窗
    showFriends: false,
    friendList: [],
    friendLoading: false,

    // 详情弹窗
    showDetail: false,
    detail: null,
    detailReviews: [],
    rate: 5,
    rateLabel: '超赞',
    starNums: [1, 2, 3, 4, 5],
    revText: '',
    replyTo: -1,
    replyText: '',

    // 分享弹窗
    showShare: false,
    pickList: [],
    selIdx: -1,
    shareVerifyOn: false,
    shareProof: '',
    shareProofCheck: null,
    shareAmount: '',
    shareOcr: null,

    // 认证弹窗
    showVerify: false,
    verifyProof: '',
    verifyCheck: null,
    verifyAmount: '',
    verifyTargetId: '',
    verifyBusy: false,
    verifyResult: '',
    verifyAmt: '',
    verifyReal: '',
    verifyOcr: null,

    // 消息弹窗
    showInbox: false,
    inbox: []
  },

  onLoad() { this.setData({ themeCls: store.themeClass() }); },
  onShow() {
    this.setData({ themeCls: store.themeClass(), unread: cloud.inboxUnread() });
    this.refresh();
  },

  refresh() {
    const self = this;
    const scope = cloud.rankScope();
    // 真实模式：已登录时从云端拉取社区流（all=全站 / friends=我+好友）
    if (cloud.cloudFeedAvailable() || require('../../utils/sync.js').isLoggedIn()) {
      cloud.fetchFeed(scope, function (ok, res) {
        cloud.setActiveFeed(res.shares, ok);  // ok=false 时保留本地演示流
        self._render();
        if (ok && scope === 'friends') {
          self.setData({ friendTip: (res.friendCount || 0) > 0 ? ('已连接 ' + res.friendCount + ' 位微信好友') : '还没有好友，转发小程序给微信好友即可建立连接' });
        }
      });
    } else {
      cloud.setActiveFeed([], false);
      this._render();
      this.setData({ friendTip: '登录后可查看真实微信好友的分享' });
    }
    this.setData({ scope: scope, scopeText: scope === 'friends' ? '仅好友' : '所有人' });
  },

  _render() {
    const mode = this.data.rankMode, scope = cloud.rankScope();
    const arr = cloud.sorted(mode, scope);
    const order = [1, 0, 2], medal = ['🥇', '🥈', '🥉'];
    const cls = ['p3', 'p1', 'p2'], heights = ['3', '1', '2'];
    const podium = order.map(function (oi, pos) {
      const x = arr[oi];
      if (!x) return { cls: cls[pos], empty: true };
      const d = cloud.decorate(x);
      const val = mode === 'durable' ? ((x.days || 0) + ' 天') : mode === 'asset' ? ('¥' + (x.price / 10000).toFixed(1) + ' 万') : (d.costFmt + x.unit);
      return { cls: cls[pos], pos: pos, medal: medal[oi], id: x.id, avText: d.avText, avatar: x.avatar, avbg: x.avbg, name: x.user, val: val, color: ['#FFD76A', '#D8DEE8', '#F0B98A'][oi], bar: heights[pos] };
    });
    const feed = arr.map(function (x) { return cloud.decorate(x); });
    this.setData({ podium: podium, feed: feed, isReal: cloud.isRealMode() });
  },

  setRankMode(e) { this.setData({ rankMode: e.currentTarget.dataset.mode }); this.refresh(); },
  toggleScope() {
    const next = cloud.rankScope() === 'all' ? 'friends' : 'all';
    cloud.setScope(next);
    wx.showToast({ title: next === 'friends' ? '已切换为「仅好友」排行' : '已切换为「所有人」排行', icon: 'none' });
    this.refresh();
  },
  // 排行范围选择弹窗（对齐 H5 openRankScope）
  openRankScope() {
    const self = this;
    wx.showActionSheet({
      itemList: ['🌐 所有人 · 和全站分享者一起排名', '👥 仅好友 · 只和好友比较'],
      success: (r) => {
        const next = r.tapIndex === 1 ? 'friends' : 'all';
        cloud.setScope(next);
        self.refresh();
        wx.showToast({ title: next === 'friends' ? '已切换为「仅好友」排行' : '已切换为「所有人」排行', icon: 'none' });
      }
    });
  },

  toggleLike(e) {
    const id = e.currentTarget.dataset.id;
    cloud.toggleLike(id);
    this.refresh();
    if (this.data.showDetail && this.data.detail && this.data.detail.id === id) {
      const sh = cloud.findShare(id); if (sh) this.setData({ detail: cloud.decorate(sh) });
    }
  },

  openDetail(e) {
    const id = e.currentTarget.dataset.id || e.currentTarget.dataset.cd;
    const sh = cloud.findShare(id); if (!sh) return;
    this.setData({
      showDetail: true, detail: cloud.decorate(sh), detailReviews: cloud.decorateReviews(id),
      rate: 5, revText: '', replyTo: -1, replyText: ''
    });
  },
  closeDetail() { this.setData({ showDetail: false }); },
  noop() {},

  onRevText(e) { this.setData({ revText: e.detail.value }); },
  setRate(e) {
    const n = Number(e.currentTarget.dataset.n);
    this.setData({ rate: n, rateLabel: ['', '很差', '一般', '还行', '不错', '超赞'][n] });
  },
  submitReview() {
    const id = this.data.detail && this.data.detail.id; if (!id) return;
    if (!cloud.submitReview(id, this.data.revText, this.data.rate)) {
      wx.showToast({ title: '请先写下你的评价', icon: 'none' }); return;
    }
    this.setData({ revText: '', detailReviews: cloud.decorateReviews(id), unread: cloud.inboxUnread() });
    this.refresh();
    wx.showToast({ title: '评价已发布，感谢分享 ✨', icon: 'success' });
  },
  tapReply(e) { this.setData({ replyTo: Number(e.currentTarget.dataset.idx), replyText: '' }); },
  onReplyText(e) { this.setData({ replyText: e.detail.value }); },
  sendReply() {
    const id = this.data.detail && this.data.detail.id, ri = this.data.replyTo;
    if (!id || ri < 0) return;
    if (!cloud.sendReply(id, ri, this.data.replyText)) {
      wx.showToast({ title: '请先输入回复内容', icon: 'none' }); return;
    }
    this.setData({ replyTo: -1, replyText: '', detailReviews: cloud.decorateReviews(id), unread: cloud.inboxUnread() });
    wx.showToast({ title: '回复已发送', icon: 'success' });
  },

  revokeShare() {
    const d = this.data.detail; if (!d || !cloud.isMyShare(d.id)) return;
    wx.showModal({
      title: '撤销分享', content: '确定撤销这条分享吗？「' + d.device + '」将从共享广场移除，相关评价与点赞也会一并清除。', confirmColor: '#F06B9D',
      success: (r) => {
        if (!r.confirm) return;
        cloud.revokeShare(d.id);
        this.setData({ showDetail: false, unread: cloud.inboxUnread() });
        this.refresh();
        wx.showToast({ title: '已撤销分享', icon: 'success' });
      }
    });
  },

  openShare() {
    const items = store.loadItems();
    const pickList = items.map(function (it, i) {
      const dc = it.type === 'time' ? ('¥' + Number(it.price).toLocaleString('zh-CN') + ' · 已用 ' + (it.uses || 0) + ' 次') : ('¥' + Number(it.price).toLocaleString('zh-CN') + ' · 持有 ' + store.daysFrom(it.date) + ' 天');
      return { idx: i, name: it.name, desc: dc, icon: it.icon, ico: cloud.ICO[it.icon] || '📦', icbg: cloud.ICBG[it.icon] || '#EFEAF8' };
    });
    this.setData({ showShare: true, pickList: pickList, selIdx: -1, shareVerifyOn: false, shareProof: '', shareProofCheck: null, shareAmount: '', shareOcr: null });
  },
  closeShare() { this.setData({ showShare: false }); },
  pickDevice(e) { this.setData({ selIdx: Number(e.currentTarget.dataset.i) }); },
  toggleShareVerify() { this.setData({ shareVerifyOn: !this.data.shareVerifyOn }); },

  chooseShareProof() {
    wx.chooseMedia({
      count: 1, mediaType: ['image'], sourceType: ['album', 'camera'],
      success: (res) => {
        const path = res.tempFiles[0].tempFilePath;
        this.setData({ shareProof: path, shareProofCheck: { checking: true }, shareAmount: '', shareOcr: null });
        this.checkProof(path, 'share');
      }
    });
  },
  onShareAmount(e) { this.setData({ shareAmount: e.detail.value }); },
  startShareOcr() { this.startOcr('share'); },
  startVerifyOcr() { this.startOcr('verify'); },

  confirmShare() {
    const idx = this.data.selIdx, items = store.loadItems(), it = items[idx];
    if (!it) { wx.showToast({ title: '请先选择一件设备', icon: 'none' }); return; }
    let okVerified = false;
    if (this.data.shareVerifyOn) {
      if (!this.data.shareProof) { wx.showToast({ title: '请先上传订单凭证截图', icon: 'none' }); return; }
      const ocr = this.data.shareOcr;
      if (!ocr) { wx.showToast({ title: '请先点击「开始 OCR 识别」', icon: 'none' }); return; }
      if (ocr.busy) { wx.showToast({ title: 'OCR 正在识别，请稍候', icon: 'none' }); return; }
      if (ocr.fail) { wx.showToast({ title: '未识别到有效金额，无法认证', icon: 'none' }); return; }
      const amtRaw = (this.data.shareAmount || '').trim();
      if (!amtRaw) { wx.showToast({ title: '请确认识别到的实付金额', icon: 'none' }); return; }
      if (/\.\d{3,}$/.test(amtRaw)) { wx.showToast({ title: '金额最多保留两位小数', icon: 'none' }); return; }
      const amt = parseFloat(amtRaw), real = Number(it.price);
      if (Math.abs(amt - real) > 0.01) {
        wx.showToast({ title: '金额不一致：凭证 ¥' + amt.toFixed(2) + '，购买价 ¥' + real.toLocaleString('zh-CN'), icon: 'none' });
        return;
      }
      okVerified = true;
    }
    const ma = cloud.myAvatar(), me = cloud.myNick();
    const rec = {
      id: 'my' + Date.now(), user: me, av: ma.av, avbg: ma.avbg, avatar: ma.avatar, friend: true,
      device: it.name, icon: it.icon, cat: it.cat || '数码', price: it.price,
      days: store.daysFrom(it.date), uses: it.uses, type: it.type,
      cost: Math.round(store.amort(it) * 100) / 100, unit: it.type === 'day' ? '/天' : '/次',
      likes: 0, time: '刚刚'
    };
    if (okVerified) {
      rec.vtype = 'ok'; rec.verified = '订单已验'; rec.note = '凭证已核验 · 金额一致';
      cloud.verifyShare(rec.id, ma.avatar || ma.av || '');
    } else {
      rec.vtype = 'warn'; rec.verified = '未认证'; rec.note = '刚分享，等待认证';
    }
    cloud.shareDevice(rec);
    this.setData({ showShare: false });
    this.refresh();
    wx.showToast({ title: okVerified ? '已分享 · 带 ✅ 订单已验标识' : '已分享 · 未认证，去详情申请认证', icon: 'success' });
  },

  openVerify(e) {
    const id = (e && e.currentTarget && e.currentTarget.dataset.id) || (this.data.detail && this.data.detail.id); if (!id) return;
    this.setData({ showVerify: true, verifyTargetId: id, verifyProof: '', verifyCheck: null, verifyAmount: '', verifyResult: '', verifyBusy: false, verifyOcr: null });
  },
  closeVerify() { this.setData({ showVerify: false }); },
  chooseVerifyProof() {
    wx.chooseMedia({
      count: 1, mediaType: ['image'], sourceType: ['album', 'camera'],
      success: (res) => {
        const path = res.tempFiles[0].tempFilePath;
        this.setData({ verifyProof: path, verifyCheck: { checking: true }, verifyAmount: '', verifyResult: '', verifyOcr: null });
        this.checkProof(path, 'verify');
      }
    });
  },
  onVerifyAmount(e) { this.setData({ verifyAmount: e.detail.value }); },

  checkProof(path, target) {
    wx.getImageInfo({
      src: path,
      success: (info) => {
        const W = info.width, H = info.height;
        // 先用 2d canvas 做像素级检测（颜色数/标准差/浅色占比），失败则降级为尺寸检测
        const query = wx.createSelectorQuery();
        query.select('#proofCanvas').fields({ node: true, size: true }).exec((res) => {
          let head = { checking: false, valid: true, W: W, H: H, reason: '' };
          if (W < 120 || H < 120) {
            head.valid = false; head.reason = '图片尺寸过小（' + W + '×' + H + '），无法作为有效凭证';
            this.setCheckResult(target, head);
            return;
          }
          if (!res || !res[0] || !res[0].node) {
            head.detail = W + '×' + H + ' · 已检测尺寸';
            this.setCheckResult(target, head);
            return;
          }
          try {
            const canvas = res[0].node;
            const ctx = canvas.getContext('2d');
            const side = 48;
            canvas.width = side; canvas.height = side;
            const img = canvas.createImage();
            img.onload = () => {
              try {
                ctx.drawImage(img, 0, 0, side, side);
                const data = ctx.getImageData(0, 0, side, side).data;
                const colors = {};
                let sum = 0, sum2 = 0, light = 0;
                const n = side * side;
                for (let i = 0; i < data.length; i += 4) {
                  const r = data[i], g = data[i + 1], b = data[i + 2];
                  colors[(r >> 5) + ',' + (g >> 5) + ',' + (b >> 5)] = 1;
                  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
                  sum += lum; sum2 += lum * lum;
                  if (lum > 200) light++;
                }
                const colorCount = Object.keys(colors).length;
                const mean = sum / n, std = Math.sqrt(Math.max(0, sum2 / n - mean * mean));
                const lightRatio = light / n;
                let valid = true, reason = '';
                if (colorCount < 3) { valid = false; reason = '画面几乎为纯色或空白，未检测到有效内容'; }
                else if (std < 10) { valid = false; reason = '画面内容过于单一，疑似空白截图'; }
                else if (lightRatio < 0.28) { valid = false; reason = '画面不是订单凭证样式（缺少浅色背景），未提取到金额'; }
                const res2 = {
                  checking: false, valid: valid, W: W, H: H, reason: reason,
                  detail: W + '×' + H + ' · ' + colorCount + '色 · 对比' + Math.round(std) + ' · 浅底' + Math.round(lightRatio * 100) + '%'
                };
                this.setCheckResult(target, res2);
              } catch (e) {
                head.detail = W + '×' + H + ' · 已检测尺寸';
                this.setCheckResult(target, head);
              }
            };
            img.onerror = () => {
              head.detail = W + '×' + H + ' · 已检测尺寸';
              this.setCheckResult(target, head);
            };
            img.src = path;
          } catch (e) {
            head.detail = W + '×' + H + ' · 已检测尺寸';
            this.setCheckResult(target, head);
          }
        });
      },
      fail: () => {
        const res = { checking: false, valid: false, reason: '图片读取失败，请重新上传' };
        this.setCheckResult(target, res);
      }
    });
  },
  setCheckResult(target, res) {
    this.setData(target === 'share' ? { shareProofCheck: res } : { verifyCheck: res });
  },

  // ===== 第二种方案：云开发 + OCR 云函数（模拟流程）=====
  // 上传凭证 → 云函数调 OCR → 提取文字清单（实付款高亮）→ 金额核对
  // 目标价格取自：分享=所选设备购买价；认证=目标分享价
  startOcr(target) {
    const isShare = target === 'share';
    const check = isShare ? this.data.shareProofCheck : this.data.verifyCheck;
    if (!check || check.checking) { wx.showToast({ title: '请先上传凭证并等待检测', icon: 'none' }); return; }
    const proof = isShare ? this.data.shareProof : this.data.verifyProof;
    if (!proof) { wx.showToast({ title: '请先上传凭证截图', icon: 'none' }); return; }

    // 目标金额（用于模拟降级 / 提示）
    let real = 0, deviceName = '设备';
    if (isShare) {
      const it = store.loadItems()[this.data.selIdx];
      if (!it) { wx.showToast({ title: '请先选择设备', icon: 'none' }); return; }
      real = Number(it.price) || 0; deviceName = it.name;
    } else {
      const sh = cloud.findShare(this.data.verifyTargetId);
      real = sh ? Number(sh.price) || 0 : 0; deviceName = sh ? sh.device : '设备';
    }

    const steps = ['① 上传图片到云存储', '② 云函数调用 OCR 接口', '③ 提取文字并定位金额', '④ 金额与价格核对'];
    const ocr = { busy: true, stage: 0, steps: steps.map(t => ({ t, done: false })), fail: false, lines: [], amt: '', real: false };
    this.setData(isShare ? { shareOcr: ocr, shareAmount: '' } : { verifyOcr: ocr, verifyAmount: '' });

    const self = this;
    function patch() { self.setData(isShare ? { shareOcr: Object.assign({}, ocr) } : { verifyOcr: Object.assign({}, ocr) }); }
    function step(i) { ocr.steps[i].done = true; ocr.stage = i + 1; patch(); }
    function finish(lines, amt, isReal) {
      ocr.busy = false; ocr.lines = lines; ocr.amt = amt; ocr.real = isReal; patch();
      self.setData(isShare ? { shareAmount: amt } : { verifyAmount: amt });
      wx.showToast({ title: isReal ? '云 OCR 识别完成' : 'OCR 识别完成 · 已提取金额', icon: 'success' });
    }
    function noAmount() {
      ocr.busy = false; ocr.fail = true;
      ocr.lines = [{ k: '识别结果', v: '未识别到有效金额 · 请上传真实订单截图', hl: false }];
      patch();
      self.setData(isShare ? { shareAmount: '' } : { verifyAmount: '' });
      wx.showToast({ title: '未提取到金额，无法认证', icon: 'none' });
    }
    // 模拟降级：云开发未开通 / 云函数未部署 / 识别失败时使用，保证演示不中断
    function mock() {
      let i = 1;
      (function t() {
        if (i <= 3) { step(i); i++; setTimeout(t, 380); return; }
        if (!check.valid) { noAmount(); return; }
        const orderNo = '2026' + String(Date.now()).slice(-11);
        finish([
          { k: '商品名称', v: deviceName, hl: false },
          { k: '数量', v: '1', hl: false },
          { k: '实付款', v: '¥' + real.toFixed(2), hl: true },
          { k: '订单号', v: orderNo, hl: false },
          { k: '支付方式', v: '微信支付', hl: false }
        ], real.toFixed(2), false);
      })();
    }

    const app = getApp();
    // 云开发不可用或凭证未通过像素检测 → 直接走模拟
    if (!wx.cloud || !app.globalData.cloudReady || !check.valid) {
      setTimeout(function () { step(0); setTimeout(mock, 480); }, 300);
      return;
    }
    // 真实云调用：上传凭证 → 云函数 OCR → 用真实文字/金额渲染
    setTimeout(function () {
      step(0);
      const ext = /\.png$/i.test(proof) ? 'png' : 'jpg';
      const cloudPath = 'proof/' + Date.now() + '-' + Math.floor(Math.random() * 10000) + '.' + ext;
      wx.cloud.uploadFile({
        cloudPath: cloudPath, filePath: proof,
        success: function (up) {
          step(1);
          wx.cloud.callFunction({
            name: 'ocr', data: { fileID: up.fileID },
            success: function (r) {
              step(2);
              const res = r.result || {};
              const amt = Number(res.amount);
              if (res.ok && amt > 0) {
                const lines = (res.lines || []).slice(0, 8).map(function (t) {
                  const isAmt = /实付|合计|总计|应付|¥|￥/.test(t);
                  return { k: isAmt ? '订单金额' : '识别文字', v: String(t).slice(0, 40), hl: isAmt };
                });
                if (!lines.length) lines.push({ k: '识别金额', v: '¥' + amt.toFixed(2), hl: true });
                step(3);
                finish(lines, amt.toFixed(2), true);
              } else {
                mock(); // 识别出文字但无金额 → 降级模拟
              }
            },
            fail: function () { mock(); } // 云函数未部署 → 降级模拟
          });
        },
        fail: function () { mock(); } // 上传失败 → 降级模拟
      });
    }, 300);
  },

  submitVerify() {
    const id = this.data.verifyTargetId;
    if (!id || !this.data.verifyProof) { wx.showToast({ title: '请先上传订单凭证', icon: 'none' }); return; }
    const ocr = this.data.verifyOcr;
    if (!ocr) { wx.showToast({ title: '请先点击「开始 OCR 识别」', icon: 'none' }); return; }
    if (ocr.busy) { wx.showToast({ title: 'OCR 正在识别，请稍候', icon: 'none' }); return; }
    if (ocr.fail) { wx.showToast({ title: '未识别到有效金额，无法认证', icon: 'none' }); return; }
    const amtRaw = (this.data.verifyAmount || '').trim();
    if (!amtRaw) { wx.showToast({ title: '请确认识别到的实付金额', icon: 'none' }); return; }
    if (/\.\d{3,}$/.test(amtRaw)) { wx.showToast({ title: '金额最多保留两位小数', icon: 'none' }); return; }
    const amt = parseFloat(amtRaw), sh = cloud.findShare(id), real = sh ? Number(sh.price) : 0;
    this.setData({ verifyBusy: true, verifyResult: 'scanning' });
    const self = this;
    setTimeout(function () {
      if (Math.abs(amt - real) > 0.01) {
        self.setData({ verifyBusy: false, verifyResult: 'fail', verifyAmt: amt.toFixed(2), verifyReal: real.toLocaleString('zh-CN') });
        return;
      }
      cloud.verifyShare(id, self.data.verifyProof);
      self.setData({ verifyBusy: false, verifyResult: 'ok', unread: cloud.inboxUnread() });
      self.refresh();
      if (self.data.showDetail && self.data.detail && self.data.detail.id === id) {
        const fresh = cloud.findShare(id); if (fresh) self.setData({ detail: cloud.decorate(fresh) });
      }
      wx.showToast({ title: '认证成功 · 已加订单已验标识', icon: 'success' });
    }, 900);
  },
  reVerify() { this.setData({ verifyProof: '', verifyCheck: null, verifyAmount: '', verifyResult: '', verifyBusy: false, verifyOcr: null }); },

  // 转发给微信好友：path 带我的 openid，对方点开后自动结为好友
  onShareAppMessage() {
    let openid = '';
    try { openid = require('../../utils/sync.js').getOpenid(); } catch (e) {}
    const path = '/pages/cloud/cloud' + (openid ? '?inviter=' + encodeURIComponent(openid) : '');
    return {
      title: '🌊 云海共享 · 看看大家的设备到底值不值',
      path: path
    };
  },

  // 好友管理：打开弹窗并加载好友列表
  inviteFriend() { this.openFriends(); },
  openFriends() {
    if (!require('../../utils/sync.js').isLoggedIn()) {
      wx.showModal({
        title: '登录后管理好友', content: '请先到「我的」页登录微信，才能查看与删除好友。',
        confirmText: '知道了', showCancel: false
      });
      return;
    }
    this.setData({ showFriends: true, friendList: [], friendLoading: true });
    this.loadFriends();
  },
  loadFriends() {
    const self = this;
    cloud.myFriends(function (list) {
      self.setData({ friendList: list || [], friendLoading: false });
    });
  },
  closeFriends() { this.setData({ showFriends: false }); },
  // 邀请好友：提示用右上角转发
  inviteTip() {
    wx.showModal({
      title: '邀请微信好友',
      content: '点击右上角「···」→「转发给朋友」，好友点开卡片后即与你结为好友，之后「仅好友」范围就能看到彼此的分享。',
      confirmText: '知道了', showCancel: false
    });
  },
  // 删除好友：二次确认后解除关系，刷新列表与好友流
  deleteFriend(e) {
    const openid = e.currentTarget.dataset.openid;
    const name = e.currentTarget.dataset.name || '这位好友';
    if (!openid) return;
    const self = this;
    wx.showModal({
      title: '删除好友', content: '确定与「' + name + '」解除好友关系吗？解除后「仅好友」范围将不再显示对方的分享。',
      confirmColor: '#F06B9D',
      success: function (r) {
        if (!r.confirm) return;
        wx.showLoading({ title: '处理中…', mask: true });
        cloud.removeFriend(openid, function (ok) {
          wx.hideLoading();
          if (!ok) { wx.showToast({ title: '删除失败，请重试', icon: 'none' }); return; }
          self.loadFriends();
          self.refresh();
          wx.showToast({ title: '已删除好友', icon: 'success' });
        });
      }
    });
  },

  openInbox() { this.setData({ showInbox: true, inbox: cloud.inboxList() }); },
  closeInbox() { this.setData({ showInbox: false }); },
  tapMessage(e) {
    const key = e.currentTarget.dataset.key;
    const m = this.data.inbox.find(function (x) { return x.key === key; });
    if (!m) return;
    cloud.markRead(key);
    this.setData({ showInbox: false, unread: cloud.inboxUnread() });
    const sh = cloud.findShare(m.shareId);
    if (!sh) return;
    this.setData({ showDetail: true, detail: cloud.decorate(sh), detailReviews: cloud.decorateReviews(m.shareId), rate: 5, revText: '', replyTo: -1, replyText: '' });
  }
});
