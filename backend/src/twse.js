// 從臺灣證券交易所 OpenAPI 抓盤後資料，轉成資料庫要的格式。
// 官方文件：https://openapi.twse.com.tw
//
// 只用盤後開放資料，不碰任何盤中即時資料。

const BASE_URL = 'https://openapi.twse.com.tw/v1';

// 5 個「大類合計」指數，裡面包含其他小類，列出來會重複計算，所以排除
const COMPOSITE_SECTOR_INDICES = new Set([
  '水泥窯製類指數',
  '塑膠化工類指數',
  '機電類指數',
  '化學生技醫療類指數',
  '電子工業類指數',
]);

const TAIEX_NAME = '發行量加權股價指數';

// ---------- 小工具 ----------

async function getJson(path, { retries = 2 } = {}) {
  const url = `${BASE_URL}${path}`;
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(60_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!Array.isArray(data) || data.length === 0) throw new Error('回傳內容是空的');
      return data;
    } catch (err) {
      if (attempt >= retries) {
        throw new Error(`證交所 ${path} 抓取失敗：${err.message}`);
      }
      await new Promise((r) => setTimeout(r, 3000 * (attempt + 1)));
    }
  }
}

// 民國年 "1151127" → 西元 "2026-11-27"
export function rocToIsoDate(roc) {
  const m = /^(\d{2,3})(\d{2})(\d{2})$/.exec(String(roc).trim());
  if (!m) throw new Error(`看不懂的日期格式：${roc}`);
  return `${Number(m[1]) + 1911}-${m[2]}-${m[3]}`;
}

// "1,234.50" → 1234.5；空白、"--" 等 → null
export function toNumber(value) {
  if (value === null || value === undefined) return null;
  const s = String(value).replace(/,/g, '').trim();
  if (!/^[+-]?\d+(\.\d+)?$/.test(s)) return null;
  return Number(s);
}

const round2 = (n) => Math.round(n * 100) / 100;

// 漲跌幅（%）= 漲跌 ÷ 前一天收盤；前一天收盤 = 今天收盤 − 漲跌
function changePct(close, change) {
  if (close === null || change === null) return null;
  const prev = close - change;
  return prev > 0 ? round2((change / prev) * 100) : null;
}

// ---------- 各份資料 ----------

// 全部上市個股的當日收盤
async function fetchStocks() {
  const rows = await getJson('/exchangeReport/STOCK_DAY_ALL');
  const dates = new Set(rows.map((r) => r.Date));
  if (dates.size !== 1) throw new Error(`個股資料混了多個日期：${[...dates].join(', ')}`);

  const tradeDate = rocToIsoDate(rows[0].Date);
  const stocks = rows.map((r) => {
    const close = toNumber(r.ClosingPrice);
    const change = toNumber(r.Change);
    const shares = toNumber(r.TradeVolume);
    return {
      code: r.Code.trim(),
      name: r.Name.trim(),
      close,
      change: close === null ? null : change, // 沒成交就沒有漲跌
      change_pct: changePct(close, change),
      volume: shares === null ? null : Math.round(shares / 1000), // 股 → 張
      trade_value: toNumber(r.TradeValue),
    };
  });
  return { tradeDate, stocks };
}

// 加權指數＋類股指數
async function fetchIndices() {
  const rows = await getJson('/exchangeReport/MI_INDEX');
  const dates = new Set(rows.map((r) => r['日期']));
  if (dates.size !== 1) throw new Error(`指數資料混了多個日期：${[...dates].join(', ')}`);
  const tradeDate = rocToIsoDate(rows[0]['日期']);

  const signed = (r, field) => {
    const n = toNumber(r[field]);
    if (n === null) return null;
    return r['漲跌'] === '-' ? -Math.abs(n) : Math.abs(n);
  };

  const taiex = rows.find((r) => r['指數'] === TAIEX_NAME);
  if (!taiex) throw new Error('找不到發行量加權股價指數');

  const sectors = rows
    .filter((r) => r['指數'].endsWith('類指數') && !COMPOSITE_SECTOR_INDICES.has(r['指數']))
    .map((r) => ({
      sector: r['指數'].replace(/類指數$/, ''), // "半導體類指數" → "半導體"
      change_pct: signed(r, '漲跌百分比'),
    }));

  return {
    tradeDate,
    taiex: {
      index_close: toNumber(taiex['收盤指數']),
      index_change: signed(taiex, '漲跌點數'),
      index_change_pct: signed(taiex, '漲跌百分比'),
    },
    sectors,
  };
}

// 本月每天的大盤成交資訊（成交金額、成交量、加權指數）
async function fetchMarketMonth() {
  const rows = await getJson('/exchangeReport/FMTQIK');
  return rows.map((r) => {
    const close = toNumber(r.TAIEX);
    const change = toNumber(r.Change);
    return {
      trade_date: rocToIsoDate(r.Date),
      index_close: close,
      index_change: change,
      index_change_pct: changePct(close, change),
      trade_value: toNumber(r.TradeValue),
      trade_volume: toNumber(r.TradeVolume), // 股
    };
  });
}

// 公司代號 → 產業名稱
// 基本資料只有產業代碼（"24"），營收彙總表有中文名稱（"半導體業"），兩份對照
async function fetchIndustries() {
  const [companies, revenues] = await Promise.all([
    getJson('/opendata/t187ap03_L'),
    getJson('/opendata/t187ap05_L'),
  ]);

  const nameByCompany = new Map();
  for (const r of revenues) {
    if (r['公司代號'] && r['產業別']) nameByCompany.set(r['公司代號'].trim(), r['產業別'].trim());
  }

  // 從有兩份資料的公司，整理出「代碼 → 名稱」對照，給營收表還沒有的新上市公司用
  const nameByIndustryCode = new Map();
  for (const c of companies) {
    const name = nameByCompany.get(c['公司代號'].trim());
    if (name && c['產業別']) nameByIndustryCode.set(c['產業別'].trim(), name);
  }

  const industryByCode = new Map();
  for (const c of companies) {
    const code = c['公司代號'].trim();
    const name = nameByCompany.get(code) ?? nameByIndustryCode.get(c['產業別']?.trim());
    if (name) industryByCode.set(code, name);
  }
  return industryByCode;
}

// ---------- 全部一起 ----------

export async function fetchDailyData() {
  const [stockData, indexData, marketMonth, industryByCode] = await Promise.all([
    fetchStocks(),
    fetchIndices(),
    fetchMarketMonth(),
    fetchIndustries(),
  ]);

  // 確認每份資料都是同一天，避免證交所更新到一半時存到混在一起的資料
  const tradeDate = stockData.tradeDate;
  const todayMarket = marketMonth.find((r) => r.trade_date === tradeDate);
  if (indexData.tradeDate !== tradeDate || !todayMarket) {
    throw new Error(
      `證交所資料還沒全部更新：個股 ${tradeDate}、指數 ${indexData.tradeDate}、` +
      `大盤成交最新 ${marketMonth.at(-1)?.trade_date}`,
    );
  }

  // 基本檢查：數量明顯不對就不寫入
  if (stockData.stocks.length < 800) throw new Error(`個股只有 ${stockData.stocks.length} 筆，數量異常`);
  if (indexData.sectors.length < 20) throw new Error(`類股只有 ${indexData.sectors.length} 個，數量異常`);

  // 當天大盤以官方公布的漲跌幅為準
  const market = marketMonth.map((r) =>
    r.trade_date === tradeDate ? { ...r, ...indexData.taiex } : r,
  );

  const stocks = stockData.stocks.map((s) => ({ ...s, industry: industryByCode.get(s.code) ?? null }));

  return { tradeDate, market, stocks, sectors: indexData.sectors };
}
