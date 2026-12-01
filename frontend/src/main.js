// 前端的入口：建立 Vue 網站、掛上換頁規則和共用樣式
import { createApp } from 'vue';
import App from './App.vue';
import router from './router.js';
import './styles/tokens.css';
import './styles/base.css';

import { setOnExpired } from './auth.js';

// 後台操作時憑證失效（過期或被換掉）：帶著原本的頁面導到登入頁，登入後再回來
// （網址只帶代號 expired，不帶文字，避免有人做出顯示任意文字的連結）
setOnExpired(() => {
  const current = router.currentRoute.value;
  if (current.path === '/login') return;
  router.push({ path: '/login', query: { redirect: current.fullPath, reason: 'expired' } });
});

createApp(App).use(router).mount('#app');
