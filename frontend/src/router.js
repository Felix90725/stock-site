// 換頁規則（Vue Router）：哪個網址顯示哪一頁，以及每頁的分頁標題和介紹
import { createRouter, createWebHistory } from 'vue-router';
import { SITE_NAME, setPageMeta } from './site.js';
import HomePage from './pages/HomePage.vue';
import MarketPage from './pages/MarketPage.vue';
import TermsPage from './pages/TermsPage.vue';
import LoginPage from './pages/LoginPage.vue';
import AdminPage from './pages/AdminPage.vue';
import { isLoggedIn } from './auth.js';
import NotFoundPage from './pages/NotFoundPage.vue';

const routes = [
  { path: '/', component: HomePage, meta: { title: `${SITE_NAME}｜台股新手的學習筆記` } },
  {
    path: '/market',
    component: MarketPage,
    meta: { title: `市場排行｜${SITE_NAME}`, description: '台股上市公司每日收盤後的成交量前 5、漲幅前 5，以及各產業漲跌排行。' },
  },
  {
    // /terms 是列表，/terms/3 是打開第 3 個名詞
    path: '/terms/:id?',
    component: TermsPage,
    meta: { title: `股市辭典｜${SITE_NAME}`, description: '用白話和生活比喻解釋股市名詞，依分類瀏覽或直接搜尋。' },
  },
  { path: '/login', component: LoginPage, meta: { title: `管理者登入｜${SITE_NAME}` } },
  // 後台：要登入才看得到
  { path: '/admin', component: AdminPage, meta: { title: `後台｜${SITE_NAME}`, requiresAuth: true } },
  { path: '/:pathMatch(.*)*', component: NotFoundPage, meta: { title: `找不到這個頁面｜${SITE_NAME}` } },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, from, saved) {
    if (saved) return saved;
    // 在股市辭典裡換名詞、換分類、搜尋時，停在原本的位置，不跳回最上面
    if (to.path.startsWith('/terms') && from.path.startsWith('/terms')) return false;
    // 後台裡切換名詞也一樣
    if (to.path === '/admin' && from.path === '/admin') return false;
    if (to.hash) return { el: to.hash };
    return { top: 0 };
  },
});

// 換頁前檢查：沒登入不能進後台；已經登入就不用再看登入頁
router.beforeEach((to) => {
  if (to.meta.requiresAuth && !isLoggedIn.value) {
    return { path: '/login', query: { redirect: to.fullPath } };
  }
  if (to.path === '/login' && isLoggedIn.value) return { path: '/admin' };
  return true;
});

// 換頁後更新瀏覽器分頁的標題和介紹（頁面也可以自己再改，例如名詞詳細頁）
router.afterEach((to) => {
  // 名詞詳細頁（/terms/3）由頁面自己設定標題，才能顯示名詞名稱
  if (to.path.startsWith('/terms/') && to.params.id) return;
  setPageMeta(to.meta.title, to.meta.description);
});

export default router;
