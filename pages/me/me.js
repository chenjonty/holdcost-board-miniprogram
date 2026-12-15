// pages/me/me.js —— 我的（授权登录 + 昵称/头像 + 主题/背景设置）
const store = require('../../utils/store.js');
const cloud = require('../../utils/cloud.js');

// 共享广场风格的预设头像：emoji + 柔和彩色圆底（对齐 H5 的 AV_LIST）
const AV_LIST = [
  { e: '🙂', bg: '#E6DEFF' }, { e: '🧑‍💻', bg: '#D6ECFF' }, { e: '👩‍🎓', bg: '#FFE0EC' }, { e: '👧', bg: '#E6DEFF' },
  { e: '🧑‍💼', bg: '#D3F5EA' }, { e: '👨', bg: '#FFF0C9' }, { e: '🐱', bg: '#D6F3F6' }, { e: '💪', bg: '#FFE2D2' },
  { e: '🧔', bg: '#F3E5F5' }, { e: '😎', bg: '#FFE8F0' }, { e: '🤖', bg: '#E8EEFF' }, { e: '🦊', bg: '#FFE2D2' },
  { e: '🐼', bg: '#D3F5EA' }, { e: '🌸', bg: '#FFE0EC' }, { e: '⭐', bg: '#FFF0C9' }, { e: '🎧', bg: '#EDE5FF' }
];

const WX_NICK_POOL = ['微信用户', '顺其自然', '追风的人', '一杯拿铁', '小满', '阿杰', '沐沐', '清风', '小鱼儿', '奥特曼打怪兽', '芝士就是力量', '每天都要开心', '淡淡的风', '星河滚烫', '月亮邮递员'];

Page({
  data: {
    themeCls: '',
    theme: 'default',
    themeName: '默认粉紫',
    themes: store.THEMES.map(t => ({ id: t.id, name: t.name, sub: t.sub, bg: t.bg ? t.bg : '' })),
    session: null,
    heroBg: '',
    showSettings: false,
    unread: 0,

    // 改名弹窗
    showNick: false,
    nickInput: '',
    // 头像选择弹窗
    showAvatarPick: false,
    avList: AV_LIST,

    // 整屏背景控制
    globalBg: '',
    bgFit: 'cover',
    bgFits: [
      { key: 'cover', label: '铺满全屏（保持比例）' },
      { key: 'stretch', label: '拉伸铺满整屏' },
      { key: 'contain', label: '完整显示（留边）' },
      { key: 'center', label: '居中原图' }
    ],
    bgFitIndex: 0,
    bgAlpha: 70,
    bgX: 50, bgY: 50, bgZoom: 100,
    // 顶部横幅展示方式
    heroFit: 'cover',
    heroFits: [
      { key: 'cover', label: '铺满（保持比例）' },
      { key: 'stretch', label: '拉伸铺满' },
      { key: 'center', label: '居中原图' }
    ],
    heroFitIndex: 0,
    // 排行范围
    rankScope: 'all',
    rankScopeText: '所有人',
    // 好友管理弹窗
    showFriends: false,
    friendList: [],
    friendLoading: false,
    friendCount: 0
  },

  onLoad() {
    const swatches = {
      default: 'linear-gradient(135deg,#FF5C8A,#7C5CFF,#00C9A7)',
      fresh: 'linear-gradient(135deg,#9CBFA3,#82A98C,#B0C9B5)',
      ocean: 'linear-gradient(135deg,#8CA8C7,#7590B5,#A6BBD0)',
      sunset: 'linear-gradient(135deg,#D0A3A4,#B892A6,#D9B5A6)',
      night: 'linear-gradient(135deg,#2A2150,#1E1840,#12182E)',
      sky: 'linear-gradient(135deg,#5AB0EA,#3B8FD4,#7FD3F0)',
      sunny: 'linear-gradient(135deg,#FFB165,#F08B4A,#FFCE86)',
      lime: 'linear-gradient(135deg,#8AD4A6,#63BE93,#BCE0A0)'
    };
    this.setData({ themes: store.THEMES.map(t => ({ id: t.id, name: t.name, sub: t.sub, bg: swatches[t.id] })) });
  },

  onShow() { this.refresh(); },

  refresh() {
    const theme = store.currentTheme();
    const t = store.THEMES.find(x => x.id === theme) || store.THEMES[0];
    const bgFit = store.getBgFit();
    const fitIdx = Math.max(0, this.data.bgFits.findIndex(x => x.key === bgFit));
    const heroFit = store.getHeroBgFit();
    const heroIdx = Math.max(0, this.data.heroFits.findIndex(x => x.key === heroFit));
    const pos = store.getBgPos();
    const scope = cloud.rankScope();
    this.setData({
      themeCls: store.themeClass(),
      theme,
      themeName: t.name,
      session: store.getSession(),
      heroBg: store.getHeroBg(),
      unread: cloud.inboxUnread(),
      globalBg: store.getBg(),
      bgFit: bgFit, bgFitIndex: fitIdx,
      bgAlpha: store.getBgAlpha(),
      bgX: Math.round((pos.x || 0) * 100), bgY: Math.round((pos.y || 0) * 100), bgZoom: Math.round((pos.zoom || 1) * 100),
      heroFit: heroFit, heroFitIndex: heroIdx,
      rankScope: scope,
      rankScopeText: scope === 'friends' ? '仅好友' : '所有人'
    });
    // 加载好友数量（登录后）
    const self = this;
    if (require('../../utils/sync.js').isLoggedIn()) {
      cloud.myFriends(function (list) { self.setData({ friendCount: (list || []).length }); });
    } else {
      this.setData({ friendCount: 0 });
    }
  },

  // 生成一个避开社区占用昵称的模拟微信昵称
  wxNick() {
    const taken = cloud.takenNames();
    const avail = WX_NICK_POOL.filter(function (n) { return !taken[n]; });
    const pool = avail.length ? avail : ['微信用户_' + Math.floor(100 + Math.random() * 900)];
    return pool[Math.floor(Math.random() * pool.length)];
  },

  // 微信头像选择（chooseAvatar 返回临时路径）
  onChooseAvatar(e) {
    const avatarUrl = e.detail.avatarUrl;
    const s = store.getSession() || { user: 'wx_' + Date.now(), nick: '微信用户' };
    s.avatar = avatarUrl; s.avEmoji = ''; s.avBg = '';
    store.setSession(s);
    cloud.syncMyAvatar();
    this.closeAvatarPick();
    this.refresh();
    wx.showToast({ title: '头像已更新', icon: 'success' });
  },

  // 授权登录：拿真实 openid → 云端拉取该账号数据 → 校验昵称 → 登录
  login() {
    const self = this;
    wx.showLoading({ title: '正在登录…', mask: true });
    // 1. 云登录拿真实 openid（未开通云开发时返回空，降级为本地）
    store.cloudLogin(function (openid) {
      wx.hideLoading();
      const doLogin = function () {
        wx.showModal({
          title: '获取昵称',
          editable: true,
          placeholderText: self.wxNick(),
          success: function (r) {
            if (!r.confirm) return;
            const nick = (r.content || '').trim() || self.wxNick();
            if (cloud.nickTaken(nick)) {
              wx.showToast({ title: '昵称「' + nick + '」已被社区成员使用', icon: 'none' });
              return;
            }
            // user 用真实 openid（同一微信跨设备不变），降级时用时间戳
            const uid = openid || ('wx_' + Date.now());
            store.setSession({ user: uid, openid: openid || '', nick: nick, avatar: '', avEmoji: '', avBg: '' });
            // 主动推送一次，确保新会话立即上云
            try { require('../../utils/sync.js').pushAll(); } catch (e) {}
            // 若从好友转发卡片进入，登录后兑现好友绑定
            try {
              const app = getApp();
              if (app && app.globalData.pendingInviter) {
                cloud.bindFriend(app.globalData.pendingInviter, function (ok) {
                  if (ok) { app.globalData.pendingInviter = ''; wx.showToast({ title: '已与好友建立连接 👥', icon: 'none' }); }
                });
              }
            } catch (e) {}
            self.refresh();
            wx.showToast({
              title: openid ? '登录成功 · 数据已云端同步' : '登录成功（本地模式）',
              icon: 'success'
            });
          }
        });
      };
      // 2. 拿到 openid 先从云端拉取该账号数据覆盖本地（换手机取回数据的关键）
      if (openid) {
        wx.showLoading({ title: '正在同步云端数据…', mask: true });
        store.cloudPull(function (ok) {
          wx.hideLoading();
          cloud.reloadFromLocal();
          self.refresh();
          doLogin();
          if (ok) wx.showToast({ title: '已从云端恢复你的数据', icon: 'success', duration: 1500 });
        });
      } else {
        doLogin();
      }
    });
  },

  logout() {
    wx.showModal({
      title: '退出登录',
      content: '确定退出登录吗？本地与云端数据会保留，下次登录自动恢复',
      confirmColor: '#F06B9D',
      success: (r) => {
        if (!r.confirm) return;
        store.setSession(null);
        store.cloudLogout();
        cloud.reloadFromLocal();
        this.refresh();
        wx.showToast({ title: '已退出登录', icon: 'success' });
      }
    });
  },

  // 修改昵称
  openNick() {
    const s = store.getSession();
    if (!s) { this.login(); return; }
    this.setData({ showNick: true, nickInput: s.nick || s.user || '' });
  },
  closeNick() { this.setData({ showNick: false }); },
  onNickInput(e) { this.setData({ nickInput: e.detail.value }); },
  saveNick() {
    const s = store.getSession(); if (!s) return;
    const newName = (this.data.nickInput || '').trim();
    if (!newName) { wx.showToast({ title: '昵称不能为空', icon: 'none' }); return; }
    if (/\s{2,}/.test(newName)) { wx.showToast({ title: '昵称不能有连续空格', icon: 'none' }); return; }
    const oldName = s.nick || s.user || '我';
    if (newName !== oldName && cloud.nickTaken(newName)) {
      wx.showToast({ title: '昵称「' + newName + '」已被社区成员使用', icon: 'none' }); return;
    }
    s.nick = newName; store.setSession(s);
    cloud.renameInData(oldName, newName);
    this.setData({ showNick: false });
    this.refresh();
    wx.showToast({ title: '昵称已修改为「' + newName + '」', icon: 'success' });
  },

  // 头像选择器
  openAvatarPick() {
    if (!store.getSession()) { wx.showToast({ title: '请先登录', icon: 'none' }); return; }
    this.setData({ showAvatarPick: true });
  },
  closeAvatarPick() { this.setData({ showAvatarPick: false }); },
  pickAvatar(e) {
    const p = AV_LIST[Number(e.currentTarget.dataset.i)]; if (!p) return;
    const s = store.getSession(); if (!s) return;
    s.avatar = ''; s.avEmoji = p.e; s.avBg = p.bg;
    store.setSession(s);
    cloud.syncMyAvatar();
    this.closeAvatarPick();
    this.refresh();
    wx.showToast({ title: '头像已更新', icon: 'success' });
  },
  uploadAvatar() {
    // 通过 chooseAvatar（仅 button open-type 可用），引导点击微信头像按钮
    wx.showToast({ title: '请用上方「微信头像」按钮上传', icon: 'none' });
  },

  // 查看共享消息
  goInbox() {
    wx.switchTab({ url: '/pages/cloud/cloud' });
  },

  // 设置面板
  openSettings() { this.setData({ showSettings: true }); },
  closeSettings() { this.setData({ showSettings: false }); },
  noop() {},

  setTheme(e) {
    const id = e.currentTarget.dataset.id;
    store.setTheme(id);
    this.refresh();
  },

  pickHeroBg() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: (res) => {
        const temp = res.tempFiles[0].tempFilePath;
        wx.saveFile({
          tempFilePath: temp,
          success: (saved) => { store.setHeroBg(saved.savedFilePath); this.refresh(); wx.showToast({ title: '顶部背景已更新', icon: 'success' }); },
          fail: () => { store.setHeroBg(temp); this.refresh(); wx.showToast({ title: '顶部背景已更新', icon: 'success' }); }
        });
      }
    });
  },

  removeHeroBg() {
    wx.showModal({
      title: '移除背景',
      content: '移除顶部「我的设备」图片背景，恢复跟随主题？',
      success: (r) => {
        if (!r.confirm) return;
        store.setHeroBg('');
        this.refresh();
        wx.showToast({ title: '已移除顶部横幅背景', icon: 'success' });
      }
    });
  },

  // 顶部横幅展示方式
  onHeroFit(e) {
    const idx = Number(e.detail.value);
    const fit = this.data.heroFits[idx].key;
    store.setHeroBgFit(fit);
    this.refresh();
    wx.showToast({ title: '顶部横幅展示方式已更新', icon: 'none' });
  },

  // ===== 整屏自定义背景 =====
  pickGlobalBg() {
    wx.chooseMedia({
      count: 1, mediaType: ['image'], sourceType: ['album', 'camera'],
      success: (res) => {
        const temp = res.tempFiles[0].tempFilePath;
        wx.saveFile({
          tempFilePath: temp,
          success: (saved) => { store.setBg(saved.savedFilePath); this.refresh(); wx.showToast({ title: '整屏背景已更新', icon: 'success' }); },
          fail: () => { store.setBg(temp); this.refresh(); wx.showToast({ title: '整屏背景已更新', icon: 'success' }); }
        });
      }
    });
  },
  removeGlobalBg() {
    wx.showModal({
      title: '移除整屏背景',
      content: '移除整屏背景图片，恢复默认界面？',
      success: (r) => {
        if (!r.confirm) return;
        store.setBg('');
        this.refresh();
        wx.showToast({ title: '已移除整屏背景', icon: 'success' });
      }
    });
  },
  onBgFit(e) {
    const idx = Number(e.detail.value);
    store.setBgFit(this.data.bgFits[idx].key);
    this.refresh();
    wx.showToast({ title: '展示范围已更新', icon: 'none' });
  },
  onBgAlpha(e) {
    const v = Number(e.detail.value);
    store.setBgAlpha(v);
    this.setData({ bgAlpha: v });
  },
  onBgX(e) { this.setBgPosField('x', Number(e.detail.value)); },
  onBgY(e) { this.setBgPosField('y', Number(e.detail.value)); },
  onBgZoom(e) { this.setBgPosField('zoom', Number(e.detail.value) / 100); this.setData({ bgZoom: Number(e.detail.value) }); },
  setBgPosField(field, value) {
    const pos = store.getBgPos();
    pos[field] = field === 'zoom' ? value : value / 100;
    store.setBgPos(pos);
  },
  resetBgPos() {
    store.setBgPos({ x: 0.5, y: 0.5, zoom: 1 });
    this.refresh();
    wx.showToast({ title: '展示位置已重置', icon: 'none' });
  },

  // 共享排行范围设置（对齐 H5 openRankScope）
  openRankScope() {
    wx.showActionSheet({
      itemList: ['🌐 所有人', '👥 仅好友'],
      success: (r) => {
        const scope = r.tapIndex === 1 ? 'friends' : 'all';
        cloud.setScope(scope);
        this.refresh();
        wx.showToast({ title: scope === 'friends' ? '已切换为「仅好友」排行' : '已切换为「所有人」排行', icon: 'none' });
      }
    });
  },

  // 转发卡片带我的 openid：好友点开即自动结为好友
  onShareAppMessage() {
    let openid = '';
    try { openid = require('../../utils/sync.js').getOpenid(); } catch (e) {}
    const path = '/pages/cloud/cloud' + (openid ? '?inviter=' + encodeURIComponent(openid) : '');
    return { title: '🌊 云海共享 · 看看大家的设备到底值不值', path: path };
  },

  // 好友管理：打开弹窗并加载好友列表
  openFriends() {
    if (!require('../../utils/sync.js').isLoggedIn()) {
      wx.showModal({ title: '登录后管理好友', content: '请先登录微信，才能查看与删除好友。', confirmText: '知道了', showCancel: false });
      return;
    }
    this.setData({ showFriends: true, friendList: [], friendLoading: true });
    this.loadFriends();
  },
  loadFriends() {
    const self = this;
    cloud.myFriends(function (list) {
      self.setData({ friendList: list || [], friendLoading: false, friendCount: (list || []).length });
    });
  },
  closeFriends() { this.setData({ showFriends: false }); },
  // 删除好友：二次确认后解除关系，刷新列表
  deleteFriend(e) {
    const openid = e.currentTarget.dataset.openid;
    const name = e.currentTarget.dataset.name || '这位好友';
    if (!openid) return;
    const self = this;
    wx.showModal({
      title: '删除好友', content: '确定与「' + name + '」解除好友关系吗？解除后「仅好友」范围将不再显示对方的分享。',
      confirmColor: '#F06B9D',
      success: function (r) {
        if (!r.confirm) return;
        wx.showLoading({ title: '处理中…', mask: true });
        cloud.removeFriend(openid, function (ok) {
          wx.hideLoading();
          if (!ok) { wx.showToast({ title: '删除失败，请重试', icon: 'none' }); return; }
          self.loadFriends();
          wx.showToast({ title: '已删除好友', icon: 'success' });
        });
      }
    });
  }
});
