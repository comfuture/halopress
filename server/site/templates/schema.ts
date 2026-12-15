import { and, eq, exists, notExists, sql } from 'drizzle-orm'
import type { SiteTemplate, TemplatePlan } from '../../../shared/site-template'
import { isReservedSchemaKey } from '../../../shared/public-routing'
import { getCanonicalPublicPath, publishSchemaCollectionRoute } from '../../cms/public-routes'
import { compileSchemaAst } from '../../cms/compiler'
import { revisionValues } from '../../cms/document-revisions'
import { assertPublishedFieldCompatibility, getPublishedSchemaFields } from '../../cms/published-search'
import { getDraft, getPublishedSchema } from '../../cms/repo'
import { writeSchemaPublication } from '../../cms/schema-publication'
import type { SchemaAst } from '../../cms/types'
import { schemaAstSchema } from '../../cms/zod'
import type { Db } from '../../db/db'
import { documentRevision, schemaActive, schemaDraft, schemaRole } from '../../db/schema'
import { executeDbStatement, type DbStatement } from '../../db/transaction'
import { newId } from '../../utils/ids'

export async function prepareSchema(db: Db, template: SiteTemplate, plan: TemplatePlan) {
  const { schemaKey, changes, conflicts } = plan
  if (isReservedSchemaKey(schemaKey)) conflicts.push('Choose a Schema key outside reserved routes.')
  const roleWhere = and(eq(schemaRole.schemaKey, schemaKey), eq(schemaRole.roleKey, 'anonymous'))
  const [existing, draft, path, role] = await Promise.all([
    getPublishedSchema(db, schemaKey, { includeInactive: true }),
    getDraft(db, schemaKey),
    getCanonicalPublicPath(db, 'schema', schemaKey),
    db.select().from(schemaRole).where(roleWhere).get()
  ])
  const ast: SchemaAst = structuredClone(existing?.ast ?? {
    schemaKey,
    title: template.schema.title,
    fields: [],
    presentation: {
      contractVersion: 1, preset: 'article',
      collectionTemplate: template.design === 'journal' ? 'list' : 'cards',
      detailTemplate: 'article'
    }
  })
  if (existing) {
    if (existing.status !== 'active' || !role?.canRead) conflicts.push('Choose an active Schema that allows anonymous reading.')
  } else {
    changes.push(`Create public Schema “${ast.title}” (${schemaKey}) with anonymous read access.`)
  }
  const added: string[] = []
  for (const field of template.schema.fields) {
    const match = ast.fields.find(f => f.key === field.key)
    if (match) {
      if (match.kind !== field.kind || match.system) {
        conflicts.push(`Incompatible field ${schemaKey}.${field.key}. Choose a different Schema.`)
      } else if (field.kind === 'enum') {
        if (!match.search?.filterable || match.search.mode !== 'exact_set') {
          conflicts.push(`Enable exact-set filtering on ${schemaKey}.${field.key} before installing.`)
        }
        if (field.enumValues?.some(option => !match.enumValues?.some(v => v.value === option.value))) {
          conflicts.push(`Missing options in ${schemaKey}.${field.key}. Review the Schema first.`)
        }
      }
      continue
    }
    added.push(field.key)
    ast.fields.push({
      ...field, id: newId(),
      required: !existing && ['title', 'body'].includes(field.key),
      ...(field.kind === 'enum' ? { search: { mode: 'exact_set', filterable: true } } : {})
    })
  }
  const publish = !existing || !!added.length
  if (existing) changes.push(publish
    ? `Publish a new ${schemaKey} version with optional fields ${added.join(', ')}. Existing entries stay unchanged.`
    : `Reuse ${schemaKey} v${existing.version}.`)
  if (publish && draft && JSON.stringify(draft.ast) !== JSON.stringify(existing?.ast)) {
    conflicts.push(`Resolve the pending ${schemaKey} draft before installing or choose another Schema key.`)
  }

  const version = (existing?.version ?? 0) + Number(publish)
  const compiled = compileSchemaAst(schemaAstSchema.parse(ast), version)
  const requiredKeys = new Set(template.schema.fields.map(f => f.key))
  const fieldIds = Object.fromEntries(ast.fields.filter(f => requiredKeys.has(f.key)).map(f => [f.key, f.id]))
  // A removed enum key may still be bound to a different ID by published
  // entries. Check the same history as the public Menu and widget readers.
  if (existing && !conflicts.length) {
    try {
      const publishedSchemas = await getPublishedSchemaFields(db, schemaKey, 'published')
      for (const field of template.schema.fields) {
        if (field.kind !== 'enum') continue
        assertPublishedFieldCompatibility({
          config: { fieldId: fieldIds[field.key]!, fieldKey: field.key, kind: field.kind },
          publishedSchemas, capability: 'filterable'
        })
      }
    } catch (error) {
      if (!(error instanceof Error) || !('statusCode' in error) || error.statusCode !== 409) throw error
      conflicts.push(`Published ${schemaKey} entries have incompatible search fields. Review those entries or choose another Schema.`)
    }
  }
  if (!publish && !path) changes.push(`Restore collection URL /${schemaKey}.`)
  const source = { path, version: existing?.version, draft: draft?.revision, permission: role?.canRead, status: existing?.status }
  // A stale D1 write must abort the whole batch, including a concurrent
  // permission change after the activation plan was computed.
  const anyone = db.select({ one: sql`1` }).from(schemaRole).where(and(roleWhere, eq(schemaRole.canRead, true)))
  const active = db.select({ one: sql`1` }).from(schemaActive).where(and(
    eq(schemaActive.schemaKey, schemaKey), eq(schemaActive.status, 'active'), eq(schemaActive.activeVersion, existing?.version ?? 0)
  ))
  const working = db.select({ one: sql`1` }).from(schemaDraft).where(and(
    eq(schemaDraft.schemaKey, schemaKey), draft ? eq(schemaDraft.currentRevision, draft.revision) : undefined
  ))
  const guard = and(
    existing ? and(exists(active), exists(anyone)) : undefined,
    draft ? exists(working) : notExists(working)
  )

  async function write(tx: Db, statements: DbStatement[] | undefined, actorId: string | null, now: Date) {
    if (!publish) {
      if (!path) await publishSchemaCollectionRoute({ db: tx, statements, schemaKey, now })
      return
    }
    if (draft) {
      const revision = draft.revision + 1
      await executeDbStatement(tx.update(schemaDraft).set({
        astJson: JSON.stringify(ast), currentRevision: revision, updatedAt: now, updatedBy: actorId
      }).where(eq(schemaDraft.schemaKey, schemaKey)), statements)
      await executeDbStatement(tx.insert(documentRevision).values(revisionValues({
        documentKind: 'schema-draft', documentId: schemaKey, schemaKey, revision, action: 'save',
        state: { snapshot: ast, title: ast.title, status: 'draft' }, actorId, createdAt: now
      })), statements)
    }
    await writeSchemaPublication(tx, statements, {
      schemaKey, version, previousVersion: existing?.version ?? null,
      title: ast.title, ast, ...compiled, note: 'Site Template ' + template.name, actorId,
      layoutId: ast.presentation?.layoutId ?? null, now
    })
  }
  return { fieldIds, source, guard, compiled, version, write }
}
