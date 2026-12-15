# ocr 云函数（通用印刷体识别）

凭证截图上的订单文字识别，供「云海共享」的订单校验使用。

## 部署步骤（一次性）

1. 微信开发者工具打开本项目，确认 `appid` 已设为 `wx6093c5205bebb3c3`。
2. 工具栏点击「云开发」→ 开通云开发（个人小程序也可开通，有免费额度）。系统会创建一个云环境。
3. 在 `project.config.json` 的 `cloudfunctionRoot` 指向云函数目录（本仓库根目录未设置时，在开发者工具里右键项目根目录 →「新建 Node.js 云函数目录」，选择 `cloudfunctions`）。
4. 右键 `cloudfunctions/ocr` →「上传并部署：云端安装依赖」。`config.json` 已声明 `ocr.printedText` 云调用权限，上传时会同步到云端。
5. 部署完成后，小程序端的 OCR 校验会自动走真实云函数；未部署时自动降级为前端模拟，演示不受影响。

## 工作原理

```
小程序 wx.cloud.uploadFile(凭证) → fileID
   → wx.cloud.callFunction({name:'ocr', data:{fileID}})
   → 云函数 cloud.getTempFileURL 换临时URL
   → cloud.openapi.ocr.printedText({imgUrl}) 识别文字
   → 从文字中定位「实付款/合计」金额 → 返回 {ok, lines, amount}
```

## 注意事项

- `ocr.printedText` 属云调用接口，需在 `config.json` 声明权限（已配置），且图片 < 2M。
- 识别次数受云开发免费额度限制（约 100 次/天），超出需按量付费。
- 金额定位是启发式（关键词 + ¥ 符号 + 数字），复杂版式可能需人工在前端微调预填金额。
