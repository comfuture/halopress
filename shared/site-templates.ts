import type { SiteTemplate } from './site-template'
import { createLayoutDocumentFromPreset } from './site-layout'
import { defaultSiteTheme } from './site-theme'
import type { ContentList } from './content-list'

type Page = SiteTemplate['pages'][number]
type Block = Page['content']
type Schema = SiteTemplate['schema']
type MenuItem = SiteTemplate['menu']['items'][number]

function heading(text: string, level = 2) {
  return { type: 'heading', attrs: { level }, content: [{ type: 'text', text }] }
}
function paragraph(text: string) {
  return { type: 'paragraph', content: [{ type: 'text', text }] }
}
function link(text: string, href: string) {
  return { type: 'paragraph', content: [{ type: 'text', text, marks: [{ type: 'link', attrs: { href, target: '_self' } }] }] }
}
function columns(...sections: Block[][]) {
  return { type: 'columns', attrs: { narrow: 1, ratio: 'even' }, content: sections.map(content => ({ type: 'column', content })) }
}
function list(schemaKey: string, id: string, heading: string, options: Partial<ContentList> = {}) {
  return { type: 'contentList', attrs: { version: 1, schemaKey, id, heading, ...options } }
}
function page(key: string, path: string, title: string, ...content: Block[]): Page {
  return { key, title, path, content: { type: 'doc', content } }
}
function pageLink(pageId: string, label: string): MenuItem {
  return { id: pageId, label, destination: { type: 'page', pageId }, children: [] }
}
function collection(schemaKey: string, label: string): MenuItem {
  return { id: 'archive', label, destination: { type: 'collection', schemaKey }, children: [] }
}
function navigation(schemaKey: string, fieldId: string): MenuItem {
  return { id: 'topics', kind: 'dynamic', source: { version: 1, type: 'fieldOptions', schemaKey, fieldId } }
}
function field(key: string, title: string, labels: Record<string, string>): Schema['fields'][number] {
  return { key, title, kind: 'enum', enumValues: Object.entries(labels).map(([value, label]) => ({ value, label })) }
}

const fields: Schema['fields'] = [
  { key: 'title', title: 'Title', kind: 'string' },
  { key: 'body', title: 'Body', kind: 'richtext' },
  { key: 'summary', title: 'Summary', kind: 'text' },
  { key: 'image', title: 'Cover', kind: 'asset' }
]
function example(title: string, summary: string, data: Record<string, string>) {
  return { title, content: { ...data, summary, body: { type: 'doc', content: [paragraph(summary)] } } }
}

// These helpers produce ordinary serializable package data. A provider only needs
// the manifest, never a component, site-specific database ID or template script.
function starter(id: string, name: string, description: string, design: SiteTemplate['design'], primary: string, background: string, text: string) {
  const theme = defaultSiteTheme()
  theme.colorMode = 'light'
  Object.assign(theme.colors.light, { primary, background, text })
  theme.typography.headingFontFamily = design === 'showcase' ? 'system-sans' : 'system-serif'
  theme.typography.bodyFontFamily = 'system-sans'
  theme.radii = { control: 0.125, sm: 0.125, md: 0.25, lg: 0.25 }

  const layout = createLayoutDocumentFromPreset('header-footer-justified', 'base', name)
  if (design === 'journal') layout.grid.maxWidth = 'content'
  if (design === 'newspaper') {
    layout.grid.gap = 'compact'
    const header = layout.grid.regions.find(region => region.id === 'header')!
    header.flow = 'center'
  }
  if (design === 'showcase') layout.grid.gap = 'spacious'

  return {
    contractVersion: 1 as const, id, version: '1.0.0', publisher: 'HaloPress', name, description,
    design, theme, layout, home: 'home', assets: [],
    capabilities: ['layout', 'theme', 'menu', 'pages', 'collections', 'contentList', 'samples'] as SiteTemplate['capabilities']
  }
}

const brand: SiteTemplate = {
  ...starter('brand', 'Brand site', 'Services, selected work and a contact page.', 'showcase', '#b33c19', '#faf9f5', '#212220'),
  schema: { key: 'project', title: 'Project', fields: [...fields, field('type', 'Project type', { house: 'Homes', civic: 'Public spaces' })] },
  menu: { version: 1, items: [collection('project', 'Work'), pageLink('studio', 'Studio'), pageLink('contact', 'Contact')] },
  pages: [
    page('home', '/practice', 'Spaces for everyday life.',
      paragraph('Architecture and interiors · Seoul'),
      columns(
        [heading('Architecture'), paragraph('Homes and shared spaces shaped by light, weather and the land.')],
        [heading('Interiors'), paragraph('Rooms, furniture and fittings designed together, down to the last detail.')],
        [heading('Our studio'), link('Meet the practice →', '/studio')]
      ),
      list('project', 'work', 'Selected work', { display: 'cards', limit: 3 }),
      link('Start a project ↗', '/contact')),
    page('studio', '/studio', 'Our studio',
      paragraph('We work with homeowners and local communities across Korea. Each project begins with a visit to the site.'),
      heading('What we do'), paragraph('Site studies, architectural design, interiors and construction supervision.'),
      link('Tell us about your project →', '/contact')),
    page('contact', '/contact', 'Start a project',
      paragraph('Send the location, approximate size and timeline for your project.'),
      link('hello@example.com', 'mailto:hello@example.com'))
  ],
  samples: [
    example('Courtyard house', 'Three rooms open onto a sheltered garden in the hills outside Seoul.', { type: 'house' }),
    example('Neighbourhood library', 'A former workshop finds a second life as a public reading room.', { type: 'civic' })
  ]
}

const blog: SiteTemplate = {
  ...starter('blog', 'Personal blog', 'An introduction, chronological posts and topic archives.', 'journal', '#235f50', '#fcfbf7', '#233c35'),
  schema: { key: 'post', title: 'Post', fields: [...fields, field('topic', 'Topic', { notes: 'Notes', travel: 'Travel' })] },
  menu: { version: 1, items: [collection('post', 'Archive'), navigation('post', 'topic'), pageLink('about', 'About')] },
  pages: [
    page('home', '/journal', 'Notes from the road',
      paragraph('I’m Min, a writer in Seoul. I keep this journal to remember the places I walk through and the people I meet.'),
      link('More about me →', '/about'),
      list('post', 'featured', 'Latest essay', { display: 'blog', limit: 1, navigation: 'none' }),
      list('post', 'archive', 'Earlier entries', { display: 'list', limit: 6, skip: 1 })),
    page('about', '/about', 'About me',
      paragraph('Most of my weekends start with a train ticket and a notebook. I write about small towns, walking routes and the things that change along the way.'),
      link('Email me', 'mailto:hello@example.com'))
  ],
  samples: [
    example('Walking the old railway', 'The first thing I noticed was the quiet beside the tracks.', { topic: 'travel' }),
    example('A notebook for December', 'A pocket map and a few pencil marks are all I have left of that winter.', { topic: 'notes' })
  ]
}

const topics = { society: '사회', culture: '문화', politics: '정치', entertainment: '연예', sports: '스포츠' }
function section(value: keyof typeof topics, limit: number) {
  return list('article', value, topics[value], { filters: [{ fieldId: 'category', values: [value] }], limit })
}
const news: SiteTemplate = {
  ...starter('news', 'News portal', 'Lead stories, latest headlines and five topic feeds.', 'newspaper', '#a21d2d', '#ffffff', '#171a20'),
  schema: { key: 'article', title: 'Article', fields: [...fields, field('category', 'Category', topics), { key: 'byline', title: 'Byline', kind: 'string' }] },
  menu: { version: 1, items: [collection('article', '전체'), navigation('article', 'category'), pageLink('sections', '섹션별 보기')] },
  pages: [
    page('home', '/front-page', '오늘의 뉴스',
      list('article', 'lead', '주요 기사', { display: 'blog', limit: 1, navigation: 'none' }),
      list('article', 'latest', '최신 기사', { skip: 1, limit: 5 }),
      section('society', 3), section('culture', 4), section('politics', 3),
      link('섹션별로 보기 →', '/newsroom'), link('뉴스 검색 →', '/search')),
    page('sections', '/newsroom', '섹션별 보기',
      section('society', 3), section('culture', 4), section('politics', 3), section('entertainment', 3),
      section('sports', 5), link('스포츠 특집 →', '/sports')),
    page('sports', '/sports', '스포츠 특집',
      paragraph('경기장의 안팎에서 만난 사람들의 이야기를 모았습니다.'),
      list('article', 'coverage', '현장 소식', { display: 'blog', filters: [{ fieldId: 'category', values: ['sports'] }], limit: 10, navigation: 'pages' }),
      link('스포츠 기사 전체 보기 →', '/article?category=sports'))
  ],
  samples: [
    example('골목에 문을 연 작은 도서관', '동네 주민들이 쓰지 않던 공간을 아이들의 방과 후 독서실로 바꿨다.', { category: 'society', byline: '김지은' }),
    example('오래된 극장에 다시 불이 켜졌다', '지역 영화인들이 준비한 특별 상영회가 관객을 맞는다.', { category: 'culture', byline: '이현우' }),
    example('시의회, 시민이 제안한 예산안 논의', '주민들이 직접 제안한 생활 개선 사업이 논의 테이블에 올랐다.', { category: 'politics', byline: '강정민' }),
    example('소극장에서 만나는 어쿠스틱 무대', '신인 음악가들이 작은 공연장을 찾아 관객과 가까이에서 호흡한다.', { category: 'entertainment', byline: '한예린' }),
    example('한강을 따라 달리는 첫 마라톤', '첫 완주에 도전하는 동호인들이 출발선에 섰다.', { category: 'sports', byline: '최민수' })
  ]
}

export const siteTemplates: SiteTemplate[] = [brand, blog, news]
