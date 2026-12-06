// 每日抓資料：從證交所抓當天盤後資料，整批寫進資料庫。
//
// - 優先用官網報表（收盤後當天就有），抓不到才用 OpenAPI（最近一個交易日）
// - 4 份資料都抓到、日期一致，才會寫入；任何一步失敗，資料庫維持原樣
// - 同一天重抓會覆蓋，不會多出重複資料
// - 休市日證交所給的是最近一個交易日，重抓只是覆蓋同一天

import { fetchDailyData } from '../twse.js';
import { withTransaction } from '../db.js';

const MARKET = 'TWSE'; // 上市

let running = false;

export function isFetchRunning() {
  return running;
}

export async function runFetchDaily(options = {}) {
  if (running) throw new Error('上一次抓資料還沒結束');
  running = true;
  const startedAt = Date.now();
  console.log(`[fetch-daily] 開始 ${new Date().toISOString()}`);

  try {
    const { tradeDate, market, stocks, sectors, source, fallbackReason } = await fetchDailyData(options);
    if (fallbackReason) console.log(`[fetch-daily] 官網沒用上（${fallbackReason}），改用 OpenAPI`);

    await withTransaction(async (client) => {
      // 大盤：本月每一天都寫入（已有的覆蓋）
      for (const m of market) {
        await client.query(
          `INSERT INTO market_daily
             (trade_date, market, index_close, index_change, index_change_pct, trade_value, trade_volume, fetched_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, now())
           ON CONFLICT (trade_date, market) DO UPDATE SET
             index_close = EXCLUDED.index_close,
             index_change = EXCLUDED.index_change,
             index_change_pct = EXCLUDED.index_change_pct,
             trade_value = EXCLUDED.trade_value,
             trade_volume = EXCLUDED.trade_volume,
             fetched_at = now()`,
          [m.trade_date, MARKET, m.index_close, m.index_change, m.index_change_pct, m.trade_value, m.trade_volume],
        );
      }

      // 個股：先清掉這一天的舊資料，再整批放入新的（一次送一千多筆，比一筆一筆快很多）
      await client.query('DELETE FROM stock_daily WHERE trade_date = $1 AND market = $2', [tradeDate, MARKET]);
      await client.query(
        `INSERT INTO stock_daily
           (trade_date, market, code, name, industry, close, change, change_pct, volume, trade_value)
         SELECT $1::date, $2::text, * FROM unnest(
           $3::text[], $4::text[], $5::text[], $6::numeric[], $7::numeric[], $8::numeric[], $9::bigint[], $10::bigint[]
         )`,
        [
          tradeDate, MARKET,
          stocks.map((s) => s.code),
          stocks.map((s) => s.name),
          stocks.map((s) => s.industry),
          stocks.map((s) => s.close),
          stocks.map((s) => s.change),
          stocks.map((s) => s.change_pct),
          stocks.map((s) => s.volume),
          stocks.map((s) => s.trade_value),
        ],
      );

      // 類股：同樣先清再放
      await client.query('DELETE FROM sector_daily WHERE trade_date = $1 AND market = $2', [tradeDate, MARKET]);
      await client.query(
        `INSERT INTO sector_daily (trade_date, market, sector, change_pct)
         SELECT $1::date, $2::text, * FROM unnest($3::text[], $4::numeric[])`,
        [tradeDate, MARKET, sectors.map((s) => s.sector), sectors.map((s) => s.change_pct)],
      );
    });

    const summary = {
      trade_date: tradeDate,
      source,
      stocks: stocks.length,
      stocks_with_industry: stocks.filter((s) => s.industry).length,
      sectors: sectors.length,
      market_days: market.length,
      seconds: Math.round((Date.now() - startedAt) / 100) / 10,
    };
    console.log('[fetch-daily] 完成', JSON.stringify(summary));
    return summary;
  } catch (err) {
    console.error(`[fetch-daily] 失敗：${err.message}`);
    throw err;
  } finally {
    running = false;
  }
}
