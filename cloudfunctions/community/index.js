// 云函数 community —— 真实微信好友关系 + 跨用户社区分享流
// 微信普通小程序无法直接读取好友列表，唯一合规路径是「转发卡片建立好友」：
//   A 把内容转发给微信好友 B → B 点开卡片进入时 path 携带 inviter=A 的 openid
//   → B 调用本云函数 bind(friendOpenid=A) → 双方互为好友，写入 holdcost_friends
// 集合：
//   holdcost_friends : { _id: 'openidA_openidB'(排序后), a:<oid>, b:<oid>, createdAt }
//                     好友关系以「无向边」存储，查询某人的好友 = a==me 或 b==me
//   holdcost_posts   : { _id: postId, owner:<openid>, nick, avatar, av, avbg, device...
//                        vtype, createdAt, likes:[openid...] }  用户公开发布到社区的设备分享
//   holdcost_userdata: 复用 userdata 云函数集合，读取好友会话昵称/头像（holdcost_session_v1）
// action：
//   bind    —— { friendOpenid } 建立我与对方的好友关系（幂等，禁止自加）
//   unbind  —— { friendOpenid } 解除好友关系（删除无向边，双方同时解除）
//   friends —— 返回我的好友列表 [{openid,nick,avatar,av,avbg}] + friendIds:[openid]
//   publish —— { post } 发布/更新一条分享（仅能改自己的）
//   remove  —— { id } 撤销一条自己的分享
//   feed    —— { scope:'all'|'friends', mine:{...} } 返回社区分享流
//               all     = 所有公开分享
//               friends = 仅我 + 我的好友发布的分享
//   like    —— { id, on:true|false } 点赞/取消（按 openid 记录，去重）
const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;
const COLL_FRIENDS = 'holdcost_friends';
const COLL_POSTS = 'holdcost_posts';
const COLL_USER = 'holdcost_userdata';

exports.main = async (event, context) => {
  const wxCtx = cloud.getWXContext();
  const openid = wxCtx.OPENID;
  if (!openid) return { ok: false, err: '无法获取 openid（请在微信内调用）' };
  const action = event.action || 'feed';

  async function ensure(name) { try { await db.createCollection(name); } catch (e) {} }
  await ensure(COLL_FRIENDS);
  await ensure(COLL_POSTS);

  // 好友关系边 id：两个 openid 排序后拼接，保证无向唯一
  function edgeId(a, b) { return a < b ? (a + '_' + b) : (b + '_' + a); }

  async function friendIds() {
    const r = await db.collection(COLL_FRIENDS).where(_.or([{ a: openid }, { b: openid }])).limit(100).get();
    return (r.data || []).map(function (d) { return d.a === openid ? d.b : d.a; });
  }

  // 好友资料列表：昵称/头像取自好友自己在 holdcost_userdata 的 session，取不到则用其最近一条分享兜底
  async function friendProfiles() {
    const ids = await friendIds();
    if (!ids.length) return [];
    const sessions = {}, fromPost = {};
    try {
      const r = await db.collection(COLL_USER).where({ _id: _.in(ids) }).limit(100).get();
      (r.data || []).forEach(function (d) {
        let s = {};
        try { s = JSON.parse((d.data && d.data.holdcost_session_v1) || '{}') || {}; } catch (e) {}
        sessions[d._id] = s;
      });
    } catch (e) {}
    try {
      const r2 = await db.collection(COLL_POSTS).where({ owner: _.in(ids) }).orderBy('createdAt', 'desc').limit(100).get();
      (r2.data || []).forEach(function (p) { if (!fromPost[p.owner]) fromPost[p.owner] = p; });
    } catch (e) {}
    return ids.map(function (oid) {
      const s = sessions[oid] || {}, p = fromPost[oid] || {};
      return {
        openid: oid,
        nick: s.nick || s.name || p.nick || '微信好友',
        avatar: s.avatar || p.avatar || '',
        av: s.avEmoji || p.av || '🙂',
        avbg: s.avBg || p.avbg || '#E6DEFF'
      };
    });
  }

  try {
    /* -------- 建立好友（转发卡片进来时调用） -------- */
    if (action === 'bind') {
      const friend = event.friendOpenid;
      if (!friend) return { ok: false, err: '缺少好友标识' };
      if (friend === openid) return { ok: true, self: true, friends: await friendIds() };
      const eid = edgeId(openid, friend);
      try {
        await db.collection(COLL_FRIENDS).doc(eid).set({
          data: { _id: eid, a: openid, b: friend, createdAt: Date.now() }
        });
      } catch (e) {
        await db.collection(COLL_FRIENDS).add({
          data: { _id: eid, a: openid, b: friend, createdAt: Date.now() }
        });
      }
      return { ok: true, friends: await friendIds() };
    }

    /* -------- 解除好友（双方同时删除无向边） -------- */
    if (action === 'unbind') {
      const friend = event.friendOpenid;
      if (!friend) return { ok: false, err: '缺少好友标识' };
      const eid = edgeId(openid, friend);
      try { await db.collection(COLL_FRIENDS).doc(eid).remove(); } catch (e) {}
      return { ok: true, friends: await friendIds() };
    }

    /* -------- 我的好友列表（含昵称头像） -------- */
    if (action === 'friends') {
      return { ok: true, friends: await friendProfiles(), friendIds: await friendIds() };
    }

    /* -------- 发布/更新分享 -------- */
    if (action === 'publish') {
      const p = event.post || {};
      if (!p.id) return { ok: false, err: '缺少分享 id' };
      const doc = {
        _id: p.id, owner: openid,
        nick: p.nick || '微信用户', avatar: p.avatar || '', av: p.av || '🙂', avbg: p.avbg || '#E6DEFF',
        device: p.device || '设备', icon: p.icon || 'phone', cat: p.cat || '数码',
        price: Number(p.price) || 0, days: p.days || 0, uses: p.uses || 0, type: p.type || 'day',
        cost: Number(p.cost) || 0, unit: p.unit || '/天', note: p.note || '',
        vtype: p.vtype || 'warn', verified: p.verified || '未认证',
        createdAt: p.createdAt || Date.now(), updatedAt: Date.now()
      };
      // 仅能改自己的
      let exists = false, owner = openid;
      try { const old = await db.collection(COLL_POSTS).doc(p.id).get(); exists = true; owner = old.data.owner; } catch (e) {}
      if (exists && owner !== openid) return { ok: false, err: '无权修改他人分享' };
      if (exists) {
        delete doc.owner; delete doc.createdAt;
        await db.collection(COLL_POSTS).doc(p.id).update({ data: doc });
      } else {
        await db.collection(COLL_POSTS).doc(p.id).set({ data: doc });
      }
      return { ok: true };
    }

    /* -------- 撤销分享 -------- */
    if (action === 'remove') {
      const id = event.id;
      if (!id) return { ok: false, err: '缺少 id' };
      try {
        const old = await db.collection(COLL_POSTS).doc(id).get();
        if (old.data.owner !== openid) return { ok: false, err: '无权删除他人分享' };
      } catch (e) { return { ok: true }; }
      await db.collection(COLL_POSTS).doc(id).remove();
      return { ok: true };
    }

    /* -------- 点赞 -------- */
    if (action === 'like') {
      const id = event.id, on = event.on !== false;
      if (!id) return { ok: false, err: '缺少 id' };
      let likes = [];
      try { const old = await db.collection(COLL_POSTS).doc(id).get(); likes = old.data.likes || []; } catch (e) {}
      const i = likes.indexOf(openid);
      if (on && i < 0) likes.push(openid);
      if (!on && i >= 0) likes.splice(i, 1);
      await db.collection(COLL_POSTS).doc(id).update({ data: { likes: likes } });
      return { ok: true, count: likes.length };
    }

    /* -------- 社区流 -------- */
    if (action === 'feed') {
      const scope = event.scope === 'friends' ? 'friends' : 'all';
      let where = {};
      if (scope === 'friends') {
        const fids = await friendIds();
        const owners = fids.concat([openid]);
        where = { owner: _.in(owners) };
      }
      const r = await db.collection(COLL_POSTS).where(where).orderBy('createdAt', 'desc').limit(100).get();
      let posts = (r.data || []).map(function (d) {
        const likes = d.likes || [];
        return Object.assign({}, d, {
          mine: d.owner === openid,
          likeCount: likes.length,
          likedByMe: likes.indexOf(openid) >= 0
        });
      });
      // 我把自己本机缓存的昵称/头像透传给云函数展示，确保改名后云端流也同步
      if (event.mine && event.mine.openid === openid) {
        posts = posts.map(function (p) {
          return p.owner === openid ? Object.assign({}, p, {
            nick: event.mine.nick || p.nick, avatar: event.mine.avatar || '', av: event.mine.av || p.av, avbg: event.mine.avbg || p.avbg
          }) : p;
        });
      }
      return { ok: true, scope: scope, posts: posts, friendCount: scope === 'friends' ? (await friendIds()).length : undefined };
    }

    return { ok: false, err: '未知 action: ' + action };
  } catch (e) {
    return { ok: false, err: String(e && e.message || e) };
  }
};
