// utils/cloud.js —— 云海共享社区数据层（演示数据，无后端，全部本地存储）
// 移植自 H5《设备持有成本-可视化看板》共享社区模块，口径保持一致：
//   排行榜 / 分享广场 / 点赞 / 评价与回复 / 订单凭证认证 / 消息通知 / 撤销分享
//   昵称占用池 / 改名同步 / 相对时间与具体评论时刻

const STORE = require('./store.js');
const SYNC = require('./sync.js');

// 数据变更后触发云端同步（未登录/未开通云开发时自动降级为 no-op）
function touch() { try { STORE.cloudTouch(); } catch (e) {} }

/* ---------- 真实好友 / 跨用户社区流（云开发，降级为本地演示） ---------- */
// 云端社区是否可用（已登录 + 云函数返回成功）
let _cloudFeedOk = false;
// 把云端 post 归一化为本地分享结构（供 decorate / 详情复用）
function postToShare(p) {
  return {
    id: p._id || p.id, user: p.nick || '微信用户', av: p.av || '🙂', avbg: p.avbg || '#E6DEFF',
    avatar: p.avatar || '', friend: true, owner: p.owner, mine: !!p.mine,
    device: p.device || '设备', icon: p.icon || 'phone', cat: p.cat || '数码',
    price: p.price || 0, days: p.days || 0, uses: p.uses || 0, type: p.type || 'day',
    cost: p.cost || 0, unit: p.unit || '/天', note: p.note || '',
    vtype: p.vtype || 'warn', verified: p.verified || '未认证',
    likes: p.likeCount || 0, cloudLiked: !!p.likedByMe, createdAt: p.createdAt || 0,
    realMode: true, time: relTime(p.createdAt) || '刚刚'
  };
}
// 拉取社区流。cb(ok, { shares, friendCount, real })
function fetchFeed(scope, cb) {
  if (!SYNC.isLoggedIn()) { cb && cb(false, { shares: [], friendCount: 0, real: false }); return; }
  const mine = { openid: SYNC.getOpenid(), nick: myNick(), avatar: myAvatar().avatar, av: myAvatar().av, avbg: myAvatar().avbg };
  SYNC.community('feed', { scope: scope, mine: mine }, function (r) {
    if (r && r.ok) {
      _cloudFeedOk = true;
      const shares = (r.posts || []).map(postToShare);
      cb && cb(true, { shares: shares, friendCount: r.friendCount, real: true });
    } else {
      cb && cb(false, { shares: [], friendCount: 0, real: false });
    }
  });
}
// 转发卡片进来时，与邀请人建立好友关系
function bindFriend(friendOpenid, cb) {
  if (!SYNC.isLoggedIn() || !friendOpenid) { cb && cb(false); return; }
  SYNC.community('bind', { friendOpenid: friendOpenid }, function (r) {
    if (r && r.ok && Array.isArray(r.friends)) _friendIdsCache = r.friends;
    cb && cb(!!(r && r.ok && !r.self));
  });
}
let _friendIdsCache = null;
// 好友资料列表：[{openid,nick,avatar,av,avbg}]
function myFriends(cb) {
  if (!SYNC.isLoggedIn()) { cb && cb([]); return; }
  SYNC.community('friends', {}, function (r) {
    const list = (r && r.ok && Array.isArray(r.friends)) ? r.friends : [];
    _friendIdsCache = (r && r.ok && r.friendIds) ? r.friendIds : list.map(function (f) { return f.openid; });
    cb && cb(list);
  });
}
// 解除好友（删除无向边，双方同时解除）
function removeFriend(friendOpenid, cb) {
  if (!SYNC.isLoggedIn() || !friendOpenid) { cb && cb(false); return; }
  SYNC.community('unbind', { friendOpenid: friendOpenid }, function (r) {
    if (r && r.ok && Array.isArray(r.friends)) _friendIdsCache = r.friends;
    cb && cb(!!(r && r.ok));
  });
}
// 发布分享到云端（失败静默降级：仍保留本地分享）
function publishPost(post, cb) {
  if (!SYNC.isLoggedIn()) { cb && cb(false); return; }
  SYNC.community('publish', { post: post }, function (r) { cb && cb(!!(r && r.ok)); });
}
function removePost(id, cb) {
  if (!SYNC.isLoggedIn()) { cb && cb(false); return; }
  SYNC.community('remove', { id: id }, function (r) { cb && cb(!!(r && r.ok)); });
}
function cloudLike(id, on, cb) {
  if (!SYNC.isLoggedIn()) { cb && cb(false); return; }
  SYNC.community('like', { id: id, on: on }, function (r) { cb && cb(!!(r && r.ok)); });
}
function cloudFeedAvailable() { return _cloudFeedOk && SYNC.isLoggedIn(); }

/* ---------- 设备图标映射 ---------- */
const ICO = { phone: '📱', car: '🚗', laptop: '💻', tablet: '📱', cleaner: '🧹', vip: '🏋️', headphone: '🎧', camera: '📷', watch: '⌚', game: '🎮', book: '📚', band: '⌚', kindle: '📖', keyboard: '⌨️' };
const ICBG = { phone: '#D6ECFF', car: '#FFF0C9', laptop: '#D3F5EA', tablet: '#E6DEFF', cleaner: '#D6F3F6', vip: '#FFE2D2', headphone: '#D6F3F6', camera: '#FFE0D2', watch: '#E0E4FF', game: '#F3E5F5', book: '#D6ECFF', band: '#E0E4FF', kindle: '#FFF0C9', keyboard: '#F3E5F5' };

/* ---------- 预设分享（社区演示数据） ---------- */
const SHARES = [
  { id: 's1', user: '极客小李', av: '🧑‍💻', avbg: '#D6ECFF', vtype: 'ok', verified: '订单已验', friend: true, device: '小米手环8', icon: 'band', cat: '数码', price: 249, days: 780, type: 'day', cost: 0.32, unit: '/天', likes: 128, note: '两年多了一直在用，性价比之王', time: '2 小时前' },
  { id: 's2', user: '书虫小王', av: '👩‍🎓', avbg: '#FFE0EC', vtype: 'ok', verified: '订单已验', friend: true, device: 'Kindle Paperwhite', icon: 'kindle', cat: '图书', price: 898, days: 1120, type: 'day', cost: 0.80, unit: '/天', likes: 96, note: '每天不到一块钱，读了两百本书', time: '5 小时前' },
  { id: 's3', user: '果粉琪琪', av: '👧', avbg: '#E6DEFF', vtype: 'ok', verified: '订单已验', friend: false, device: 'iPad air3', icon: 'tablet', cat: '数码', price: 3288, days: 2200, type: 'day', cost: 1.49, unit: '/天', likes: 187, note: '六年前的老伙计，还能再战三年', time: '昨天' },
  { id: 's4', user: '数码小雨', av: '🧑‍💼', avbg: '#D3F5EA', vtype: 'ok', verified: '订单已验', friend: true, device: 'iPhone16', icon: 'phone', cat: '手机', price: 5499, days: 202, type: 'day', cost: 27.22, unit: '/天', likes: 215, note: '主力机，用得越久日均越低', time: '昨天' },
  { id: 's5', user: '通勤老张', av: '👨', avbg: '#FFF0C9', vtype: 'ok', verified: '序列号认证', friend: false, device: '比亚迪汉', icon: 'car', cat: '交通', price: 169800, days: 880, type: 'day', cost: 192.95, unit: '/天', likes: 342, note: '开了两年多，风雨无阻', time: '2 天前' },
  { id: 's6', user: '居家喵', av: '🐱', avbg: '#D6F3F6', vtype: 'warn', verified: '未认证', friend: true, device: '小米洗地机3Max', icon: 'cleaner', cat: '家电', price: 1826, uses: 4, type: 'time', cost: 456.5, unit: '/次', likes: 43, note: '买来用得少，按次算有点心疼', time: '3 天前' },
  { id: 's7', user: '健身阿凯', av: '💪', avbg: '#FFE2D2', vtype: 'warn', verified: '未认证', friend: false, device: '五年健身卡', icon: 'vip', cat: '健身', price: 3600, uses: 15, type: 'time', cost: 240, unit: '/次', likes: 28, note: '去了15次，平均一次240，血亏', time: '4 天前' },
  { id: 's8', user: '键盘侠', av: '🧔', avbg: '#F3E5F5', vtype: 'warn', verified: '未认证', friend: false, device: '机械键盘', icon: 'keyboard', cat: '数码', price: 1299, days: 30, type: 'day', cost: 43.3, unit: '/天', likes: 12, note: '刚入手的，手感确实不错', time: '5 天前' }
];

/* ---------- 存储键 ---------- */
const K = {
  LIKE: 'holdcost_liked_v1',
  MY_SHARE: 'holdcost_myshares_v1',
  VERIFY: 'holdcost_verify_v1',
  REVIEW: 'holdcost_reviews_v1',
  MSGREAD: 'holdcost_msgread_v1',
  SCOPE: 'holdcost_rank_scope_v1'
};

function get(key, def) {
  try { const v = wx.getStorageSync(key); return (v === '' || v === null || v === undefined) ? def : v; } catch (e) { return def; }
}
function set(key, val) { try { wx.setStorageSync(key, val); } catch (e) {} }
function getJSON(key, def) { try { const v = wx.getStorageSync(key); return v ? JSON.parse(v) : def; } catch (e) { return def; } }
function setJSON(key, val) { try { wx.setStorageSync(key, JSON.stringify(val)); } catch (e) {} }

/* ---------- 状态（惰性加载） ---------- */
let _liked = null, _myShares = null, _verifies = null, _reviews = null, _msgRead = null, _rankScope = null;

function liked() { if (_liked === null) _liked = getJSON(K.LIKE, {}); return _liked; }
function myShares() { if (_myShares === null) _myShares = getJSON(K.MY_SHARE, []); return _myShares; }
function verifies() { if (_verifies === null) _verifies = getJSON(K.VERIFY, {}); return _verifies; }
function reviews() { if (_reviews === null) _reviews = getJSON(K.REVIEW, {}); return _reviews; }
function msgRead() { if (_msgRead === null) _msgRead = getJSON(K.MSGREAD, {}); return _msgRead; }
function rankScope() {
  if (_rankScope === null) { _rankScope = get(K.SCOPE, 'all'); if (_rankScope !== 'all' && _rankScope !== 'friends') _rankScope = 'all'; }
  return _rankScope;
}
function saveLiked() { setJSON(K.LIKE, liked()); touch(); }
function saveMyShares() { setJSON(K.MY_SHARE, myShares()); touch(); }
function saveVerifies() { setJSON(K.VERIFY, verifies()); touch(); }
function saveReviews() { setJSON(K.REVIEW, reviews()); touch(); }
function saveMsgRead() { setJSON(K.MSGREAD, msgRead()); touch(); }
function setScope(scope) { _rankScope = scope; set(K.SCOPE, scope); touch(); }

/* ---------- 初始化：演示互动 + 老评论时间迁移 ---------- */
function initCloud() {
  // 首次注入演示互动（无历史数据时）
  if (!get(K.REVIEW, '')) {
    _reviews = {
      s1: [{ user: '我', mine: true, rate: 5, text: '性价比确实高，推荐', time: '1 天前', ts: Date.now() - 86400000, replies: [
        { user: '数码达人', fromOther: true, text: '同款！用了一年多，日均才几毛', time: '2 小时前', ts: Date.now() - 7200000 },
        { user: '书虫小王', fromOther: true, text: '请问在哪买的呀，有链接吗？', time: '40 分钟前', ts: Date.now() - 2400000 }
      ] }],
      s4: [{ user: '我', mine: true, rate: 5, text: '主力机越用越划算', time: '3 天前', ts: Date.now() - 259200000, replies: [
        { user: '果粉琪琪', fromOther: true, text: '同意，用久日均就降下来了', time: '昨天', ts: Date.now() - 172800000 }
      ] }]
    };
    saveReviews();
  }
  // 迁移老数据：无 ts 且显示"刚刚"的评论/回复补时间戳
  let changed = false, base = Date.now(), revs = reviews();
  Object.keys(revs).forEach(function (sid) {
    (revs[sid] || []).forEach(function (r) {
      if (r && !r.ts && String(r.time || '').indexOf('刚') >= 0) { r.ts = base - 60000; changed = true; }
      const reps = (r && r.replies) || [];
      reps.forEach(function (rp) { if (rp && !rp.ts && String(rp.time || '').indexOf('刚') >= 0) { rp.ts = base - 30000; changed = true; } });
    });
  });
  if (changed) saveReviews();
}

/* ---------- 时间与展示 ---------- */
function relTime(ts) {
  if (!ts) return '';
  let diff = Date.now() - ts; if (diff < 0) diff = 0;
  if (diff < 3000) return '刚刚';
  if (diff < 60000) return Math.floor(diff / 1000) + ' 秒前';
  if (diff < 3600000) return Math.floor(diff / 60000) + ' 分钟前';
  if (diff < 86400000) return Math.floor(diff / 3600000) + ' 小时前';
  if (diff < 172800000) return '昨天';
  const d = new Date(ts);
  return (d.getMonth() + 1) + '月' + d.getDate() + '日';
}
function dispTime(r) { return (r && r.ts) ? relTime(r.ts) : ((r && r.time) || ''); }
function clockTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  function p(n) { return String(n).padStart(2, '0'); }
  return d.getFullYear() + '/' + p(d.getMonth() + 1) + '/' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}
function cmtTime(r) { return (r && r.ts) ? clockTime(r.ts) : ((r && r.time) || ''); }

/* ---------- 分享列表 ---------- */
function applyVerify(x) {
  const v = verifies()[x.id];
  return v ? Object.assign({}, x, { vtype: 'ok', verified: v.verified || '订单已验', proof: v.proof }) : x;
}
// 当前展示的社区流：
//   realMode=true  → 云端真实数据（_activeFeed 可能为空，绝不回退到预设演示）
//   realMode=false → 本地预设 8 条 + 本机分享（未登录 / 云函数降级）
let _activeFeed = [];
let _realMode = false;
function allShares() {
  if (_realMode) {
    // 云端流 + 本机尚未上云的分享（按 id 去重，云端优先）
    const seen = {}, out = [];
    _activeFeed.forEach(function (s) { seen[s.id] = 1; out.push(s); });
    myShares().forEach(function (s) { if (!seen[s.id]) { seen[s.id] = 1; out.push(s); } });
    return out.map(applyVerify);
  }
  return SHARES.concat(myShares()).map(applyVerify);
}
function findShare(id) { return allShares().find(function (x) { return x.id === id; }); }
function isMyShare(id) {
  if (myShares().some(function (x) { return x.id === id; })) return true;
  if (_realMode) { const s = _activeFeed.find(function (x) { return x.id === id; }); return !!(s && (s.mine || s.owner === SYNC.getOpenid())); }
  return false;
}
function setActiveFeed(shares, real) { _activeFeed = shares || []; _realMode = !!real; }
function isRealMode() { return _realMode; }

function sorted(mode, scope) {
  scope = scope || rankScope();
  let arr = allShares().filter(function (x) { return scope !== 'friends' || x.friend; });
  if (mode === 'value') arr.sort(function (a, b) { return a.cost - b.cost; });
  else if (mode === 'durable') arr.sort(function (a, b) { return (b.days || 0) - (a.days || 0); });
  else arr = arr.filter(function (x) { return x.vtype === 'ok'; }).sort(function (a, b) { return b.price - a.price; });
  return arr;
}
// 视图加工：补女生头像字段、点赞态、评论数、时长文案、认证徽章、图标
function decorate(x) {
  const real = !!x.realMode;
  const isL = real ? !!x.cloudLiked : !!liked()[x.id];
  return Object.assign({}, x, {
    isMine: isMyShare(x.id),
    ico: ICO[x.icon] || '📦', icobg: ICBG[x.icon] || '#EFEAF8',
    avText: x.avatar ? '' : (x.av || '🙂'),
    verifiedText: x.vtype === 'ok' ? ('✓ ' + (x.verified || '订单已验')) : '⚠ 未认证',
    durText: x.type === 'day' ? ('持有 ' + x.days + ' 天') : ('已用 ' + x.uses + ' 次'),
    costFmt: '¥' + Number(x.cost).toFixed(2),
    priceText: Number(x.price).toLocaleString('zh-CN'),
    liked: isL, likeCount: real ? (x.likes || 0) : ((x.likes || 0) + (isL ? 1 : 0)),
    reviewCount: reviewCount(x.id)
  });
}
function reviewCount(id) {
  try { const a = reviews()[id] || []; return a.reduce(function (s, r) { return s + 1 + ((r.replies && r.replies.length) || 0); }, 0); } catch (e) { return 0; }
}
function avgRating(id) {
  const r = reviews()[id] || []; if (!r.length) return 0;
  return r.reduce(function (s, x) { return s + (x.rate || 0); }, 0) / r.length;
}

/* ---------- 点赞 ---------- */
function toggleLike(id) {
  if (_realMode) {
    // 真实模式：云函数按 openid 去重记录，本地即时翻转状态，计数由下次拉取刷新
    const s = _activeFeed.find(function (x) { return x.id === id; });
    if (!s) return false;
    s.cloudLiked = !s.cloudLiked;
    s.likes = Math.max(0, (s.likes || 0) + (s.cloudLiked ? 1 : -1));
    cloudLike(id, s.cloudLiked);
    return s.cloudLiked;
  }
  liked()[id] = !liked()[id]; saveLiked(); return !!liked()[id];
}

/* ---------- 昵称与头像 ---------- */
function myNick() {
  try { const s = JSON.parse(wx.getStorageSync('holdcost_session_v1') || 'null'); if (s && s.nick) return s.nick; } catch (e) {}
  return '我';
}
function myAvatar() {
  try {
    const s = JSON.parse(wx.getStorageSync('holdcost_session_v1') || 'null');
    if (s && s.avatar) return { av: '', avbg: '#EDE5FF', avatar: s.avatar };
    if (s && s.avEmoji) return { av: s.avEmoji, avbg: s.avBg || '#E6DEFF', avatar: '' };
  } catch (e) {}
  return { av: '🙂', avbg: '#E6DEFF', avatar: '' };
}
// 占用昵称池：预设分享 + 我的分享 + 评价/回复里的人
function takenNames() {
  const set = {};
  SHARES.forEach(function (x) { if (x.user) set[x.user] = 1; });
  myShares().forEach(function (x) { if (x.user) set[x.user] = 1; });
  const revs = reviews();
  Object.keys(revs).forEach(function (sid) { (revs[sid] || []).forEach(function (r) {
    if (r.user) set[r.user] = 1;
    (r.replies || []).forEach(function (rp) { if (rp.user) set[rp.user] = 1; });
  }); });
  return set;
}
function nickTaken(name) { if (name === myNick()) return false; return !!takenNames()[name]; }
// 改名后同步我已发布的评价/回复/分享昵称
function renameInData(oldName, newName) {
  const revs = reviews();
  Object.keys(revs).forEach(function (sid) { (revs[sid] || []).forEach(function (r) {
    if (r.mine && r.user === oldName) r.user = newName;
    (r.replies || []).forEach(function (rp) { if (rp.mine && rp.user === oldName) rp.user = newName; });
  }); });
  saveReviews();
  myShares().forEach(function (x) { if (x.user === oldName || x.user === '我') x.user = newName; });
  saveMyShares();
}
// 换头像后同步我的分享头像
function syncMyAvatar() {
  const ma = myAvatar(), me = myNick(), arr = myShares(); let changed = false;
  arr.forEach(function (x) { if (x.user === '我' || x.user === me) { x.av = ma.av; x.avbg = ma.avbg; x.avatar = ma.avatar; changed = true; } });
  if (changed) saveMyShares();
  return changed;
}

/* ---------- 评价与回复 ---------- */
function decorateReviews(id) {
  const revs = (reviews()[id] || []).slice().reverse();
  return revs.map(function (r, ri) {
    const oi = revs.length - 1 - ri;
    return {
      idx: oi, user: r.user, mine: !!r.mine, rate: r.rate || 5,
      text: r.text || '（未填写评价）', time: cmtTime(r),
      stars: [1, 2, 3, 4, 5].map(function (i) { return i <= (r.rate || 5) ? '★' : '☆'; }).join(''),
      replies: (r.replies || []).map(function (rp) { return { user: rp.user, text: rp.text, time: cmtTime(rp) }; })
    };
  });
}
function submitReview(id, text, rate) {
  text = (text || '').trim(); if (!text) return false;
  if (!reviews()[id]) reviews()[id] = [];
  reviews()[id].push({ user: myNick(), mine: true, rate: rate || 5, text: text, time: '刚刚', ts: Date.now() });
  saveReviews(); return true;
}
function sendReply(id, ri, text) {
  text = (text || '').trim(); if (!text) return false;
  const revs = reviews()[id] || [], target = revs[ri]; if (!target) return false;
  if (!target.replies) target.replies = [];
  target.replies.push({ user: myNick(), mine: true, text: text, time: '刚刚', ts: Date.now() });
  saveReviews(); return true;
}

/* ---------- 消息通知 ---------- */
function buildInbox() {
  const me = myNick(), list = [];
  const revs = reviews();
  Object.keys(revs).forEach(function (sid) {
    (revs[sid] || []).forEach(function (r, ri) {
      const isMine = r.mine === true || r.user === me;
      if (isMine) {
        list.push({ key: sid + '|' + ri + '|-1', shareId: sid, from: me, text: r.text || '（未填写评价）', time: dispTime(r), ri: ri, pi: -1, own: true, act: '发表评价' });
        (r.replies || []).forEach(function (rp, pi) {
          if (rp.mine || rp.user === me) list.push({ key: sid + '|' + ri + '|' + pi, shareId: sid, from: me, text: rp.text, time: dispTime(rp), ri: ri, pi: pi, own: true, act: '回复了 ' + r.user });
          else if (rp.fromOther || r.mine === true) list.push({ key: sid + '|' + ri + '|' + pi, shareId: sid, from: rp.user, text: rp.text, time: dispTime(rp), ri: ri, pi: pi });
        });
      } else {
        (r.replies || []).forEach(function (rp, pi) {
          if (rp.mine || rp.user === me) list.push({ key: sid + '|' + ri + '|' + pi, shareId: sid, from: me, text: rp.text, time: dispTime(rp), ri: ri, pi: pi, own: true, act: '回复了 ' + r.user });
        });
      }
    });
  });
  return list;
}
function inboxList() {
  return buildInbox().slice().reverse().map(function (m) {
    const sh = findShare(m.shareId), unread = !m.own && !msgRead()[m.key];
    return Object.assign({}, m, {
      unread: unread,
      action: m.own ? (m.act || '我的互动') : '回复了你',
      device: sh ? sh.device : '',
      avatar: m.own ? myAvatar() : (sh ? { av: sh.av, avbg: sh.avbg, avatar: sh.avatar } : { av: '🙂' })
    });
  });
}
function inboxUnread() { return buildInbox().filter(function (m) { return !m.own && !msgRead()[m.key]; }).length; }
function markRead(key) { msgRead()[key] = true; saveMsgRead(); }

/* ---------- 分享设备 ---------- */
function shareDevice(rec) {
  myShares().unshift(rec); saveMyShares();
  // 同步发布到云端社区流（失败静默降级：本地分享仍在）
  publishPost(Object.assign({}, rec, { createdAt: Date.now(), note: rec.note || '' }));
}
// 撤销我的分享并清理关联数据
function revokeShare(id) {
  if (!isMyShare(id)) return false;
  _myShares = myShares().filter(function (x) { return x.id !== id; }); saveMyShares();
  const revs = reviews(); delete revs[id]; saveReviews();
  const lk = liked(); delete lk[id]; saveLiked();
  const vf = verifies(); delete vf[id]; saveVerifies();
  const mr = msgRead(); Object.keys(mr).forEach(function (k) { if (k.indexOf(id + '|') === 0) delete mr[k]; }); saveMsgRead();
  removePost(id);
  return true;
}

/* ---------- 订单凭证认证 ---------- */
function verifyShare(id, proof) { verifies()[id] = { verified: '订单已验', proof: proof }; saveVerifies(); }

// 云端 pull 覆盖本地存储后，清空惰性缓存以便重新读取最新数据
function reloadFromLocal() {
  _liked = null; _myShares = null; _verifies = null; _reviews = null; _msgRead = null; _rankScope = null;
  _activeFeed = []; _realMode = false; _cloudFeedOk = false;
}

module.exports = {
  ICO, ICBG, SHARES, K,
  initCloud, reloadFromLocal, relTime, dispTime, clockTime, cmtTime,
  allShares, findShare, isMyShare, sorted, decorate, reviewCount, avgRating,
  toggleLike, myNick, myAvatar, takenNames, nickTaken, renameInData, syncMyAvatar,
  decorateReviews, submitReview, sendReply,
  inboxList, inboxUnread, markRead,
  shareDevice, revokeShare, verifyShare,
  rankScope, setScope,
  // 真实好友 / 社区流
  fetchFeed, setActiveFeed, isRealMode, cloudFeedAvailable,
  bindFriend, myFriends, removeFriend, publishPost, removePost, cloudLike
};
