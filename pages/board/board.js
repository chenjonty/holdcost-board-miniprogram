// pages/board/board.js —— 数据看板（只读展示）
const store = require('../../utils/store.js');

const DIST_COLORS = ['#FF6B9D', '#A25CFF', '#6C7BFF', '#00C9A7', '#FFA940', '#42A5F5', '#AB47BC', '#8D6E63', '#90A4AE'];

Page({
  data: {
    themeCls: '',
    heroBg: '',
    items: [],
    kTotal: '-', kDaily: '-', kCount: '-',
    iCoffee: '-', iOldest: '-', iBest: '-',
    dist: [],
    showDetail: false,
    detail: {}
  },

  onLoad() {
    this.refresh();
  },

  onShow() {
    // 从其他 tab 返回时刷新（新增/删除/主题变更）
    this.refresh();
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
      return Object.assign({}, d, {
        days,
        priceFmt: store.fmt(d.price),
        costText: store.fmt2(cost),
        usedText: d.type === 'day' ? ('持有 ' + days + ' 天') : ('已用 ' + (d.uses || 0) + ' 次')
      });
    });

    const s = store.summary(items);
    const ins = store.insights(items);
    const dist = store.categoryStats(items).map((x, i) => Object.assign({}, x, { color: DIST_COLORS[i % DIST_COLORS.length] }));

    this.setData({
      themeCls: store.themeClass(),
      heroBg: store.getHeroBg(),
      items: view,
      kTotal: store.fmt(s.total),
      kDaily: store.fmt2(s.daily),
      kCount: s.count + ' 件',
      iCoffee: ins.coffees + ' 杯咖啡 ☕',
      iOldest: ins.oldest ? ins.oldest.name + ' · ' + store.daysFrom(ins.oldest.date) + ' 天' : '—',
      iBest: ins.best ? ins.best.name + ' · ' + store.fmt2(store.amort(ins.best)) : '—',
      dist
    });
  },

  openDetail(e) {
    const id = e.currentTarget.dataset.id;
    const d = this.data.items.find(x => x.id === id);
    if (!d) return;
    this.setData({ showDetail: true, detail: d });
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
