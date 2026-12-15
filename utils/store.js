// utils/store.js —— 数据层：默认数据、持久化、成本计算、主题与用户会话
// 与 H5 版《设备持有成本-可视化看板》保持一致的口径：
//   按天摊销 = 价格 ÷ 持有天数；按次摊销 = 价格 ÷ 使用次数
// 同步 H5 改造：详情弹窗按次物品可增减使用次数（changeUses）
// 云端同步：所有写操作后 touch() 触发按 openid 上传（未登录/未开通云开发时自动降级）

const sync = require('./sync.js');

// 数据变更后打脏标记，防抖推送到云端（sync 内部判断登录态）
function touch() { try { sync.markDirty(); } catch (e) {} }

const ITEMS_KEY = 'holdcost_items_v1';
const SESSION_KEY = 'holdcost_session_v1';
const THEME_KEY = 'holdcost_theme_v1';
const HERO_BG_KEY = 'holdcost_hero_bg_v1';
// 整屏自定义背景（对齐 H5：图片/展示范围/卡片透明度/展示区域位置+缩放）
const BG_KEY = 'holdcost_bg_v1';
const BG_FIT_KEY = 'holdcost_bg_fit_v1';
const BG_ALPHA_KEY = 'holdcost_bg_alpha_v1';
const BG_POS_KEY = 'holdcost_bg_pos_v1';
// 顶部横幅背景的展示方式（cover / stretch / center）
const HERO_BG_FIT_KEY = 'holdcost_hero_bg_fit_v1';

const ICON_META = {
  phone:     { bg: '#D6ECFF', c: '#2196F3', emoji: '📱' },
  car:       { bg: '#FFF0C9', c: '#F9A825', emoji: '🚗' },
  laptop:    { bg: '#D3F5EA', c: '#00A884', emoji: '💻' },
  tablet:    { bg: '#E6DEFF', c: '#7C5CFF', emoji: '📱' },
  cleaner:   { bg: '#D6F3F6', c: '#00ACC1', emoji: '🧹' },
  vip:       { bg: '#FFE2D2', c: '#FF8A4C', emoji: '🏋️' },
  headphone: { bg: '#D6F3F6', c: '#00ACC1', emoji: '🎧' },
  camera:    { bg: '#FFE0D2', c: '#FF7043', emoji: '📷' },
  watch:     { bg: '#E0E4FF', c: '#5C6BC0', emoji: '⌚' },
  game:      { bg: '#F3E5F5', c: '#AB47BC', emoji: '🎮' },
  book:      { bg: '#D6ECFF', c: '#42A5F5', emoji: '📚' }
};

const ICON_KEYS = Object.keys(ICON_META);

const CATS = ['数码', '手机', '电脑', '交通', '家电', '健身', '服饰', '图书', '其他'];

const DEFAULT_ITEMS = [
  { id: 'd1', name: 'iPhone16',        price: 5499,  date: '2026-05-26', type: 'day',  icon: 'phone',   cat: '手机', status: '在保中' },
  { id: 'd2', name: '比亚迪汉',         price: 169800, date: '2025-07-21', type: 'day',  icon: 'car',     cat: '交通', status: '' },
  { id: 'd3', name: 'MacBook air',     price: 8077,  date: '2024-07-01', type: 'day',  icon: 'laptop',  cat: '电脑', status: '已过保' },
  { id: 'd4', name: 'iPad air3',       price: 3288,  date: '2020-10-14', type: 'day',  icon: 'tablet',  cat: '数码', status: '已过保' },
  { id: 'd5', name: '小米洗地机3Max',   price: 1826,  uses: 4,           type: 'time', icon: 'cleaner', cat: '家电', status: '在保中' },
  { id: 'd6', name: '五年健身卡',       price: 3600,  uses: 15,          type: 'time', icon: 'vip',     cat: '健身', status: '' }
];

const THEMES = [
  { id: 'default', name: '默认粉紫', sub: '梦幻渐变', cls: '' },
  { id: 'fresh',   name: '奶油抹茶', sub: '柔和清新', cls: 'theme-fresh' },
  { id: 'ocean',   name: '雾霾蓝',   sub: '莫兰迪灰蓝', cls: 'theme-ocean' },
  { id: 'sunset',  name: '藕粉豆沙', sub: '温柔嫩粉', cls: 'theme-sunset' },
  { id: 'night',   name: '暗夜星紫', sub: '柔和护眼', cls: 'theme-night' },
  { id: 'sky',     name: '天蓝晴空', sub: '清爽天蓝', cls: 'theme-sky' },
  { id: 'sunny',   name: '暖阳橙',   sub: '温暖治愈', cls: 'theme-sunny' },
  { id: 'lime',    name: '清新青柠', sub: '活力自然', cls: 'theme-lime' }
];

let _today = null;

function refreshToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  _today = d;
}

function today() {
  if (!_today) refreshToday();
  return _today;
}

function enrich(d) {
  const m = ICON_META[d.icon] || ICON_META.phone;
  return Object.assign({}, d, { bg: d.bg || m.bg, c: d.c || m.c, emoji: m.emoji });
}

function initIfNeeded() {
  try {
    const raw = wx.getStorageSync(ITEMS_KEY);
    if (!raw) {
      wx.setStorageSync(ITEMS_KEY, DEFAULT_ITEMS.map(enrich));
      touch();
    }
  } catch (e) {
    // 存储不可用时静默，使用内存数据
  }
}

function loadItems() {
  try {
    const raw = wx.getStorageSync(ITEMS_KEY);
    if (Array.isArray(raw) && raw.length >= 0) {
      return raw.map(enrich);
    }
  } catch (e) {}
  return DEFAULT_ITEMS.map(enrich);
}

function saveItems(items) {
  try {
    wx.setStorageSync(ITEMS_KEY, items.map(enrich));
    touch();
  } catch (e) {}
}

function daysFrom(dateStr) {
  // iOS 需把 '-' 换成 '/'
  const dt = new Date(String(dateStr).replace(/-/g, '/'));
  return Math.max(1, Math.round((today() - dt) / 86400000));
}

function amort(d) {
  if (d.type === 'time') {
    return d.price / Math.max(1, Number(d.uses) || 1);
  }
  return d.price / daysFrom(d.date);
}

function fmt(n) {
  return '¥' + Number(n).toLocaleString('zh-CN', { maximumFractionDigits: 0 });
}

function fmt2(n) {
  return '¥' + Number(n).toFixed(2);
}

function fmtDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
}

// 汇总 KPI
function summary(items) {
  let total = 0, daily = 0, count = items.length;
  items.forEach(d => {
    total += Number(d.price) || 0;
    if (d.type === 'day') daily += amort(d);
  });
  return { total, daily, count };
}

// 按类别统计（资产分布）
function categoryStats(items) {
  const map = {};
  let total = 0;
  items.forEach(d => {
    const c = d.cat || '其他';
    map[c] = (map[c] || 0) + (Number(d.price) || 0);
    total += Number(d.price) || 0;
  });
  return Object.keys(map).map(k => ({
    name: k,
    value: map[k],
    pct: total > 0 ? Math.round(map[k] / total * 100) : 0
  })).sort((a, b) => b.value - a.value);
}

// 洞察：日均≈几杯咖啡、陪伴最久、最划算
function insights(items) {
  const dayItems = items.filter(d => d.type === 'day');
  const daily = dayItems.reduce((s, d) => s + amort(d), 0);
  const coffees = Math.max(1, Math.round(daily / 30));
  let oldest = null, best = null;
  items.forEach(d => {
    if (!oldest || daysFrom(d.date) > daysFrom(oldest.date)) oldest = d;
    if (!best || amort(d) < amort(best)) best = d;
  });
  return { coffees, oldest, best };
}

// 用户会话
function getSession() {
  try { return wx.getStorageSync(SESSION_KEY) || null; } catch (e) { return null; }
}
function setSession(s) {
  try { s ? wx.setStorageSync(SESSION_KEY, s) : wx.removeStorageSync(SESSION_KEY); } catch (e) {}
  touch();
}

// 主题
function currentTheme() {
  try { return wx.getStorageSync(THEME_KEY) || 'default'; } catch (e) { return 'default'; }
}
function setTheme(id) {
  try { wx.setStorageSync(THEME_KEY, id); } catch (e) {}
  touch();
}
function themeClass() {
  const t = THEMES.find(x => x.id === currentTheme());
  return t ? t.cls : '';
}

// 顶部横幅背景（本地临时/保存路径）
function getHeroBg() {
  try { return wx.getStorageSync(HERO_BG_KEY) || ''; } catch (e) { return ''; }
}
function setHeroBg(path) {
  try { path ? wx.setStorageSync(HERO_BG_KEY, path) : wx.removeStorageSync(HERO_BG_KEY); } catch (e) {}
  touch();
}

// ===== 按次物品：办卡日期 + 有效期 → 过期信息（对齐 H5 calcExpire/expireInfo）=====
function calcExpire(cardDate, num, unit) {
  if (!cardDate || !num || num <= 0) return '';
  const dt = new Date(String(cardDate).replace(/-/g, '/'));
  if (isNaN(dt.getTime())) return '';
  if (unit === 'month') dt.setMonth(dt.getMonth() + num);
  else dt.setFullYear(dt.getFullYear() + num);
  return fmtDate(dt);
}
function expireInfo(d) {
  if (!d || d.type !== 'time' || !d.cardDate) return null;
  const ex = calcExpire(d.cardDate, d.validNum, d.validUnit);
  if (!ex) return null;
  const days = Math.round((new Date(ex.replace(/-/g, '/')) - today()) / 86400000);
  return { date: ex, days: days, expired: days < 0 };
}

// ===== 整屏自定义背景（对齐 H5 BG_*）=====
function getBg() {
  try { return wx.getStorageSync(BG_KEY) || ''; } catch (e) { return ''; }
}
function setBg(path) {
  try { path ? wx.setStorageSync(BG_KEY, path) : wx.removeStorageSync(BG_KEY); } catch (e) {}
  touch();
}
function getBgFit() {
  try { return wx.getStorageSync(BG_FIT_KEY) || 'cover'; } catch (e) { return 'cover'; }
}
function setBgFit(fit) {
  try { wx.setStorageSync(BG_FIT_KEY, fit || 'cover'); } catch (e) {}
  touch();
}
function getBgAlpha() {
  try {
    const v = wx.getStorageSync(BG_ALPHA_KEY);
    return v === '' || v === null || v === undefined ? 70 : Math.max(0, Math.min(100, Number(v)));
  } catch (e) { return 70; }
}
function setBgAlpha(v) {
  try { wx.setStorageSync(BG_ALPHA_KEY, Math.max(0, Math.min(100, Number(v)))); } catch (e) {}
  touch();
}
function getBgPos() {
  try {
    const o = wx.getStorageSync(BG_POS_KEY);
    return (o && typeof o.x === 'number') ? o : { x: 0.5, y: 0.5, zoom: 1 };
  } catch (e) { return { x: 0.5, y: 0.5, zoom: 1 }; }
}
function setBgPos(o) {
  try { wx.setStorageSync(BG_POS_KEY, o); } catch (e) {}
  touch();
}

// ===== 顶部横幅背景展示方式（cover / stretch / center）=====
function getHeroBgFit() {
  try { return wx.getStorageSync(HERO_BG_FIT_KEY) || 'cover'; } catch (e) { return 'cover'; }
}
function setHeroBgFit(fit) {
  try { wx.setStorageSync(HERO_BG_FIT_KEY, fit || 'cover'); } catch (e) {}
  touch();
}

// ===== 明细表排序（对齐 H5 sortKey/sortDir）=====
function sortItems(items, key, dir) {
  if (!key) return items.slice();
  const arr = items.slice();
  arr.sort(function (a, b) {
    let va, vb;
    switch (key) {
      case 'name': va = a.name || ''; vb = b.name || ''; break;
      case 'cat': va = a.cat || ''; vb = b.cat || ''; break;
      case 'price': va = Number(a.price) || 0; vb = Number(b.price) || 0; break;
      case 'date': va = a.date || ''; vb = b.date || ''; break;
      case 'used': va = a.type === 'day' ? daysFrom(a.date) : (Number(a.uses) || 0); vb = b.type === 'day' ? daysFrom(b.date) : (Number(b.uses) || 0); break;
      case 'cost': va = amort(a); vb = amort(b); break;
      default: va = a[key]; vb = b[key];
    }
    if (typeof va === 'string' || typeof vb === 'string') {
      return String(va).localeCompare(String(vb), 'zh-CN') * dir;
    }
    return (va - vb) * dir;
  });
  return arr;
}

// 按 delta 增减某件「按次」物品的使用次数；最少 1 次，按天物品忽略
// 返回调整后的次数；无需变更或非法时返回 null
function changeUses(id, delta) {
  const items = loadItems();
  const it = items.find(x => x.id === id);
  if (!it || it.type === 'day') return null;
  const nv = (Number(it.uses) || 1) + delta;
  if (nv < 1) return null;
  it.uses = nv;
  saveItems(items);
  return nv;
}

// ===== 云端同步：登录拿 openid / 拉取云端数据覆盖本地 =====
function cloudLogin(cb) { try { return sync.login(cb); } catch (e) { cb && cb(''); } }
function cloudPull(cb) { try { return sync.pullAll(cb); } catch (e) { cb && cb(false, null); } }
function cloudLogout() { try { sync.logout(); } catch (e) {} }
function cloudOpenid() { try { return sync.getOpenid(); } catch (e) { return ''; } }

module.exports = {
  ITEMS_KEY, SESSION_KEY, THEME_KEY, HERO_BG_KEY,
  BG_KEY, BG_FIT_KEY, BG_ALPHA_KEY, BG_POS_KEY, HERO_BG_FIT_KEY,
  ICON_META, ICON_KEYS, CATS, DEFAULT_ITEMS, THEMES,
  refreshToday, enrich, initIfNeeded, loadItems, saveItems,
  daysFrom, amort, fmt, fmt2, fmtDate, summary, categoryStats, insights,
  getSession, setSession, currentTheme, setTheme, themeClass,
  getHeroBg, setHeroBg, getHeroBgFit, setHeroBgFit,
  calcExpire, expireInfo, sortItems,
  getBg, setBg, getBgFit, setBgFit, getBgAlpha, setBgAlpha, getBgPos, setBgPos,
  changeUses,
  cloudLogin, cloudPull, cloudLogout, cloudOpenid, cloudTouch: touch
};
