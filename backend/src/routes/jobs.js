// 排程專用 API
//   POST /api/jobs/fetch-daily
//   要帶 Authorization: Bearer <JOB_SECRET>，沒帶或錯了一律拒絕

import { Router } from 'express';
import { timingSafeEqual } from 'node:crypto';
import { runFetchDaily, isFetchRunning } from '../jobs/fetch-daily.js';

const router = Router();

// 比對密語時用固定時間比較，避免被人從回應快慢猜出密語
function secretMatches(given, expected) {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

router.post('/fetch-daily', async (req, res) => {
  const expected = process.env.JOB_SECRET;
  if (!expected) {
    return res.status(503).json({ error: '伺服器尚未設定 JOB_SECRET' });
  }

  const header = req.get('authorization') ?? '';
  const given = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!secretMatches(given, expected)) {
    return res.status(401).json({ error: '沒有權限' });
  }

  if (isFetchRunning()) {
    return res.status(409).json({ error: '上一次抓資料還沒結束' });
  }

  try {
    const summary = await runFetchDaily();
    res.json({ status: 'ok', ...summary });
  } catch (err) {
    // 抓資料失敗（例如證交所連不上），資料庫維持原樣
    res.status(502).json({ error: `抓資料失敗：${err.message}` });
  }
});

export default router;
