// pages/add/add.js —— 添加数据（选择 / 手动）
const store = require('../../utils/store.js');

const PRESET_DEF = [
  { key: 'phone', label: '手机' }, { key: 'car', label: '汽车' },
  { key: 'laptop', label: '电脑' }, { key: 'tablet', label: '平板' },
  { key: 'cleaner', label: '家电' }, { key: 'vip', label: '健身卡' },
  { key: 'headphone', label: '耳机' }, { key: 'camera', label: '相机' }
];

Page({
  data: {
    themeCls: '',
    mode: 'preset',
    selIcon: 'phone',
    presets: [],
    iconList: [],
    cats: store.CATS,
    catIndex: 0,
    name: '', price: '', uses: '',
    formType: 'day',
    date: '', today: '',
    status: '',
    items: []
  },

  onLoad() {
    const presets = PRESET_DEF.map(p => Object.assign({}, p, store.ICON_META[p.key]));
    const iconList = store.ICON_KEYS.map(k => Object.assign({ key: k }, store.ICON_META[k]));
    this.setData({
      themeCls: store.themeClass(),
      presets,
      iconList,
      date: store.fmtDate(new Date()),
      today: store.fmtDate(new Date())
    });
  },

  onShow() {
    this.setData({
      themeCls: store.themeClass(),
      items: store.loadItems().map(d => Object.assign({}, d))
    });
  },

  setMode(e) { this.setData({ mode: e.currentTarget.dataset.mode }); },
  pickPreset(e) { this.setData({ selIcon: e.currentTarget.dataset.key }); },
  pickIcon(e) { this.setData({ selIcon: e.currentTarget.dataset.key }); },

  onName(e) { this.setData({ name: e.detail.value }); },
  onPrice(e) { this.setData({ price: e.detail.value }); },
  onUses(e) { this.setData({ uses: e.detail.value }); },
  onCat(e) { this.setData({ catIndex: Number(e.detail.value) }); },
  onDate(e) { this.setData({ date: e.detail.value }); },

  setType(e) { this.setData({ formType: e.currentTarget.dataset.type }); },
  setStatus(e) { this.setData({ status: e.currentTarget.dataset.status }); },

  save() {
    const d = this.data;
    const name = (d.name || '').trim();
    const price = Number(d.price);
    if (!name) { wx.showToast({ title: '请填写物品名称', icon: 'none' }); return; }
    if (!price || price <= 0) { wx.showToast({ title: '请填写正确的价格', icon: 'none' }); return; }

    const meta = store.ICON_META[d.selIcon] || store.ICON_META.phone;
    const obj = {
      id: 'd' + Date.now(),
      name,
      price,
      type: d.formType,
      icon: d.selIcon,
      cat: d.cats[d.catIndex],
      status: d.status,
      bg: meta.bg,
      c: meta.c
    };
    if (d.formType === 'day') {
      obj.date = d.date || store.fmtDate(new Date());
    } else {
      const u = Number(d.uses);
      obj.uses = u > 0 ? u : 1;
    }

    const items = store.loadItems();
    items.push(obj);
    store.saveItems(items);

    wx.showToast({ title: '已添加：' + name, icon: 'success' });
    this.reset();
    this.setData({ items: store.loadItems() });
  },

  reset() {
    this.setData({ name: '', price: '', uses: '', status: '', formType: 'day', selIcon: 'phone', catIndex: 0 });
  },

  remove(e) {
    const { id, name } = e.currentTarget.dataset;
    wx.showModal({
      title: '删除物品',
      content: '确定删除「' + name + '」吗？',
      confirmColor: '#F06B9D',
      success: (r) => {
        if (!r.confirm) return;
        const items = store.loadItems().filter(x => x.id !== id);
        store.saveItems(items);
        this.setData({ items });
        wx.showToast({ title: '已删除', icon: 'success' });
      }
    });
  },

  restoreDefault() {
    wx.showModal({
      title: '恢复默认数据',
      content: '将清空当前所有物品，恢复为 6 件默认示例数据，确定吗？',
      success: (r) => {
        if (!r.confirm) return;
        const items = store.DEFAULT_ITEMS.map(store.enrich);
        store.saveItems(items);
        this.setData({ items });
        wx.showToast({ title: '已恢复默认数据', icon: 'success' });
      }
    });
  }
});
