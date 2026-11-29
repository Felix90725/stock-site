// 手動抓一次證交所資料，存進 dev 資料庫。排程失敗時也可以用這個重跑。
//
//   npm run fetch

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { runFetchDaily } from '../src/jobs/fetch-daily.js';
import { closePool } from '../src/db.js';

const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(backendDir, '.env'), quiet: true, override: true });

try {
  const s = await runFetchDaily();
  console.log(`\n完成！交易日 ${s.trade_date}`);
  console.log(`  個股       ${s.stocks} 筆（其中上市公司 ${s.stocks_with_industry} 筆）`);
  console.log(`  類股       ${s.sectors} 個`);
  console.log(`  大盤       ${s.market_days} 天（本月）`);
  console.log(`  花費       ${s.seconds} 秒`);
} catch {
  process.exitCode = 1;
} finally {
  await closePool();
}
