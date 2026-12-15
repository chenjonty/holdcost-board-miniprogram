# community 云函数

真实微信好友关系 + 跨用户社区分享流。

## 背景
微信普通小程序**无法直接读取用户的好友列表**（只有小游戏的开放数据域支持）。
唯一合规的实现方式是「转发卡片建立好友关系」：

1. 用户 A 把小程序（或某条分享）转发给微信好友 B，转发 path 带上 `inviter=A的openid`；
2. B 从卡片进入小程序，客户端读取 `inviter`，调用本云函数 `bind`；
3. 双方互为好友，关系写入 `holdcost_friends`。

此后「仅好友」范围下，社区流只显示「我 + 我的好友」发布的分享；「所有人」显示全部。

## 数据库集合
- `holdcost_friends`：好友无向边，`{_id, a, b, createdAt}`，查询 `a==me || b==me`。
- `holdcost_posts`：公开分享，`{_id, owner, nick, avatar, device..., vtype, createdAt, likes:[openid]}`。

首次调用会自动建集合（幂等）。

## Actions
| action | 参数 | 说明 |
|---|---|---|
| `bind` | `{friendOpenid}` | 建立好友（幂等，禁止自加） |
| `unbind` | `{friendOpenid}` | 解除好友（删无向边，双方同时解除） |
| `friends` | - | 返回好友资料列表 `[{openid,nick,avatar,av,avbg}]` + `friendIds` |
| `publish` | `{post}` | 发布/更新分享（仅自己的） |
| `remove` | `{id}` | 撤销自己的分享 |
| `like` | `{id, on}` | 按 openid 点赞/取消 |
| `feed` | `{scope, mine}` | 社区流：`all` / `friends` |

## 降级
未开通云开发 / 云函数未部署 / 未登录时，客户端保留本地演示数据（预设 8 条 + 本机分享），功能不中断，仅不跨设备。
