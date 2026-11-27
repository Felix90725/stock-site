-- 股市學習網站：預先放入的資料
-- 可重複執行：已經存在的分類只會更新順序，已經存在的名詞不會被覆蓋。

-- 6 個分類
INSERT INTO categories (name, sort_order) VALUES
  ('市場基礎', 1),
  ('基本面',   2),
  ('技術面',   3),
  ('籌碼面',   4),
  ('投資工具', 5),
  ('總體經濟', 6)
ON CONFLICT (name) DO UPDATE SET sort_order = EXCLUDED.sort_order;

-- 3 個範例名詞
INSERT INTO terms (name, english, category_id, plain, analogy)
SELECT v.name, v.english, c.id, v.plain, v.analogy
FROM (VALUES
  ('成交量', 'Trading Volume', '市場基礎',
   '一段時間內買賣成交的股票數量，台股以「張」計算，1 張是 1,000 股。',
   '像夜市攤位一天賣出幾份。賣得多，代表很多人搶著買或搶著賣。'),
  ('本益比', 'P/E Ratio', '基本面',
   '股價除以每股一年賺的錢，代表用現在的價格買，大約要幾年才能靠公司獲利回本。',
   '花 100 萬頂下一家一年賺 10 萬的店，本益比就是 10，大約 10 年回本。'),
  ('外資', 'Foreign Institutional Investors', '籌碼面',
   '外國的法人機構，例如國外的基金、銀行。因為資金大，買賣動向常被拿來觀察市場氣氛。',
   '像大型團購主，一次下單的量很大，常常會影響價格。')
) AS v(name, english, category, plain, analogy)
JOIN categories c ON c.name = v.category
ON CONFLICT (name) DO NOTHING;
