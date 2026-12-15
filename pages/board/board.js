// pages/board/board.js —— 数据看板（只读展示 + 明细排序 + 成本走势 + 整屏背景）
const store = require('../../utils/store.js');

const DIST_COLORS = ['#FF6B9D', '#A25CFF', '#6C7BFF', '#00C9A7', '#FFA940', '#42A5F5', '#AB47BC', '#8D6E63', '#90A4AE'];
const RANGES = [
  { key: 'all', label: '全部' },
  { key: '365', label: '近1年' },
  { key: '90', label: '近90天' },
  { key: '30', label: '近30天' }
];
const FIT_SIZE = { cover: 'cover', stretch: '100% 100%', contain: 'contain', center: 'auto' };

Page({
  data: {
    themeCls: '',
    heroBg: '',
    heroFit: 'cover',
    items: [],
    kTotal: '-', kDaily: '-', kCount: '-',
    iCoffee: '-', iOldest: '-', iBest: '-',
    dist: [],
    showDetail: false,
    detail: {},

    // 明细排序
    sortKey: '', sortDir: 1,
    // 成本走势
    ranges: RANGES,
    trendRange: 'all',
    trendHasData: false,
    trendNote: '',
    // 整屏背景
    globalBg: '',
    bgLayerStyle: '',
    cardStyle: ''
  },

  onLoad() {
    this.refresh();
  },

  onShow() {
    this.refresh();
  },

  onReady() {
    this.drawTrend();
  },

  onPullDownRefresh() {
    this.refresh();
    wx.stopPullDownRefresh();
  },

  refresh() {
    store.refreshToday();
    const items = store.loadItems();
    const view = items.map(d => {
      const days = store.daysFrom(d.date);
      const cost = store.amort(d);
      const ei = store.expireInfo(d);
      return Object.assign({}, d, {
        days,
        priceFmt: store.fmt(d.price),
        costText: store.fmt2(cost),
        usedText: d.type === 'day' ? ('持有 ' + days + ' 天') : ('已用 ' + (d.uses || 0) + ' 次'),
        expireText: ei ? (ei.expired ? ('⚠️ 已于 ' + ei.date + ' 过期') : ('✅ ' + ei.date + ' 到期 · 还剩 ' + ei.days + ' 天')) : ''
      });
    });

    const s = store.summary(items);
    const ins = store.insights(items);
    const dist = store.categoryStats(items).map((x, i) => Object.assign({}, x, { color: DIST_COLORS[i % DIST_COLORS.length] }));

    // 明细排序
    const sorted = store.sortItems(view, this.data.sortKey, this.data.sortDir);

    // 整屏背景样式
    const bgs = this.buildBgStyles();

    this.setData({
      themeCls: store.themeClass(),
      heroBg: store.getHeroBg(),
      heroFit: store.getHeroBgFit(),
      items: sorted,
      kTotal: store.fmt(s.total),
      kDaily: store.fmt2(s.daily),
      kCount: s.count + ' 件',
      iCoffee: ins.coffees + ' 杯咖啡 ☕',
      iOldest: ins.oldest ? ins.oldest.name + ' · ' + store.daysFrom(ins.oldest.date) + ' 天' : '—',
      iBest: ins.best ? ins.best.name + ' · ' + store.fmt2(store.amort(ins.best)) : '—',
      dist,
      globalBg: bgs.globalBg,
      bgLayerStyle: bgs.bgLayerStyle,
      cardStyle: bgs.cardStyle
    });
    this.drawTrend();
  },

  buildBgStyles() {
    const bg = store.getBg();
    if (!bg) return { globalBg: '', bgLayerStyle: '', cardStyle: '' };
    const fit = store.getBgFit();
    const pos = store.getBgPos();
    const size = FIT_SIZE[fit] || 'cover';
    const px = Math.round((pos.x || 0) * 100);
    const py = Math.round((pos.y || 0) * 100);
    const zoom = pos.zoom || 1;
    const layer = 'background-image:url(' + bg + ');background-size:' + size + ';background-position:' + px + '% ' + py + '%;background-repeat:no-repeat;transform:scale(' + zoom + ');transform-origin:' + px + '% ' + py + '%;';
    // 卡片透明度：v(0不透明~100全透明) → a=(100-v)/100
    const alpha = (100 - store.getBgAlpha()) / 100;
    const night = store.currentTheme() === 'night';
    const base = night ? '34,29,58' : '255,255,255';
    const card = 'background:rgba(' + base + ',' + alpha.toFixed(3) + ');';
    return { globalBg: bg, bgLayerStyle: layer, cardStyle: card };
  },

  // 明细表点击表头排序
  sortBy(e) {
    const key = e.currentTarget.dataset.key;
    let dir = 1;
    if (this.data.sortKey === key) dir = -this.data.sortDir;
    this.setData({ sortKey: key, sortDir: dir });
    this.refresh();
  },

  // 走势图时间范围切换
  setRange(e) {
    const r = e.currentTarget.dataset.r;
    this.setData({ trendRange: r }, () => this.drawTrend());
  },

  drawTrend() {
    const dayItems = store.loadItems().filter(d => d.type === 'day');
    if (!dayItems.length) {
      this.setData({ trendHasData: false, trendNote: '' });
      return;
    }
    const query = wx.createSelectorQuery();
    query.select('#trendCanvas').fields({ node: true, size: true }).exec((res) => {
      if (!res || !res[0] || !res[0].node) return;
      const canvas = res[0].node;
      const ctx = canvas.getContext('2d');
      const dpr = (wx.getSystemInfoSync().pixelRatio) || 1;
      const W = res[0].width || 300, H = res[0].height || 150;
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, W, H);

      const d = dayItems[0];
      const buy = new Date(String(d.date).replace(/-/g, '/'));
      const now = new Date(); now.setHours(0, 0, 0, 0);
      const span = Math.max(1, Math.round((now - buy) / 86400000));
      const range = this.data.trendRange;
      const t0 = range === 'all' ? 0 : Math.max(0, span - parseInt(range, 10));
      const viewSpan = Math.max(1, span - t0);
      const step = Math.max(1, Math.ceil(viewSpan / 90));
      const pts = [];
      if (t0 === 0) pts.push({ t: 0, v: d.price });
      for (let day = Math.max(1, t0); day <= span; day += step) pts.push({ t: day, v: d.price / Math.max(1, day) });
      if (!pts.length || pts[pts.length - 1].t !== span) pts.push({ t: span, v: d.price / span });
      else pts[pts.length - 1].v = d.price / span;

      const L = 8, R = 8, T = 10, B = 10;
      const pw = W - L - R, ph = H - T - B;
      const maxV = (t0 === 0 ? d.price : d.price / Math.max(1, t0)) * 1.05;
      const X = (t) => L + (t - t0) / viewSpan * pw;
      const Y = (v) => T + ph - (v / maxV) * ph;

      // 网格
      ctx.strokeStyle = '#F0EBF7';
      ctx.lineWidth = 1;
      for (let i = 0; i <= 4; i++) {
        const y = Y(maxV * i / 4);
        ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(W - R, y); ctx.stroke();
      }

      const color = d.c || '#A25CFF';
      // 面积渐变
      const grad = ctx.createLinearGradient(0, T, 0, T + ph);
      grad.addColorStop(0, hexA(color, 0.35));
      grad.addColorStop(1, hexA(color, 0.02));
      ctx.beginPath();
      ctx.moveTo(X(pts[0].t), Y(pts[0].v));
      pts.forEach(p => ctx.lineTo(X(p.t), Y(p.v)));
      ctx.lineTo(X(span), T + ph);
      ctx.lineTo(X(pts[0].t), T + ph);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      // 曲线
      ctx.beginPath();
      ctx.moveTo(X(pts[0].t), Y(pts[0].v));
      pts.forEach(p => ctx.lineTo(X(p.t), Y(p.v)));
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();

      // 末端点
      const last = pts[pts.length - 1];
      ctx.beginPath();
      ctx.arc(X(last.t), Y(last.v), 4, 0, Math.PI * 2);
      ctx.fillStyle = '#fff'; ctx.fill();
      ctx.strokeStyle = color; ctx.lineWidth = 2.5; ctx.stroke();

      const pct = ((d.price - d.price / span) / d.price * 100).toFixed(1);
      const rangeLabel = range === 'all' ? '全部' : (range === '365' ? '近1年' : range === '90' ? '近90天' : '近30天');
      this.setData({
        trendHasData: true,
        trendNote: d.name + ' 购于 ' + d.date + '，已持有 ' + span + ' 天，日均成本已从 ' + store.fmt2(d.price) + ' 降到 ' + store.fmt2(d.price / span) + '/天，降幅 ' + pct + '% · 当前查看：' + rangeLabel
      });
    });
  },

  openDetail(e) {
    const id = e.currentTarget.dataset.id;
    const d = this.data.items.find(x => x.id === id);
    if (!d) return;
    this.setData({ showDetail: true, detail: d });
    if (d.type === 'day') this.drawDetailMini(d);
  },

  drawDetailMini(d) {
    const query = wx.createSelectorQuery();
    query.select('#detailMiniCanvas').fields({ node: true, size: true }).exec((res) => {
      if (!res || !res[0] || !res[0].node) return;
      const canvas = res[0].node;
      const ctx = canvas.getContext('2d');
      const dpr = (wx.getSystemInfoSync().pixelRatio) || 1;
      const W = res[0].width || 300, H = res[0].height || 60;
      canvas.width = W * dpr; canvas.height = H * dpr;
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, W, H);
      const span = Math.max(1, d.days || store.daysFrom(d.date)), N = 24, pts = [];
      for (let i = 0; i <= N; i++) {
        const t = Math.max(1, Math.round(span * i / N));
        pts.push({ t: t, v: d.price / t });
      }
      const maxV = d.price * 1.02, P = 4;
      const X = (t) => P + t / span * (W - 2 * P);
      const Y = (v) => P + (1 - v / maxV) * (H - 2 * P);
      ctx.beginPath();
      ctx.moveTo(X(pts[0].t), Y(pts[0].v));
      pts.forEach(p => ctx.lineTo(X(p.t), Y(p.v)));
      ctx.strokeStyle = d.c || '#A25CFF';
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.stroke();
    });
  },

  closeDetail() { this.setData({ showDetail: false }); },

  // 详情内增减使用次数（仅按次物品）：实时保存并重算成本，弹窗保持打开
  changeUses(e) {
    const delta = Number(e.currentTarget.dataset.delta) || 0;
    const d = this.data.detail;
    if (!d || d.type === 'day') return;
    const nv = store.changeUses(d.id, delta);
    if (nv === null) {
      wx.showToast({ title: '使用次数最少为 1 次', icon: 'none' });
      return;
    }
    this.refresh();
    const updated = this.data.items.find(x => x.id === d.id);
    if (updated) this.setData({ detail: updated });
  },

  noop() {}
});

// #rrggbb + alpha → rgba()
function hexA(hex, a) {
  const h = String(hex).replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
}
