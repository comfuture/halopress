<script setup lang="ts">
type Role = { roleKey: string; title: string | null; level: number }
type MembershipSettings = {
  mode: 'disabled' | 'open' | 'invite' | 'approval'
  defaultRole: string
  roles: Role[]
}
type Invitation = {
  id: string
  email: string
  roleKey: string
  status: string
  expiresAt: string
  createdAt: string
}

const props = defineProps<{ scrollToInvitations?: boolean }>()

const toast = useToast()
const saving = ref(false)
const inviting = ref(false)
const invitationCode = ref('')
const state = reactive({ mode: 'disabled' as MembershipSettings['mode'], defaultRole: 'user' })
const invitationState = reactive({ email: '', roleKey: 'user', expiresInDays: 7 })
const { data, pending, error, refresh } = useFetch<MembershipSettings>('/api/settings/membership')
const {
  data: invitations,
  pending: invitationsPending,
  error: invitationsError,
  refresh: refreshInvitations
} = useFetch<{ items: Invitation[] }>('/api/settings/membership/invitations', { immediate: false })
const locale = useDisplayLocale()

watch(data, (value) => {
  if (!value) return
  state.mode = value.mode
  state.defaultRole = value.defaultRole
  invitationState.roleKey = value.defaultRole
  if (import.meta.client && value.mode === 'invite') refreshInvitations()
  else invitationCode.value = ''
}, { immediate: true })

const invitationNavigationHandled = ref(false)
watch([() => props.scrollToInvitations, data, pending], async ([shouldScroll, settings, isPending]) => {
  if (!shouldScroll) {
    invitationNavigationHandled.value = false
    return
  }
  if (!import.meta.client || isPending || invitationNavigationHandled.value) return

  await nextTick()
  const target = document.getElementById(settings?.mode === 'invite' ? 'invitations' : 'membership')
  if (!target) return

  target.scrollIntoView({ block: 'start' })
  invitationNavigationHandled.value = true
}, { immediate: true })

const isDirty = computed(() => !!data.value && (
  state.mode !== data.value.mode || state.defaultRole !== data.value.defaultRole
))
useUnsavedNavigationGuard(isDirty)

const modeItems = [
  { label: 'Closed', description: 'Only existing members can sign in.', value: 'disabled' },
  { label: 'Invitation only', description: 'Send a single-use code for a specific email address.', value: 'invite' },
  { label: 'Approval required', description: 'Review new accounts before they can sign in.', value: 'approval' },
  { label: 'Open', description: 'Anyone can register and sign in immediately.', value: 'open' }
]
const roleOptions = computed(() => (data.value?.roles || []).map(role => ({
  label: role.title || role.roleKey,
  value: role.roleKey
})))


async function save() {
  if (!isDirty.value || saving.value) return
  saving.value = true
  try {
    await $fetch('/api/settings/membership', { method: 'PUT', body: state })
    await refresh()
    toast.add({ title: 'Membership settings saved', color: 'success', icon: 'i-lucide-check' })
  } catch (saveError: any) {
    toast.add({ title: 'Could not save membership settings', description: saveError?.data?.statusMessage || saveError?.statusMessage, color: 'error' })
  } finally {
    saving.value = false
  }
}

async function createInvitation() {
  inviting.value = true
  try {
    const result = await $fetch<{ code: string }>('/api/settings/membership/invitations', {
      method: 'POST',
      body: invitationState
    })
    invitationCode.value = result.code
    invitationState.email = ''
    await refreshInvitations()
    toast.add({ title: 'Invitation created', description: 'Copy the code before leaving this page.', color: 'success' })
  } catch (inviteError: any) {
    toast.add({ title: 'Could not create invitation', description: inviteError?.data?.statusMessage || inviteError?.statusMessage, color: 'error' })
  } finally {
    inviting.value = false
  }
}

async function copyInvitation() {
  if (typeof navigator === 'undefined' || typeof navigator.clipboard?.writeText !== 'function') {
    toast.add({ title: 'Clipboard access is not available', color: 'error' })
    return
  }
  try {
    await navigator.clipboard.writeText(invitationCode.value)
    toast.add({ title: 'Invitation code copied', color: 'success' })
  } catch {
    toast.add({ title: 'Could not copy invitation code', color: 'error' })
  }
}
</script>

<template>
  <section id="membership" class="scroll-mt-6 space-y-5 border-b border-default pb-6" aria-labelledby="membership-heading">
    <h2 id="membership-heading" class="font-semibold text-highlighted">Membership</h2>
    <div class="space-y-5">
      <UAlert v-if="error" title="Membership settings are unavailable" color="error" variant="subtle">
        <template #actions><UButton :loading="pending" @click="refresh()">Retry</UButton></template>
      </UAlert>
      <UForm v-else-if="data" :state="state" class="space-y-5" @submit="save">
        <URadioGroup v-model="state.mode" legend="Who can join your site?" :items="modeItems" :disabled="saving" :ui="{ fieldset: 'gap-y-3', legend: 'mb-3' }" />
        <template v-if="state.mode !== 'disabled'">
          <UFormField label="Default role for new members" name="defaultRole">
            <USelect v-model="state.defaultRole" :items="roleOptions" :disabled="saving" class="w-full sm:max-w-xs" />
          </UFormField>
          <UAlert title="Email verification and password reset emails are unavailable." color="warning" variant="subtle" icon="i-lucide-shield-alert" />
        </template>
        <div class="flex flex-wrap items-center justify-end gap-2">
          <UButton v-if="data.mode === 'approval'" to="/_desk/users?status=pending" color="neutral" variant="outline" class="mr-auto">Review pending accounts</UButton>
          <UButton type="submit" :loading="saving" :disabled="!isDirty">Save changes</UButton>
        </div>
      </UForm>
      <div v-else class="flex min-h-40 items-center justify-center" aria-live="polite">
        <UIcon name="i-lucide-loader-circle" class="size-6 animate-spin text-muted" />
        <span class="sr-only">Loading membership settings</span>
      </div>

      <section v-if="data?.mode === 'invite' && state.mode === 'invite'" id="invitations" class="scroll-mt-6 space-y-4 border-t border-default pt-4" aria-labelledby="invitations-heading">
        <header>
          <div>
            <h2 id="invitations-heading" class="font-semibold text-highlighted">Create invitation</h2>
          </div>
        </header>
        <UAlert
          v-if="invitationsError"
          title="Invitations are unavailable"
          :description="invitationsError.statusMessage || 'Refresh invitations and try again.'"
          color="error"
          variant="subtle"
          class="mb-5"
        >
          <template #actions><UButton :loading="invitationsPending" @click="refreshInvitations()">Retry</UButton></template>
        </UAlert>
        <UForm :state="invitationState" class="grid gap-4 sm:grid-cols-2" @submit="createInvitation">
          <UFormField label="Email" name="email" required>
            <UInput v-model="invitationState.email" type="email" class="w-full" />
          </UFormField>
          <UFormField label="Role" name="roleKey" required>
            <USelect v-model="invitationState.roleKey" :items="roleOptions" class="w-full" />
          </UFormField>
          <UFormField label="Expires in days" name="expiresInDays">
            <UInput v-model.number="invitationState.expiresInDays" type="number" min="1" max="30" class="w-full" />
          </UFormField>
          <div class="flex items-end">
            <UButton type="submit" block icon="i-lucide-user-plus" :loading="inviting">Create invitation</UButton>
          </div>
        </UForm>
        <UAlert
          v-if="invitationCode"
          class="mt-5"
          title="Copy this code now"
          description="It cannot be recovered after leaving this page."
          color="success"
          variant="subtle"
        >
          <template #actions>
            <div class="flex w-full items-center gap-2">
              <UInput :model-value="invitationCode" readonly class="min-w-0 flex-1 font-mono" />
              <UButton type="button" color="neutral" variant="outline" icon="i-lucide-copy" @click="copyInvitation">Copy</UButton>
            </div>
          </template>
        </UAlert>
        <div v-if="invitations?.items?.length" class="mt-6 space-y-2">
          <div v-for="invitation in invitations.items" :key="invitation.id" class="flex flex-wrap items-center justify-between gap-3 border-b border-muted py-3">
            <div class="min-w-0">
              <p class="truncate text-sm font-medium text-highlighted">{{ invitation.email }}</p>
              <p class="text-xs text-muted">{{ invitation.roleKey }} · expires {{ formatInvitationExpiry(invitation.expiresAt, locale) }}</p>
            </div>
            <UBadge :color="invitation.status === 'pending' ? 'info' : invitation.status === 'used' ? 'success' : 'neutral'" variant="soft">{{ invitation.status }}</UBadge>
          </div>
        </div>
      </section>
    </div>
  </section>
</template>
