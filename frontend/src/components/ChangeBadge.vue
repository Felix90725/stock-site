<!--
  漲跌標籤：紅色 ▲ 上漲、綠色 ▼ 下跌、灰色 平盤
  有 ▲▼ 符號，色弱的讀者也分得出來
-->
<script setup>
import { computed } from 'vue';
import { direction, fmtPct } from '../format.js';

const props = defineProps({
  value: { type: Number, default: null }, // 漲跌幅（%）
});

const dir = computed(() => direction(props.value));
const arrow = computed(() => ({ up: '▲', down: '▼', flat: '－' })[dir.value] ?? '');
const spoken = computed(() => ({ up: '上漲', down: '下跌', flat: '平盤' })[dir.value] ?? '無資料');
</script>

<template>
  <span class="badge num" :class="dir ? `is-${dir}` : 'is-none'">
    <span class="visually-hidden">{{ spoken }}</span>
    <span aria-hidden="true">{{ arrow }}</span>
    {{ fmtPct(value) }}
  </span>
</template>

<style scoped>
.badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 10px;
  border-radius: var(--radius-pill);
  font-size: 14px;
  font-weight: var(--font-weight-bold);
  white-space: nowrap;
}

.is-up {
  background: var(--color-up-bg);
  color: var(--color-up);
}

.is-down {
  background: var(--color-down-bg);
  color: var(--color-down);
}

.is-flat,
.is-none {
  background: var(--color-khaki);
  color: var(--color-khaki-ink);
}
</style>
