// utils/store.js —— 数据层：默认数据、持久化、成本计算、主题与用户会话
// 与 H5 版《设备持有成本-可视化看板》保持一致的口径：
//   按天摊销 = 价格 ÷ 持有天数；按次摊销 = 价格 ÷ 使用次数
// 同步 H5 改造：详情弹窗按次物品可增减使用次数（changeUses）

const ITEMS_KEY = 'holdcost_items_v1';
const SESSION_KEY = 'holdcost_session_v1';
const THEME_KEY = 'holdcost_theme_v1';
const HERO_BG_KEY = 'holdcost_hero_bg_v1';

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
}

// 主题
function currentTheme() {
  try { return wx.getStorageSync(THEME_KEY) || 'default'; } catch (e) { return 'default'; }
}
function setTheme(id) {
  try { wx.setStorageSync(THEME_KEY, id); } catch (e) {}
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

module.exports = {
  ITEMS_KEY, SESSION_KEY, THEME_KEY, HERO_BG_KEY,
  ICON_META, ICON_KEYS, CATS, DEFAULT_ITEMS, THEMES,
  refreshToday, enrich, initIfNeeded, loadItems, saveItems,
  daysFrom, amort, fmt, fmt2, fmtDate, summary, categoryStats, insights,
  getSession, setSession, currentTheme, setTheme, themeClass,
  getHeroBg, setHeroBg, changeUses
};
