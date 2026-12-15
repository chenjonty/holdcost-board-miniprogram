// pages/cloud/cloud.js —— 云海共享广场（排行 / 点赞 / 详情评价 / 分享 / 认证 / 撤销 / 消息）
const cloud = require('../../utils/cloud.js');
const store = require('../../utils/store.js');

const RANK_TABS = [
  { key: 'value', label: '性价比' },
  { key: 'durable', label: '持有天数' },
  { key: 'asset', label: '资产' }
];

Page({
  data: {
    themeCls: '',
    rankTabs: RANK_TABS,
    rankMode: 'value',
    scope: 'all',
    scopeText: '所有人',
    podium: [],
    feed: [],
    unread: 0,

    // 详情弹窗
    showDetail: false,
    detail: null,
    detailReviews: [],
    rate: 5,
    rateLabel: '超赞',
    starNums: [1, 2, 3, 4, 5],
    revText: '',
    replyTo: -1,
    replyText: '',

    // 分享弹窗
    showShare: false,
    pickList: [],
    selIdx: -1,
    shareVerifyOn: false,
    shareProof: '',
    shareProofCheck: null,
    shareAmount: '',

    // 认证弹窗
    showVerify: false,
    verifyProof: '',
    verifyCheck: null,
    verifyAmount: '',
    verifyTargetId: '',
    verifyBusy: false,
    verifyResult: '',
    verifyAmt: '',
    verifyReal: '',

    // 消息弹窗
    showInbox: false,
    inbox: []
  },

  onLoad() { this.setData({ themeCls: store.themeClass() }); },
  onShow() {
    this.setData({ themeCls: store.themeClass(), unread: cloud.inboxUnread() });
    this.refresh();
  },

  refresh() {
    const mode = this.data.rankMode, scope = cloud.rankScope();
    const arr = cloud.sorted(mode, scope);
    const order = [1, 0, 2], medal = ['🥇', '🥈', '🥉'];
    const cls = ['p3', 'p1', 'p2'], heights = ['3', '1', '2'];
    const podium = order.map(function (oi, pos) {
      const x = arr[oi];
      if (!x) return { cls: cls[pos], empty: true };
      const d = cloud.decorate(x);
      const val = mode === 'durable' ? ((x.days || 0) + ' 天') : mode === 'asset' ? ('¥' + (x.price / 10000).toFixed(1) + ' 万') : (d.costFmt + x.unit);
      return { cls: cls[pos], pos: pos, medal: medal[oi], id: x.id, avText: d.avText, avatar: x.avatar, avbg: x.avbg, name: x.user, val: val, color: ['#FFD76A', '#D8DEE8', '#F0B98A'][oi], bar: heights[pos] };
    });
    const feed = arr.map(function (x) { return cloud.decorate(x); });
    this.setData({ podium: podium, feed: feed, scope: scope, scopeText: scope === 'friends' ? '仅好友' : '所有人' });
  },

  setRankMode(e) { this.setData({ rankMode: e.currentTarget.dataset.mode }); this.refresh(); },
  toggleScope() {
    const next = cloud.rankScope() === 'all' ? 'friends' : 'all';
    cloud.setScope(next);
    wx.showToast({ title: next === 'friends' ? '已切换为「仅好友」排行' : '已切换为「所有人」排行', icon: 'none' });
    this.refresh();
  },
  // 排行范围选择弹窗（对齐 H5 openRankScope）
  openRankScope() {
    const self = this;
    wx.showActionSheet({
      itemList: ['🌐 所有人 · 和全站分享者一起排名', '👥 仅好友 · 只和好友比较'],
      success: (r) => {
        const next = r.tapIndex === 1 ? 'friends' : 'all';
        cloud.setScope(next);
        self.refresh();
        wx.showToast({ title: next === 'friends' ? '已切换为「仅好友」排行' : '已切换为「所有人」排行', icon: 'none' });
      }
    });
  },

  toggleLike(e) {
    const id = e.currentTarget.dataset.id;
    cloud.toggleLike(id);
    this.refresh();
    if (this.data.showDetail && this.data.detail && this.data.detail.id === id) {
      const sh = cloud.findShare(id); if (sh) this.setData({ detail: cloud.decorate(sh) });
    }
  },

  openDetail(e) {
    const id = e.currentTarget.dataset.id || e.currentTarget.dataset.cd;
    const sh = cloud.findShare(id); if (!sh) return;
    this.setData({
      showDetail: true, detail: cloud.decorate(sh), detailReviews: cloud.decorateReviews(id),
      rate: 5, revText: '', replyTo: -1, replyText: ''
    });
  },
  closeDetail() { this.setData({ showDetail: false }); },
  noop() {},

  onRevText(e) { this.setData({ revText: e.detail.value }); },
  setRate(e) {
    const n = Number(e.currentTarget.dataset.n);
    this.setData({ rate: n, rateLabel: ['', '很差', '一般', '还行', '不错', '超赞'][n] });
  },
  submitReview() {
    const id = this.data.detail && this.data.detail.id; if (!id) return;
    if (!cloud.submitReview(id, this.data.revText, this.data.rate)) {
      wx.showToast({ title: '请先写下你的评价', icon: 'none' }); return;
    }
    this.setData({ revText: '', detailReviews: cloud.decorateReviews(id), unread: cloud.inboxUnread() });
    this.refresh();
    wx.showToast({ title: '评价已发布，感谢分享 ✨', icon: 'success' });
  },
  tapReply(e) { this.setData({ replyTo: Number(e.currentTarget.dataset.idx), replyText: '' }); },
  onReplyText(e) { this.setData({ replyText: e.detail.value }); },
  sendReply() {
    const id = this.data.detail && this.data.detail.id, ri = this.data.replyTo;
    if (!id || ri < 0) return;
    if (!cloud.sendReply(id, ri, this.data.replyText)) {
      wx.showToast({ title: '请先输入回复内容', icon: 'none' }); return;
    }
    this.setData({ replyTo: -1, replyText: '', detailReviews: cloud.decorateReviews(id), unread: cloud.inboxUnread() });
    wx.showToast({ title: '回复已发送', icon: 'success' });
  },

  revokeShare() {
    const d = this.data.detail; if (!d || !cloud.isMyShare(d.id)) return;
    wx.showModal({
      title: '撤销分享', content: '确定撤销这条分享吗？「' + d.device + '」将从共享广场移除，相关评价与点赞也会一并清除。', confirmColor: '#F06B9D',
      success: (r) => {
        if (!r.confirm) return;
        cloud.revokeShare(d.id);
        this.setData({ showDetail: false, unread: cloud.inboxUnread() });
        this.refresh();
        wx.showToast({ title: '已撤销分享', icon: 'success' });
      }
    });
  },

  openShare() {
    const items = store.loadItems();
    const pickList = items.map(function (it, i) {
      const dc = it.type === 'time' ? ('¥' + Number(it.price).toLocaleString('zh-CN') + ' · 已用 ' + (it.uses || 0) + ' 次') : ('¥' + Number(it.price).toLocaleString('zh-CN') + ' · 持有 ' + store.daysFrom(it.date) + ' 天');
      return { idx: i, name: it.name, desc: dc, icon: it.icon, ico: cloud.ICO[it.icon] || '📦', icbg: cloud.ICBG[it.icon] || '#EFEAF8' };
    });
    this.setData({ showShare: true, pickList: pickList, selIdx: -1, shareVerifyOn: false, shareProof: '', shareProofCheck: null, shareAmount: '' });
  },
  closeShare() { this.setData({ showShare: false }); },
  pickDevice(e) { this.setData({ selIdx: Number(e.currentTarget.dataset.i) }); },
  toggleShareVerify() { this.setData({ shareVerifyOn: !this.data.shareVerifyOn }); },

  chooseShareProof() {
    wx.chooseMedia({
      count: 1, mediaType: ['image'], sourceType: ['album', 'camera'],
      success: (res) => {
        const path = res.tempFiles[0].tempFilePath;
        this.setData({ shareProof: path, shareProofCheck: { checking: true }, shareAmount: '' });
        this.checkProof(path, 'share');
      }
    });
  },
  onShareAmount(e) { this.setData({ shareAmount: e.detail.value }); },

  confirmShare() {
    const idx = this.data.selIdx, items = store.loadItems(), it = items[idx];
    if (!it) { wx.showToast({ title: '请先选择一件设备', icon: 'none' }); return; }
    let okVerified = false;
    if (this.data.shareVerifyOn) {
      if (!this.data.shareProof) { wx.showToast({ title: '请先上传订单凭证截图', icon: 'none' }); return; }
      const c = this.data.shareProofCheck;
      if (!c || c.checking) { wx.showToast({ title: '正在检测凭证，请稍候', icon: 'none' }); return; }
      if (!c.valid) { wx.showToast({ title: '凭证未通过：' + c.reason, icon: 'none' }); return; }
      const amtRaw = (this.data.shareAmount || '').trim();
      if (!amtRaw) { wx.showToast({ title: '请填写凭证上的实付金额', icon: 'none' }); return; }
      if (/\.\d{3,}$/.test(amtRaw)) { wx.showToast({ title: '金额最多保留两位小数', icon: 'none' }); return; }
      const amt = parseFloat(amtRaw), real = Number(it.price);
      if (Math.abs(amt - real) > 0.01) {
        wx.showToast({ title: '金额不一致：凭证 ¥' + amt.toFixed(2) + '，购买价 ¥' + real.toLocaleString('zh-CN'), icon: 'none' });
        return;
      }
      okVerified = true;
    }
    const ma = cloud.myAvatar(), me = cloud.myNick();
    const rec = {
      id: 'my' + Date.now(), user: me, av: ma.av, avbg: ma.avbg, avatar: ma.avatar, friend: true,
      device: it.name, icon: it.icon, cat: it.cat || '数码', price: it.price,
      days: store.daysFrom(it.date), uses: it.uses, type: it.type,
      cost: Math.round(store.amort(it) * 100) / 100, unit: it.type === 'day' ? '/天' : '/次',
      likes: 0, time: '刚刚'
    };
    if (okVerified) {
      rec.vtype = 'ok'; rec.verified = '订单已验'; rec.note = '凭证已核验 · 金额一致';
      cloud.verifyShare(rec.id, ma.avatar || ma.av || '');
    } else {
      rec.vtype = 'warn'; rec.verified = '未认证'; rec.note = '刚分享，等待认证';
    }
    cloud.shareDevice(rec);
    this.setData({ showShare: false });
    this.refresh();
    wx.showToast({ title: okVerified ? '已分享 · 带 ✅ 订单已验标识' : '已分享 · 未认证，去详情申请认证', icon: 'success' });
  },

  openVerify(e) {
    const id = (e && e.currentTarget && e.currentTarget.dataset.id) || (this.data.detail && this.data.detail.id); if (!id) return;
    this.setData({ showVerify: true, verifyTargetId: id, verifyProof: '', verifyCheck: null, verifyAmount: '', verifyResult: '', verifyBusy: false });
  },
  closeVerify() { this.setData({ showVerify: false }); },
  chooseVerifyProof() {
    wx.chooseMedia({
      count: 1, mediaType: ['image'], sourceType: ['album', 'camera'],
      success: (res) => {
        const path = res.tempFiles[0].tempFilePath;
        this.setData({ verifyProof: path, verifyCheck: { checking: true }, verifyAmount: '', verifyResult: '' });
        this.checkProof(path, 'verify');
      }
    });
  },
  onVerifyAmount(e) { this.setData({ verifyAmount: e.detail.value }); },

  checkProof(path, target) {
    wx.getImageInfo({
      src: path,
      success: (info) => {
        const W = info.width, H = info.height;
        // 先用 2d canvas 做像素级检测（颜色数/标准差/浅色占比），失败则降级为尺寸检测
        const query = wx.createSelectorQuery();
        query.select('#proofCanvas').fields({ node: true, size: true }).exec((res) => {
          let head = { checking: false, valid: true, W: W, H: H, reason: '' };
          if (W < 120 || H < 120) {
            head.valid = false; head.reason = '图片尺寸过小（' + W + '×' + H + '），无法作为有效凭证';
            this.setCheckResult(target, head);
            return;
          }
          if (!res || !res[0] || !res[0].node) {
            head.detail = W + '×' + H + ' · 已检测尺寸';
            this.setCheckResult(target, head);
            return;
          }
          try {
            const canvas = res[0].node;
            const ctx = canvas.getContext('2d');
            const side = 48;
            canvas.width = side; canvas.height = side;
            const img = canvas.createImage();
            img.onload = () => {
              try {
                ctx.drawImage(img, 0, 0, side, side);
                const data = ctx.getImageData(0, 0, side, side).data;
                const colors = {};
                let sum = 0, sum2 = 0, light = 0;
                const n = side * side;
                for (let i = 0; i < data.length; i += 4) {
                  const r = data[i], g = data[i + 1], b = data[i + 2];
                  colors[(r >> 5) + ',' + (g >> 5) + ',' + (b >> 5)] = 1;
                  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
                  sum += lum; sum2 += lum * lum;
                  if (lum > 200) light++;
                }
                const colorCount = Object.keys(colors).length;
                const mean = sum / n, std = Math.sqrt(Math.max(0, sum2 / n - mean * mean));
                const lightRatio = light / n;
                let valid = true, reason = '';
                if (colorCount < 3) { valid = false; reason = '画面几乎为纯色或空白，未检测到有效内容'; }
                else if (std < 10) { valid = false; reason = '画面内容过于单一，疑似空白截图'; }
                else if (lightRatio < 0.28) { valid = false; reason = '画面不是订单凭证样式（缺少浅色背景），未提取到金额'; }
                const res2 = {
                  checking: false, valid: valid, W: W, H: H, reason: reason,
                  detail: W + '×' + H + ' · ' + colorCount + '色 · 对比' + Math.round(std) + ' · 浅底' + Math.round(lightRatio * 100) + '%'
                };
                this.setCheckResult(target, res2);
              } catch (e) {
                head.detail = W + '×' + H + ' · 已检测尺寸';
                this.setCheckResult(target, head);
              }
            };
            img.onerror = () => {
              head.detail = W + '×' + H + ' · 已检测尺寸';
              this.setCheckResult(target, head);
            };
            img.src = path;
          } catch (e) {
            head.detail = W + '×' + H + ' · 已检测尺寸';
            this.setCheckResult(target, head);
          }
        });
      },
      fail: () => {
        const res = { checking: false, valid: false, reason: '图片读取失败，请重新上传' };
        this.setCheckResult(target, res);
      }
    });
  },
  setCheckResult(target, res) {
    this.setData(target === 'share' ? { shareProofCheck: res } : { verifyCheck: res });
  },

  submitVerify() {
    const id = this.data.verifyTargetId;
    if (!id || !this.data.verifyProof) { wx.showToast({ title: '请先上传订单凭证', icon: 'none' }); return; }
    const c = this.data.verifyCheck;
    if (!c || c.checking) { wx.showToast({ title: '正在检测图片，请稍候', icon: 'none' }); return; }
    if (!c.valid) { wx.showToast({ title: '凭证图片无效：' + c.reason, icon: 'none' }); return; }
    const amtRaw = (this.data.verifyAmount || '').trim();
    if (!amtRaw) { wx.showToast({ title: '请填写凭证上的实付金额', icon: 'none' }); return; }
    if (/\.\d{3,}$/.test(amtRaw)) { wx.showToast({ title: '金额最多保留两位小数', icon: 'none' }); return; }
    const amt = parseFloat(amtRaw), sh = cloud.findShare(id), real = sh ? Number(sh.price) : 0;
    this.setData({ verifyBusy: true, verifyResult: 'scanning' });
    const self = this;
    setTimeout(function () {
      if (Math.abs(amt - real) > 0.01) {
        self.setData({ verifyBusy: false, verifyResult: 'fail', verifyAmt: amt.toFixed(2), verifyReal: real.toLocaleString('zh-CN') });
        return;
      }
      cloud.verifyShare(id, self.data.verifyProof);
      self.setData({ verifyBusy: false, verifyResult: 'ok', unread: cloud.inboxUnread() });
      self.refresh();
      if (self.data.showDetail && self.data.detail && self.data.detail.id === id) {
        const fresh = cloud.findShare(id); if (fresh) self.setData({ detail: cloud.decorate(fresh) });
      }
      wx.showToast({ title: '认证成功 · 已加订单已验标识', icon: 'success' });
    }, 900);
  },
  reVerify() { this.setData({ verifyProof: '', verifyCheck: null, verifyAmount: '', verifyResult: '', verifyBusy: false }); },

  openInbox() { this.setData({ showInbox: true, inbox: cloud.inboxList() }); },
  closeInbox() { this.setData({ showInbox: false }); },
  tapMessage(e) {
    const key = e.currentTarget.dataset.key;
    const m = this.data.inbox.find(function (x) { return x.key === key; });
    if (!m) return;
    cloud.markRead(key);
    this.setData({ showInbox: false, unread: cloud.inboxUnread() });
    const sh = cloud.findShare(m.shareId);
    if (!sh) return;
    this.setData({ showDetail: true, detail: cloud.decorate(sh), detailReviews: cloud.decorateReviews(m.shareId), rate: 5, revText: '', replyTo: -1, replyText: '' });
  }
});
