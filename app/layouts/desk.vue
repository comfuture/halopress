<script setup lang="ts">
import type { NavigationMenuItem } from '@nuxt/ui'
import { buildSettingsNavigation } from '~~/shared/settings-sections'
import { buildSiteAdminNavigation } from '~~/shared/site-admin-sections'
import { buildDeskNavigationGroups } from '~/utils/desk-navigation'

const route = useRoute()
useDeskColorMode()
useHaloPressBrandHead()
useHead({
  titleTemplate: title => title ? `${title} · HaloPress Desk` : 'HaloPress Desk'
})

const { data, signOut } = useAuth()
const { enabled: siteModeEnabled } = useSiteMode()
const { collections, pending, error, refresh } = useDeskCollections()
const openNavItems = ref<string[]>(['content'])

watch(() => route.path, (path) => {
  const section = path.split('/')[2]
  if (section && ['site', 'settings', 'content'].includes(section) && !openNavItems.value.includes(section)) {
    openNavItems.value = [...openNavItems.value, section]
  }
}, { immediate: true })

const activeContentBase = computed(() => {
  const parts = route.path.split('/').filter(Boolean)
  if (parts[0] !== '_desk' || parts[1] !== 'content') return null
  const schemaKey = parts[2]
  if (!schemaKey) return '/_desk/content'
  return `/_desk/content/${schemaKey}`
})

const isSchemasRoute = computed(() => route.path === '/_desk/schemas' || route.path.startsWith('/_desk/schemas/'))
const isUsersRoute = computed(() => route.path === '/_desk/users' || route.path.startsWith('/_desk/users/'))
const isContentRoute = computed(() => activeContentBase.value !== null)
const isAssetsRoute = computed(() => route.path === '/_desk/assets' || route.path.startsWith('/_desk/assets/'))
const isPagesRoute = computed(() => route.path === '/_desk/pages' || route.path.startsWith('/_desk/pages/'))

const contentChildren = computed(() => {
  if (pending.value) return [{ label: 'Loading…', disabled: true }]
  if (error.value) return [{ label: 'Retry collections', onSelect: () => refresh() }]
  return collections.value.map(s => ({
    label: s.title ?? s.schemaKey,
    to: `/_desk/content/${s.schemaKey}`,
    icon: 'i-lucide-file-text',
    active: activeContentBase.value === `/_desk/content/${s.schemaKey}`
  }))
})

const siteNavigation = computed(() => buildSiteAdminNavigation(route.path, siteModeEnabled.value))
const settingsNavigation = computed(() => buildSettingsNavigation(route.path))

const navItems = computed<NavigationMenuItem[][]>(() => buildDeskNavigationGroups({
  contentChildren: contentChildren.value,
  siteNavigation: siteNavigation.value,
  settingsNavigation: settingsNavigation.value,
  siteModeEnabled: siteModeEnabled.value,
  active: {
    schemas: isSchemasRoute.value,
    users: isUsersRoute.value,
    content: isContentRoute.value,
    pages: isPagesRoute.value,
    assets: isAssetsRoute.value
  }
}))

async function logout() {
  await signOut({ callbackUrl: '/_desk/login' })
}
</script>

<template>
  <UDashboardGroup>
    <UDashboardSidebar class="min-h-dvh bg-muted/40" resizable collapsible :min-size="12" :max-size="25" :default-size="15">
      <template #header="{ collapsed }">
        <div class="flex items-center justify-between gap-2">
          <NuxtLink to="/_desk" aria-label="HaloPress Desk">
            <AppLogo :mark-only="collapsed" class="h-7 w-auto" />
          </NuxtLink>
          <UDashboardSidebarToggle />
        </div>
      </template>

      <template #default="{ collapsed }">
        <UNavigationMenu
          v-model="openNavItems"
          :items="navItems"
          aria-label="Desk navigation"
          orientation="vertical"
          :collapsed="collapsed"
          :tooltip="collapsed"
          :popover="collapsed"
          :ui="{ linkLabel: collapsed ? '!block sr-only' : undefined }"
        />
      </template>

      <template #footer="{ collapsed }">
        <div class="flex items-center justify-between gap-2">
          <ClientOnly v-if="!collapsed">
            <span class="text-xs text-muted truncate">{{ data?.user?.email || '' }}</span>
            <template #fallback>
              <span class="text-xs text-muted truncate"></span>
            </template>
          </ClientOnly>
          <UButton aria-label="Sign out" icon="i-lucide-log-out" color="neutral" variant="ghost" @click="logout" />
        </div>
      </template>
    </UDashboardSidebar>

    <slot />
  </UDashboardGroup>
</template>
