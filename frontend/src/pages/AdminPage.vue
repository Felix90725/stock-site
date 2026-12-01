<!-- 後台（5-3 完成；現在先確認登入後進得來） -->
<script setup>
import PagePlaceholder from '../components/PagePlaceholder.vue';
import { adminName } from '../auth.js';
</script>

<template>
  <PagePlaceholder title="後台" :note="`你好，${adminName}。名詞的新增、編輯、刪除會在 5-3 完成。`" />
</template>
