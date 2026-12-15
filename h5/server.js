'use strict';
// 设备持有成本看板 · 轻量后端
// 1) 托管静态页面  2) /api/friends 云端好友读写（数据存 .data/friends.json）
// 说明：agentos 端口代理把所有访问都转发到本进程，因此好友数据跨设备共享同一份。

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 3000;
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, '.data');
const DATA_FILE = path.join(DATA_DIR, 'friends.json');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.webp': 'image/webp', '.txt': 'text/plain; charset=utf-8'
};

function ensureData() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(DATA_FILE)) fs.writeFileSync(DATA_FILE, '{}', 'utf8');
  } catch (e) { /* noop */ }
}
function readDB() {
  ensureData();
  try {
    const o = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    return (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
  } catch (e) { return {}; }
}
function writeDB(db) {
  ensureData();
  try { fs.writeFileSync(DATA_FILE, JSON.stringify(db), 'utf8'); return true; }
  catch (e) { return false; }
}
function cleanKey(k) {
  return String(k == null ? '' : k).trim().slice(0, 80).replace(/[\x00-\x1f\x7f]/g, '');
}
function sendJSON(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}
function readBody(req, cb) {
  let data = '';
  req.on('data', c => { data += c; if (data.length > 1e6) req.destroy(); });
  req.on('end', () => {
    try { cb(JSON.parse(data || '{}')); } catch (e) { cb({}); }
  });
}

const server = http.createServer((req, res) => {
  let url;
  try { url = new URL(req.url, 'http://localhost'); }
  catch (e) { res.writeHead(400); return res.end('bad request'); }
  const pathname = url.pathname;

  if (req.method === 'OPTIONS') return sendJSON(res, 200, { ok: true });

  // 健康检查
  if (pathname === '/api/health') return sendJSON(res, 200, { ok: true, t: Date.now() });

  // 读取某用户的好友列表
  if (pathname === '/api/friends' && req.method === 'GET') {
    const key = cleanKey(url.searchParams.get('key'));
    const db = readDB();
    return sendJSON(res, 200, {
      ok: true, key: key,
      friends: Array.isArray(db[key]) ? db[key] : []
    });
  }

  // 写入某用户的好友列表（全量覆盖，服务端去重）
  if (pathname === '/api/friends' && req.method === 'POST') {
    return readBody(req, body => {
      const key = cleanKey(body.key);
      if (!key) return sendJSON(res, 200, { ok: false, error: 'missing key' });
      const db = readDB();
      let friends = [];
      if (Array.isArray(body.friends)) {
        const seen = {};
        friends = body.friends.filter(x => {
          const s = cleanKey(x);
          if (!s || seen[s]) return false;
          seen[s] = 1; return true;
        }).slice(0, 200);
      }
      db[key] = friends;
      const ok = writeDB(db);
      return sendJSON(res, 200, { ok: ok, key: key, friends: friends });
    });
  }

  // 改昵称时迁移好友关系：from -> to（合并到 to，删除 from）
  if (pathname === '/api/friends/migrate' && req.method === 'POST') {
    return readBody(req, body => {
      const from = cleanKey(body.from), to = cleanKey(body.to);
      if (!from || !to) return sendJSON(res, 200, { ok: false });
      const db = readDB();
      const arr = Array.isArray(db[from]) ? db[from] : [];
      const merged = Array.isArray(db[to]) ? db[to].slice() : [];
      arr.forEach(function (x) { if (merged.indexOf(x) < 0) merged.push(x); });
      db[to] = merged;
      delete db[from];
      const ok = writeDB(db);
      return sendJSON(res, 200, { ok: ok, friends: merged });
    });
  }

  // 静态文件托管
  let rel = decodeURIComponent(pathname);
  if (rel === '/') rel = '/index.html';
  if (rel.indexOf('/.data') === 0 || rel.indexOf('..') >= 0) rel = '/index.html';
  const file = path.join(ROOT, rel);
  fs.readFile(file, (err, buf) => {
    if (err) {
      fs.readFile(path.join(ROOT, 'index.html'), (e2, b2) => {
        if (e2) { res.writeHead(404); return res.end('not found'); }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(b2);
      });
      return;
    }
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('holdcost board server listening on ' + PORT);
});
