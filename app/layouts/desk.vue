<script setup lang="ts">
import type { NavigationMenuItem } from '@nuxt/ui'
import { buildSettingsNavigation } from '~~/shared/settings-sections'
import { buildSiteAdminNavigation } from '~~/shared/site-admin-sections'
import { buildDeskNavigationGroups } from '~/utils/desk-navigation'

const route = useRoute()
const { preference } = useDeskColorMode()
const modes = [
  { label: 'System', value: 'system', icon: 'i-lucide-monitor' },
  { label: 'Light', value: 'light', icon: 'i-lucide-sun' },
  { label: 'Dark', value: 'dark', icon: 'i-lucide-moon' }
]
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
  if (section && ['site', 'content'].includes(section) && !openNavItems.value.includes(section)) {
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
          :ui="{ childList: 'ms-2', linkLabel: collapsed ? '!block sr-only' : undefined }"
        />
      </template>

      <template #footer="{ collapsed }">
        <UPopover :content="{ side: 'top', align: 'start' }">
          <UButton
            aria-label="Account menu" icon="i-lucide-circle-user-round" color="neutral" variant="ghost"
            :trailing-icon="collapsed ? undefined : 'i-lucide-chevrons-up-down'"
            class="w-full min-w-0" :class="{ 'justify-center': collapsed }"
          >
            <span v-if="!collapsed" class="flex-1 truncate text-left text-xs">
              <ClientOnly>{{ data?.user?.email }}</ClientOnly>
            </span>
          </UButton>
          <template #content>
            <div class="w-72 max-w-[90vw] space-y-3 p-3">
              <p class="truncate text-sm font-medium">{{ data?.user?.email }}</p>
              <UFormField label="Desk color mode" size="sm">
                <UTabs v-model="preference" :items="modes" :content="false" size="sm" aria-label="Desk color mode" />
              </UFormField>
              <div class="border-t border-default pt-2">
                <UButton icon="i-lucide-log-out" color="neutral" variant="ghost" class="w-full" @click="logout">Sign out</UButton>
              </div>
            </div>
          </template>
        </UPopover>
      </template>
    </UDashboardSidebar>

    <slot />
  </UDashboardGroup>
</template>
