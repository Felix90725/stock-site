<!--
  市場排行
  1. 標題＋收盤日期與加權指數
  2. 成交量前 5 名、漲幅前 5 名（只算上市公司）
  3. 產業漲跌排行：以中線分左右，右紅（漲）左綠（跌），由漲到跌
  4. 即將推出：率先反彈趨勢（顯示已累積幾個交易日）
-->
<script setup>
import { computed } from 'vue';
import { apiGet, useApi } from '../api.js';
import { fmtNumber, fmtPct, direction } from '../format.js';
import LoadState from '../components/LoadState.vue';
import ChangeBadge from '../components/ChangeBadge.vue';

const NO_DATA = '第一筆資料將在下一個交易日收盤後出現';

const summary = useApi((signal) => apiGet('/api/market/summary', { signal }));
const rankings = useApi((signal) => apiGet('/api/market/rankings', { signal }));
const sectors = useApi((signal) => apiGet('/api/market/sectors', { signal }));
const days = useApi((signal) => apiGet('/api/market/days-count', { signal }));

const market = computed(() => summary.data.value?.market ?? null);
const marketDir = computed(() => direction(market.value?.index_change_pct ?? null));

const byVolume = computed(() => rankings.data.value?.by_volume ?? []);
const byGain = computed(() => rankings.data.value?.by_gain ?? []);
const hasRankings = computed(() => Boolean(rankings.data.value?.trade_date));

const sectorList = computed(() => sectors.data.value?.sectors ?? []);
const hasSectors = computed(() => Boolean(sectors.data.value?.trade_date) && sectorList.value.length > 0);

// 長條的長度：漲跌幅最大的那個產業畫滿半邊，其他依比例
const maxAbs = computed(() =>
  Math.max(...sectorList.value.map((s) => Math.abs(s.change_pct ?? 0)), 0.01),
);
function barWidth(pct) {
  if (pct === null || pct === undefined || pct === 0) return '0%';
  return `${Math.max((Math.abs(pct) / maxAbs.value) * 100, 2)}%`;
}

// 依今天大盤漲或跌，換一句看圖的提示
const sectorHint = computed(() =>
  marketDir.value === 'up'
    ? '大盤上漲的日子，排在中線左邊的就是逆勢下跌的產業'
    : '大盤下跌的日子，排在中線右邊的就是逆勢上漲的產業',
);
</script>

<template>
  <div class="wrap market">
    <!-- 1. 標題＋大盤 -->
    <section class="head">
      <div class="head-text">
        <h1>市場排行</h1>
        <p class="muted">每個交易日收盤後更新・資料來源：臺灣證券交易所</p>
      </div>
      <div v-if="summary.data.value?.trade_date && market" class="index-pill">
        <span class="pill-date num">{{ summary.data.value.trade_date }} 收盤</span>
        <span class="pill-index">
          加權指數 <strong class="num">{{ fmtNumber(market.index_close, 2) }}</strong>
          <ChangeBadge :value="market.index_change_pct ?? null" />
        </span>
      </div>
    </section>

    <!-- 2. 兩張排行表 -->
    <LoadState :loading="rankings.loading.value" :slow="rankings.slow.value" :error="rankings.error.value" height="320px" />
    <template v-if="!rankings.loading.value && !rankings.error.value">
      <div v-if="hasRankings" class="tables">
        <section class="card">
          <h2>成交量前 5 名</h2>
          <p class="sub muted">今天最多人在買賣的股票</p>
          <div class="table-scroll">
            <table class="num">
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">股票</th>
                  <th scope="col" class="right">收盤</th>
                  <th scope="col">漲跌</th>
                  <th scope="col" class="right">成交量（張）</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in byVolume" :key="r.code">
                  <td class="muted">{{ r.rank }}</td>
                  <td><strong>{{ r.code }}</strong> {{ r.name }}</td>
                  <td class="right">{{ fmtNumber(r.close, 2) }}</td>
                  <td><ChangeBadge :value="r.change_pct" /></td>
                  <td class="right">{{ fmtNumber(r.volume) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section class="card">
          <h2>漲幅前 5 名</h2>
          <p class="sub muted">今天漲最多的股票</p>
          <div class="table-scroll">
            <table class="num">
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">股票</th>
                  <th scope="col" class="right">收盤</th>
                  <th scope="col">漲幅</th>
                  <th scope="col" class="right">產業</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in byGain" :key="r.code">
                  <td class="muted">{{ r.rank }}</td>
                  <td><strong>{{ r.code }}</strong> {{ r.name }}</td>
                  <td class="right">{{ fmtNumber(r.close, 2) }}</td>
                  <td><ChangeBadge :value="r.change_pct" /></td>
                  <td class="right muted">{{ r.industry }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
      <p v-else class="notice">{{ NO_DATA }}</p>
    </template>

    <!-- 3. 產業漲跌排行 -->
    <section class="card sectors">
      <div class="sectors-head">
        <h2>產業漲跌排行</h2>
        <span v-if="hasSectors && marketDir" class="muted hint">{{ sectorHint }}</span>
      </div>

      <LoadState :loading="sectors.loading.value" :slow="sectors.slow.value" :error="sectors.error.value" height="240px" bare />
      <template v-if="!sectors.loading.value && !sectors.error.value">
        <template v-if="hasSectors">
          <ul class="bars">
            <li v-for="s in sectorList" :key="s.sector" class="bar-row">
              <span class="bar-name">{{ s.sector }}</span>
              <span class="bar-track" aria-hidden="true">
                <span class="half left">
                  <span v-if="s.change_pct < 0" class="bar is-down" :style="{ width: barWidth(s.change_pct) }"></span>
                </span>
                <span class="half right">
                  <span v-if="s.change_pct > 0" class="bar is-up" :style="{ width: barWidth(s.change_pct) }"></span>
                </span>
              </span>
              <span class="bar-value num" :class="`is-${direction(s.change_pct) ?? 'none'}`">
                <span class="visually-hidden">{{ { up: '上漲', down: '下跌', flat: '平盤' }[direction(s.change_pct)] ?? '無資料' }}</span>
                <span aria-hidden="true">{{ { up: '▲ ', down: '▼ ', flat: '' }[direction(s.change_pct)] ?? '' }}</span>{{ fmtPct(s.change_pct) }}
              </span>
            </li>
          </ul>
          <div class="legend">
            <span><span class="swatch is-up" aria-hidden="true"></span>上漲</span>
            <span><span class="swatch is-down" aria-hidden="true"></span>下跌</span>
            <span>列出證交所全部 {{ sectorList.length }} 個類股，由漲到跌排序；「—」代表當天沒有資料</span>
          </div>
        </template>
        <p v-else class="muted empty">{{ NO_DATA }}</p>
      </template>
    </section>

    <!-- 4. 即將推出 -->
    <section class="coming">
      <span class="coming-tag">即將推出</span>
      <div class="coming-text">
        <strong>率先反彈趨勢</strong>
        <span class="muted">網站每天存一筆資料，累積足夠天數後就會在這裡畫出趨勢。</span>
      </div>
      <span v-if="days.data.value" class="muted coming-days num">
        已累積 <strong>{{ days.data.value.days }}</strong> 個交易日
      </span>
    </section>
  </div>
</template>

<style scoped>
.muted {
  color: var(--color-muted);
}

.market {
  display: flex;
  flex-direction: column;
  gap: 32px;
  padding-top: 32px;
  padding-bottom: 72px;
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

/* 1. 標題＋大盤 */
.head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 16px 32px;
}

.head-text {
  flex-grow: 1;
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

.index-pill {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 24px;
  padding: 14px 20px;
  background: var(--color-ink);
  color: var(--color-bg);
  border-radius: var(--radius-md);
}

.pill-date {
  color: var(--color-border);
  font-size: 13px;
}

.pill-index {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

/* 卡片 */
.card {
  min-width: 0;
  padding: 24px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
}

.card h2 {
  margin: 0 0 4px;
  font-size: 22px;
}

.sub {
  margin: 0 0 12px;
  font-size: 13px;
}

/* 2. 排行表 */
.tables {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
}

.tables .card {
  flex: 1 1 480px;
}

.table-scroll {
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
}

table {
  width: 100%;
  border-collapse: collapse;
}

th {
  padding: 10px 12px;
  border-bottom: 1px solid var(--color-border);
  color: var(--color-muted);
  font-size: 13px;
  font-weight: 500;
  text-align: left;
  white-space: nowrap;
}

td {
  padding: 14px 12px;
  border-bottom: 1px solid var(--color-khaki);
  font-size: 15px;
  white-space: nowrap;
}

tbody tr:last-child td {
  border-bottom: 0;
}

.right {
  text-align: right;
}

/* 3. 產業漲跌排行 */
.sectors {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 28px;
}

.sectors-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px 16px;
}

.sectors-head h2 {
  margin: 0;
}

.hint {
  font-size: 14px;
}

.bars {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.bar-row {
  display: flex;
  align-items: center;
  gap: 16px;
}

.bar-name {
  flex: 0 0 112px;
  font-size: 14px;
}

.bar-track {
  flex-grow: 1;
  display: flex;
  height: 18px;
}

.half {
  flex: 1;
  display: flex;
}

.half.left {
  justify-content: flex-end;
  border-right: 1px solid var(--color-ink);
}

.bar {
  display: block;
  height: 100%;
}

.bar.is-down {
  background: var(--color-down);
  border-radius: 3px 0 0 3px;
}

.bar.is-up {
  background: var(--color-up);
  border-radius: 0 3px 3px 0;
}

.bar-value {
  flex: 0 0 80px;
  font-size: 14px;
  font-weight: var(--font-weight-bold);
  text-align: right;
}

.bar-value.is-up {
  color: var(--color-up);
}

.bar-value.is-down {
  color: var(--color-down);
}

.bar-value.is-flat,
.bar-value.is-none {
  color: var(--color-muted);
}

.legend {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 20px;
  color: var(--color-muted);
  font-size: 13px;
}

.swatch {
  display: inline-block;
  width: 10px;
  height: 10px;
  margin-right: 6px;
  border-radius: 2px;
}

.swatch.is-up {
  background: var(--color-up);
}

.swatch.is-down {
  background: var(--color-down);
}

.empty {
  margin: 0;
  text-align: center;
}

/* 4. 即將推出 */
.coming {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 24px;
  padding: 24px 28px;
  border: 1.5px dashed var(--color-border);
  border-radius: var(--radius-card);
}

.coming-tag {
  padding: 4px 12px;
  background: var(--color-primary-tint);
  color: var(--color-primary);
  border-radius: var(--radius-pill);
  font-size: 13px;
  font-weight: var(--font-weight-bold);
}

.coming-text {
  flex: 1 1 360px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.coming-text strong {
  font-size: 17px;
}

.coming-text span {
  font-size: 14px;
}

.coming-days {
  font-size: 14px;
}

.coming-days strong {
  color: var(--color-ink);
  font-size: 20px;
}

/* 手機 */
@media (max-width: 640px) {
  .market {
    gap: 24px;
    padding-top: 16px;
    padding-bottom: 48px;
  }

  h1 {
    font-size: 32px;
  }

  .index-pill {
    width: 100%;
  }

  .card,
  .sectors {
    padding: 20px;
  }

  /* 手機：維持一行，字和長條等比例縮小，讓長條多一點空間 */
  .bars {
    gap: 8px;
  }

  .bar-row {
    gap: 8px;
  }

  .bar-name {
    flex-basis: 5em;
    font-size: 12px;
    line-height: 1.3;
  }

  .bar-value {
    flex-basis: 56px;
    font-size: 12px;
  }

  .bar-track {
    height: 14px;
  }

  .coming {
    padding: 20px;
  }
}
</style>
