-- 股市學習網站：建立資料表
-- 可重複執行：已經存在的表不會被重建，也不會刪掉資料。

-- ============================================================
-- 內容類：Felix 自己寫的
-- ============================================================

-- 分類（v1 固定 6 類，不做管理頁）
CREATE TABLE IF NOT EXISTS categories (
  id          SERIAL PRIMARY KEY,
  name        TEXT    NOT NULL UNIQUE,
  sort_order  INTEGER NOT NULL
);

-- 名詞
CREATE TABLE IF NOT EXISTS terms (
  id           SERIAL PRIMARY KEY,
  name         TEXT        NOT NULL UNIQUE,              -- 名詞不可重複
  english      TEXT,
  category_id  INTEGER     NOT NULL REFERENCES categories(id),
  plain        TEXT        NOT NULL,                     -- 白話解釋
  analogy      TEXT,                                     -- 比喻或例子
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS terms_category_id_idx ON terms (category_id);

-- 名詞被修改時，自動更新 updated_at
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS terms_set_updated_at ON terms;
CREATE TRIGGER terms_set_updated_at
  BEFORE UPDATE ON terms
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ============================================================
-- 市場類：每個交易日從證交所 OpenAPI 抓來的盤後資料
-- market 欄位：TWSE = 上市（v1 只有這個），TPEX = 上櫃（預留）
-- 主鍵（PRIMARY KEY）確保同一天同一筆不會重複，重抓時用覆蓋的方式寫入
-- ============================================================

-- 每日大盤：一個交易日一筆
CREATE TABLE IF NOT EXISTS market_daily (
  trade_date        DATE          NOT NULL,
  market            TEXT          NOT NULL DEFAULT 'TWSE' CHECK (market IN ('TWSE', 'TPEX')),
  index_close       NUMERIC(10,2),           -- 加權指數收盤
  index_change      NUMERIC(10,2),           -- 漲跌點數
  index_change_pct  NUMERIC(8,2),            -- 漲跌幅（%）
  trade_value       BIGINT,                  -- 成交金額（元）
  trade_volume      BIGINT,                  -- 成交量（股）
  fetched_at        TIMESTAMPTZ   NOT NULL DEFAULT now(),
  PRIMARY KEY (trade_date, market)
);

-- 每日個股：每個交易日存全部上市股票
CREATE TABLE IF NOT EXISTS stock_daily (
  trade_date   DATE          NOT NULL,
  market       TEXT          NOT NULL DEFAULT 'TWSE' CHECK (market IN ('TWSE', 'TPEX')),
  code         TEXT          NOT NULL,       -- 股票代號
  name         TEXT          NOT NULL,       -- 名稱
  industry     TEXT,                         -- 產業
  close        NUMERIC(12,2),                -- 收盤價（當天沒成交時為空）
  change       NUMERIC(12,2),                -- 漲跌
  change_pct   NUMERIC(8,2),                 -- 漲跌幅（%）
  volume       BIGINT,                       -- 成交量（張）
  trade_value  BIGINT,                       -- 成交金額（元）
  fetched_at   TIMESTAMPTZ   NOT NULL DEFAULT now(),
  PRIMARY KEY (trade_date, market, code)
);

-- 每日產業（類股）
CREATE TABLE IF NOT EXISTS sector_daily (
  trade_date  DATE          NOT NULL,
  market      TEXT          NOT NULL DEFAULT 'TWSE' CHECK (market IN ('TWSE', 'TPEX')),
  sector      TEXT          NOT NULL,        -- 產業（類股）名稱
  change_pct  NUMERIC(8,2),                  -- 當天漲跌幅（%）
  fetched_at  TIMESTAMPTZ   NOT NULL DEFAULT now(),
  PRIMARY KEY (trade_date, market, sector)
);
