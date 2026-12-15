# Published-content search

Search is a direct, bounded read from the published content listing in D1 or
SQLite. Publishing updates the listing and typed field projections in the same
transaction as the immutable publication revision. Draft saves never change
public search. Unpublishing removes results immediately.

```http
POST /api/keyword-search
Content-Type: application/json

{"contractVersion":2,"query":"서울 news","operator":"all","schemaKeys":["article"],"limit":12}
```

The response contains `contractVersion`, `items`, and `nextCursor`. Each item
contains its content/schema identity, title, description, image, and public `to`
path. Pass the opaque `nextCursor` with the same query to retrieve another page.
Results sort by publication update time and content ID, giving stable pagination
when several articles share a timestamp.

Text search performs literal substring matching on published titles and
summaries. ASCII matching is case-insensitive; Korean phrases match directly.
`all` requires every whitespace-separated term, while `any` accepts one term.
There is no morphology, body-text search, relevance score, analyzer initialization,
indexing delay, external service, or browser model download.

Bounds: 256 query characters, 8 distinct terms, 20 schema keys, 4 typed filters,
and 1–50 results per page. The contract rejects old token requests. SQL values
are bound parameters; percent and underscore are literal text.

Optional `filters` use stable `fieldId` values and `exact`, `exact_set`, or `range`
operators against the published typed projection. Disabled fields cannot be
queried through old projections. Access rules and schema lifecycle apply before
pagination. Responses are private/no-store with `Vary: Cookie`.

The SSR search component includes initial results in HTML. Subsequent searches
and pagination reuse the same endpoint. The existing `/api/search` endpoint
continues serving Desk typed filtering and sorting.
