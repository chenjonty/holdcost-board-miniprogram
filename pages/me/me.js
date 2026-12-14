// pages/me/me.js —— 我的（小程序风格授权登录 + 主题/背景设置）
const store = require('../../utils/store.js');

Page({
  data: {
    themeCls: '',
    theme: 'default',
    themeName: '默认粉紫',
    themes: store.THEMES.map(t => ({ id: t.id, name: t.name, sub: t.sub, bg: t.bg ? t.bg : '' })),
    session: null,
    heroBg: '',
    showSettings: false
  },

  onLoad() {
    // 补足主题色块（THEMES 里有 bg 字段的是 Web 渐变；这里用纯色近似）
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
    this.setData({
      themes: store.THEMES.map(t => ({ id: t.id, name: t.name, sub: t.sub, bg: swatches[t.id] }))
    });
  },

  onShow() { this.refresh(); },

  refresh() {
    const theme = store.currentTheme();
    const t = store.THEMES.find(x => x.id === theme) || store.THEMES[0];
    this.setData({
      themeCls: store.themeClass(),
      theme,
      themeName: t.name,
      session: store.getSession(),
      heroBg: store.getHeroBg()
    });
  },

  // 微信头像选择（chooseAvatar 返回临时路径）
  onChooseAvatar(e) {
    const avatarUrl = e.detail.avatarUrl;
    const s = store.getSession() || { nick: '微信用户' };
    s.avatar = avatarUrl;
    store.setSession(s);
    this.refresh();
    wx.showToast({ title: '头像已更新', icon: 'success' });
  },

  // 昵称输入：点击昵称区进入输入
  changeAvatar() {
    this.onChooseAvatar({ detail: { avatarUrl: '' } });
    // 引导用户点上方头像按钮
    wx.showToast({ title: '请点击上方头像按钮选择', icon: 'none' });
  },

  // 授权登录：弹出昵称输入，确认后建立会话
  login() {
    wx.showModal({
      title: '获取昵称',
      editable: true,
      placeholderText: '请输入你的昵称',
      success: (r) => {
        if (!r.confirm) return;
        const nick = (r.content || '').trim() || '微信用户';
        store.setSession({ nick, avatar: '' });
        this.refresh();
        wx.showToast({ title: '登录成功，欢迎 ' + nick, icon: 'success' });
      }
    });
  },

  logout() {
    wx.showModal({
      title: '退出登录',
      content: '确定退出登录吗？',
      confirmColor: '#F06B9D',
      success: (r) => {
        if (!r.confirm) return;
        store.setSession(null);
        this.refresh();
        wx.showToast({ title: '已退出登录', icon: 'success' });
      }
    });
  },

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
        // 持久保存到本地，避免临时路径失效
        wx.saveFile({
          tempFilePath: temp,
          success: (saved) => {
            store.setHeroBg(saved.savedFilePath);
            this.refresh();
            wx.showToast({ title: '顶部背景已更新', icon: 'success' });
          },
          fail: () => {
            store.setHeroBg(temp);
            this.refresh();
            wx.showToast({ title: '顶部背景已更新', icon: 'success' });
          }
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
  }
});
