<!--
  加權指數走勢圖（直接用 SVG 畫，不另外裝圖表套件）
  - 上方：最新收盤、當天漲跌
  - 中間：走勢線，標出區間最高、最低、最新一天；右邊有刻度
  - 滑鼠移上去（手機用手指滑）會顯示那一天的收盤與漲跌；鍵盤可用左右鍵
  - 下方：這段期間的漲跌、最高、最低
  整段期間上漲用紅色、下跌用綠色
-->
<script setup>
import { computed, ref } from 'vue';
import { fmtNumber } from '../format.js';
import ChangeBadge from './ChangeBadge.vue';

const props = defineProps({
  points: { type: Array, required: true }, // [{ trade_date, index_close, index_change_pct }]，由舊到新
});

// 線在框裡上下各留一點空間（百分比）
const TOP = 8;
const BOTTOM = 92;

const values = computed(() => props.points.map((p) => p.index_close));
const maxIdx = computed(() => values.value.indexOf(Math.max(...values.value)));
const minIdx = computed(() => values.value.indexOf(Math.min(...values.value)));
const max = computed(() => values.value[maxIdx.value]);
const min = computed(() => values.value[minIdx.value]);
const lastIdx = computed(() => props.points.length - 1);
const first = computed(() => props.points[0]);
const last = computed(() => props.points[lastIdx.value]);

const periodPct = computed(() =>
  Math.round(((last.value.index_close - first.value.index_close) / first.value.index_close) * 10000) / 100,
);
const rising = computed(() => periodPct.value >= 0);

function xOf(i) {
  return (i / Math.max(lastIdx.value, 1)) * 100;
}
function yOf(v) {
  const span = max.value - min.value || 1;
  return TOP + (1 - (v - min.value) / span) * (BOTTOM - TOP);
}

const linePath = computed(() =>
  values.value.map((v, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(2)} ${yOf(v).toFixed(2)}`).join(' '),
);
const areaPath = computed(() => `${linePath.value} L100 100 L0 100 Z`);

const shortDate = (d) => d.slice(5).replace('-', '/');
const midIdx = computed(() => Math.round(lastIdx.value / 2));

// 目前指到哪一天（null = 沒有指）
const active = ref(null);
const activePoint = computed(() => (active.value === null ? null : props.points[active.value]));

function pointAt(event) {
  const rect = event.currentTarget.getBoundingClientRect();
  const ratio = Math.min(Math.max((event.clientX - rect.left) / rect.width, 0), 1);
  active.value = Math.round(ratio * lastIdx.value);
}

function onKey(event) {
  if (event.key === 'ArrowLeft') active.value = Math.max((active.value ?? lastIdx.value + 1) - 1, 0);
  else if (event.key === 'ArrowRight') active.value = Math.min((active.value ?? -1) + 1, lastIdx.value);
  else if (event.key === 'Escape') active.value = null;
  else return;
  event.preventDefault();
}

// 提示框靠近左右邊緣時改成靠邊對齊，才不會超出框
const tipAlign = computed(() => {
  const x = xOf(active.value ?? 0);
  if (x < 20) return 'left';
  if (x > 80) return 'right';
  return 'center';
});

const markers = computed(() => {
  const list = [
    { key: 'max', i: maxIdx.value },
    { key: 'min', i: minIdx.value },
    { key: 'last', i: lastIdx.value },
  ];
  // 同一天只畫一次
  return list.filter((m, idx) => list.findIndex((o) => o.i === m.i) === idx);
});

const summaryLabel = computed(
  () =>
    `加權指數走勢圖，${first.value.trade_date} 到 ${last.value.trade_date}，` +
    `從 ${fmtNumber(first.value.index_close, 2)} 到 ${fmtNumber(last.value.index_close, 2)}，` +
    `最高 ${fmtNumber(max.value, 2)}，最低 ${fmtNumber(min.value, 2)}。可用左右鍵查看每天的收盤。`,
);
</script>

<template>
  <div class="index-chart" :class="rising ? 'is-up' : 'is-down'">
    <div class="head">
      <span class="label">加權指數・{{ shortDate(last.trade_date) }} 收盤</span>
      <div class="now">
        <span class="value num">{{ fmtNumber(last.index_close, 2) }}</span>
        <ChangeBadge :value="last.index_change_pct ?? null" />
      </div>
    </div>

    <div class="plot">
      <div
        class="plot-area"
        tabindex="0"
        role="img"
        :aria-label="summaryLabel"
        @pointermove="pointAt"
        @pointerdown="pointAt"
        @pointerleave="active = null"
        @keydown="onKey"
        @blur="active = null"
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <line class="grid" x1="0" x2="100" :y1="TOP" :y2="TOP" vector-effect="non-scaling-stroke" />
          <line class="grid" x1="0" x2="100" y1="50" y2="50" vector-effect="non-scaling-stroke" />
          <line class="grid" x1="0" x2="100" :y1="BOTTOM" :y2="BOTTOM" vector-effect="non-scaling-stroke" />
          <path class="area" :d="areaPath" />
          <path class="line" :d="linePath" vector-effect="non-scaling-stroke" />
        </svg>

        <span
          v-for="m in markers"
          :key="m.key"
          class="dot"
          :style="{ left: `${xOf(m.i)}%`, top: `${yOf(values[m.i])}%` }"
          aria-hidden="true"
        ></span>

        <template v-if="activePoint">
          <span class="cursor" :style="{ left: `${xOf(active)}%` }" aria-hidden="true"></span>
          <span
            class="dot is-active"
            :style="{ left: `${xOf(active)}%`, top: `${yOf(activePoint.index_close)}%` }"
            aria-hidden="true"
          ></span>
          <div class="tip" :class="`align-${tipAlign}`" :style="{ left: `${xOf(active)}%` }" aria-live="polite">
            <span class="tip-date num">{{ activePoint.trade_date }}</span>
            <strong class="num">{{ fmtNumber(activePoint.index_close, 2) }}</strong>
            <ChangeBadge :value="activePoint.index_change_pct ?? null" />
          </div>
        </template>
      </div>

      <!-- 右邊刻度：最高、中間、最低 -->
      <div class="axis-y num" aria-hidden="true">
        <span :style="{ top: `${TOP}%` }">{{ fmtNumber(max) }}</span>
        <span style="top: 50%">{{ fmtNumber((max + min) / 2) }}</span>
        <span :style="{ top: `${BOTTOM}%` }">{{ fmtNumber(min) }}</span>
      </div>
    </div>

    <div class="axis-x num" aria-hidden="true">
      <span>{{ shortDate(first.trade_date) }}</span>
      <span>{{ shortDate(points[midIdx].trade_date) }}</span>
      <span>{{ shortDate(last.trade_date) }}</span>
    </div>

    <dl class="stats">
      <div>
        <dt>近 {{ points.length }} 個交易日</dt>
        <dd><ChangeBadge :value="periodPct" /></dd>
      </div>
      <div>
        <dt>區間最高</dt>
        <dd class="num">{{ fmtNumber(max, 2) }}<small>{{ shortDate(points[maxIdx].trade_date) }}</small></dd>
      </div>
      <div>
        <dt>區間最低</dt>
        <dd class="num">{{ fmtNumber(min, 2) }}<small>{{ shortDate(points[minIdx].trade_date) }}</small></dd>
      </div>
    </dl>
  </div>
</template>

<style scoped>
.index-chart {
  --line: var(--color-up);
  --fill: var(--color-up-bg);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.index-chart.is-down {
  --line: var(--color-down);
  --fill: var(--color-down-bg);
}

.label {
  color: var(--color-muted);
  font-size: 14px;
}

.now {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 12px;
}

.value {
  font-size: 32px;
  font-weight: var(--font-weight-bold);
  line-height: 1.2;
}

/* 圖的區域：左邊是線，右邊 56px 放刻度 */
.plot {
  position: relative;
  display: flex;
  gap: 8px;
  height: 170px;
}

.plot-area {
  position: relative;
  flex-grow: 1;
  cursor: crosshair;
  touch-action: pan-y; /* 手機上下捲動不受影響，左右滑看每天的數字 */
  border-radius: 4px;
}

svg {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
}

.grid {
  stroke: var(--color-border);
  stroke-width: 1;
  stroke-dasharray: 3 4;
}

.area {
  fill: var(--fill);
}

.line {
  fill: none;
  stroke: var(--line);
  stroke-width: 3;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.dot {
  position: absolute;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--line);
  border: 2px solid var(--color-surface);
  transform: translate(-50%, -50%);
  pointer-events: none;
}

.dot.is-active {
  width: 14px;
  height: 14px;
}

.cursor {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 1px;
  background: var(--color-muted);
  pointer-events: none;
}

.tip {
  position: absolute;
  top: -8px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 12px;
  background: var(--color-ink);
  color: var(--color-surface);
  border-radius: var(--radius-sm);
  font-size: 13px;
  white-space: nowrap;
  pointer-events: none;
  transform: translate(-50%, -100%);
}

.tip.align-left {
  transform: translate(-8px, -100%);
}

.tip.align-right {
  transform: translate(calc(-100% + 8px), -100%);
}

.tip strong {
  font-size: 16px;
}

.tip-date {
  color: var(--color-border);
}

.axis-y {
  position: relative;
  flex: 0 0 48px;
  font-size: 12px;
  color: var(--color-muted);
}

.axis-y span {
  position: absolute;
  right: 0;
  transform: translateY(-50%);
}

.axis-x {
  display: flex;
  justify-content: space-between;
  margin-right: 56px;
  margin-top: -4px;
  font-size: 12px;
  color: var(--color-muted);
}

/* 下方三個數字 */
.stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin: 4px 0 0;
  padding-top: 14px;
  border-top: 1px solid var(--color-border);
}

.stats dt {
  color: var(--color-muted);
  font-size: 12px;
}

.stats dd {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 6px;
  margin: 2px 0 0;
  font-weight: var(--font-weight-bold);
  font-size: 15px;
}

.stats small {
  color: var(--color-muted);
  font-size: 12px;
  font-weight: 400;
}

@media (max-width: 480px) {
  .plot {
    height: 140px;
  }

  .value {
    font-size: 28px;
  }

  .stats dd {
    font-size: 14px;
  }
}
</style>
