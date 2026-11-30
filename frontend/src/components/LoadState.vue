<!--
  載入中／失敗時顯示的框。
  載入中：空白佔位框，超過 3 秒加一句「伺服器正在喚醒」
  失敗：「資料暫時載入不到，請稍後重新整理」
-->
<script setup>
defineProps({
  loading: { type: Boolean, default: false },
  slow: { type: Boolean, default: false },
  error: { type: [Object, Error], default: null },
  height: { type: String, default: '160px' },
  bare: { type: Boolean, default: false }, // 放在卡片裡面時不要再加框
});
</script>

<template>
  <div
    v-if="loading || error"
    class="box"
    :class="{ 'is-error': error, 'is-bare': bare }"
    :style="{ minHeight: height }"
    :aria-busy="loading ? 'true' : 'false'"
    role="status"
  >
    <p v-if="error" class="msg">資料暫時載入不到，請稍後重新整理</p>
    <p v-else-if="slow" class="msg">伺服器正在喚醒，約需 1 分鐘</p>
    <span v-else class="visually-hidden">載入中</span>
  </div>
</template>

<style scoped>
.box {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
}

.is-bare {
  padding: 0;
  background: none;
  border: 0;
  border-radius: 0;
}

.msg {
  margin: 0;
  color: var(--color-muted);
  font-size: 15px;
  text-align: center;
}
</style>
