# Content Previews and Lists on Pages

In **Desk → Pages**, choose **Blocks → Content Preview** or **Content List**.
Both are also available from the slash menu. Select a block to edit its
collection, filters, order and offset in **Blocks**.

Both blocks and the Desk content table use the configured cover or first
gallery image. When that is empty or the Schema has no image field, they use
the first HaloPress image in the rich text, in field and reading order.
The Desk table follows the working copy. Readers see only published images.

## Lead story and four headlines

1. Add **Content Preview**. Choose a collection and any published enum
   filters. Set **Offset** to **0** for the first matching story. The block
   shows its available cover image, title and excerpt.
2. Choose **Add following list**. The new Content List starts with the same
   collection, filters and order. Its offset is **1** and its story count is
   **4**, so it shows matching stories two through five.
3. Drag either block to another position or insert a regular image, link,
   callout or paragraph between them. The two blocks are independent after
   insertion. Change both filters if you want them to follow a different topic.
4. To show three topics side by side, add **Columns**, set the count to three
   and put a preview and list in each column. Long titles and metadata use
   one line with an ellipsis. Preview excerpts show up to three lines.
5. Check the tablet and phone previews, save and publish.

**Offset** is the number of matching stories to skip after filtering and
sorting. A preview at offset 3 shows the fourth story. A list with the same
filters and order at offset 4 continues with the fifth. The offset applies
once, including when readers page forward and back. A **More link** opens the
full filtered collection or a selected published Page.

## Delivery and compatibility

Pages store independent `contentPreview` and `contentList` nodes. Both use
the existing `skip` attribute for offsets from 0 to 1,000. A preview selects
one story. Lists support 1–24 stories. Both support up to four fields and
ten values per field. Values of the same field match with OR and different
fields combine with AND. The database filters the anonymous published
projection and orders by creation time and content ID.

Existing in-feed inserts remain readable and can be removed in properties.
New content between groups belongs in ordinary Page blocks. An existing insert
uses its original position and never counts as a story. Including embedded
bodies, a Page supports 12 feed blocks and 120 stories, 16 embedded Pages up
to three levels deep, and 24 legacy banner assets.

Each request reads Schema and search metadata in batches, with one Page
lookup per embedding level, one additional batch for More destinations, and
one for banner assets when needed. There is one story query per distinct
source, filter, count, offset, order, preview mode and cursor, bounded by the list limit. A duplicate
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
