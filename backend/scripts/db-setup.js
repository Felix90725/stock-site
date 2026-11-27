// 建立資料表並放入預設資料。
//
//   npm run db:setup        → 讀 .env，建 dev 資料庫
//   npm run db:setup:prod   → 讀 .env.production，建 production 資料庫
//
// 可以重複執行，不會產生重複資料。

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import dotenv from 'dotenv';
import pg from 'pg';

const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const isProd = process.argv.includes('--env') &&
  process.argv[process.argv.indexOf('--env') + 1] === 'production';
const envFile = isProd ? '.env.production' : '.env';
const label = isProd ? 'production' : 'dev';

// override：以 .env 檔為準，避免誤用電腦上其他地方設定的 DATABASE_URL
dotenv.config({ path: path.join(backendDir, envFile), quiet: true, override: true });

if (!process.env.DATABASE_URL) {
  console.error(`找不到 DATABASE_URL。請確認 backend/${envFile} 存在，且裡面有 DATABASE_URL=...`);
  process.exit(1);
}

// Neon 給的網址是 sslmode=require；明確改成最嚴格的 verify-full（加密＋驗證對方身分），
// 行為跟現在一樣，但不會出現 pg 套件的升級警告
const dbUrl = new URL(process.env.DATABASE_URL);
if (['prefer', 'require', 'verify-ca'].includes(dbUrl.searchParams.get('sslmode'))) {
  dbUrl.searchParams.set('sslmode', 'verify-full');
}

const client = new pg.Client({ connectionString: dbUrl.toString() });

try {
  console.log(`連線到 ${label} 資料庫…`);
  await client.connect();

  const schema = await readFile(path.join(backendDir, 'db/schema.sql'), 'utf8');
  const seed = await readFile(path.join(backendDir, 'db/seed.sql'), 'utf8');

  // 全部成功才寫入；中途出錯就整批取消，不會留下做一半的結果
  await client.query('BEGIN');
  await client.query(schema);
  await client.query(seed);
  await client.query('COMMIT');

  const tables = ['categories', 'terms', 'market_daily', 'stock_daily', 'sector_daily'];
  console.log(`\n完成！${label} 資料庫目前的資料筆數：`);
  for (const t of tables) {
    const { rows } = await client.query(`SELECT count(*)::int AS n FROM ${t}`);
    console.log(`  ${t.padEnd(14)} ${rows[0].n} 筆`);
  }
} catch (err) {
  await client.query('ROLLBACK').catch(() => {});
  console.error(`\n執行失敗（${label}）：${err.message}`);
  process.exitCode = 1;
} finally {
  await client.end();
}
