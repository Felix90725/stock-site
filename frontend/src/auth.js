// 前端的登入狀態
//
//   登入憑證存在瀏覽器的 localStorage（關掉瀏覽器也還在），7 天後過期。
//   isLoggedIn  → 現在是不是登入中（導覽列、辭典頁「編輯」按鈕用）
//   adminRequest → 呼叫後台 API；後端說憑證失效（401）時自動登出並回到登入頁

import { reactive, computed } from 'vue';
import { apiRequest, ApiError } from './api.js';

const STORAGE_KEY = 'stock-site-admin';

const state = reactive({ token: null, username: null, expiresAt: null });

// 讀取上次的登入狀態；讀不到（例如無痕模式擋住）就當作沒登入
function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (saved?.token && Date.parse(saved.expiresAt) > Date.now()) Object.assign(state, saved);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // 忽略
  }
}

function save() {
  try {
    if (state.token) localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // 存不了也沒關係，只是重新整理後要再登入
  }
}

load();

export const isLoggedIn = computed(
  () => Boolean(state.token) && Date.parse(state.expiresAt) > Date.now(),
);
export const adminName = computed(() => state.username);

export async function login(username, password) {
  const data = await apiRequest('POST', '/api/auth/login', { body: { username, password } });
  Object.assign(state, { token: data.token, username: data.username, expiresAt: data.expires_at });
  save();
}

export function logout() {
  Object.assign(state, { token: null, username: null, expiresAt: null });
  save();
}

// 憑證失效時要做什麼（由 main.js 設定成「導到登入頁」）
let onExpired = () => {};
export function setOnExpired(fn) {
  onExpired = fn;
}

/** 呼叫後台 API，自動帶上登入憑證 */
export async function adminRequest(method, path, options = {}) {
  if (!isLoggedIn.value) {
    logout();
    onExpired('登入已過期，請重新登入');
    throw new ApiError(401, '登入已過期，請重新登入');
  }
  try {
    return await apiRequest(method, path, { ...options, token: state.token });
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      logout();
      onExpired(err.message);
    }
    throw err;
  }
}

// 別的分頁登入或登出時，這個分頁也跟著更新
window.addEventListener('storage', (event) => {
  if (event.key !== STORAGE_KEY) return;
  Object.assign(state, { token: null, username: null, expiresAt: null });
  load();
});
