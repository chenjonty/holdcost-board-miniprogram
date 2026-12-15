// 云函数 userdata —— 按真实 openid 存取用户数据，实现换手机/换设备数据同步
// 数据库集合：holdcost_userdata，一条记录对应一个 openid
// action：
//   login —— 返回调用者真实 openid（wx.login 建立的微信上下文）
//   pull  —— 读取该 openid 的云端数据（data 字段）
//   push  —— 把 data 合并写入该 openid 的云端记录（保留其它字段）
//   clear —— 删除该 openid 的云端记录（预留）
const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;
const COLL = 'holdcost_userdata';

exports.main = async (event, context) => {
  const wxCtx = cloud.getWXContext();
  const openid = wxCtx.OPENID;
  if (!openid) return { ok: false, err: '无法获取 openid（请WX.login后在微信内调用）' };

  const action = event.action || 'login';

  // 确保集合存在（首次部署时自动建，幂等）
  async function ensureCollection() {
    try { await db.createCollection(COLL); } catch (e) { /* 已存在则忽略 */ }
  }

  try {
    if (action === 'login') {
      return { ok: true, openid: openid };
    }

    if (action === 'pull') {
      let doc = null;
      try {
        const r = await db.collection(COLL).doc(openid).get();
        doc = r.data;
      } catch (e) { /* 无记录，视为首次 */ }
      return { ok: true, openid: openid, data: doc ? (doc.data || null) : null, updatedAt: doc ? doc.updatedAt : null };
    }

    if (action === 'push') {
      const data = event.data || {};
      await ensureCollection();
      const now = Date.now();
      try {
        await db.collection(COLL).doc(openid).update({
          data: { data: data, updatedAt: now }
        });
      } catch (e) {
        // 记录不存在则用 set 创建（set 会整体覆盖，此处是新记录）
        await db.collection(COLL).doc(openid).set({
          data: { _id: openid, data: data, updatedAt: now }
        });
      }
      return { ok: true, openid: openid, updatedAt: now };
    }

    if (action === 'clear') {
      try { await db.collection(COLL).doc(openid).remove(); } catch (e) {}
      return { ok: true, openid: openid };
    }

    return { ok: false, err: '未知 action: ' + action };
  } catch (e) {
    return { ok: false, err: String(e && e.message || e) };
  }
};
