<!--
  後台：股市辭典管理（要登入）
  - 網址 /admin 是新增；/admin?edit=3 是編輯第 3 個名詞（辭典頁的「編輯」按鈕會帶過來）
  - 左邊名詞列表、右邊表單；手機改上下排
  - 刪除：先跳出確認「確定刪除「xx」？刪除後無法復原」，確定後直接刪除
  - 還沒儲存就要切換或離開時，會先問一次
-->
<script setup>
import { computed, reactive, ref, watch, nextTick, onBeforeUnmount } from 'vue';
import { useRoute, useRouter, onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router';
import { apiGet, useApi, ApiError } from '../api.js';
import { adminRequest } from '../auth.js';
import { fmtMonthDay } from '../format.js';
import LoadState from '../components/LoadState.vue';

const route = useRoute();
const router = useRouter();

// 欄位字數上限（跟後端一樣）
const LIMITS = { name: 30, english: 100, plain: 500, analogy: 500 };

// ---- 資料 ----
const categories = useApi((signal) => apiGet('/api/categories', { signal }));
const terms = useApi((signal) => apiGet('/api/terms', { signal }));
const list = computed(() => terms.data.value ?? []);

// ---- 目前在新增還是編輯 ----
const editId = computed(() => {
  const v = String(route.query.edit ?? '');
  return /^[1-9]\d{0,8}$/.test(v) ? Number(v) : null;
});
const editing = computed(() => (editId.value ? list.value.find((t) => t.id === editId.value) ?? null : null));
const editMissing = computed(() => Boolean(editId.value) && terms.data.value && !editing.value);

// ---- 表單 ----
const empty = () => ({ name: '', category_id: '', english: '', plain: '', analogy: '' });
const form = reactive(empty());
let original = empty(); // 用來判斷「改了沒儲存」
const fieldErrors = ref({});
const notice = ref(null); // { type: 'success' | 'error', text }
const saving = ref(false);
const deleting = ref(false);

function fillForm(term) {
  const values = term
    ? {
        name: term.name,
        category_id: String(term.category_id),
        english: term.english ?? '',
        plain: term.plain,
        analogy: term.analogy ?? '',
      }
    : empty();
  Object.assign(form, values);
  original = { ...values };
  fieldErrors.value = {};
}

const dirty = computed(() => Object.keys(form).some((k) => String(form[k]).trim() !== String(original[k]).trim()));

// 網址換成別的名詞（或新增）、或列表載入完成時，表單跟著換
watch([editId, () => terms.data.value], () => fillForm(editing.value), { immediate: true });

function confirmLeave() {
  return !dirty.value || window.confirm('還沒儲存，確定要離開嗎？');
}

let skipGuard = false;
// 離開後台時要問；在後台裡切換名詞（只改 ?edit=）也要問
onBeforeRouteLeave(() => skipGuard || confirmLeave());
onBeforeRouteUpdate((to, from) => {
  if (skipGuard || to.query.edit === from.query.edit) return true;
  return confirmLeave();
});

// 重新整理或關掉分頁時，瀏覽器也會提醒
function onBeforeUnload(event) {
  if (!dirty.value) return;
  event.preventDefault();
  event.returnValue = '';
}
window.addEventListener('beforeunload', onBeforeUnload);
onBeforeUnmount(() => window.removeEventListener('beforeunload', onBeforeUnload));

function goTo(id) {
  notice.value = null;
  return router.push({ path: '/admin', query: id ? { edit: String(id) } : {} });
}

// 不經過「還沒儲存」的確認，直接換網址（儲存、刪除成功之後用）
async function goToQuietly(id) {
  skipGuard = true;
  try {
    await router.replace({ path: '/admin', query: id ? { edit: String(id) } : {} });
  } finally {
    skipGuard = false;
  }
}

// ---- 檢查欄位 ----
function validate() {
  const errors = {};
  if (!form.name.trim()) errors.name = '請填寫名詞';
  if (!form.category_id) errors.category_id = '請選擇分類';
  if (!form.plain.trim()) errors.plain = '請填寫白話解釋';
  for (const [key, max] of Object.entries(LIMITS)) {
    if (form[key].trim().length > max && !errors[key]) errors[key] = `最多 ${max} 個字`;
  }
  return errors;
}

async function focusFirstError() {
  await nextTick();
  document.querySelector('.admin-form .is-invalid')?.focus();
}

// ---- 儲存 ----
async function save() {
  notice.value = null;
  fieldErrors.value = validate();
  if (Object.keys(fieldErrors.value).length) return focusFirstError();

  const body = {
    name: form.name.trim(),
    category_id: Number(form.category_id),
    english: form.english.trim(),
    plain: form.plain.trim(),
    analogy: form.analogy.trim(),
  };

  saving.value = true;
  try {
    const saved = editing.value
      ? await adminRequest('PUT', `/api/admin/terms/${editing.value.id}`, { body })
      : await adminRequest('POST', '/api/admin/terms', { body });
    original = { ...form }; // 已儲存，不算「改了沒存」
    await terms.reload();
    await goToQuietly(saved.id);
    fillForm(list.value.find((t) => t.id === saved.id) ?? saved);
    notice.value = { type: 'success', text: `已儲存「${saved.name}」` };
  } catch (err) {
    if (err instanceof ApiError && err.fields) {
      fieldErrors.value = err.fields;
      focusFirstError();
    } else if (!(err instanceof ApiError && err.status === 401)) {
      notice.value = { type: 'error', text: err instanceof ApiError && err.status > 0 ? err.message : '儲存失敗，請稍後再試' };
    }
  } finally {
    saving.value = false;
  }
}

// ---- 刪除 ----
async function remove() {
  const term = editing.value;
  if (!term) return;
  if (!window.confirm(`確定刪除「${term.name}」？刪除後無法復原`)) return;

  deleting.value = true;
  notice.value = null;
  try {
    await adminRequest('DELETE', `/api/admin/terms/${term.id}`);
    original = { ...form };
    await terms.reload();
    await goToQuietly(null);
    fillForm(null);
    notice.value = { type: 'success', text: `已刪除「${term.name}」` };
  } catch (err) {
    if (!(err instanceof ApiError && err.status === 401)) {
      notice.value = { type: 'error', text: err instanceof ApiError && err.status > 0 ? err.message : '刪除失敗，請稍後再試' };
    }
  } finally {
    deleting.value = false;
  }
}

// ---- 取消：編輯中就恢復原本內容，新增中就清空 ----
function cancel() {
  if (dirty.value && !window.confirm('確定要放棄這次的修改嗎？')) return;
  fillForm(editing.value);
  notice.value = null;
}

// 手機：點「編輯」後捲到表單
const formEl = ref(null);
const listEl = ref(null);
async function pick(id) {
  const listBox = listEl.value?.getBoundingClientRect();
  const formBox = formEl.value?.getBoundingClientRect();
  const stacked = listBox && formBox && formBox.top >= listBox.bottom; // 表單排在列表下面（手機）
  await goTo(id);
  if (stacked && route.query.edit === String(id)) {
    await nextTick();
    formEl.value?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

const count = (key) => `${form[key].trim().length} / ${LIMITS[key]}`;
</script>

<template>
  <div class="wrap admin">
    <!-- 側邊選單 -->
    <aside class="side" aria-label="後台選單">
      <span class="side-title">內容管理</span>
      <RouterLink to="/admin" class="side-link is-current" aria-current="page">股市辭典</RouterLink>
      <span class="side-later">之後新增的內容放這裡</span>
    </aside>

    <div class="main">
      <div class="head">
        <h1>股市辭典</h1>
        <p class="muted">在列表按「編輯」修改名詞；按「新增名詞」會清空表單。</p>
      </div>

      <div class="cols">
        <!-- 名詞列表 -->
        <section ref="listEl" class="card list-card" aria-label="名詞管理">
          <div class="list-head">
            <h2>名詞管理</h2>
            <button type="button" class="btn btn-primary btn-small" @click="goTo(null)">＋ 新增名詞</button>
          </div>

          <div v-if="notice" class="notice" :class="`is-${notice.type}`" role="status">{{ notice.text }}</div>

          <LoadState :loading="terms.loading.value" :slow="terms.slow.value" :error="terms.error.value" height="200px" bare />
          <template v-if="!terms.loading.value && !terms.error.value">
            <ul v-if="list.length" class="rows">
              <li v-for="t in list" :key="t.id" class="row" :class="{ 'is-current': t.id === editId }">
                <span class="row-name">
                  {{ t.name }}<span class="row-cat">・{{ t.category_name }}</span>
                </span>
                <span class="row-date num">{{ fmtMonthDay(t.updated_at) }} 更新</span>
                <button type="button" class="row-edit" :aria-label="`編輯「${t.name}」`" @click="pick(t.id)">編輯</button>
              </li>
            </ul>
            <p v-else class="muted empty">還沒有名詞，按「＋ 新增名詞」加入第一個。</p>
          </template>
        </section>

        <!-- 表單 -->
        <section ref="formEl" class="form-col">
          <form class="card admin-form" novalidate @submit.prevent="save">
            <h2>{{ editing ? `編輯「${editing.name}」` : '新增名詞' }}</h2>
            <p v-if="editMissing" class="notice is-error">找不到這個名詞，可能已經被刪除，現在是新增模式。</p>

            <div class="field">
              <label for="f-name">名詞 <span class="req" aria-hidden="true">*</span></label>
              <input
                id="f-name"
                v-model="form.name"
                type="text"
                placeholder="例：成交量"
                :maxlength="LIMITS.name"
                required
                :class="{ 'is-invalid': fieldErrors.name }"
                :aria-invalid="fieldErrors.name ? 'true' : undefined"
                aria-describedby="f-name-error"
              />
              <span v-if="fieldErrors.name" id="f-name-error" class="field-error">{{ fieldErrors.name }}</span>
            </div>

            <div class="field">
              <label for="f-cat">分類 <span class="req" aria-hidden="true">*</span></label>
              <select
                id="f-cat"
                v-model="form.category_id"
                required
                :class="{ 'is-invalid': fieldErrors.category_id }"
                :aria-invalid="fieldErrors.category_id ? 'true' : undefined"
                aria-describedby="f-cat-error"
              >
                <option value="" disabled>請選擇分類</option>
                <option v-for="c in categories.data.value ?? []" :key="c.id" :value="String(c.id)">{{ c.name }}</option>
              </select>
              <span v-if="fieldErrors.category_id" id="f-cat-error" class="field-error">{{ fieldErrors.category_id }}</span>
            </div>

            <div class="field">
              <label for="f-en">英文</label>
              <input
                id="f-en"
                v-model="form.english"
                type="text"
                placeholder="例：Trading Volume"
                :maxlength="LIMITS.english"
                :class="{ 'is-invalid': fieldErrors.english }"
                aria-describedby="f-en-error"
              />
              <span v-if="fieldErrors.english" id="f-en-error" class="field-error">{{ fieldErrors.english }}</span>
            </div>

            <div class="field">
              <label for="f-plain">白話解釋 <span class="req" aria-hidden="true">*</span></label>
              <textarea
                id="f-plain"
                v-model="form.plain"
                rows="3"
                placeholder="零基礎也看得懂的一兩句"
                :maxlength="LIMITS.plain"
                required
                :class="{ 'is-invalid': fieldErrors.plain }"
                :aria-invalid="fieldErrors.plain ? 'true' : undefined"
                aria-describedby="f-plain-error"
              ></textarea>
              <span class="field-foot">
                <span v-if="fieldErrors.plain" id="f-plain-error" class="field-error">{{ fieldErrors.plain }}</span>
                <span class="counter num">{{ count('plain') }}</span>
              </span>
            </div>

            <div class="field">
              <label for="f-ex">比喻或例子</label>
              <textarea
                id="f-ex"
                v-model="form.analogy"
                rows="3"
                placeholder="生活化的比喻或實際例子"
                :maxlength="LIMITS.analogy"
                :class="{ 'is-invalid': fieldErrors.analogy }"
                aria-describedby="f-ex-error"
              ></textarea>
              <span class="field-foot">
                <span v-if="fieldErrors.analogy" id="f-ex-error" class="field-error">{{ fieldErrors.analogy }}</span>
                <span class="counter num">{{ count('analogy') }}</span>
              </span>
            </div>

            <div class="actions">
              <button
                v-if="editing"
                type="button"
                class="btn btn-danger"
                :disabled="saving || deleting"
                @click="remove"
              >
                {{ deleting ? '刪除中…' : '刪除' }}
              </button>
              <span class="spacer"></span>
              <button type="button" class="btn btn-secondary" :disabled="saving || deleting" @click="cancel">取消</button>
              <button type="submit" class="btn btn-primary" :disabled="saving || deleting">
                {{ saving ? '儲存中…' : '儲存' }}
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.muted {
  color: var(--color-muted);
}

.admin {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 8px 24px;
  padding-top: 32px;
  padding-bottom: 72px;
}

/* 側邊選單 */
.side {
  flex: 0 0 200px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.side-title {
  padding: 0 12px 8px;
  color: var(--color-muted);
  font-size: 12px;
  letter-spacing: 0.1em;
}

.side-link {
  display: flex;
  align-items: center;
  min-height: var(--tap-size);
  padding: 0 12px;
  border-radius: var(--radius-sm);
  text-decoration: none;
}

.side-link.is-current {
  background: var(--color-primary-tint);
  color: var(--color-primary);
  font-weight: var(--font-weight-bold);
}

.side-later {
  padding: 12px;
  border: 1px dashed var(--color-border);
  border-radius: var(--radius-sm);
  color: var(--color-muted);
  font-size: 14px;
}

.main {
  flex: 1 1 560px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.head {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

h1 {
  margin: 0;
  font-size: 34px;
}

.head p {
  margin: 0;
}

.cols {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 28px;
}

.card {
  display: flex;
  flex-direction: column;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
}

.card h2 {
  margin: 0;
  font-size: 22px;
}

/* 名詞列表 */
.list-card {
  flex: 1 1 300px;
  min-width: 0;
  gap: 8px;
  padding: 24px;
}

.list-head {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 8px;
}

.list-head h2 {
  flex-grow: 1;
}

.rows {
  margin: 0;
  padding: 0;
  list-style: none;
}

.row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 4px 8px;
  margin: 0 -8px;
  border-bottom: 1px solid var(--color-khaki);
  border-radius: var(--radius-sm);
}

.row:last-child {
  border-bottom: 0;
}

.row.is-current {
  background: var(--color-primary-tint);
}

.row-name {
  flex-grow: 1;
  min-width: 0;
  font-weight: 500;
}

.row-cat {
  color: var(--color-muted);
  font-size: 13px;
  font-weight: 400;
}

.row-date {
  flex-shrink: 0;
  color: var(--color-muted);
  font-size: 13px;
}

.row-edit {
  flex-shrink: 0;
  min-height: var(--tap-size);
  padding: 0 8px;
  background: none;
  border: 0;
  color: var(--color-primary);
  font: inherit;
  font-size: 14px;
  text-decoration: underline;
  cursor: pointer;
}

.row-edit:hover {
  color: var(--color-primary-dark);
}

.empty {
  margin: 0;
  padding: 24px 0;
  text-align: center;
}

/* 提示 */
.notice {
  margin: 0;
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  font-size: 14px;
}

.notice.is-success {
  background: var(--color-success-bg);
  color: var(--color-success);
}

.notice.is-error {
  background: var(--color-danger-bg);
  color: var(--color-danger);
}

/* 表單 */
.form-col {
  flex: 1.4 1 360px;
  min-width: 0;
  scroll-margin-top: 16px;
}

.admin-form {
  gap: 18px;
  padding: 28px;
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

.req {
  color: var(--color-danger);
}

input,
select,
textarea {
  padding: 10px 14px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  color: var(--color-ink);
  font: inherit;
  font-size: 16px; /* 16px 以上，iPhone 點進去才不會自動放大畫面 */
}

input,
select {
  min-height: var(--tap-size);
}

textarea {
  min-height: 96px;
  line-height: 1.7;
  resize: vertical;
}

input:focus,
select:focus,
textarea:focus {
  border-color: var(--color-primary);
  outline: 2px solid var(--color-primary-tint);
}

.is-invalid {
  border-color: var(--color-danger);
}

.field-foot {
  display: flex;
  justify-content: space-between;
  gap: 12px;
}

.field-error {
  color: var(--color-danger);
  font-size: 13px;
}

.counter {
  margin-left: auto;
  color: var(--color-muted);
  font-size: 12px;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-top: 4px;
}

.spacer {
  flex-grow: 1;
}

/* 按鈕 */
.btn {
  min-height: 48px;
  padding: 0 24px;
  border-radius: var(--radius-pill);
  font: inherit;
  font-weight: var(--font-weight-bold);
  cursor: pointer;
}

.btn:disabled {
  opacity: 0.6;
  cursor: progress;
}

.btn-small {
  min-height: var(--tap-size);
  padding: 0 16px;
  font-size: 14px;
}

.btn-primary {
  background: var(--color-primary);
  color: var(--color-surface);
  border: 0;
}

.btn-primary:hover:not(:disabled) {
  background: var(--color-primary-dark);
}

.btn-secondary {
  background: var(--color-surface);
  color: var(--color-ink);
  border: 1px solid var(--color-border);
  font-weight: 400;
}

.btn-secondary:hover:not(:disabled) {
  border-color: var(--color-primary);
}

.btn-danger {
  background: var(--color-surface);
  color: var(--color-danger);
  border: 1px solid var(--color-danger);
  font-weight: 400;
}

.btn-danger:hover:not(:disabled) {
  background: var(--color-danger-bg);
}

/* 手機 */
@media (max-width: 760px) {
  .admin {
    padding-top: 16px;
    padding-bottom: 48px;
  }

  /* 側邊選單改成標題上方的一行 */
  .side {
    flex: 1 1 100%;
    flex-direction: row;
    flex-wrap: wrap;
    align-items: center;
  }

  .side-title {
    padding: 0 4px 0 0;
  }

  .side-later {
    display: none;
  }

  h1 {
    font-size: 28px;
  }

  .list-card,
  .admin-form {
    padding: 20px;
  }
}
</style>
