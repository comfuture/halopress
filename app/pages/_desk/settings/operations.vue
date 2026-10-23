<script setup lang="ts">
definePageMeta({ layout: 'desk' })
</script>

<template>
  <SettingsShell section="operations" title="Operations">
    <nav class="flex flex-wrap gap-2" aria-label="Publishing tools">
      <UButton to="/_desk/content" icon="i-lucide-files" color="neutral" variant="outline">Content</UButton>
      <UButton to="/_desk/schemas" icon="i-lucide-braces" color="neutral" variant="outline">Schemas</UButton>
      <UButton to="/search" icon="i-lucide-search" color="neutral" variant="outline">Search site</UButton>
    </nav>
  </SettingsShell>
</template>
