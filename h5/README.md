# 设备持有成本看板 · H5 在线版

一个年轻活跃风格的「设备按天/按次持有成本」可视化看板，单页 H5 应用，含共享社区与好友云同步后端。

## 在线体验

- 在线链接：`https://adf9d750d3d5d53c3.app.workbuddy.host/?sharecode=CFSXVRZFRN&v=invite3`
- 该链接由 Node 服务托管（`server.js`），支持好友关系云端保存。

## 功能

| 模块 | 说明 |
|---|---|
| 📊 数据看板 | 设备持有成本 KPI、趋势曲线、排名；按天/按次两种持有方式 |
| ➕ 添加设备 | 录入设备、购买价、办卡日期/有效期、排序位置、编辑；OCR 订单凭证校验 |
| 🌊 共享社区 | 性价比/持有天数/资产排行榜（前三领奖台）、所有人/仅好友范围切换、点赞、详情评价与回复、订单认证、撤销本人分享、消息通知 |
| 👥 我的好友 | 好友管理（在「我的」页）：分享给好友（对方点开自动成为好友）、好友列表、删除好友；好友关系按昵称云端保存，换设备同昵称可恢复 |
| 👤 我的 | 微信风格登录/昵称/头像、8 套主题、顶部横幅与整屏自定义背景、排行范围设置 |

**好友机制**：H5 无微信 openid，采用「邀请链接」方案——用户分享当前页链接给好友（URL 带 `inviter=我的昵称`），好友打开后自动把邀请人加为好友，并同步到云端。支持浏览器系统分享面板，不支持时降级为复制链接。

## 本地运行

```bash
npm install   # 无第三方依赖，可跳过
npm start     # 默认 PORT=3000，或 PORT=8080 npm start
```

浏览器打开 `http://localhost:3000/?sharecode=CFSXVRZFRN`（本机演示可直接访问根路径）。

## 文件说明

- `index.html`：线上部署版本（`设备持有成本-可视化看板.html` 的同步副本）
- `设备持有成本-可视化看板.html`：主源码（与 index.html 内容一致）
- `server.js`：Node 服务，静态托管 + `/api/friends` 好友读写接口，数据存 `.data/friends.json`
- `cloud.html` / `ocr-demo.html`：社区与 OCR 早期原型页

## API

- `GET /api/health`：健康检查
- `GET /api/friends?key=<key>`：读取某用户的好友列表
- `POST /api/friends`：`{ key, friends }` 写入好友列表（服务端去重）
- `POST /api/friends/migrate`：`{ from, to }` 迁移好友到新 key（登录/改昵称时）

用户 key：登录用户为 `nick:<昵称>`，未登录为 `dev:<设备标识>`。

## 部署

任意 Node 环境运行 `npm start` 即可；生产环境建议：
- 用正式数据库替代 `.data/friends.json`（当前为轻量 JSON 文件，适合演示/个人使用）
- 配置反向代理与 HTTPS

> 运行时生成的 `.data/` 已加入 `.gitignore`，不会提交到仓库。
