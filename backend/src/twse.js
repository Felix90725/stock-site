// 從臺灣證券交易所抓盤後資料，轉成資料庫要的格式。
//
// 兩個來源，都是證交所官方的盤後資料，不碰任何盤中即時資料：
//   1. 官網的盤後報表（www.twse.com.tw）：收盤後當天就有，優先使用
//   2. OpenAPI（openapi.twse.com.tw）：隔天清晨約 05:20 才更新，官網抓不到時的備援
// 官網報表是給網頁用的，格式可能不預告就改；改了會自動退回 OpenAPI，不會寫入錯的資料。
// 公司產業別一律用 OpenAPI（很少變動，不急）。

const BASE_URL = 'https://openapi.twse.com.tw/v1';
const WEB_URL = 'https://www.twse.com.tw/rwd/zh/afterTrading';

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

// 台灣今天的日期 "20261207"
function taipeiToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(new Date()).replaceAll('-', '');
}

// 官網報表的「漲跌」欄是一小段 HTML，例如 <p style= color:red>+</p>，只取出符號
const stripTags = (v) => String(v ?? '').replace(/<[^>]*>/g, '').trim();

// 漲跌幅（%）= 漲跌 ÷ 前一天收盤；前一天收盤 = 今天收盤 − 漲跌
function changePct(close, change) {
  if (close === null || change === null) return null;
  const prev = close - change;
  return prev > 0 ? round2((change / prev) * 100) : null;
}

// ---------- 各份資料 ----------

// 全部上市個股的當日收盤
async function fetchStocksOpenApi() {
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
async function fetchIndicesOpenApi() {
  const rows = await getJson('/exchangeReport/MI_INDEX');
  const dates = new Set(rows.map((r) => r['日期']));
  if (dates.size !== 1) throw new Error(`指數資料混了多個日期：${[...dates].join(', ')}`);
  const tradeDate = rocToIsoDate(rows[0]['日期']);

  return {
    tradeDate,
    ...pickIndices(
      rows.map((r) => ({
        name: r['指數'],
        close: r['收盤指數'],
        sign: r['漲跌'],
        points: r['漲跌點數'],
        pct: r['漲跌百分比'],
      })),
    ),
  };
}

// 從指數列表挑出加權指數和 32 個基本類股（兩個來源共用）
function pickIndices(rows) {
  const signed = (sign, value) => {
    const n = toNumber(value);
    if (n === null) return null;
    return sign === '-' ? -Math.abs(n) : Math.abs(n);
  };

  const taiex = rows.find((r) => r.name === TAIEX_NAME);
  if (!taiex) throw new Error('找不到發行量加權股價指數');

  const sectors = rows
    .filter((r) => r.name.endsWith('類指數') && !COMPOSITE_SECTOR_INDICES.has(r.name))
    .map((r) => ({
      sector: r.name.replace(/類指數$/, ''), // "半導體類指數" → "半導體"
      change_pct: signed(r.sign, r.pct),
    }));

  return {
    taiex: {
      index_close: toNumber(taiex.close),
      index_change: signed(taiex.sign, taiex.points),
      index_change_pct: signed(taiex.sign, taiex.pct),
    },
    sectors,
  };
}

// 本月每天的大盤成交資訊（成交金額、成交量、加權指數）
async function fetchMarketMonthOpenApi() {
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

// ---------- 官網盤後報表（當天就有） ----------

async function getWebJson(path) {
  const url = `${WEB_URL}${path}`;
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`官網 ${path.split('?')[0]} HTTP ${res.status}`);
  const data = await res.json();
  // 休市日、還沒收盤整理好時，stat 會是「很抱歉，沒有符合條件的資料!」之類的文字
  if (data.stat !== 'OK') throw new Error(`官網 ${path.split('?')[0]}：${data.stat}`);
  return data;
}

// 依欄位名稱取值，欄位順序改了也不會抓錯；少了必要欄位就直接放棄
function columnReader(fields, required) {
  const index = new Map(fields.map((f, i) => [f, i]));
  for (const name of required) {
    if (!index.has(name)) throw new Error(`官網報表少了「${name}」欄位，格式可能改了`);
  }
  return (row, name) => row[index.get(name)];
}

// 每日收盤行情（含個股、指數），date 是 "20261207"
async function fetchWebDaily(date) {
  const data = await getWebJson(`/MI_INDEX?date=${date}&type=ALLBUT0999&response=json`);
  if (data.date !== date) throw new Error(`官網給的是 ${data.date}，不是 ${date}`);
  const tradeDate = `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6)}`;
  const tables = data.tables ?? [];

  // 個股
  const stockTable = tables.find((t) => t.fields?.includes('證券代號') && t.fields?.includes('收盤價'));
  if (!stockTable) throw new Error('官網報表找不到每日收盤行情');
  const col = columnReader(stockTable.fields, ['證券代號', '證券名稱', '成交股數', '成交金額', '收盤價', '漲跌(+/-)', '漲跌價差']);
  const stocks = stockTable.data.map((r) => {
    const close = toNumber(col(r, '收盤價'));
    const sign = stripTags(col(r, '漲跌(+/-)'));
    const diff = toNumber(col(r, '漲跌價差'));
    // X 是「不比價」（例如除權息），價差欄是 0；沒成交時收盤價是 --，不算漲跌
    const change = close === null || diff === null ? null : sign === '-' ? -diff : diff;
    // 整天完全沒成交時官網寫 0，OpenAPI 是空白；統一成空白
    // （只有零股成交時沒有收盤價，但成交股數、金額照記）
    const rawShares = toNumber(col(r, '成交股數'));
    const traded = close !== null || rawShares > 0;
    const shares = traded ? rawShares : null;
    return {
      code: String(col(r, '證券代號')).trim(),
      name: String(col(r, '證券名稱')).trim(),
      close,
      change,
      change_pct: changePct(close, change),
      volume: shares === null ? null : Math.round(shares / 1000),
      trade_value: traded ? toNumber(col(r, '成交金額')) : null,
    };
  });

  // 指數：用「價格指數(臺灣證券交易所)」那張表
  const indexTable = tables.find((t) => t.title?.includes('價格指數(臺灣證券交易所)'));
  if (!indexTable) throw new Error('官網報表找不到價格指數');
  const ic = columnReader(indexTable.fields, ['指數', '收盤指數', '漲跌(+/-)', '漲跌點數', '漲跌百分比(%)']);
  const indices = pickIndices(
    indexTable.data.map((r) => ({
      name: String(ic(r, '指數')).trim(),
      close: ic(r, '收盤指數'),
      sign: stripTags(ic(r, '漲跌(+/-)')),
      points: ic(r, '漲跌點數'),
      pct: String(ic(r, '漲跌百分比(%)')).replace(/^[+-]/, ''),
    })),
  );

  return { stockData: { tradeDate, stocks }, indexData: { tradeDate, ...indices } };
}

// 本月每天的大盤成交資訊，date 是 "20261207"
async function fetchWebMarketMonth(date) {
  const data = await getWebJson(`/FMTQIK?date=${date}&response=json`);
  const col = columnReader(data.fields ?? [], ['日期', '成交股數', '成交金額', '發行量加權股價指數', '漲跌點數']);
  return (data.data ?? []).map((r) => {
    const [y, m, d] = String(col(r, '日期')).split('/');
    const close = toNumber(col(r, '發行量加權股價指數'));
    const change = toNumber(col(r, '漲跌點數'));
    return {
      trade_date: `${Number(y) + 1911}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`,
      index_close: close,
      index_change: change,
      index_change_pct: changePct(close, change),
      trade_value: toNumber(col(r, '成交金額')),
      trade_volume: toNumber(col(r, '成交股數')),
    };
  });
}

// ---------- 全部一起 ----------

/**
 * 先試官網的當天資料，不行就改用 OpenAPI（最近一個交易日）。
 * 回傳的 source 是 'website' 或 'openapi'；fallbackReason 是沒用官網的原因。
 */
export async function fetchDailyData({ date = taipeiToday() } = {}) {
  const industriesPromise = fetchIndustries();
  industriesPromise.catch(() => {}); // 先避免未處理的錯誤，下面還會再等它

  try {
    const [{ stockData, indexData }, marketMonth] = await Promise.all([
      fetchWebDaily(date),
      fetchWebMarketMonth(date),
    ]);
    const result = assemble(stockData, indexData, marketMonth, await industriesPromise);
    return { ...result, source: 'website' };
  } catch (err) {
    const fallbackReason = err.message;
    const [stockData, indexData, marketMonth, industryByCode] = await Promise.all([
      fetchStocksOpenApi(),
      fetchIndicesOpenApi(),
      fetchMarketMonthOpenApi(),
      industriesPromise,
    ]);
    const result = assemble(stockData, indexData, marketMonth, industryByCode);
    return { ...result, source: 'openapi', fallbackReason };
  }
}

function assemble(stockData, indexData, marketMonth, industryByCode) {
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
