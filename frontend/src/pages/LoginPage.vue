<!--
  管理者登入
  - 欄位沒填：紅框＋下方提示，不送出
  - 帳號或密碼錯：「帳號或密碼錯誤，請再試一次」；連錯 5 次：「嘗試太多次，請 N 分鐘後再試」
  - 成功：回到原本要去的頁面（預設後台）
-->
<script setup>
import { ref, computed, onBeforeUnmount } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { login } from '../auth.js';
import { ApiError } from '../api.js';

const route = useRoute();
const router = useRouter();

const username = ref('');
const password = ref('');
const fieldErrors = ref({});
const message = ref(route.query.reason === 'expired' ? '登入已過期，請重新登入' : '');
const submitting = ref(false);
const slow = ref(false);
let slowTimer = null;

// 登入後要回去的頁面：只接受本站的路徑，避免被導到別的網站
const redirectTo = computed(() => {
  const r = String(route.query.redirect ?? '');
  return r.startsWith('/') && !r.startsWith('//') && !r.startsWith('/login') ? r : '/admin';
});

async function submit() {
  const errors = {};
  if (!username.value.trim()) errors.username = '請輸入帳號';
  if (!password.value) errors.password = '請輸入密碼';
  fieldErrors.value = errors;
  message.value = '';
  if (Object.keys(errors).length) return;

  submitting.value = true;
  slowTimer = setTimeout(() => (slow.value = true), 3000);
  try {
    await login(username.value.trim(), password.value);
    router.replace(redirectTo.value);
  } catch (err) {
    password.value = '';
    if (err instanceof ApiError && err.status > 0) message.value = err.message;
    else message.value = '伺服器暫時連不上，請稍後再試';
  } finally {
    clearTimeout(slowTimer);
    submitting.value = false;
    slow.value = false;
  }
}

onBeforeUnmount(() => clearTimeout(slowTimer));
</script>

<template>
  <div class="wrap login">
    <form class="card" novalidate @submit.prevent="submit">
      <div class="head">
        <span class="mark" aria-hidden="true"></span>
        <h1>管理者登入</h1>
        <p>登入後可以新增、編輯股市辭典</p>
      </div>

      <div class="field">
        <label for="login-username">帳號</label>
        <input
          id="login-username"
          v-model="username"
          type="text"
          autocomplete="username"
          autocapitalize="off"
          spellcheck="false"
          maxlength="100"
          :class="{ 'is-invalid': fieldErrors.username }"
          :aria-invalid="fieldErrors.username ? 'true' : undefined"
          aria-describedby="login-username-error"
        />
        <span v-if="fieldErrors.username" id="login-username-error" class="field-error">{{ fieldErrors.username }}</span>
      </div>

      <div class="field">
        <label for="login-password">密碼</label>
        <input
          id="login-password"
          v-model="password"
          type="password"
          autocomplete="current-password"
          maxlength="200"
          :class="{ 'is-invalid': fieldErrors.password }"
          :aria-invalid="fieldErrors.password ? 'true' : undefined"
          aria-describedby="login-password-error"
        />
        <span v-if="fieldErrors.password" id="login-password-error" class="field-error">{{ fieldErrors.password }}</span>
      </div>

      <div v-if="message" class="alert" role="alert">{{ message }}</div>
      <p v-else-if="slow" class="slow" role="status">伺服器正在喚醒，約需 1 分鐘</p>

      <button type="submit" class="submit" :disabled="submitting">
        {{ submitting ? '登入中…' : '登入' }}
      </button>
      <RouterLink to="/" class="back">← 回首頁</RouterLink>
    </form>
  </div>
</template>

<style scoped>
.login {
  display: flex;
  justify-content: center;
  padding-top: 40px;
  padding-bottom: 64px;
}

.card {
  display: flex;
  flex-direction: column;
  gap: 18px;
  width: 100%;
  max-width: 400px;
  padding: 40px 36px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
}

.head {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  margin-bottom: 8px;
  text-align: center;
}

.mark {
  width: 48px;
  height: 48px;
  margin-bottom: 8px;
  border-radius: var(--radius-md);
  background: var(--color-primary);
}

h1 {
  margin: 0;
  font-size: 26px;
}

.head p {
  margin: 0;
  color: var(--color-muted);
  font-size: 14px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

label {
  font-size: 14px;
  font-weight: 500;
}

input {
  min-height: var(--tap-size);
  padding: 0 14px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  color: var(--color-ink);
  font: inherit;
  font-size: 16px; /* 16px 以上，iPhone 點進去才不會自動放大畫面 */
}

input:focus {
  border-color: var(--color-primary);
  outline: 2px solid var(--color-primary-tint);
}

input.is-invalid {
  border-color: var(--color-danger);
}

.field-error {
  color: var(--color-danger);
  font-size: 13px;
}

.alert {
  padding: 10px 12px;
  background: var(--color-danger-bg);
  color: var(--color-danger);
  border-radius: var(--radius-sm);
  font-size: 14px;
}

.slow {
  margin: 0;
  color: var(--color-muted);
  font-size: 14px;
  text-align: center;
}

.submit {
  min-height: 48px;
  padding: 0 24px;
  background: var(--color-primary);
  color: var(--color-surface);
  border: 0;
  border-radius: var(--radius-pill);
  font: inherit;
  font-weight: var(--font-weight-bold);
  cursor: pointer;
}

.submit:hover:not(:disabled) {
  background: var(--color-primary-dark);
}

.submit:disabled {
  opacity: 0.7;
  cursor: progress;
}

.back {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: var(--tap-size);
  color: var(--color-muted);
  font-size: 14px;
}

@media (max-width: 480px) {
  .login {
    padding-top: 16px;
  }

  .card {
    padding: 28px 20px;
  }
}
</style>
