// 登入相關的共用程式
//   - 發行、檢查登入憑證（JWT），有效 7 天
//   - 記錄登入失敗次數：同一個來源連續失敗 5 次，15 分鐘內不接受再試
//
// 管理者帳號不建表，放在環境變數：
//   ADMIN_USERNAME       帳號
//   ADMIN_PASSWORD_HASH  密碼雜湊（bcrypt），用 npm run hash-password 產生
//   JWT_SECRET           簽發登入憑證用的金鑰

import jwt from 'jsonwebtoken';

const TOKEN_TTL = '7d';
const MAX_FAILURES = 5;
const LOCK_MS = 15 * 60 * 1000;

export function authConfig() {
  const username = process.env.ADMIN_USERNAME;
  const passwordHash = process.env.ADMIN_PASSWORD_HASH;
  const secret = process.env.JWT_SECRET;
  if (!username || !passwordHash || !secret) return null;
  return { username, passwordHash, secret };
}

// ---- 登入憑證 ----

export function signToken(config) {
  const token = jwt.sign({ sub: config.username }, config.secret, {
    algorithm: 'HS256',
    expiresIn: TOKEN_TTL,
  });
  const { exp } = jwt.decode(token);
  return { token, expiresAt: new Date(exp * 1000).toISOString() };
}

/** 後台 API 前面都要先經過這一關：沒帶憑證、憑證過期或是假的，一律 401 */
export function requireAuth(req, res, next) {
  const config = authConfig();
  if (!config) {
    return res.status(503).json({ error: '伺服器尚未設定管理者帳號' });
  }

  const header = req.get('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return res.status(401).json({ error: '請先登入' });

  try {
    const payload = jwt.verify(token, config.secret, { algorithms: ['HS256'] });
    // 換過帳號名稱後，舊的憑證就不能再用
    if (payload.sub !== config.username) throw new Error('帳號不符');
    req.admin = payload.sub;
    next();
  } catch (err) {
    const expired = err.name === 'TokenExpiredError';
    res.status(401).json({ error: expired ? '登入已過期，請重新登入' : '請先登入' });
  }
}

// ---- 訪客的 IP ----

/**
 * Render 前面還有 Cloudflare，轉送層數不固定，直接用 req.ip 會拿到中間伺服器的 IP。
 * Cloudflare 會把真正的來源放在 CF-Connecting-IP，而且會蓋掉訪客自己填的值。
 * 只有在 Render 上才相信這個欄位（Render 會自動設定環境變數 RENDER）。
 */
export function clientIp(req) {
  if (process.env.RENDER) return req.get('cf-connecting-ip') || req.ip;
  return req.ip;
}

// ---- 登入失敗次數（存在記憶體，伺服器重新啟動會歸零） ----

const failures = new Map(); // 來源 IP → { count, lockedUntil }

/** 還要鎖多久（毫秒）；沒被鎖就是 0 */
export function lockRemaining(ip) {
  const entry = failures.get(ip);
  if (!entry?.lockedUntil) return 0;
  const left = entry.lockedUntil - Date.now();
  if (left <= 0) {
    failures.delete(ip); // 鎖定時間過了，重新計算
    return 0;
  }
  return left;
}

/** 記一次失敗；回傳這次之後是否被鎖住 */
export function recordFailure(ip) {
  const entry = failures.get(ip) ?? { count: 0, lockedUntil: 0 };
  entry.count += 1;
  if (entry.count >= MAX_FAILURES) entry.lockedUntil = Date.now() + LOCK_MS;
  failures.set(ip, entry);
  return entry.lockedUntil > 0;
}

/** 登入成功就把失敗次數清掉（規格是「連續」失敗 5 次） */
export function clearFailures(ip) {
  failures.delete(ip);
}

export function lockMessage(ms) {
  const minutes = Math.max(1, Math.ceil(ms / 60000));
  return `嘗試太多次，請 ${minutes} 分鐘後再試`;
}

// 每 10 分鐘清掉已經過期的紀錄，避免記憶體越用越多
setInterval(() => {
  const now = Date.now();
  for (const [ip, entry] of failures) {
    if (entry.lockedUntil && entry.lockedUntil <= now) failures.delete(ip);
  }
}, 10 * 60 * 1000).unref();
