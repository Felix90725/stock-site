<!-- 暫時的佔位內容：這一頁還在做的時候顯示 -->
<script setup>
defineProps({
  title: { type: String, required: true },
  note: { type: String, required: true },
});
</script>

<template>
  <section class="wrap placeholder">
    <h1>{{ title }}</h1>
    <p>{{ note }}</p>
    <slot />
  </section>
</template>

<style scoped>
.placeholder {
  padding-top: 32px;
  padding-bottom: 48px;
}

h1 {
  margin: 0 0 8px;
  font-size: 32px;
}

p {
  margin: 0 0 24px;
  color: var(--color-muted);
}
</style>
