# Site Templates

## Launch and customize a site

Sign in as an administrator and enable Site features. Open **Site → Templates** in Desk and select a starter. Use **Mobile** to review the narrow layout and **Preview without posts** to see what visitors get before publication. Previews use the local catalog. They do not write any resources.

| Starter | Default Schema | Editable Pages |
| --- | --- | --- |
| Brand site | `project` | `/practice`, `/studio`, `/contact` |
| Personal blog | `post` | `/journal`, `/about` |
| News portal | `article` | `/front-page`, `/newsroom`, `/sports` |

1. Open **Schema and page paths** to select another Schema key or change a Page address before installation. Leave the fields blank to use the defaults.
2. Optionally select **Add example posts as private drafts**. The starters include text only. Add your own images through Desk.
3. Choose **Review changes**. Resolve occupied paths or incompatible fields. A new Schema grants anonymous read access to its public entries. The installer can add optional fields to an existing public Schema. It preserves existing field IDs and refuses to widen private access, replace incompatible fields or overwrite a pending Schema draft.
4. Choose **Activate template**. This publishes the Pages immediately and switches the home assignment, default Layout and Theme. The home Page still has its own permalink. Existing records and their URLs stay in place.
5. Edit and publish the home Page in Pages. Update the Menu, Layout and Theme independently in Site. Review the example drafts in Content and publish only those you want to show. Matching published entries flow into lists without another Page publication.

### Restore the previous site

**Restore previous site** restores the last home, default Layout and Theme assignments. It is a single switch back. Created resources, published Pages, Schema changes and user edits survive. To withdraw a specific Page, unpublish it separately.

If activation detects a concurrent edit, review the plan again. Reactivating the same package reuses its resources and avoids adding duplicate samples. Change an installed Page path in the Page editor. If a required Page has been withdrawn, restore and republish it before reactivating the starter.

## Build a news feed by hand

Publish an Article Schema with a selectable enum field named `category`. Enable filtering with the exact-set search mode and add the five stored values `society`, `culture`, `politics`, `entertainment` and `sports`. The labels can be 사회, 문화, 정치, 연예 and 스포츠. Ensure that anonymous readers have access to the published Schema.

Add a field-options source to a Menu, choose Article and the Category field, and place the source at the top level or inside a group. Include this Menu in the assigned Layout. Publish a sports Article and open `/article?category=sports`. An automatic collection needs no authored Page. Labels and ordering come from the Schema. Using a field named `topic` instead gives `/article?topic=sports`.

The repeated query `/article?category=sports&category=culture` matches either value. Adding `&region=seoul` requires a matching region as well, when that filter exists. A detail URL such as `/article/sports` always addresses one record.

For an editorial landing, add Content List blocks to a Page and publish it at an independent path such as `/newsroom`. Choose different filters and counts for each block. A dedicated `/sports` Page can use a Content Preview for the first story, an image block and a Content List with offset 1 for the next four. A link to the full filtered collection still opens `/article?category=sports`.

## Use URL values on a Page

1. In **Page settings → Canonical path**, enter `/user/[username]`. Start with a fixed segment. Each bracketed name captures one segment and must be unique. Names start with an ASCII letter and can contain letters, digits, underscores and hyphens.
2. Use **Insert variable** in the editor toolbar, or type `{{username}}` in a heading, paragraph or Page title. Use the braces button beside a Content List or Content Preview heading. For an enum filter, choose **Variable** beside the field label or **Use {{category}}** inside the Category dropdown. Click the token to choose another path or query name. **Fixed values** returns to the enum options.
3. Choose **Preview → URL values**. Enter `Alice` for username and `?category=sports&category=culture` for Query. These sample values stay in the current editor session.
4. Publish and visit `/user/Alice?category=sports&category=culture`. The name keeps its case. Binding Category to `category` matches either enum value. The same query works on fixed Pages.

A path capture takes priority over a query of the same name. Use `{{query.username}}` to explicitly select the query or `{{path.username}}` to require a capture. Repeated query values display in order, separated by commas. Use **Default text** in the picker or type `{{username | Guest}}` to display a fallback when the variable is absent. Without a default, missing text is empty.

Each variable filter has a **When missing** setting. **Show no results** keeps the original behavior. **Skip this filter** removes just this condition, so a Page with only a Category filter shows all public articles when `category` is absent. **Use default values** selects one or more enum options. For example, select sports and culture to show those two categories until a visitor supplies a category. A supplied value replaces the defaults. Blank, invalid or excessive inputs show no stories. Filters support up to ten values of up to 256 characters each. Values are plain text and cannot supply code, URLs, schema keys or field identifiers.

Collections use `/[schema]` with query filters. Entries use `/[schema]/[slug]`. Exact registered URLs and redirect history take priority over Page patterns. Overlapping Page patterns are rejected. Only concrete addresses appear in generated menus and the sitemap. Changing a pattern retires it. A fixed redirect cannot point to a pattern without its missing parameters.

For headless delivery, pass the decoded concrete `path` and optional encoded `search` string to both `/api/delivery/route` and `/api/delivery/page/{id}`. Omit `path` from the Page endpoint to retrieve the published template.

## Package contract

The local catalog in `shared/site-templates.ts` supplies plain data to `shared/site-template.ts`. The installer accepts an approved catalog ID and selections. Clients cannot submit a package body to activate. A future provider can supply the same data to the server-side validator.

- Version 1 uses a package ID, numeric three-part version, publisher, metadata, supported capabilities and one of three code-owned design values. A changed package digest under an installed ID requires a separate upgrade path. Automatic package replacement and remote installation are unsupported.
- Each package contains Theme tokens, a semantic Layout, a Menu, one Schema requirement, Pages, a home Page key and optional example entries. Use unique local keys in links, filters and placements. The installer resolves those references to local IDs and validates publication content. Keep `assets` empty. Version 1 cannot import files or external asset IDs.
- Package authors cannot supply arbitrary HTML, CSS, scripts, imports, runtime component names or Nuxt layouts. Only application code maps semantic data to a renderer. The public site reads published revisions. The private catalog preview uses fixture data.
- The review token covers the parsed package, selections and relevant saved state. Activation validates the plan again before a SQLite transaction or D1 batch. The global `site.templates` setting records installed mappings and the previous assignment. Failed writes abort the entire switch.
