// 產生網站資料快照：把公開頁面要用的 API 回應存成一個檔案，放在前端一起部署。
// 訪客打開網站時先顯示快照，不用等後端醒來；後端醒來後再換成最新資料。
//
//   npm run snapshot                       → 從正式 API 產生
//   API=http://localhost:3000 npm run snapshot → 從本機後端產生
//
// 只讀公開 API（不需要任何密碼），任何一個抓失敗就不寫檔，避免留下不完整的快照。
// 檔案裡不放產生時間：內容沒變時檔案完全一樣，排程就不會多一筆 commit。

import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const API = (process.env.API || 'https://stock-site-api.onrender.com').replace(/\/+$/, '');
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = path.join(repoRoot, 'frontend', 'public', 'data', 'snapshot.json');

async function get(p) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(`${API}${p}`, { signal: AbortSignal.timeout(90_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      if (attempt >= 3) throw new Error(`${p} 抓取失敗：${err.message}`);
      await new Promise((r) => setTimeout(r, 5000 * attempt));
    }
  }
}

// 這些路徑要跟前端呼叫的完全一樣，前端才找得到
const fixed = [
  '/api/market/summary',
  '/api/market/index-history?days=20',
  '/api/market/rankings',
  '/api/market/sectors',
  '/api/market/days-count',
  '/api/categories',
  '/api/terms',
];

const responses = {};
for (const p of fixed) responses[p] = await get(p);

// 每個分類的名詞列表、每個名詞的內容
for (const c of responses['/api/categories']) {
  const p = `/api/terms?${new URLSearchParams({ category: String(c.id) })}`;
  responses[p] = await get(p);
}
for (const t of responses['/api/terms']) {
  const p = `/api/terms/${t.id}`;
  responses[p] = await get(p);
}

await mkdir(path.dirname(OUT), { recursive: true });
await writeFile(OUT, `${JSON.stringify({ version: 1, responses }, null, 1)}\n`);
console.log(`快照已寫入 ${path.relative(repoRoot, OUT)}：${Object.keys(responses).length} 個 API、資料日期 ${responses['/api/market/summary']?.trade_date}`);
