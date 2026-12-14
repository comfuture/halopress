<script setup lang="ts">
import type { SitePresentation } from '~~/shared/site-presentation'

const props = defineProps<{ general: SitePresentation['general'], missing: string[] }>()
const host = useRequestURL().host
function imageUrl(id: string | null, fallback: string) {
  return id && !props.missing.includes(id) ? `/assets/${id}/raw` : fallback
}
</script>

<template>
  <aside class="min-w-0 space-y-6 lg:sticky lg:top-0" aria-label="Site identity preview">
    <div>
      <h3 class="mb-3 text-sm font-medium text-muted">Browser tab and header</h3>
      <div class="overflow-hidden rounded-lg border border-default">
        <div class="bg-elevated px-2 pt-2">
          <div class="flex w-2/3 items-center gap-2 rounded-t-md bg-default px-3 py-2 text-xs">
            <img :src="imageUrl(general.faviconAssetId, '/favicon.ico')" class="size-4 object-contain" alt="">
            <span class="flex-1 truncate">{{ general.siteName }}</span>
            <UIcon name="i-lucide-x" class="size-3 text-muted" />
          </div>
        </div>
        <div class="flex items-center gap-2 p-5">
          <img v-if="general.logoAssetId && !missing.includes(general.logoAssetId)" :src="imageUrl(general.logoAssetId, '')" class="h-8 max-w-1/3 object-contain" alt="">
          <span class="flex-1 truncate font-semibold text-highlighted">{{ general.siteName }}</span>
          <UIcon name="i-lucide-menu" class="size-5 text-muted" />
        </div>
      </div>
    </div>
    <div>
      <h3 class="mb-3 text-sm font-medium text-muted">Shared link</h3>
      <div class="overflow-hidden rounded-lg border border-default">
        <img :src="imageUrl(general.socialImageAssetId, '/branding/halopress-social-card.png')" class="aspect-[1.91] w-full object-cover" alt="">
        <div class="space-y-1 bg-muted/50 p-4">
          <p class="truncate text-xs text-muted">{{ host }}</p>
          <p class="truncate font-semibold text-highlighted">{{ general.siteName }}</p>
          <p v-if="general.description" class="line-clamp-2 text-sm text-muted wrap-anywhere">{{ general.description }}</p>
        </div>
      </div>
    </div>
  </aside>
</template>
