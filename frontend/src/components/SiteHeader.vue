<!--
  導覽列：網站名稱、三個主頁面、管理者登入
  電腦版：一行排完
  手機版：一行只放網站名稱和「選單」按鈕，點開後才出現連結
-->
<script setup>
import { ref, watch } from 'vue';
import { useRoute, useRouter, isNavigationFailure, NavigationFailureType } from 'vue-router';
import { SITE_NAME } from '../site.js';
import { isLoggedIn, logout } from '../auth.js';

const open = ref(false);
const route = useRoute();
const router = useRouter();

// 登出：先回首頁（後台有沒儲存的內容時會先問），確定離開了才清掉登入憑證
async function onLogout() {
  open.value = false;
  const failure = await router.push('/');
  if (!failure || isNavigationFailure(failure, NavigationFailureType.duplicated)) logout();
}

// 換頁後自動收起選單
watch(() => route.fullPath, () => (open.value = false));
</script>

<template>
  <header class="wrap header">
    <nav class="nav" :class="{ 'is-open': open }" aria-label="主選單" @keydown.esc="open = false">
      <RouterLink to="/" class="brand">
        <!-- 跟瀏覽器分頁的小圖示用同一個檔案，換 logo 只要改 public/favicon.svg -->
        <img class="logo" src="/favicon.svg" alt="" width="30" height="30" />{{ SITE_NAME }}
      </RouterLink>

      <button
        type="button"
        class="menu-btn"
        :aria-expanded="open ? 'true' : 'false'"
        aria-controls="site-menu"
        @click="open = !open"
      >
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
          <template v-if="open">
            <path d="M5 5 L15 15 M15 5 L5 15" />
          </template>
          <template v-else>
            <path d="M3 5 H17 M3 10 H17 M3 15 H17" />
          </template>
        </svg>
        {{ open ? '關閉' : '選單' }}
      </button>

      <div id="site-menu" class="menu">
        <div class="links">
          <RouterLink to="/" class="link" exact-active-class="is-current">首頁</RouterLink>
          <RouterLink to="/market" class="link" active-class="is-current">市場排行</RouterLink>
          <RouterLink to="/terms" class="link" active-class="is-current">股市辭典</RouterLink>
        </div>
        <div v-if="isLoggedIn" class="admin-links">
          <RouterLink to="/admin" class="admin-link" active-class="is-current">後台</RouterLink>
          <button type="button" class="login" @click="onLogout">登出</button>
        </div>
        <RouterLink v-else to="/login" class="login" active-class="is-current">管理者登入</RouterLink>
      </div>
    </nav>
  </header>
</template>

<style scoped>
.header {
  padding-top: 20px;
  padding-bottom: 20px;
}

.nav {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 24px;
  padding: 8px 8px 8px 24px;
  background: var(--color-surface);
  border-radius: var(--radius-card);
  box-shadow: var(--shadow-nav);
}

.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: var(--tap-size);
  font-size: 18px;
  font-weight: var(--font-weight-bold);
  text-decoration: none;
}

.logo {
  width: 30px;
  height: 30px;
}

.menu {
  display: flex;
  flex-grow: 1;
  align-items: center;
  gap: 8px 24px;
}

.links {
  display: flex;
  gap: 6px;
  flex-grow: 1;
  font-size: 15px;
}

.link,
.login {
  display: inline-flex;
  align-items: center;
  min-height: var(--tap-size);
  padding: 0 16px;
  border-radius: var(--radius-pill);
  text-decoration: none;
}

.link.is-current {
  background: var(--color-primary-tint);
  color: var(--color-primary-dark);
  font-weight: var(--font-weight-bold);
}

.login {
  padding: 0 18px;
  background: var(--color-surface);
  color: var(--color-ink);
  font: inherit;
  font-size: 14px;
  border: 1px solid var(--color-border);
  cursor: pointer;
}

.login:hover {
  border-color: var(--color-primary);
  color: var(--color-primary-dark);
}

.login.is-current {
  background: var(--color-primary-tint);
  border-color: var(--color-primary-tint);
  color: var(--color-primary-dark);
  font-weight: var(--font-weight-bold);
}

/* 登入後：「後台」連結＋「登出」按鈕 */
.admin-links {
  display: flex;
  align-items: center;
  gap: 6px;
}

.admin-link {
  display: inline-flex;
  align-items: center;
  min-height: var(--tap-size);
  padding: 0 14px;
  border-radius: var(--radius-pill);
  color: var(--color-primary-dark);
  font-size: 14px;
  font-weight: var(--font-weight-bold);
  text-decoration: none;
}

.admin-link.is-current {
  background: var(--color-primary-tint);
}

/* 「選單」按鈕只在手機出現 */
.menu-btn {
  display: none;
  align-items: center;
  gap: 6px;
  min-height: var(--tap-size);
  margin-left: auto;
  padding: 0 16px;
  background: var(--color-surface);
  color: var(--color-ink);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-pill);
  font: inherit;
  font-size: 14px;
  cursor: pointer;
}

.menu-btn svg {
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
}

@media (max-width: 640px) {
  .nav {
    padding: 8px 8px 8px 16px;
  }

  .menu-btn {
    display: inline-flex;
  }

  /* 選單收起時藏起來，點開後在下面直排 */
  .menu {
    display: none;
    flex-basis: 100%;
    flex-direction: column;
    align-items: stretch;
    gap: 8px;
    padding: 4px 0 8px;
  }

  .is-open .menu {
    display: flex;
  }

  .links {
    flex-direction: column;
    gap: 4px;
  }

  .link,
  .login,
  .admin-link {
    padding: 0 16px;
    font-size: 16px;
  }

  .admin-links {
    flex-direction: column;
    align-items: stretch;
    gap: 8px;
  }
}
</style>
