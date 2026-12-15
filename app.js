// app.js —— 持有成本看板 小程序全局逻辑
const store = require('./utils/store.js');
const cloud = require('./utils/cloud.js');

App({
  globalData: {
    // 主题、背景等全局状态统一由 store 持久化，页面 onShow 时读取
    pendingInviter: ''   // 转发卡片带来的邀请人 openid，登录后绑定好友
  },
  // 处理从微信转发卡片进入时的 inviter 参数（建立真实好友关系）
  handleInvite(options) {
    try {
      const q = (options && options.query) || {};
      const inviter = q.inviter || '';
      const self = store.cloudOpenid && store.cloudOpenid();
      if (inviter && inviter !== self) {
        this.globalData.pendingInviter = inviter;
        if (self) this.flushInvite();
      }
    } catch (e) {}
  },
  // 登录后兑现待处理的好友邀请
  flushInvite() {
    const inviter = this.globalData.pendingInviter;
    if (!inviter || !store.cloudOpenid()) return;
    const self = this;
    cloud.bindFriend(inviter, function (ok) {
      if (ok) self.globalData.pendingInviter = '';
    });
  },
  onLaunch(options) {
    this.handleInvite(options);
    // 初始化云开发（OCR 云函数依赖）。使用 DYNAMIC_CURRENT_ENV 自动适配当前环境，
    // 无需手动填写环境 ID；未开通云开发时静默降级，不影响本地演示。
    try {
      if (wx.cloud) {
        wx.cloud.init({ traceUser: true, env: wx.cloud.DYNAMIC_CURRENT_ENV });
        this.globalData.cloudReady = true;
      }
    } catch (e) {
      this.globalData.cloudReady = false;
    }
    // 初始化默认数据（首次启动）
    store.initIfNeeded();
    // 初始化共享社区演示互动数据，并迁移历史评论时间戳
    cloud.initCloud();
    // 已登录（本地缓存了 openid）→ 启动时自动从云端拉取该账号数据覆盖本地
    // 这是换手机/重装后自动恢复数据的关键；失败则保留本地数据，静默降级
    if (store.cloudOpenid && store.cloudOpenid()) {
      store.cloudPull(function (ok) {
        if (ok) {
          cloud.reloadFromLocal();
          store.refreshToday();
          // 通知各页面刷新（若已打开）
          try {
            const pages = getCurrentPages();
            pages.forEach(function (p) { if (p && typeof p.refresh === 'function') p.refresh(); });
          } catch (e) {}
        }
      });
    }
  },
  onShow(options) {
    // 跨天时刷新"持有天数"基准日
    store.refreshToday();
    this.handleInvite(options);
  }
});
