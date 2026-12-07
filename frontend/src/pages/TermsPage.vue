<!--
  股市辭典
  - 網址 /terms 是列表；/terms/3 打開第 3 個名詞
  - 分類和搜尋字放在網址後面（例如 /terms?category=2&q=成交），重新整理或分享網址都會保留
  - 電腦：左邊列表、右邊內容；手機：列表在上、內容在下
-->
<script setup>
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { apiGet, useApi, usePublicApi, ApiError } from '../api.js';
import { fmtDate } from '../format.js';
import { SITE_NAME, setPageMeta } from '../site.js';
import LoadState from '../components/LoadState.vue';
import { isLoggedIn } from '../auth.js';

const route = useRoute();
const router = useRouter();

// ---- 網址上的條件 ----
const categoryId = computed(() => {
  const v = String(route.query.category ?? '');
  return /^[1-9]\d{0,8}$/.test(v) ? Number(v) : null;
});
const q = computed(() => String(route.query.q ?? '').trim().slice(0, 50));
const termId = computed(() => String(route.params.id ?? ''));

// 目前的分類與搜尋條件，換名詞時一起帶著
const listQuery = computed(() => {
  const query = {};
  if (categoryId.value) query.category = String(categoryId.value);
  if (q.value) query.q = q.value;
  return query;
});

// ---- 資料 ----
const categories = usePublicApi('/api/categories');

// 列表的 API 路徑；搜尋時不用快照（搜尋字無法事先存好）
const termsPath = computed(() => {
  const qs = new URLSearchParams(listQuery.value).toString();
  return `/api/terms${qs ? `?${qs}` : ''}`;
});
const terms = useApi(
  (signal) => apiGet(termsPath.value, { signal }),
  () => `${categoryId.value}|${q.value}`,
  { snapshot: () => (q.value ? null : termsPath.value) },
);

// 有指定名詞時另外載入；名詞不存在（404）或網址格式不對（400）都當成「找不到」
const detail = useApi(
  async (signal) => {
    if (!termId.value) return null;
    try {
      return await apiGet(`/api/terms/${encodeURIComponent(termId.value)}`, { signal });
    } catch (err) {
      if (err instanceof ApiError && (err.status === 404 || err.status === 400)) return { notFound: true };
      throw err;
    }
  },
  () => termId.value,
  { snapshot: () => (termId.value ? `/api/terms/${encodeURIComponent(termId.value)}` : null) },
);

const categoryList = computed(() => categories.data.value ?? []);
const total = computed(() => categoryList.value.reduce((sum, c) => sum + c.term_count, 0));
const currentCategory = computed(() => categoryList.value.find((c) => c.id === categoryId.value) ?? null);
const list = computed(() => terms.data.value ?? []);

// 點的名詞如果已經在列表裡，直接用列表的資料顯示，不用等後端（畫面不會閃「載入中」）
const fromList = computed(() =>
  termId.value ? (list.value.find((t) => String(t.id) === termId.value) ?? null) : null,
);

// 右邊要顯示哪一個名詞：有指定就用指定的，沒有就顯示列表第一個
const selected = computed(() => {
  if (termId.value) return fromList.value ?? detail.data.value;
  return list.value[0] ?? null;
});

// 右邊的載入狀態
const detailState = computed(() => {
  if (termId.value && !fromList.value) {
    return { loading: detail.loading.value, slow: detail.slow.value, error: detail.error.value };
  }
  return { loading: terms.loading.value, slow: terms.slow.value, error: terms.error.value };
});
const detailReady = computed(() => !detailState.value.loading && !detailState.value.error);
const selectedId = computed(() => (selected.value && !selected.value.notFound ? selected.value.id : null));

const listTitle = computed(() => {
  if (q.value) return `搜尋「${q.value}」・找到 ${list.value.length} 個`;
  return `${currentCategory.value?.name ?? '全部分類'}・依加入日期，新的在上面`;
});

const emptyMessage = computed(() => (q.value ? `找不到「${q.value}」` : '這個分類還沒有名詞'));

// ---- 搜尋框：打字停 0.3 秒後才搜尋，避免每打一個字就問一次後端 ----
const searchText = ref(q.value);
let searchTimer = null;
watch(searchText, (text) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    const value = text.trim().slice(0, 50);
    if (value === q.value) return;
    const query = { ...listQuery.value };
    if (value) query.q = value;
    else delete query.q;
    router.replace({ path: '/terms', query });
  }, 300);
});
// 網址被改（例如按上一頁）時，搜尋框跟著更新
watch(q, (value) => {
  if (value !== searchText.value.trim()) searchText.value = value;
});

function categoryLink(id) {
  const query = {};
  if (id) query.category = String(id);
  if (q.value) query.q = q.value;
  return { path: '/terms', query };
}

// ---- 分頁標題：打開名詞時顯示名詞名稱 ----
watch(
  selected,
  (t) => {
    if (termId.value && t && !t.notFound) {
      setPageMeta(`${t.name}｜股市辭典｜${SITE_NAME}`, t.plain);
    } else if (route.meta.title) {
      setPageMeta(route.meta.title, route.meta.description);
    }
  },
  { immediate: true },
);

// ---- 手機：點了名詞之後，捲到下面的內容 ----
const detailEl = ref(null);
const listEl = ref(null);
let scrollPending = false;

function scrollToDetail() {
  detailEl.value?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function onPickTerm() {
  // 只有內容排在列表下面時（手機）才需要捲動
  const list = listEl.value?.getBoundingClientRect();
  const box = detailEl.value?.getBoundingClientRect();
  if (!list || !box || box.top < list.bottom) return;
  scrollPending = true;
  // 點的是同一個名詞：網址不會變，直接捲
  requestAnimationFrame(() => {
    if (scrollPending && detailReady.value) {
      scrollPending = false;
      scrollToDetail();
    }
  });
}

// 換好名詞、畫面更新之後才捲動
watch(
  [selectedId, detailReady],
  () => {
    if (!scrollPending || !detailReady.value) return;
    scrollPending = false;
    scrollToDetail();
  },
  { flush: 'post' },
);
</script>

<template>
  <div class="wrap terms">
    <!-- 標題＋搜尋 -->
    <section class="head">
      <div class="head-text">
        <h1>股市辭典</h1>
        <p class="muted">
          零基礎也看得懂的股市名詞・目前收錄 <strong class="num">{{ categories.data.value ? total : '—' }}</strong> 個
        </p>
      </div>
      <div class="search">
        <label for="term-search" class="search-label">搜尋名詞</label>
        <div class="search-box">
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-4-4" />
          </svg>
          <input
            id="term-search"
            v-model="searchText"
            type="search"
            maxlength="50"
            autocomplete="off"
            placeholder="中文或英文，例如：成交量、P/E"
          />
        </div>
      </div>
    </section>

    <!-- 分類 -->
    <nav v-if="categories.data.value" class="cats" aria-label="名詞分類">
      <RouterLink
        :to="categoryLink(null)"
        class="cat"
        :class="{ 'is-current': !categoryId }"
        :aria-current="!categoryId ? 'page' : undefined"
      >
        全部 <span class="cat-count num">{{ total }}</span>
      </RouterLink>
      <RouterLink
        v-for="c in categoryList"
        :key="c.id"
        :to="categoryLink(c.id)"
        class="cat"
        :class="{ 'is-current': categoryId === c.id }"
        :aria-current="categoryId === c.id ? 'page' : undefined"
      >
        {{ c.name }} <span class="cat-count num">{{ c.term_count }}</span>
      </RouterLink>
    </nav>
    <LoadState v-else :loading="categories.loading.value" :slow="categories.slow.value" :error="categories.error.value" height="44px" />

    <div class="body">
      <!-- 左：列表 -->
      <section ref="listEl" class="list-card" aria-label="名詞列表">
        <div class="list-head">{{ listTitle }}</div>
        <LoadState :loading="terms.loading.value" :slow="terms.slow.value" :error="terms.error.value" height="240px" bare />
        <template v-if="!terms.loading.value && !terms.error.value">
          <ul v-if="list.length" class="list">
            <li v-for="t in list" :key="t.id">
              <RouterLink
                :to="{ path: `/terms/${t.id}`, query: listQuery }"
                class="item"
                :class="{ 'is-current': t.id === selectedId }"
                :aria-current="t.id === selectedId ? 'true' : undefined"
                @click="onPickTerm"
              >
                <span class="item-name">{{ t.name }}</span>
                <span class="item-cat">{{ t.category_name }}</span>
              </RouterLink>
            </li>
          </ul>
          <p v-else class="list-empty muted">{{ emptyMessage }}</p>
        </template>
      </section>

      <!-- 右：內容 -->
      <!-- 列表是空的、也沒有指定名詞時，右邊不顯示，免得同一句話出現兩次 -->
      <article
        v-if="termId || terms.loading.value || terms.error.value || list.length"
        ref="detailEl"
        class="detail"
        aria-live="polite"
      >
        <LoadState
          :loading="detailState.loading"
          :slow="detailState.slow"
          :error="detailState.error"
          height="320px"
          bare
        />
        <template v-if="detailReady">
          <div v-if="selected?.notFound" class="not-found">
            <p class="muted">找不到這個名詞，可能已經改名或網址打錯了。</p>
            <RouterLink :to="{ path: '/terms', query: listQuery }" class="back">回到名詞列表</RouterLink>
          </div>

          <template v-else-if="selected">
            <div class="detail-top">
              <div class="detail-head">
                <span class="khaki-tag">{{ selected.category_name }}</span>
                <h2>{{ selected.name }}</h2>
                <span v-if="selected.english" class="english">{{ selected.english }}</span>
              </div>
              <!-- 登入後才看得到 -->
              <RouterLink
                v-if="isLoggedIn"
                :to="{ path: '/admin', query: { edit: String(selected.id) } }"
                class="edit-btn"
              >
                編輯
              </RouterLink>
            </div>

            <div class="block">
              <span class="block-label">白話解釋</span>
              <p class="plain">{{ selected.plain }}</p>
            </div>

            <div v-if="selected.analogy" class="analogy">
              <span class="block-label">比喻或例子</span>
              <p>{{ selected.analogy }}</p>
            </div>

            <div class="dates num">
              加入於 {{ fmtDate(selected.created_at) }}・更新於 {{ fmtDate(selected.updated_at) }}
            </div>
          </template>

          <p v-else class="muted detail-empty">{{ emptyMessage }}</p>
        </template>
      </article>
    </div>
  </div>
</template>

<style scoped>
.muted {
  color: var(--color-muted);
}

.terms {
  display: flex;
  flex-direction: column;
  gap: 32px;
  padding-top: 32px;
  padding-bottom: 72px;
}

/* 標題＋搜尋 */
.head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 20px 32px;
}

.head-text {
  flex: 1 1 360px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

h1 {
  margin: 0;
  font-size: 40px;
}

.head-text p {
  margin: 0;
}

.head-text strong {
  color: var(--color-ink);
}

.search {
  flex: 1 1 340px;
  max-width: 440px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.search-label {
  color: var(--color-muted);
  font-size: 13px;
}

.search-box {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 14px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
}

.search-box:focus-within {
  border-color: var(--color-primary);
  outline: 2px solid var(--color-primary-tint);
}

.search-box svg {
  flex-shrink: 0;
  fill: none;
  stroke: var(--color-muted);
  stroke-width: 2;
  stroke-linecap: round;
}

.search-box input {
  flex-grow: 1;
  min-width: 0;
  min-height: var(--tap-size);
  padding: 0;
  background: transparent;
  border: 0;
  outline: none;
  color: var(--color-ink);
  font: inherit;
  font-size: 16px; /* 16px 以上，iPhone 點進去才不會自動放大畫面 */
}

/* 分類 */
.cats {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.cat {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: var(--tap-size);
  padding: 0 16px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-pill);
  font-size: 15px;
  text-decoration: none;
}

.cat:hover {
  border-color: var(--color-primary);
}

.cat.is-current {
  background: var(--color-primary);
  border-color: var(--color-primary);
  color: var(--color-surface);
  font-weight: var(--font-weight-bold);
}

.cat-count {
  opacity: 0.7;
  font-size: 13px;
}

/* 列表＋內容 */
.body {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 28px;
}

.list-card {
  flex: 1 1 280px;
  min-width: 0;
  overflow: hidden;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
}

.list-head {
  padding: 14px 20px;
  border-bottom: 1px solid var(--color-border);
  color: var(--color-muted);
  font-size: 13px;
}

.list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.list li + li {
  border-top: 1px solid var(--color-khaki);
}

.item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 52px;
  padding: 0 20px 0 17px;
  border-left: 3px solid transparent;
  text-decoration: none;
}

/* 滑過：淡藍底＋藍字（藍色代表可以點）；選中的另外有左邊藍線和粗體 */
.item:hover {
  background: var(--color-primary-tint);
  color: var(--color-primary-dark);
}

.item.is-current {
  background: var(--color-primary-tint);
  border-left-color: var(--color-primary);
  color: var(--color-primary-dark);
}

.item.is-current .item-name {
  font-weight: var(--font-weight-bold);
}

.item-cat {
  flex-shrink: 0;
  color: var(--color-muted);
  font-size: 13px;
}

.list-empty {
  margin: 0;
  padding: 32px 20px;
  text-align: center;
}

.detail {
  flex: 2 1 480px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 28px;
  padding: 40px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
  scroll-margin-top: 16px;
}

.detail-top {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 12px;
}

.edit-btn {
  display: inline-flex;
  align-items: center;
  min-height: var(--tap-size);
  padding: 0 18px;
  border: 1px solid var(--color-primary);
  border-radius: var(--radius-pill);
  color: var(--color-primary);
  font-size: 14px;
  text-decoration: none;
}

.edit-btn:hover {
  background: var(--color-primary-tint);
  color: var(--color-primary-dark);
}

.detail-head {
  flex-grow: 1;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.khaki-tag {
  align-self: flex-start;
  padding: 5px 12px;
  background: var(--color-khaki);
  color: var(--color-khaki-ink);
  border-radius: var(--radius-pill);
  font-size: 13px;
  font-weight: var(--font-weight-bold);
}

.detail h2 {
  margin: 0;
  font-size: 40px;
}

.english {
  color: var(--color-muted);
  font-size: 16px;
}

.block {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.block-label {
  color: var(--color-muted);
  font-size: 13px;
  font-weight: var(--font-weight-bold);
  letter-spacing: 0.08em;
}

.plain {
  margin: 0;
  font-size: 19px;
  line-height: 1.8;
  white-space: pre-line;
}

.analogy {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 20px 24px;
  background: var(--color-khaki);
  border-radius: var(--radius-md);
}

.analogy .block-label {
  color: var(--color-khaki-ink);
}

.analogy p {
  margin: 0;
  font-size: 16px;
  line-height: 1.8;
  white-space: pre-line;
}

.dates {
  padding-top: 16px;
  border-top: 1px solid var(--color-khaki);
  color: var(--color-muted);
  font-size: 13px;
}

.detail-empty,
.not-found p {
  margin: 0;
  text-align: center;
}

.not-found {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
}

.back {
  display: inline-flex;
  align-items: center;
  min-height: var(--tap-size);
  padding: 0 24px;
  background: var(--color-primary);
  color: var(--color-surface);
  border-radius: var(--radius-pill);
  font-weight: var(--font-weight-bold);
  text-decoration: none;
}

.back:hover {
  background: var(--color-primary-dark);
  color: var(--color-surface);
}

/* 手機 */
@media (max-width: 640px) {
  .terms {
    gap: 24px;
    padding-top: 16px;
    padding-bottom: 48px;
  }

  h1 {
    font-size: 32px;
  }

  .search {
    max-width: none;
  }

  .cats {
    gap: 8px;
  }

  .cat {
    padding: 0 14px;
  }

  .detail {
    gap: 20px;
    padding: 24px;
  }

  .detail h2 {
    font-size: 30px;
  }

  .plain {
    font-size: 17px;
  }

  .analogy {
    padding: 16px 18px;
  }
}
</style>
