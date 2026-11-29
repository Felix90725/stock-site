// 連資料庫的共用設定：伺服器和建表程式都用這裡。

import pg from 'pg';

// 資料庫回傳的格式，轉成前端好用的樣子
pg.types.setTypeParser(1082, (v) => v);              // DATE：保持 "2026-11-27"，不轉時區
pg.types.setTypeParser(1700, (v) => Number(v));      // NUMERIC：小數轉成數字
pg.types.setTypeParser(20, (v) => Number(v));        // BIGINT：成交金額等大數字轉成數字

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

// 需要「全部成功才寫入」時使用：中途出錯就整批取消
export async function withTransaction(fn) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function closePool() {
  if (pool) await pool.end();
  pool = undefined;
}
