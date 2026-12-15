// app.js —— 持有成本看板 小程序全局逻辑
const store = require('./utils/store.js');
const cloud = require('./utils/cloud.js');

App({
  globalData: {
    // 主题、背景等全局状态统一由 store 持久化，页面 onShow 时读取
  },
  onLaunch() {
    // 初始化默认数据（首次启动）
    store.initIfNeeded();
    // 初始化共享社区演示互动数据，并迁移历史评论时间戳
    cloud.initCloud();
  },
  onShow() {
    // 跨天时刷新"持有天数"基准日
    store.refreshToday();
  }
});
