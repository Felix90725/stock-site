<!--
  首頁
  1. 主視覺：網站介紹＋加權指數近 20 個交易日走勢（最高、最低、每天的收盤）
  2. 大盤深色橫條：收盤日期、加權指數、成交金額
  3. 今日焦點：成交量第 1、漲幅第 1、今日最強產業
  4. 最新學到的名詞＋最近加入
  5. 關於這個網站
-->
<script setup>
import { computed } from 'vue';
import { apiGet, useApi } from '../api.js';
import { fmtNumber, fmtYi, fmtLots, fmtMonthDay } from '../format.js';
import LoadState from '../components/LoadState.vue';
import ChangeBadge from '../components/ChangeBadge.vue';
import IndexChart from '../components/IndexChart.vue';

const NO_DATA = '第一筆資料將在下一個交易日收盤後出現';

const summary = useApi((signal) => apiGet('/api/market/summary', { signal }));
const history = useApi((signal) => apiGet('/api/market/index-history?days=20', { signal }));
const terms = useApi((signal) => apiGet('/api/terms', { signal }));

const hasMarket = computed(() => Boolean(summary.data.value?.trade_date));
const market = computed(() => summary.data.value?.market ?? null);
const focus = computed(() => summary.data.value?.focus ?? {});

const points = computed(() => history.data.value ?? []);

const latestTerm = computed(() => terms.data.value?.[0] ?? null);
const recentTerms = computed(() => (terms.data.value ?? []).slice(0, 4));
</script>

<template>
  <!-- 1. 主視覺 -->
  <section class="wrap hero">
    <div class="hero-text">
      <span class="tag">一個新手的台股學習筆記</span>
      <h1>從看不懂盤，<br />到<span class="accent">看懂產業</span>。</h1>
      <p class="lead">
        每天收盤後整理台股排行，把學到的名詞寫成白話。這是我學投資的過程，也許也能幫到剛開始的你。
      </p>
      <div class="actions">
        <RouterLink to="/market" class="btn btn-primary">看今日市場</RouterLink>
        <RouterLink to="/terms" class="btn btn-secondary">逛股市辭典</RouterLink>
      </div>
    </div>

    <div class="hero-visual">
      <LoadState :loading="history.loading.value" :slow="history.slow.value" :error="history.error.value" height="320px" />
      <template v-if="!history.loading.value && !history.error.value">
        <div v-if="points.length >= 2" class="chart-card">
          <IndexChart :points="points" />
        </div>
        <p v-else class="notice">{{ NO_DATA }}</p>
      </template>
    </div>
  </section>

  <!-- 2. 大盤深色橫條 -->
  <section class="wrap">
    <LoadState :loading="summary.loading.value" :slow="summary.slow.value" :error="summary.error.value" height="64px" />
    <template v-if="!summary.loading.value && !summary.error.value">
      <div v-if="hasMarket" class="market-bar">
        <span class="bar-date num">{{ summary.data.value.trade_date }} 收盤</span>
        <span class="bar-item">
          加權指數
          <strong class="num">{{ fmtNumber(market?.index_close, 2) }}</strong>
          <ChangeBadge :value="market?.index_change_pct ?? null" />
        </span>
        <span class="bar-item">
          成交金額 <strong class="num">{{ fmtYi(market?.trade_value) }}</strong>
        </span>
        <RouterLink to="/market" class="bar-link">完整排行 →</RouterLink>
      </div>
      <p v-else class="notice">{{ NO_DATA }}</p>
    </template>
  </section>

  <div class="wrap content">
    <!-- 3. 今日焦點 -->
    <section class="block">
      <h2>今日焦點</h2>
      <LoadState :loading="summary.loading.value" :slow="summary.slow.value" :error="summary.error.value" height="140px" />
      <template v-if="!summary.loading.value && !summary.error.value">
        <div v-if="hasMarket" class="focus-grid">
          <RouterLink to="/market" class="focus-card">
            <span class="small muted bold">成交量第 1 名</span>
            <template v-if="focus.top_volume">
              <strong class="focus-name"><span class="num">{{ focus.top_volume.code }}</span> {{ focus.top_volume.name }}</strong>
              <span class="focus-meta">
                <span class="num">{{ fmtLots(focus.top_volume.volume) }}</span>
                <ChangeBadge :value="focus.top_volume.change_pct" />
              </span>
            </template>
            <span v-else class="muted">—</span>
          </RouterLink>

          <RouterLink to="/market" class="focus-card">
            <span class="small muted bold">漲幅第 1 名</span>
            <template v-if="focus.top_gainer">
              <strong class="focus-name"><span class="num">{{ focus.top_gainer.code }}</span> {{ focus.top_gainer.name }}</strong>
              <span class="focus-meta">
                <span>{{ focus.top_gainer.industry }}</span>
                <ChangeBadge :value="focus.top_gainer.change_pct" />
              </span>
            </template>
            <span v-else class="muted">—</span>
          </RouterLink>

          <RouterLink to="/market" class="focus-card">
            <span class="small muted bold">今日最強產業</span>
            <template v-if="focus.top_sector">
              <strong class="focus-name">{{ focus.top_sector.sector }}</strong>
              <span class="focus-meta">
                <ChangeBadge :value="focus.top_sector.change_pct" />
                大盤
                <ChangeBadge :value="market?.index_change_pct ?? null" />
              </span>
            </template>
            <span v-else class="muted">—</span>
          </RouterLink>
        </div>
        <p v-else class="notice">{{ NO_DATA }}</p>
      </template>
    </section>

    <!-- 4. 最新學到的名詞＋最近加入 -->
    <section class="terms-row">
      <LoadState
        v-if="terms.loading.value || terms.error.value"
        class="terms-load"
        :loading="terms.loading.value"
        :slow="terms.slow.value"
        :error="terms.error.value"
        height="280px"
      />
      <template v-else-if="latestTerm">
        <article class="term-card">
          <span class="khaki-tag">最新學到的名詞</span>
          <h2 class="term-name">
            {{ latestTerm.name }}
            <span v-if="latestTerm.english" class="term-en">{{ latestTerm.english }}</span>
          </h2>
          <p class="term-plain">{{ latestTerm.plain }}</p>
          <p v-if="latestTerm.analogy" class="term-analogy">比喻：{{ latestTerm.analogy }}</p>
          <RouterLink :to="`/terms/${latestTerm.id}`" class="term-more">翻開股市辭典 →</RouterLink>
        </article>

        <div class="recent-card">
          <span class="small muted bold">最近加入</span>
          <RouterLink v-for="t in recentTerms" :key="t.id" :to="`/terms/${t.id}`" class="recent-item">
            <span class="recent-name">{{ t.name }}</span>
            <span class="small muted num">{{ fmtMonthDay(t.created_at) }}</span>
          </RouterLink>
        </div>
      </template>
      <p v-else class="notice terms-load">還沒有名詞，第一個名詞很快就會加入</p>
    </section>

    <!-- 5. 關於這個網站 -->
    <section id="about" class="about">
      <div class="avatar" aria-hidden="true">F</div>
      <div class="about-text">
        <h2>關於這個網站</h2>
        <p class="muted">
          我是 Felix，網頁專案 PM。用這個網站記錄自己學投資的過程，也練習把一個網站從零做到上線。
        </p>
        <ul class="tech">
          <li>Vue 3</li>
          <li>Node.js・Express</li>
          <li>PostgreSQL</li>
          <li>證交所 OpenAPI</li>
        </ul>
      </div>
    </section>
  </div>
</template>

<style scoped>
/* 共用小工具 */
.small {
  font-size: 13px;
}

.muted {
  color: var(--color-muted);
}

.bold {
  font-weight: var(--font-weight-bold);
}

.notice {
  margin: 0;
  padding: 24px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
  color: var(--color-muted);
  text-align: center;
}

/* 1. 主視覺 */
.hero {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 48px;
  padding-top: 48px;
  padding-bottom: 56px;
}

.hero-text {
  flex: 1 1 440px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.tag {
  align-self: flex-start;
  padding: 6px 14px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-pill);
  color: var(--color-khaki-ink);
  font-size: 14px;
  font-weight: var(--font-weight-bold);
}

h1 {
  margin: 0;
  font-size: 52px;
  line-height: 1.25;
}

.accent {
  color: var(--color-primary);
}

.lead {
  margin: 0;
  max-width: 460px;
  color: var(--color-muted);
  font-size: 17px;
  line-height: 1.8;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 8px;
}

.btn {
  display: inline-flex;
  align-items: center;
  min-height: 52px;
  padding: 0 28px;
  border-radius: var(--radius-pill);
  font-weight: var(--font-weight-bold);
  text-decoration: none;
}

.btn-primary {
  background: var(--color-primary);
  color: var(--color-surface);
}

.btn-primary:hover {
  background: var(--color-primary-dark);
  color: var(--color-surface);
}

.btn-secondary {
  background: var(--color-surface);
  color: var(--color-ink);
}

.hero-visual {
  flex: 1 1 420px;
  min-width: 0;
}

.chart-card {
  padding: 28px;
  background: var(--color-surface);
  border-radius: var(--radius-card);
}

/* 2. 大盤深色橫條 */
.market-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 36px;
  padding: 18px 28px;
  background: var(--color-ink);
  color: var(--color-surface);
  border-radius: var(--radius-md);
  font-size: 15px;
}

.bar-date {
  color: var(--color-border);
  font-size: 13px;
}

.bar-item {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.bar-item strong {
  font-size: 20px;
}

.bar-link {
  display: inline-flex;
  align-items: center;
  min-height: var(--tap-size);
  margin-left: auto;
  color: var(--color-surface);
  font-size: 14px;
}

.bar-link:hover {
  color: var(--color-primary-tint);
}

/* 內容區 */
.content {
  display: flex;
  flex-direction: column;
  gap: 56px;
  padding-top: 56px;
  padding-bottom: 72px;
}

.block {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.block h2 {
  margin: 0;
  font-size: 28px;
}

/* 3. 今日焦點 */
.focus-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 18px;
}

.focus-card {
  flex: 1 1 240px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 26px;
  background: var(--color-surface);
  border: 1px solid transparent;
  border-radius: var(--radius-md);
  text-decoration: none;
}

.focus-card:hover {
  border-color: var(--color-primary);
  color: var(--color-ink);
}

.focus-name {
  font-size: 22px;
}

.focus-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  color: var(--color-muted);
  font-size: 14px;
}

/* 4. 名詞 */
.terms-row {
  display: flex;
  flex-wrap: wrap;
  align-items: stretch;
  gap: 24px;
}

.terms-load {
  flex: 1 1 100%;
}

.term-card {
  flex: 1 1 420px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 36px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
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

.term-name {
  margin: 0;
  font-size: 36px;
}

.term-en {
  /* 英文太長時整段換到下一行，不要從中間斷開 */
  display: inline-block;
  line-height: 1.4;
  color: var(--color-khaki-ink);
  font-size: 16px;
  font-weight: 500;
}

.term-plain {
  margin: 0;
  font-size: 18px;
  line-height: 1.8;
}

.term-analogy {
  margin: 0;
  padding: 14px 16px;
  background: var(--color-khaki);
  color: var(--color-khaki-ink);
  border-radius: var(--radius-md);
  font-size: 15px;
  line-height: 1.8;
}

.term-more {
  display: inline-flex;
  align-items: center;
  align-self: flex-start;
  min-height: var(--tap-size);
  margin-top: auto;
  color: var(--color-primary);
  font-size: 15px;
  font-weight: var(--font-weight-bold);
}

.recent-card {
  flex: 1 1 280px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 28px;
  background: var(--color-surface);
  border-radius: var(--radius-card);
}

.recent-card > .small {
  margin-bottom: 4px;
}

.recent-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: var(--tap-size);
  padding: 0 14px;
  background: var(--color-bg);
  border-radius: 14px;
  text-decoration: none;
}

.recent-item:hover {
  background: var(--color-primary-tint);
}

.recent-name {
  font-weight: 500;
}

/* 5. 關於這個網站 */
.about {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 28px;
  padding: 32px;
  background: var(--color-surface);
  border-radius: var(--radius-card);
  scroll-margin-top: 16px;
}

.avatar {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 88px;
  height: 88px;
  border-radius: 50%;
  background: var(--color-primary);
  color: var(--color-surface);
  font-size: 36px;
  font-weight: var(--font-weight-bold);
}

.about-text {
  flex: 1 1 400px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.about-text h2 {
  margin: 0;
  font-size: 22px;
}

.about-text p {
  margin: 0;
  line-height: 1.8;
}

.tech {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 13px;
}

.tech li {
  padding: 5px 12px;
  background: var(--color-primary-tint);
  color: var(--color-primary-dark);
  border-radius: var(--radius-pill);
}

/* 手機 */
@media (max-width: 640px) {
  .hero {
    gap: 32px;
    padding-top: 24px;
    padding-bottom: 40px;
  }

  h1 {
    font-size: 36px;
  }

  .chart-card {
    padding: 20px;
  }

  .market-bar {
    padding: 16px 20px;
    gap: 8px 20px;
  }

  .bar-link {
    margin-left: 0;
  }

  .content {
    gap: 40px;
    padding-top: 40px;
    padding-bottom: 48px;
  }

  .term-card,
  .recent-card,
  .about {
    padding: 24px;
  }

  .term-name {
    font-size: 30px;
  }
}
</style>
