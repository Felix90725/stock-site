// 後端 API 的入口：啟動伺服器、掛上各個 API。
//
//   npm run dev   → 開發用，改程式會自動重啟
//   npm start     → 正式用

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import categoriesRouter from './routes/categories.js';
import termsRouter from './routes/terms.js';
import marketRouter from './routes/market.js';
import jobsRouter from './routes/jobs.js';
import authRouter from './routes/auth.js';
import adminRouter from './routes/admin.js';

// 本機讀 backend/.env；部署到 Render 時沒有這個檔案，改用平台後台設定的環境變數
const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(backendDir, '.env'), quiet: true });

const app = express();
app.disable('x-powered-by'); // 不對外透露用的是什麼伺服器

// Render 前面有一層轉送的伺服器，要設定這個才拿得到訪客真正的 IP（登入失敗次數依 IP 計算）
app.set('trust proxy', 1);

// CORS：只允許正式網站和本機開發的前端呼叫 API，其他網站的網頁拿不到資料
// 需要再加網址時（例如 Cloudflare Pages 的測試網址），在環境變數 FRONTEND_ORIGIN 填上，
// 多個用逗號隔開，例如 https://stock-site.pages.dev,https://abc.stock-site.pages.dev
const ALLOWED_ORIGINS = [
  'https://stock.felix.dpdns.org',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  ...(process.env.FRONTEND_ORIGIN ?? '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter((s) => /^https?:\/\/[^/]+$/.test(s)),
];
app.use(cors({ origin: ALLOWED_ORIGINS }));

// 讀取前端送來的 JSON（登入、新增、編輯名詞），最多 20KB
app.use(express.json({ limit: '20kb' }));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/categories', categoriesRouter);
app.use('/api/terms', termsRouter);
app.use('/api/market', marketRouter);
app.use('/api/jobs', jobsRouter);
app.use('/api/auth', authRouter);
app.use('/api/admin', adminRouter);

// 沒有這個 API
app.use('/api', (req, res) => {
  res.status(404).json({ error: '找不到這個 API' });
});

// 其他沒預料到的錯誤：記錄下來，回傳一句通用說明，不把內部細節給訪客看
app.use((err, req, res, next) => {
  // 前端送來的資料格式錯誤或太大
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: '資料格式不正確' });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: '資料太大' });
  console.error(`[${req.method} ${req.originalUrl}]`, err);
  res.status(500).json({ error: '伺服器發生錯誤，請稍後再試' });
});

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => {
  console.log(`後端 API 已啟動：http://localhost:${port}/api/health`);
});
