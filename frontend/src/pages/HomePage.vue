<!-- 首頁（4-2 會換成正式內容；現在先確認前端連得到後端） -->
<script setup>
import { apiGet, useApi } from '../api.js';
import LoadState from '../components/LoadState.vue';
import PagePlaceholder from '../components/PagePlaceholder.vue';

const { data, error, loading, slow } = useApi((signal) => apiGet('/api/health', { signal }));
</script>

<template>
  <PagePlaceholder title="首頁" note="首頁內容會在下一段（4-2）完成。">
    <LoadState :loading="loading" :slow="slow" :error="error" height="88px" />
    <p v-if="data" class="ok">後端連線正常（/api/health 回傳 {{ data.status }}）</p>
  </PagePlaceholder>
</template>

<style scoped>
.ok {
  margin: 0;
  padding: 24px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
}
</style>
