// 市場 API（都以資料庫裡最近一個交易日為準）
//   GET /api/market/summary              → 大盤＋今日焦點 3 項
//   GET /api/market/index-history?days=20 → 首頁走勢圖
//   GET /api/market/rankings             → 成交量前 5、漲幅前 5
//   GET /api/market/sectors              → 產業漲跌排行，由漲到跌
//   GET /api/market/days-count           → 已累積幾個交易日
//
// 還沒有任何資料時，trade_date 會是 null，前端顯示「第一筆資料將在下一個交易日收盤後出現」

import { Router } from 'express';
import { query } from '../db.js';

const router = Router();
const MARKET = 'TWSE';

// 排行只算「上市公司」（有產業別的），不含 ETF、ETN 等
const IS_COMPANY = 'industry IS NOT NULL';

async function latestTradeDate() {
  const { rows } = await query(
    'SELECT max(trade_date) AS d FROM stock_daily WHERE market = $1',
    [MARKET],
  );
  return rows[0].d; // 沒資料時是 null
}

async function topByVolume(date, limit) {
  const { rows } = await query(
    `SELECT code, name, industry, close, change, change_pct, volume
     FROM stock_daily
     WHERE trade_date = $1 AND market = $2 AND ${IS_COMPANY} AND volume IS NOT NULL
     ORDER BY volume DESC, code
     LIMIT $3`,
    [date, MARKET, limit],
  );
  return rows.map((r, i) => ({ rank: i + 1, ...r }));
}

async function topByGain(date, limit) {
  const { rows } = await query(
    `SELECT code, name, industry, close, change, change_pct, volume
     FROM stock_daily
     WHERE trade_date = $1 AND market = $2 AND ${IS_COMPANY} AND change_pct IS NOT NULL
     ORDER BY change_pct DESC, volume DESC NULLS LAST, code
     LIMIT $3`,
    [date, MARKET, limit],
  );
  return rows.map((r, i) => ({ rank: i + 1, ...r }));
}

async function sectorsOf(date) {
  const { rows } = await query(
    `SELECT sector, change_pct
     FROM sector_daily
     WHERE trade_date = $1 AND market = $2
     ORDER BY change_pct DESC NULLS LAST, sector`,
    [date, MARKET],
  );
  return rows;
}

router.get('/summary', async (req, res) => {
  const date = await latestTradeDate();
  if (!date) return res.json({ trade_date: null });

  const [{ rows: marketRows }, byVolume, byGain, sectors] = await Promise.all([
    query(
      `SELECT index_close, index_change, index_change_pct, trade_value, trade_volume
       FROM market_daily WHERE trade_date = $1 AND market = $2`,
      [date, MARKET],
    ),
    topByVolume(date, 1),
    topByGain(date, 1),
    sectorsOf(date),
  ]);

  res.json({
    trade_date: date,
    market: marketRows[0] ?? null,
    focus: {
      top_volume: byVolume[0] ?? null,
      top_gainer: byGain[0] ?? null,
      top_sector: sectors.find((s) => s.change_pct !== null) ?? null,
    },
  });
});

router.get('/index-history', async (req, res) => {
  const raw = req.query.days ?? '20';
  if (!/^\d{1,3}$/.test(String(raw)) || Number(raw) < 1 || Number(raw) > 60) {
    return res.status(400).json({ error: 'days 要是 1 到 60 之間的整數' });
  }
  const { rows } = await query(
    `SELECT trade_date, index_close, index_change_pct FROM (
       SELECT trade_date, index_close, index_change_pct
       FROM market_daily
       WHERE market = $1 AND index_close IS NOT NULL
       ORDER BY trade_date DESC
       LIMIT $2
     ) recent
     ORDER BY trade_date`,
    [MARKET, Number(raw)],
  );
  res.json(rows);
});

router.get('/rankings', async (req, res) => {
  const date = await latestTradeDate();
  if (!date) return res.json({ trade_date: null, by_volume: [], by_gain: [] });

  const [byVolume, byGain] = await Promise.all([topByVolume(date, 5), topByGain(date, 5)]);
  res.json({ trade_date: date, by_volume: byVolume, by_gain: byGain });
});

router.get('/sectors', async (req, res) => {
  const date = await latestTradeDate();
  if (!date) return res.json({ trade_date: null, sectors: [] });

  res.json({ trade_date: date, sectors: await sectorsOf(date) });
});

router.get('/days-count', async (req, res) => {
  const { rows } = await query(
    'SELECT count(DISTINCT trade_date)::int AS days FROM stock_daily WHERE market = $1',
    [MARKET],
  );
  res.json({ days: rows[0].days });
});

export default router;
