// 跟後端 API 要資料的共用程式
//
//   apiGet('/api/terms')     → 直接拿資料
//   apiRequest('POST', ...)  → 送出資料（登入、新增、編輯、刪除）
//   useApi((signal) => ...)  → 在頁面裡用，會自動記錄「載入中、太慢、失敗」三種狀態
//
// 資料快照：公開頁面可以先顯示 /data/snapshot.json 裡存好的資料（每次排程抓完資料後更新），
// 不用等後端醒來；後端回應後再換成最新的。後台、搜尋不用快照。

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

// ---- 資料快照 ----

let snapshotPromise = null;

/** 從快照找某個 API 的回應；沒有快照或沒有這個 API 就回傳 undefined */
async function readSnapshot(path) {
  snapshotPromise ??= fetch('/data/snapshot.json', { cache: 'no-cache' })
    .then((res) => (res.ok ? res.json() : null))
    .then((json) => json?.responses ?? null)
    .catch(() => null);
  const responses = await snapshotPromise;
  return responses && Object.hasOwn(responses, path) ? responses[path] : undefined;
}

/**
 * 在頁面裡載入資料。
 * loader 收到 signal，換頁或重新載入時會取消舊的請求。
 * 有傳 source 時，source 變了就重新載入（例如切換分類、搜尋字）。
 * options.snapshot 傳回這次要用的 API 路徑時，會先顯示快照裡的資料，
 * 後端回應後再換成最新的；後端失敗時就繼續顯示快照，不顯示錯誤。
 */
export function useApi(loader, source, options = {}) {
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

    // 先看快照：有的話馬上顯示，不用等後端
    let shownSnapshot = false;
    const snapshotPath = options.snapshot?.();
    if (snapshotPath) {
      const cached = await readSnapshot(snapshotPath);
      if (current.signal.aborted) return;
      if (cached !== undefined) {
        data.value = cached;
        loading.value = false;
        shownSnapshot = true;
      }
    }
    if (!shownSnapshot) slowTimer = setTimeout(() => (slow.value = true), SLOW_AFTER_MS);

    try {
      const result = await loader(current.signal);
      if (!current.signal.aborted) data.value = result;
    } catch (err) {
      // 已經顯示快照時，後端失敗就繼續顯示快照
      if (!current.signal.aborted && !shownSnapshot) error.value = err;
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

/** 公開頁面最常見的用法：讀一個固定的 API，先顯示快照 */
export function usePublicApi(path) {
  return useApi((signal) => apiGet(path, { signal }), null, { snapshot: () => path });
}
