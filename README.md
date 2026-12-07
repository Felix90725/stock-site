# 股市學習網站

網址：https://stock.felix.dpdns.org（建置中）

一個用臺灣證券交易所**盤後資料**做的股市學習網站：每天收盤後自動更新市場排行，並累積一份白話的股市辭典。

## 架構

```
瀏覽器 → 前端（Vue 3・Cloudflare Pages）→ 後端 API（Express・Render）→ 資料庫（PostgreSQL・Neon）
                                              ↑
                              證交所盤後資料（官網報表優先、OpenAPI 備援，由 GitHub Actions 排程觸發）
```

## 資料夾

| 資料夾 | 內容 |
| --- | --- |
| `frontend/` | Vue 3 + Vite 前端；`public/data/snapshot.json` 是排程自動更新的資料快照，不要手動改 |
| `backend/` | Node.js + Express API、資料表建立腳本、每日抓資料程式 |
| `.github/` | GitHub Actions 排程設定 |
| `docs/` | 需求單、規格文件、設計稿 |

## 管理者密碼

網站只有一個管理者帳號，不存在資料庫，放在環境變數（`ADMIN_USERNAME`、`ADMIN_PASSWORD_HASH`、`JWT_SECRET`）。

**設定或忘記密碼時**（約 2 分鐘）：

1. 在終端機進到 `backend` 資料夾，執行 `npm run hash-password`，輸入新密碼兩次（畫面不會顯示）。
2. 本機：把印出來的 `ADMIN_PASSWORD_HASH='…'` 那一行貼進 `backend/.env`，取代舊的那行，重新啟動後端。
3. 正式網站：到 Render 後台 → 這個服務的 Environment，把 `ADMIN_PASSWORD_HASH` 的值換成印出來的雜湊（不加引號），儲存後 Render 會自動重新部署。

想讓所有已登入的裝置立刻登出（例如懷疑密碼外洩），另外把 `JWT_SECRET` 換成新的值（`openssl rand -hex 32`）。

## 聲明

資料來源：臺灣證券交易所盤後資料。本網站內容僅供學習，非投資建議。
