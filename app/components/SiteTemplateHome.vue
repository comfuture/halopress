<script setup lang="ts">
import { STANDALONE_DOCUMENT_STYLESHEET_PATH } from '~~/shared/standalone-document'
import type { PublishedHome } from '~~/shared/published-home'

defineProps<{ page: PublishedHome }>()
useHead({
  link: [STANDALONE_DOCUMENT_STYLESHEET_PATH, '/branding/content-lists.css', '/branding/template-home.css']
    .map(href => ({ rel: 'stylesheet', href }))
})
</script>

<template>
  <div class="template-home" :data-design="page.design">
    <h1>{{ page.title }}</h1>
    <!-- Only the public, escaped Page renderer produces this fragment. -->
    <div class="template-body" v-html="page.html" />
  </div>
</template>
