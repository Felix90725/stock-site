// 登入 API
//   POST /api/auth/login   { username, password }
//   成功 → 200 { token, expires_at, username }
//   帳號或密碼錯 → 401；連續失敗 5 次 → 429，15 分鐘後才能再試

import { Router } from 'express';
import { timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcryptjs';
import {
  authConfig,
  clientIp,
  signToken,
  lockRemaining,
  recordFailure,
  clearFailures,
  lockMessage,
} from '../auth.js';

const router = Router();
const WRONG = '帳號或密碼錯誤，請再試一次';

// 帳號用固定時間比較，避免被人從回應快慢猜出帳號
function sameText(a, b) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

router.post('/login', async (req, res) => {
  const config = authConfig();
  if (!config) {
    return res.status(503).json({ error: '伺服器尚未設定管理者帳號' });
  }

  const ip = clientIp(req);
  const locked = lockRemaining(ip);
  if (locked) return res.status(429).json({ error: lockMessage(locked) });

  const { username, password } = req.body ?? {};
  if (typeof username !== 'string' || typeof password !== 'string' || !username || !password) {
    return res.status(400).json({ error: '請輸入帳號和密碼' });
  }
  if (username.length > 100 || password.length > 200) {
    return res.status(400).json({ error: WRONG });
  }

  // 帳號錯了也照樣比對密碼，讓回應時間差不多，不透露「帳號存在」
  const userOk = sameText(username, config.username);
  const passOk = await bcrypt.compare(password, config.passwordHash);

  if (!userOk || !passOk) {
    const nowLocked = recordFailure(ip);
    console.warn(`[auth] 登入失敗（${ip}）${nowLocked ? '，已鎖定 15 分鐘' : ''}`);
    if (nowLocked) return res.status(429).json({ error: lockMessage(lockRemaining(ip)) });
    return res.status(401).json({ error: WRONG });
  }

  clearFailures(ip);
  const { token, expiresAt } = signToken(config);
  console.log(`[auth] 登入成功（${ip}）`);
  res.json({ token, expires_at: expiresAt, username: config.username });
});

export default router;
