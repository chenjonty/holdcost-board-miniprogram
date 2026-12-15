// pages/add/add.js —— 添加数据（选择 / 手动 / 编辑）
const store = require('../../utils/store.js');

const PRESET_DEF = [
  { key: 'phone', label: '手机' }, { key: 'car', label: '汽车' },
  { key: 'laptop', label: '电脑' }, { key: 'tablet', label: '平板' },
  { key: 'cleaner', label: '家电' }, { key: 'vip', label: '健身卡' },
  { key: 'headphone', label: '耳机' }, { key: 'camera', label: '相机' }
];

const VALID_UNITS = [
  { key: 'year', label: '年' }, { key: 'month', label: '月' }
];

Page({
  data: {
    themeCls: '',
    heroBg: '',
    heroFit: 'cover',
    mode: 'preset',
    selIcon: 'phone',
    presets: [],
    iconList: [],
    cats: store.CATS,
    catIndex: 0,
    name: '', price: '', uses: '',
    formType: 'day',
    date: '', today: '',
    cardDate: '', validNum: '', validUnit: 'year',
    validUnits: VALID_UNITS, validUnitIndex: 0,
    expireHint: '',
    status: '',
    sortTargets: [],
    sortIndex: 0,
    editId: '',
    editing: false,
    items: []
  },

  onLoad() {
    const presets = PRESET_DEF.map(p => Object.assign({}, p, store.ICON_META[p.key]));
    const iconList = store.ICON_KEYS.map(k => Object.assign({ key: k }, store.ICON_META[k]));
    const today = store.fmtDate(new Date());
    this.setData({
      themeCls: store.themeClass(),
      presets,
      iconList,
      date: today,
      today: today,
      cardDate: today
    });
  },

  onShow() {
    this.setData({
      themeCls: store.themeClass(),
      heroBg: store.getHeroBg(),
      heroFit: store.getHeroBgFit(),
      items: store.loadItems().map(d => Object.assign({}, d))
    });
    this.rebuildSortTargets();
  },

  // 排序位置下拉：新增时 total = 现有 + 1，编辑时 total = 现有
  rebuildSortTargets(currentIndex) {
    const items = store.loadItems();
    const total = items.length + (this.data.editId ? 0 : 1);
    const targets = [];
    for (let i = 0; i < total; i++) {
      let label = '第 ' + (i + 1) + ' 位';
      if (i === 0) label += '（最前）';
      else if (i === total - 1) label += '（最后）';
      targets.push(label);
    }
    let idx = (currentIndex === undefined || currentIndex === null) ? (this.data.editId ? this.data.sortIndex : items.length) : currentIndex;
    if (idx < 0) idx = 0;
    if (idx > total - 1) idx = total - 1;
    this.setData({ sortTargets: targets, sortIndex: idx });
  },

  setMode(e) { this.setData({ mode: e.currentTarget.dataset.mode }); },
  pickPreset(e) { this.setData({ selIcon: e.currentTarget.dataset.key }); },
  pickIcon(e) { this.setData({ selIcon: e.currentTarget.dataset.key }); },

  onName(e) { this.setData({ name: e.detail.value }); },
  onPrice(e) { this.setData({ price: e.detail.value }); },
  onUses(e) { this.setData({ uses: e.detail.value }); },
  onCat(e) { this.setData({ catIndex: Number(e.detail.value) }); },
  onDate(e) { this.setData({ date: e.detail.value }); },
  onCardDate(e) { this.setData({ cardDate: e.detail.value }, () => this.updateExpirePreview()); },
  onValidNum(e) { this.setData({ validNum: e.detail.value }, () => this.updateExpirePreview()); },
  onValidUnit(e) {
    const idx = Number(e.detail.value);
    this.setData({ validUnitIndex: idx, validUnit: VALID_UNITS[idx].key }, () => this.updateExpirePreview());
  },
  onSort(e) { this.setData({ sortIndex: Number(e.detail.value) }); },

  // 实时到期预览
  updateExpirePreview() {
    const d = this.data;
    const ex = store.calcExpire(d.cardDate, parseInt(d.validNum, 10), d.validUnit);
    if (!ex) {
      this.setData({ expireHint: '📅 填写办卡日期与有效期后，将自动计算过期日期' });
      return;
    }
    const days = Math.round((new Date(ex.replace(/-/g, '/')) - new Date(d.today.replace(/-/g, '/'))) / 86400000);
    const hint = days < 0
      ? '⚠️ 该卡已于 ' + ex + ' 过期（已过期 ' + Math.abs(days) + ' 天）'
      : '✅ 过期日期 ' + ex + ' · 还剩 ' + days + ' 天';
    this.setData({ expireHint: hint });
  },

  setType(e) { this.setData({ formType: e.currentTarget.dataset.type }); },
  setStatus(e) { this.setData({ status: e.currentTarget.dataset.status }); },

  save() {
    const d = this.data;
    const name = (d.name || '').trim();
    const priceRaw = (d.price || '').trim();
    const price = Number(priceRaw);
    if (!name) { wx.showToast({ title: '请填写物品名称', icon: 'none' }); return; }
    if (!price || price <= 0) { wx.showToast({ title: '请填写正确的价格', icon: 'none' }); return; }
    if (/\.\d{3,}$/.test(priceRaw)) { wx.showToast({ title: '金额最多保留两位小数', icon: 'none' }); return; }

    const meta = store.ICON_META[d.selIcon] || store.ICON_META.phone;
    const obj = {
      name,
      price: Math.round(price * 100) / 100,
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
      const u = parseInt(d.uses, 10);
      if (!u || u <= 0) { wx.showToast({ title: '请填写使用次数', icon: 'none' }); return; }
      obj.uses = u;
      if (d.cardDate) obj.cardDate = d.cardDate;
      const vn = parseInt(d.validNum, 10);
      if (vn && vn > 0) {
        obj.validNum = vn;
        obj.validUnit = d.validUnit;
        obj.expireDate = store.calcExpire(d.cardDate, vn, d.validUnit);
      }
    }

    const items = store.loadItems();
    let target = d.sortIndex;
    if (isNaN(target)) target = items.length;
    if (d.editId) {
      const idx = items.findIndex(x => x.id === d.editId);
      if (idx >= 0) {
        obj.id = d.editId;
        items.splice(idx, 1);
        if (target > idx) target--;
        items.splice(target, 0, obj);
      }
    } else {
      obj.id = 'd' + Date.now();
      items.splice(target, 0, obj);
    }
    store.saveItems(items);

    wx.showToast({ title: d.editId ? ('已更新：' + name) : ('已添加：' + name), icon: 'success' });
    this.reset();
    this.setData({ items: store.loadItems() });
    this.rebuildSortTargets();
  },

  // 进入编辑：把已有物品填入表单
  edit(e) {
    const id = e.currentTarget.dataset.id;
    const d = store.loadItems().find(x => x.id === id);
    if (!d) return;
    const catIndex = Math.max(0, store.CATS.indexOf(d.cat));
    const vIdx = d.validUnit === 'month' ? 1 : 0;
    this.setData({
      editId: d.id,
      editing: true,
      mode: 'manual',
      selIcon: d.icon || 'phone',
      name: d.name,
      price: String(d.price),
      formType: d.type,
      date: d.date || store.fmtDate(new Date()),
      uses: d.uses ? String(d.uses) : '',
      cardDate: d.cardDate || store.fmtDate(new Date()),
      validNum: d.validNum ? String(d.validNum) : '',
      validUnit: d.validUnit || 'year',
      validUnitIndex: vIdx,
      catIndex,
      status: d.status || ''
    }, () => {
      this.updateExpirePreview();
      this.rebuildSortTargets(store.loadItems().findIndex(x => x.id === id));
      wx.pageScrollTo({ scrollTop: 0, duration: 200 });
      wx.showToast({ title: '正在编辑「' + d.name + '」', icon: 'none' });
    });
  },

  reset() {
    const today = store.fmtDate(new Date());
    this.setData({
      name: '', price: '', uses: '', status: '',
      formType: 'day', selIcon: 'phone', catIndex: 0,
      date: today, cardDate: today, validNum: '', validUnit: 'year', validUnitIndex: 0,
      expireHint: '', editId: '', editing: false
    });
    this.rebuildSortTargets();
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
        this.rebuildSortTargets();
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
        this.rebuildSortTargets();
        wx.showToast({ title: '已恢复默认数据', icon: 'success' });
      }
    });
  }
});
