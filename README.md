# 股市學習網站

網址：https://stock.felix.dpdns.org（建置中）

一個用臺灣證券交易所 OpenAPI **盤後開放資料**做的股市學習網站：每天收盤後自動更新市場排行，並累積一份白話的股市辭典。

## 架構

```
瀏覽器 → 前端（Vue 3・Cloudflare Pages）→ 後端 API（Express・Render）→ 資料庫（PostgreSQL・Neon）
                                              ↑
                              證交所 OpenAPI（每個交易日收盤後抓一次，由 GitHub Actions 排程觸發）
```

## 資料夾

| 資料夾 | 內容 |
| --- | --- |
| `frontend/` | Vue 3 + Vite 前端 |
| `backend/` | Node.js + Express API、資料表建立腳本、每日抓資料程式 |
| `.github/` | GitHub Actions 排程設定 |
| `docs/` | 需求單、規格文件、設計稿 |

## 聲明

資料來源：臺灣證券交易所 OpenAPI。本網站內容僅供學習，非投資建議。
