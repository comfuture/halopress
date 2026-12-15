export function buildSettingsNavigation(path: string) {
  const to = '/_desk/settings'
  return {
    label: 'Settings',
    to,
    icon: 'i-lucide-settings',
    active: path === to || path.startsWith(`${to}/`)
  }
}
