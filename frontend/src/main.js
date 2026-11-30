// 前端的入口：建立 Vue 網站、掛上換頁規則和共用樣式
import { createApp } from 'vue';
import App from './App.vue';
import router from './router.js';
import './styles/tokens.css';
import './styles/base.css';

createApp(App).use(router).mount('#app');
