<!-- 網址打錯時顯示 -->
<script setup>
import PagePlaceholder from '../components/PagePlaceholder.vue';
</script>

<template>
  <PagePlaceholder title="找不到這個頁面" note="網址可能打錯了。">
    <RouterLink to="/" class="back">回首頁</RouterLink>
  </PagePlaceholder>
</template>

<style scoped>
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
</style>
