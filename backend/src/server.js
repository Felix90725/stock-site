// 後端 API 的入口：啟動伺服器、掛上各個 API。
//
//   npm run dev   → 開發用，改程式會自動重啟
//   npm start     → 正式用

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import categoriesRouter from './routes/categories.js';
import termsRouter from './routes/terms.js';
import marketRouter from './routes/market.js';
import jobsRouter from './routes/jobs.js';

// 本機讀 backend/.env；部署到 Render 時沒有這個檔案，改用平台後台設定的環境變數
const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(backendDir, '.env'), quiet: true });

const app = express();
app.disable('x-powered-by'); // 不對外透露用的是什麼伺服器

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/categories', categoriesRouter);
app.use('/api/terms', termsRouter);
app.use('/api/market', marketRouter);
app.use('/api/jobs', jobsRouter);

// 沒有這個 API
app.use('/api', (req, res) => {
  res.status(404).json({ error: '找不到這個 API' });
});

// 其他沒預料到的錯誤：記錄下來，回傳一句通用說明，不把內部細節給訪客看
app.use((err, req, res, next) => {
  console.error(`[${req.method} ${req.originalUrl}]`, err);
  res.status(500).json({ error: '伺服器發生錯誤，請稍後再試' });
});

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => {
  console.log(`後端 API 已啟動：http://localhost:${port}/api/health`);
});
