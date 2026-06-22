// ============================================================
// 深渊意志 · Abyss Will — 服务端
// Node.js 原生实现 · 零依赖 · 用户系统 · 存档管理
// ============================================================
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = 19998;
const DATA_DIR = path.join(__dirname, 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const SAVES_FILE = path.join(DATA_DIR, 'saves.json');
const APP_FILE = path.join(__dirname, 'app.html');

// —— 数据持久化 ——
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(USERS_FILE)) fs.writeFileSync(USERS_FILE, '{}');
if (!fs.existsSync(SAVES_FILE)) fs.writeFileSync(SAVES_FILE, '{}');

function readJSON(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf-8')); }
  catch (e) { return {}; }
}
function writeJSON(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf-8');
}

// —— Token 管理 ——
const sessions = {}; // token -> username

function createSession(username) {
  const token = crypto.randomBytes(32).toString('hex');
  sessions[token] = { username, created: Date.now() };
  // 24小时过期
  setTimeout(() => delete sessions[token], 24 * 60 * 60 * 1000);
  return token;
}

// —— API 路由 ——
function handleAPI(req, res, body) {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const endpoint = url.pathname;

  // CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.writeHead(204); res.end(); return;
  }

  // === 注册 ===
  if (endpoint === '/api/register' && req.method === 'POST') {
    const { username, password } = JSON.parse(body || '{}');
    if (!username || !password || username.length < 2 || password.length < 4) {
      return respond(res, 400, { error: '用户名至少2字符，密码至少4字符' });
    }
    const users = readJSON(USERS_FILE);
    if (users[username]) {
      return respond(res, 409, { error: '用户名已存在' });
    }
    users[username] = {
      password: crypto.createHash('sha256').update(password).digest('hex'),
      created: Date.now(),
      lastLogin: Date.now(),
      wins: 0,
      totalGames: 0,
    };
    writeJSON(USERS_FILE, users);
    const token = createSession(username);
    return respond(res, 200, { ok: true, token, username, wins: 0, totalGames: 0 });
  }

  // === 登录 ===
  if (endpoint === '/api/login' && req.method === 'POST') {
    const { username, password } = JSON.parse(body || '{}');
    const users = readJSON(USERS_FILE);
    if (!users[username]) {
      return respond(res, 404, { error: '用户不存在' });
    }
    const hash = crypto.createHash('sha256').update(password).digest('hex');
    if (users[username].password !== hash) {
      return respond(res, 401, { error: '密码错误' });
    }
    users[username].lastLogin = Date.now();
    writeJSON(USERS_FILE, users);
    const token = createSession(username);
    return respond(res, 200, {
      ok: true, token, username,
      wins: users[username].wins || 0,
      totalGames: users[username].totalGames || 0,
    });
  }

  // === 鉴权 ===
  const authHeader = req.headers['authorization'] || '';
  const token = authHeader.replace('Bearer ', '');
  const session = sessions[token];
  if (!session) {
    return respond(res, 401, { error: '未登录或会话已过期' });
  }
  const username = session.username;

  // === 保存游戏 ===
  if (endpoint === '/api/save' && req.method === 'POST') {
    const saveData = JSON.parse(body || '{}');
    const saves = readJSON(SAVES_FILE);
    if (!saves[username]) saves[username] = [];
    saves[username].push({
      ...saveData,
      savedAt: Date.now(),
    });
    // 只保留最近20条
    if (saves[username].length > 20) saves[username] = saves[username].slice(-20);
    writeJSON(SAVES_FILE, saves);
    return respond(res, 200, { ok: true, message: '存档成功' });
  }

  // === 加载存档 ===
  if (endpoint === '/api/load' && req.method === 'GET') {
    const saves = readJSON(SAVES_FILE);
    const userSaves = saves[username] || [];
    return respond(res, 200, { saves: userSaves });
  }

  // === 更新战绩 ===
  if (endpoint === '/api/stats' && req.method === 'POST') {
    const { win, souls } = JSON.parse(body || '{}');
    const users = readJSON(USERS_FILE);
    if (users[username]) {
      users[username].totalGames = (users[username].totalGames || 0) + 1;
      if (win) users[username].wins = (users[username].wins || 0) + 1;
      writeJSON(USERS_FILE, users);
    }
    return respond(res, 200, {
      ok: true,
      wins: users[username]?.wins || 0,
      totalGames: users[username]?.totalGames || 0,
    });
  }

  // === 排行榜 ===
  if (endpoint === '/api/leaderboard' && req.method === 'GET') {
    const users = readJSON(USERS_FILE);
    const board = Object.entries(users)
      .map(([name, data]) => ({ username: name, wins: data.wins || 0, games: data.totalGames || 0 }))
      .sort((a, b) => b.wins - a.wins)
      .slice(0, 20);
    return respond(res, 200, { leaderboard: board });
  }

  // === 当前用户信息 ===
  if (endpoint === '/api/me' && req.method === 'GET') {
    const users = readJSON(USERS_FILE);
    const u = users[username] || {};
    return respond(res, 200, {
      username,
      wins: u.wins || 0,
      totalGames: u.totalGames || 0,
      created: u.created,
    });
  }

  respond(res, 404, { error: '未知接口' });
}

function respond(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

// —— 主服务器 ——
const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);

  // API 请求
  if (url.pathname.startsWith('/api/')) {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => handleAPI(req, res, body));
    return;
  }

  // 静态文件
  if (url.pathname === '/' || url.pathname === '/index.html') {
    const html = fs.readFileSync(APP_FILE, 'utf-8');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
    return;
  }

  // 其他文件
  const filePath = path.join(__dirname, url.pathname);
  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const ext = path.extname(filePath);
    const mime = {
      '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css',
      '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon',
      '.wav': 'audio/wav', '.mp3': 'audio/mpeg',
    }[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': mime });
    res.end(fs.readFileSync(filePath));
    return;
  }

  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(fs.readFileSync(APP_FILE, 'utf-8'));
});

server.listen(PORT, '127.0.0.1', () => {
  console.log('');
  console.log('  🕳️  深渊意志 · Abyss Will — 服务端已启动');
  console.log(`  📡 http://127.0.0.1:${PORT}`);
  console.log('  💡 按 Ctrl+C 停止服务器');
  console.log('');
});
