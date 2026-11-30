<!-- 頁尾：資料來源與非投資建議聲明，每一頁都有 -->
<template>
  <footer class="wrap footer">
    <span>資料來源：臺灣證券交易所 OpenAPI（上市股票，盤後資料）</span>
    <span>本站內容為個人學習筆記，非投資建議</span>
    <RouterLink :to="{ path: '/', hash: '#about' }">關於這個網站</RouterLink>
  </footer>
</template>

<style scoped>
.footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 24px;
  padding-top: 32px;
  padding-bottom: 32px;
  font-size: 13px;
  color: var(--color-muted);
}

.footer a {
  display: inline-flex;
  align-items: center;
  min-height: var(--tap-size);
  color: var(--color-muted);
}
</style>
