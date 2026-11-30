<!-- 每一頁共用的外框：上面導覽列、中間換頁內容、下面頁尾 -->
<script setup>
import SiteHeader from './components/SiteHeader.vue';
import SiteFooter from './components/SiteFooter.vue';
</script>

<template>
  <SiteHeader />
  <main class="page">
    <RouterView />
  </main>
  <SiteFooter />
</template>

<style scoped>
.page {
  min-height: 60vh;
}
</style>
