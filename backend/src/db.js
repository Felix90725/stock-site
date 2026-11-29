// 連資料庫的共用設定：伺服器和建表程式都用這裡。

import pg from 'pg';

// Neon 給的網址是 sslmode=require；明確改成最嚴格的 verify-full（加密＋驗證對方身分），
// 行為跟現在一樣，但不會出現 pg 套件的升級警告
export function normalizeDatabaseUrl(raw) {
  if (!raw) {
    throw new Error('找不到 DATABASE_URL，請確認 .env 有設定');
  }
  const url = new URL(raw);
  if (['prefer', 'require', 'verify-ca'].includes(url.searchParams.get('sslmode'))) {
    url.searchParams.set('sslmode', 'verify-full');
  }
  return url.toString();
}

// 連線池（pool）：先開好幾條連線重複使用，不用每次請求都重新連
let pool;

export function getPool() {
  if (!pool) {
    pool = new pg.Pool({
      connectionString: normalizeDatabaseUrl(process.env.DATABASE_URL),
      max: 5,
    });
    // Neon 閒置時會關掉連線，這裡只記錄，不讓整個伺服器當掉
    pool.on('error', (err) => console.error('資料庫連線中斷：', err.message));
  }
  return pool;
}

export function query(text, params) {
  return getPool().query(text, params);
}
