import { and, eq, exists, inArray, like, ne, or, sql } from 'drizzle-orm'
import { layoutAssetIds, type LayoutDocument } from '../../shared/site-layout'
import type { Db } from '../db/db'
import {
  asset, content, documentAssetRef, layoutReference, page, publicationRevision, schemaActive, schemaRole
} from '../db/schema'
import { executeDbStatement, type DbStatement } from '../db/transaction'

function readyImage() {
  return and(eq(asset.status, 'ready'), eq(asset.kind, 'image'), like(asset.mimeType, 'image/%'))
}

export async function availableLayoutAssets(db: Db, document: LayoutDocument): Promise<Set<string>> {
  const ids = layoutAssetIds(document)
  const available = new Set<string>()
  // Each of up to 64 placeholders may contain four images. Leave room for
  // the readiness predicates within the D1 bound-parameter limit.
  for (let offset = 0; offset < ids.length; offset += 80) {
    const rows = await db.select({ id: asset.id }).from(asset)
      .where(and(inArray(asset.id, ids.slice(offset, offset + 80)), readyImage()))
    for (const row of rows) available.add(row.id)
  }
  return available
}

export function layoutAssetOwner(layoutId: string) {
  return and(eq(documentAssetRef.documentKind, 'layout'), eq(documentAssetRef.documentId, layoutId))
}

// Every save replaces the live Layout revision. Retention covers unassigned
// Layouts too. Public access is independently gated on a live assignment.
export async function syncLayoutAssetReferences(tx: Db, statements: DbStatement[] | undefined, document: LayoutDocument) {
  await executeDbStatement(tx.delete(documentAssetRef).where(layoutAssetOwner(document.layoutId)), statements)
  const ids = layoutAssetIds(document)
  for (let offset = 0; offset < ids.length; offset += 12) {
    const rows = ids.slice(offset, offset + 12).map(id => ({
      documentKind: 'layout',
      documentId: document.layoutId,
      projectionScope: 'published',
      // Recheck the asset inside the transaction. A missing image yields
      // NULL and aborts the entire revision, even with a deferred D1 batch.
      assetId: sql<string>`(${tx.select({ id: asset.id }).from(asset).where(and(eq(asset.id, id), readyImage()))})`
    }))
    await executeDbStatement(tx.insert(documentAssetRef).values(rows), statements)
  }
}

export async function hasPublishedLayoutAsset(db: Db, assetId: string) {
  const livePage = db.select({ one: sql`1` }).from(page)
    .innerJoin(publicationRevision, and(
      eq(publicationRevision.documentKind, 'page'), eq(publicationRevision.documentId, page.id),
      eq(publicationRevision.id, page.publishedRevisionId), eq(publicationRevision.layoutId, layoutReference.layoutId)
    )).where(and(eq(page.id, layoutReference.ownerId), ne(page.status, 'deleted')))
  // An older Schema version may still render one of its published entries.
  const liveContent = db.select({ one: sql`1` }).from(content)
    .innerJoin(publicationRevision, and(
      eq(publicationRevision.documentKind, 'content'), eq(publicationRevision.documentId, content.id),
      eq(publicationRevision.id, content.publishedRevisionId), eq(publicationRevision.schemaKey, content.schemaKey)
    )).where(and(
      eq(content.schemaKey, layoutReference.ownerId), ne(content.status, 'deleted'),
      eq(layoutReference.slot, sql`'published:' || ${publicationRevision.schemaVersion}`)
    ))
  const liveSchema = db.select({ one: sql`1` }).from(schemaActive)
    .innerJoin(schemaRole, and(eq(schemaRole.schemaKey, schemaActive.schemaKey),
      eq(schemaRole.roleKey, 'anonymous'), eq(schemaRole.canRead, true)))
    .where(and(
      eq(schemaActive.schemaKey, layoutReference.ownerId), eq(schemaActive.status, 'active'),
      or(eq(layoutReference.slot, sql`'published:' || ${schemaActive.activeVersion}`), exists(liveContent))
    ))
  const row = await db.select({ id: asset.id }).from(documentAssetRef)
    .innerJoin(asset, eq(asset.id, documentAssetRef.assetId))
    .innerJoin(layoutReference, eq(layoutReference.layoutId, documentAssetRef.documentId))
    .where(and(
      eq(documentAssetRef.assetId, assetId), eq(documentAssetRef.documentKind, 'layout'),
      eq(documentAssetRef.projectionScope, 'published'), readyImage(),
      or(
        and(eq(layoutReference.ownerType, 'site'), eq(layoutReference.ownerId, 'default'), eq(layoutReference.slot, 'default')),
        and(eq(layoutReference.ownerType, 'page'), eq(layoutReference.slot, 'published'), exists(livePage)),
        and(eq(layoutReference.ownerType, 'schema'), exists(liveSchema))
      )
    )).limit(1).get()
  return !!row
}
