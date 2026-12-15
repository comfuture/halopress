import { and } from 'drizzle-orm'
import type { H3Event } from 'h3'
import { normalizePublicPath } from '../../shared/public-routing'
import type { SiteTemplate, TemplateInstallation, TemplatePlan, TemplateSelection, TemplateStatus } from '../../shared/site-template'
import { validateContentJson } from '../cms/content-validation'
import type { Db } from '../db/db'
import { withDbTransaction } from '../db/transaction'
import { bindResources, digest, parseTemplate } from '../site/templates/package'
import { checkAvailableResources, checkSavedResources, createSampleDrafts, createSiteResources } from '../site/templates/resources'
import { prepareSchema } from '../site/templates/schema'
import { activeInstallation, assertSnapshot, readTemplateState, snapshot, switchAssignment, TEMPLATE_STATE } from '../site/templates/state'
import { badRequest, conflict } from './http'
import { newId } from './ids'
import { getSetting } from './settings'
import { getSiteMode } from './site-mode-settings'

export async function getActiveSiteTemplate(event: H3Event): Promise<TemplateInstallation | null> {
  if (!(await getSiteMode(event)).enabled) return null
  try {
    return activeInstallation(readTemplateState(await getSetting('global', TEMPLATE_STATE, event)))
  } catch {
    return null
  }
}

export async function templateStatus(db: Db): Promise<TemplateStatus> {
  const { state } = await snapshot(db)
  return { active: activeInstallation(state), canRollback: !!state.previous }
}

export async function prepareTemplate(db: Db, input: SiteTemplate, selection: TemplateSelection) {
  const template = parseTemplate(input)
  const { id, design, version } = template
  if (selection.id !== id) throw badRequest('Invalid package selection')
  const source = await snapshot(db)
  const { state } = source
  const saved = Object.hasOwn(state.installed, id) ? state.installed[id] : null
  const schemaKey = selection.schemaKey ?? saved?.installation.schemaKey ?? template.schema.key
  const pagePaths = selection.pagePaths ?? {}
  if (Object.keys(pagePaths).some(key => !template.pages.some(p => p.key === key))) throw badRequest('Unknown package Page')
  function selectedPath(key: string, fallback: string) {
    const override = Object.hasOwn(pagePaths, key) && pagePaths[key]
    try {
      return normalizePublicPath(override || fallback)
    } catch {
      throw badRequest('Choose a valid, non-reserved Page address')
    }
  }
  const plan: TemplatePlan = {
    id, digest: digest(template), token: '', schemaKey, conflicts: [], changes: [],
    includeSamples: !!selection.includeSamples,
    pages: template.pages.map(({ key, path, title }) => ({
      key, title, path: selectedPath(key, path)
    }))
  }
  const schema = await prepareSchema(db, template, plan)
  const pageIds = Object.fromEntries(template.pages.map(p => [p.key, newId()]))
  const next: TemplateInstallation = saved?.installation ?? {
    id, version, digest: plan.digest, design, schemaKey, fieldIds: schema.fieldIds,
    pageIds, homeId: pageIds[template.home]!, layoutId: newId(), menuId: newId(),
    assetIds: {}, sampleIds: [], token: ''
  }
  if (saved && (next.digest !== plan.digest || next.schemaKey !== schemaKey)) {
    plan.conflicts.push('The installed version or Schema mapping differs. Keep the existing installation until it can be upgraded.')
    return { plan }
  }
  const resources = bindResources(template, next, plan.pages)
  const checked = saved
    ? await checkSavedResources(db, plan, next)
    : await checkAvailableResources(db, plan, resources)
  if (saved) {
    for (const p of plan.pages) {
      if (selectedPath(p.key, p.path) !== p.path) plan.conflicts.push('Change installed Page addresses in the Page editor.')
    }
    for (const field of template.schema.fields) {
      if (next.fieldIds[field.key] !== schema.fieldIds[field.key]) {
        plan.conflicts.push(`The installed Schema field ${field.key} has changed identity.`)
      }
    }
    plan.changes.push('Reuse installed Pages, Layout, Theme and Menu with their existing edits.')
  } else {
    plan.changes.push(`Publish ${plan.pages.length} Pages. Create the “${template.layout.name}” Layout and Menu.`)
  }
  const samples: Record<string, unknown>[] = []
  if (selection.includeSamples && !next.sampleIds.length) {
    try {
      for (const sample of resources.samples) samples.push(validateContentJson(schema.compiled.jsonSchema, sample))
      if (samples.length) plan.changes.push(`Save ${samples.length} example entries as private drafts.`)
    } catch {
      plan.conflicts.push('Examples do not match the selected Schema. Skip examples or choose another Schema.')
    }
  }
  plan.changes.push('Switch the homepage, default Layout and Theme. Reverting these settings keeps installed resources and published Pages.')
  plan.token = digest({ plan, identity: source.identity, schema: schema.source, revisions: checked.revisions })
  return { plan, source, resources, schema, next, saved, samples, theme: template.theme, resourceGuard: checked.guard }
}

function handleInstallError(error: unknown): never {
  let cause = error
  while (cause instanceof Error) {
    if (/(?:UNIQUE|FOREIGN KEY|NOT NULL) constraint failed/i.test(cause.message)) {
      throw conflict('The site changed during activation. Review the current plan and retry.')
    }
    cause = cause.cause
  }
  throw error
}

export async function activateTemplate(
  event: H3Event, db: Db, input: SiteTemplate,
  selection: TemplateSelection & { token: string }, actorId: string | null
): Promise<TemplateStatus> {
  const prepared = await prepareTemplate(db, input, selection)
  const { plan, source } = prepared
  if (!source || plan.conflicts.length) throw conflict('Resolve Site Template conflicts first', plan.conflicts)
  const { next, saved, schema, resources, samples } = prepared
  const { state, current } = source
  if (state.active === plan.id && next.token === selection.token) {
    return { active: next, canRollback: !!state.previous }
  }
  if (plan.token !== selection.token) throw conflict('The installation plan changed. Review it again.')
  const now = new Date()
  const same = state.active === plan.id
  const theme = same ? current.theme : saved?.theme ?? prepared.theme
  next.token = plan.token
  await withDbTransaction(event, db, async (tx, statements) => {
    const context = { tx, statements, actorId, now }
    await assertSnapshot(tx, statements, and(source.guard, schema.guard, prepared.resourceGuard))
    await schema.write(tx, statements, actorId, now)
    if (!saved) await createSiteResources(context, next, resources)
    await createSampleDrafts(context, next, schema, samples)
    if (!same) state.previous = current
    state.installed[plan.id] = { installation: next, theme }
    await switchAssignment(tx, statements, state, current, {
      id: plan.id, layoutId: same ? current.layoutId : next.layoutId, theme
    }, actorId, now)
  }).catch(handleInstallError)
  return { active: next, canRollback: !!state.previous }
}

export async function rollbackTemplate(
  event: H3Event, db: Db, token: string, actorId: string | null
): Promise<TemplateStatus> {
  const { state, current, guard } = await snapshot(db)
  const previous = state.previous
  if (!previous || activeInstallation(state)?.token !== token) throw conflict('This activation is no longer current')
  if (previous.id) state.installed[previous.id]!.installation.token = digest(newId())
  state.previous = null
  await withDbTransaction(event, db, async (tx, statements) => {
    await assertSnapshot(tx, statements, guard)
    await switchAssignment(tx, statements, state, current, previous, actorId, new Date())
  }).catch(handleInstallError)
  return { active: activeInstallation(state), canRollback: false }
}
