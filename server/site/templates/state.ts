import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { and, eq, exists, inArray, notExists, sql, type SQL } from 'drizzle-orm'
import { layoutAssignmentSettingSchema } from '../../../shared/layout-assignment'
import { siteThemeSchema, type SiteTheme } from '../../../shared/site-theme'
import { templateInstallationSchema } from '../../../shared/site-template'
import type { Db } from '../../db/db'
import { settings } from '../../db/schema'
import { executeDbStatement, type DbStatement } from '../../db/transaction'
import { conflict, forbidden } from '../../utils/http'
import { SITE_LAYOUT_ASSIGNMENT_GROUP, SITE_LAYOUT_ASSIGNMENT_SETTING_KEY, syncLayoutAssignmentReference } from '../../utils/layout-assignments'
import type { SettingRow } from '../../utils/settings'
import { parseStoredSiteMode, SITE_MODE_SETTING_KEY } from '../../utils/site-mode-settings'
import {
  artifactInsert, buildSiteThemeArtifact, exactArtifactPredicate,
  parseStoredSiteTheme, SITE_THEME_GROUP, SITE_THEME_SETTING_KEY
} from '../../utils/site-theme-settings'

export const TEMPLATE_STATE = 'site.templates'
const managedKeys = [TEMPLATE_STATE, SITE_THEME_SETTING_KEY, SITE_LAYOUT_ASSIGNMENT_SETTING_KEY, SITE_MODE_SETTING_KEY, 'site.presentation']

type Assignment = { id: string | null, theme: SiteTheme, layoutId: string | null }
const templateStateSchema = z.object({
  active: z.string().nullable(),
  installed: z.record(z.string(), z.object({
    installation: templateInstallationSchema, theme: siteThemeSchema
  }).strict()),
  previous: z.object({
    id: z.string().nullable(), layoutId: z.string().nullable(), theme: siteThemeSchema
  }).strict().nullable()
}).strict()
type State = z.output<typeof templateStateSchema>

export function readTemplateState(row: SettingRow | null): State {
  if (!row) return { active: null, previous: null, installed: {} }
  if (!row.isEncrypted && row.valueType === 'json') {
    try {
      const state = templateStateSchema.parse(JSON.parse(row.value))
      if ([state.active, state.previous?.id].every(id => !id || Object.hasOwn(state.installed, id))) return state
    } catch {
      // Malformed records cannot authorize an activation.
    }
  }
  throw conflict('Template state requires repair')
}

export function activeInstallation(state: State) {
  return state.active ? state.installed[state.active]!.installation : null
}

export async function snapshot(db: Db) {
  const rows: SettingRow[] = await db.select().from(settings)
    .where(and(eq(settings.scope, 'global'), inArray(settings.key, managedKeys)))
  const row = (key: string) => rows.find(item => item.key === key) ?? null
  if (!parseStoredSiteMode(row(SITE_MODE_SETTING_KEY)).value.enabled) throw forbidden('Enable Site features first')
  const state = readTemplateState(row(TEMPLATE_STATE))
  const theme = parseStoredSiteTheme(row(SITE_THEME_SETTING_KEY), row('site.presentation'))
  if (theme.malformedStoredValue) throw conflict('Repair the active Theme before switching')
  const layout = row(SITE_LAYOUT_ASSIGNMENT_SETTING_KEY)
  let layoutId: string | null = null
  if (layout) {
    try {
      if (layout.isEncrypted || layout.valueType !== 'json') throw new Error('Invalid assignment')
      layoutId = layoutAssignmentSettingSchema.parse(JSON.parse(layout.value)).layoutId
    } catch {
      throw conflict('Repair the default Layout assignment before switching')
    }
  }
  const current: Assignment = { id: state.active, theme: theme.value, layoutId }
  const guard = and(...managedKeys.map((key) => {
    const original = row(key)
    const expected = original && and(
      eq(settings.value, original.value), eq(settings.valueType, original.valueType),
      eq(settings.updatedAt, original.updatedAt), eq(settings.isEncrypted, original.isEncrypted)
    )
    const predicate = db.select({ one: sql`1` }).from(settings).where(and(
      eq(settings.scope, 'global'), eq(settings.key, key), expected ?? undefined
    ))
    return original ? exists(predicate) : notExists(predicate)
  }))
  return { state, current, guard, identity: managedKeys.map(row) }
}

// D1 queues statements before executing the batch. Force an atomic constraint
// failure if a guarded read changed, even when there is no prior settings row.
export async function assertSnapshot(tx: Db, statements: DbStatement[] | undefined, condition: SQL | undefined) {
  if (!condition) throw conflict('Incomplete Site Template plan')
  await executeDbStatement(tx.insert(settings).select(sql`
    SELECT 'global', 'site.templates.guard', NULL, 'json', 0, NULL, NULL, 0, NULL
    WHERE NOT (${condition})
  `), statements)
}

export async function switchAssignment(
  tx: Db, statements: DbStatement[] | undefined, state: State, current: Assignment,
  next: Assignment, actorId: string | null, now: Date
) {
  if (current.id) state.installed[current.id]!.theme = current.theme
  state.active = next.id
  if (next.id) state.installed[next.id]!.theme = next.theme

  const currentArtifact = buildSiteThemeArtifact(current.theme)
  const targetArtifact = buildSiteThemeArtifact(next.theme)
  for (const artifact of [currentArtifact, targetArtifact]) {
    await executeDbStatement(artifactInsert(tx, artifact, actorId, now), statements)
    await assertSnapshot(tx, statements, exactArtifactPredicate(tx, artifact))
  }
  const assign = async (key: string, value: unknown, groupKey: string) => {
    const data = {
      value: JSON.stringify(value), valueType: 'json', groupKey, isEncrypted: false,
      updatedAt: now, updatedBy: actorId, note: 'Managed by Site Templates'
    }
    await executeDbStatement(tx.insert(settings).values({ scope: 'global', key, ...data })
      .onConflictDoUpdate({ target: [settings.scope, settings.key], set: data }), statements)
  }
  await assign(SITE_THEME_SETTING_KEY, {
    version: 1, bootstrapOwned: false, bootstrapSourceUpdatedAt: null, bootstrapSourceRevision: null,
    mutationToken: randomUUID(), theme: next.theme
  }, SITE_THEME_GROUP)
  await assign(SITE_LAYOUT_ASSIGNMENT_SETTING_KEY, { version: 1, layoutId: next.layoutId }, SITE_LAYOUT_ASSIGNMENT_GROUP)
  await syncLayoutAssignmentReference({
    db: tx, statements, layoutId: next.layoutId, now,
    owner: { ownerType: 'site', ownerId: 'default', label: 'Site default Layout', slot: 'default' }
  })
  await syncLayoutAssignmentReference({
    db: tx, statements, layoutId: state.previous?.layoutId ?? null, now,
    owner: { ownerType: 'site', ownerId: 'template-rollback', label: 'Previous site Layout', slot: 'default' }
  })
  await assign(TEMPLATE_STATE, templateStateSchema.parse(state), TEMPLATE_STATE)
}
