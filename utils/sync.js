// utils/sync.js —— 云端同步适配层（按真实 openid 存取用户数据）
// 依赖：app.js 已 wx.cloud.init；userdata 云函数已部署
// 降级：未开通云开发 / 未部署云函数 / 未登录 → 全部操作变成本地 no-op，不影响离线演示

const OPENID_KEY = 'holdcost_openid_v1';

// 需要跨设备同步的所有本地 key（store + cloud 两侧）
const SYNC_KEYS = [
  'holdcost_items_v1',
  'holdcost_session_v1',
  'holdcost_theme_v1',
  'holdcost_hero_bg_v1',
  'holdcost_bg_v1',
  'holdcost_bg_fit_v1',
  'holdcost_bg_alpha_v1',
  'holdcost_bg_pos_v1',
  'holdcost_hero_bg_fit_v1',
  'holdcost_liked_v1',
  'holdcost_myshares_v1',
  'holdcost_verify_v1',
  'holdcost_reviews_v1',
  'holdcost_msgread_v1',
  'holdcost_rank_scope_v1'
];

let _pushTimer = null;

function available() {
  try { return !!(wx.cloud && wx.cloud.callFunction); } catch (e) { return false; }
}

function getOpenid() {
  try { return wx.getStorageSync(OPENID_KEY) || ''; } catch (e) { return ''; }
}
function setOpenid(id) {
  try { id ? wx.setStorageSync(OPENID_KEY, id) : wx.removeStorageSync(OPENID_KEY); } catch (e) {}
}
function isLoggedIn() { return !!getOpenid(); }

function call(action, data, cb) {
  if (!available()) { cb && cb({ ok: false, err: '云开发不可用' }); return; }
  wx.cloud.callFunction({
    name: 'userdata',
    data: Object.assign({ action: action }, data || {}),
    success: function (res) { cb && cb(res && res.result || { ok: false }); },
    fail: function (err) { cb && cb({ ok: false, err: (err && err.errMsg) || 'callFunction 失败' }); }
  });
}

// 登录：拿真实 openid 并缓存。回调 cb(openid|'')
function login(cb) {
  if (!available()) { cb && cb(''); return; }
  call('login', {}, function (r) {
    const oid = (r && r.ok && r.openid) ? r.openid : '';
    if (oid) setOpenid(oid);
    cb && cb(oid);
  });
}

// 把本地所有同步 key 打包上传
function pushAll(cb) {
  const oid = getOpenid();
  if (!oid || !available()) { cb && cb({ ok: false, err: '未登录或云开发不可用' }); return; }
  const data = {};
  SYNC_KEYS.forEach(function (k) {
    try {
      const v = wx.getStorageSync(k);
      if (v !== '' && v !== null && v !== undefined) data[k] = v;
    } catch (e) {}
  });
  call('push', { data: data }, function (r) { cb && cb(r); });
}

// 防抖推送：数据变更后调用，避免频繁写云端
function markDirty(delay) {
  if (!getOpenid() || !available()) return;
  if (_pushTimer) clearTimeout(_pushTimer);
  _pushTimer = setTimeout(function () {
    _pushTimer = null;
    pushAll();
  }, delay || 800);
}

// 调用 community 云函数（真实好友 / 社区分享流），未登录或云开发不可用时回调 {ok:false}
function community(action, data, cb) {
  if (!getOpenid() || !available()) { cb && cb({ ok: false, err: '未登录或云开发不可用' }); return; }
  wx.cloud.callFunction({
    name: 'community',
    data: Object.assign({ action: action }, data || {}),
    success: function (res) { cb && cb(res && res.result || { ok: false }); },
    fail: function (err) { cb && cb({ ok: false, err: (err && err.errMsg) || 'callFunction 失败' }); }
  });
}

// 从云端拉取数据覆盖本地。回调 cb(success, data)
function pullAll(cb) {
  const oid = getOpenid();
  if (!oid || !available()) { cb && cb(false, null); return; }
  call('pull', {}, function (r) {
    if (!r || !r.ok || !r.data) { cb && cb(false, null); return; }
    const data = r.data;
    SYNC_KEYS.forEach(function (k) {
      if (Object.prototype.hasOwnProperty.call(data, k)) {
        try { wx.setStorageSync(k, data[k]); } catch (e) {}
      }
    });
    cb && cb(true, data);
  });
}

// 退出登录：清本地 openid（保留本地数据，下次登录重新 pull 覆盖）
function logout() { setOpenid(''); }

module.exports = {
  SYNC_KEYS,
  available, getOpenid, setOpenid, isLoggedIn,
  login, pushAll, pullAll, markDirty, logout, call,
  community
};
