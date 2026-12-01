// 跟後端 API 要資料的共用程式
//
//   apiGet('/api/terms')     → 直接拿資料
//   apiRequest('POST', ...)  → 送出資料（登入、新增、編輯、刪除）
//   useApi((signal) => ...)  → 在頁面裡用，會自動記錄「載入中、太慢、失敗」三種狀態

import { ref, shallowRef, watch, onBeforeUnmount } from 'vue';

// 後端網址：本機預設 http://localhost:3000；上線時由 VITE_API_BASE_URL 指定
const BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');

// 超過這個時間還沒回應，就提醒「伺服器正在喚醒」（Render 免費方案閒置會睡著）
const SLOW_AFTER_MS = 3000;

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/**
 * 呼叫後端 API 的共用函式
 *   method  GET、POST、PUT、DELETE
 *   body    要送出的資料（會轉成 JSON）
 *   token   登入憑證；後台 API 才需要
 */
export async function apiRequest(method, path, { body, signal, token } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    signal,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    // 回應不是 JSON，下面依狀態碼處理
  }
  if (!res.ok) {
    const err = new ApiError(res.status, data?.error ?? `HTTP ${res.status}`);
    err.fields = data?.fields ?? null; // 表單哪一格有問題
    throw err;
  }
  return data;
}

export function apiGet(path, { signal } = {}) {
  return apiRequest('GET', path, { signal });
}

/**
 * 在頁面裡載入資料。
 * loader 收到 signal，換頁或重新載入時會取消舊的請求。
 * 有傳 source 時，source 變了就重新載入（例如切換分類、搜尋字）。
 */
export function useApi(loader, source) {
  const data = shallowRef(null);
  const error = ref(null);
  const loading = ref(true);
  const slow = ref(false);
  let controller = null;
  let slowTimer = null;

  async function load() {
    controller?.abort();
    clearTimeout(slowTimer);
    const current = new AbortController();
    controller = current;

    loading.value = true;
    slow.value = false;
    error.value = null;
    slowTimer = setTimeout(() => (slow.value = true), SLOW_AFTER_MS);

    try {
      const result = await loader(current.signal);
      if (!current.signal.aborted) data.value = result;
    } catch (err) {
      if (!current.signal.aborted) error.value = err;
    } finally {
      if (!current.signal.aborted) {
        clearTimeout(slowTimer);
        loading.value = false;
        slow.value = false;
      }
    }
  }

  if (source) watch(source, load, { immediate: true });
  else load();

  onBeforeUnmount(() => {
    controller?.abort();
    clearTimeout(slowTimer);
  });

  return { data, error, loading, slow, reload: load };
}
