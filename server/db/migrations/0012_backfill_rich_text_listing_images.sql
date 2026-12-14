-- Rebuild missing thumbnails only. Never use the working copy as a
-- substitute for an absent published revision.
WITH RECURSIVE sources AS (
  SELECT l.content_id, l.projection_scope, s.registry_json,
    CASE l.projection_scope WHEN 'working' THEN c.content_json
                            WHEN 'published' THEN r.content_json END AS document
  FROM content_listing l
  JOIN content c ON c.id = l.content_id AND c.schema_key = l.schema_key
  JOIN "schema" s ON s.schema_key = l.schema_key AND s.version = l.schema_version
  LEFT JOIN publication_revision r ON r.id = c.published_revision_id
    AND r.document_id = c.id AND r.document_kind = 'content'
    AND r.schema_key = l.schema_key AND r.schema_version = l.schema_version
  WHERE l.image IS NULL
), nodes(content_id, projection_scope, position, node) AS (
  SELECT src.content_id, src.projection_scope, printf('%08d', field.key), body.value
  FROM sources src,
    json_each(CASE WHEN json_valid(src.registry_json) THEN src.registry_json END, '$.fields') field,
    json_each(CASE WHEN json_valid(src.document) THEN src.document END) body
  WHERE src.document LIKE '%/assets/%' AND body.type = 'object'
    AND CASE WHEN field.type = 'object' THEN json_extract(field.value, '$.kind') END = 'richtext'
    AND body.key = CASE WHEN field.type = 'object' THEN json_extract(field.value, '$.key') END
  UNION ALL
  SELECT n.content_id, n.projection_scope, n.position || '.' || printf('%08d', child.key), child.value
  FROM nodes n, json_each(n.node, '$.content') child
  WHERE json_type(n.node, '$.content') = 'array' AND child.type = 'object'
), images AS (
  SELECT content_id, projection_scope, position, json_extract(node, '$.attrs.src') AS src
  FROM nodes WHERE json_extract(node, '$.type') = 'image'
), paths AS (
  SELECT content_id, projection_scope, position,
    substr(src, 1, min(instr(src || '?', '?'), instr(src || '#', '#')) - 1) AS path
  FROM images WHERE length(src) <= 2048
), ranked AS (
  SELECT content_id, projection_scope, path,
    row_number() OVER (PARTITION BY content_id, projection_scope ORDER BY position) AS ordinal
  FROM paths
  WHERE path GLOB '/assets/?*/raw' AND substr(path, 9, length(path) - 12) NOT GLOB '*[^a-zA-Z0-9_-]*'
)
UPDATE content_listing AS listing SET image = ranked.path
FROM ranked
WHERE ranked.ordinal = 1 AND listing.content_id = ranked.content_id
  AND listing.projection_scope = ranked.projection_scope AND listing.image IS NULL;
