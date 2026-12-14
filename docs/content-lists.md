# Content Lists on Pages

In **Desk → Pages**, create a Page and choose its permalink in **Page settings**.
In the editor, choose **Blocks → Content List** or type `/Content List`.
Select the list or choose **Edit list** to open its properties in **Blocks**. Choose a collection. Add a filter to restrict the
stories to a published enum option. A field must have filtering enabled in the
Schema. Selecting several options matches any of them, even on a single-choice
field. Separate fields must all match. If previous Schema versions had
filtering disabled, republish affected stories under the current Schema
before filtering on that field.

## Editorial recipes

- **Newsroom** — Publish a Page at `/newsroom`. Put a one-story Blog list
  at the top, then use Columns to place three society stories beside four
  culture stories. Add an editorial paragraph and five sports stories below.
  Set each navigation control to **More link**. The matching collection
  keeps the selections in its query string. Alternatively, pick a published
  Page. **Skip first** omits the lead item from a teaser with the same order
  and filters.
- **Sports** — Publish `/sports` with a custom introduction, a sports-only
  list of ten stories and **Pagination**. Choose **Choose insertion point → Insert after 3** in the
  properties panel, switch the placement to **Banner**, choose an image, supply
  alternative text and an optional link, and leave **First page only** set.
  Place a **Custom Page** after story six on **Every page**. Pick a published
  Page whose body should appear inline. The resulting section owns its own
  permalink, title, layout and metadata. `/article?category=sports` remains
  a separate automatic archive.
- **Journal** — Publish `/journal` with an author introduction, a Blog list
  ordered newest first, a short inline text placement and a More link to
  the archive. Duplicate the list using its block handle to start another
  section with independent settings.

Valid settings update the canvas immediately. Check the tablet and mobile previews, save the Page
and publish. Changing a referenced Page's published body updates the inline
placement on the next request. A withdrawn Page disappears from the list.
Preview and publication identify unavailable references for repair.

## Delivery and limits

A Page stores a versioned `contentList` node with an instance ID, Schema
key, stable field IDs, selected values, display and placement rules. Published
records are queried on demand. Each list supports 1–24 stories, four fields,
ten values per field and eight placements. Teasers may skip up to 24 rows.
A Page, including repeated embedded bodies, can show at most 12 lists and
120 stories, with 16 embedded Pages, three levels of embedding and 24 banner
assets. Embedded lists show a single slice. Top-level lists support independent
paging. Cyclic references cannot be published.

The database filters the anonymous, published projection before keyset
pagination by creation time and content ID. Placements are applied after
pagination, in editor order at the same position. If a page contains only
three stories, a placement after the sixth story is omitted. All inserts are
excluded from story counts and cursor calculation.

Each request reads Schema and search metadata in batches, with one Page
lookup per embedding level, one additional batch for More destinations, and
one for banner assets when needed. There is one story query per distinct
source, filter, count, order and cursor, bounded by the list limit. A duplicate
teaser shares results within that request. The SQLite test fixture uses six
statements for two identical filtered lists, including one More destination.
There is no shared widget-result cache.

The initial HTML contains all stories and real links. On a published Page,
the small reader script follows pagination links and replaces the relevant
feed in place. Sibling list positions remain in the URL. Without JavaScript
these links load a complete Page. Portable document exports use a short
deterministic message in place of each live list. The authenticated preview
endpoint accepts a list definition, always queries published content, and
returns private, non-indexable output.
