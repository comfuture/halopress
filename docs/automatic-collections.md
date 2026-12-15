# Automatic collections

A published Schema owns its collection path. Automatic lists are filtered views of that collection and work with no authored Pages, installed Site Template or Page widgets.

| URL | Owner and selection |
| --- | --- |
| `/article` | Full public Article collection |
| `/article/foo` | Content permalink for the slug `foo` |
| `/article?foo=bar` | Article collection filtered on the enum field named `foo` |
| `/article?topic=sports&topic=culture&region=seoul` | Sports or culture, limited to Seoul |
| `/sports` | Independent authored Page, with its own Layout, metadata and content |

Query combinations never register new public routes, redirects or sitemap entries. Their canonical URL stays at the Schema collection. Keep all selected values in the link you share. A curated section can link to one of these lists and can change its own permalink independently.

## Set up a news archive in Desk

1. In **Schemas**, add or select an enum such as **Topic** in Article. Give each option a stable stored value and a reader-facing label. Add **Region** to offer a second filter.
2. Open **Settings → Automatic lists**. Choose **Enable filtering** on each desired field. The Schema must allow anonymous reads. Save the draft and use **Review & publish**. Enabling filtering does not rewrite existing content or change permissions.
3. Check older published records. If an earlier Schema version stored the same field without filtering, or used the key for a different field, migrate those entries to the compatible Schema and republish before using that filter. A normal save or publish can preserve the old version. Alternatively unpublish the incompatible entries. Desk flags this conflict in the list preview and navigation editor.
4. Choose a shared **Collection** style and **Layout** in Settings. Under **Automatic lists**, set the heading, order, page size, thumbnails, summaries and dates. **Apply to** shows the destination and preview for each option, including empty ones. Single-option overrides inherit missing settings. **Use shared design** removes an override. Combined filters use the shared design. Review desktop and mobile previews, save the draft and publish.
5. In **Site → Edit navigation → Group by field**, choose Article and Topic. Place the group at the top level or under an existing link. Inspect the generated links, then choose **Add links → Save navigation**. Groups follow published Schema order unless you select or reorder options. Select several options and choose **Combine into one link** to create a named filtered collection with a repeated query key. Choose a subset when the group and neighboring sources would exceed 12 top-level or 8 child links.
6. Check the public page while signed out. New options appear on publication in all-options groups. Changing labels leaves URLs intact. Repair removed values in a saved subset. Removing the Menu group leaves collection links usable.

## Query behavior

- Use actual Schema and field keys, and the stored enum value. Encode once with URLSearchParams. Repeat keys for OR, combine fields with AND. This applies even when each record stores a single enum choice. Up to four filter fields and ten distinct choices per field are supported.
- A legacy comma-separated selection works unless the whole string matches a literal option, which takes precedence. New links always repeat keys. Missing, disabled, unknown or over-limit choices fail the request.
- Search with `q`. Sort by updated time with `order=desc` or `asc`. IDs break ties. Set `pageSize` between 1 and 50. Follow the generated next and previous links. A `cursor` is specific to the Schema, selection, search, order and page size.
- Campaign keys such as `utm_source`, `gclid`, `fbclid` and `msclkid` are preserved without filtering. A field colliding with a control, campaign key or inherited object key uses the prefix `f.`, for example `/article?f.q=music&q=concert`.
- Lists use the anonymous published projection, even for signed-in staff. Draft edits stay private. An unclassified entry can appear in the full collection but will not match a filter requiring an absent value.
