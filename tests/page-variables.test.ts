import { describe, expect, it } from 'vitest'
import { bindPageDocument, pageVariables, variableText } from '../shared/page-variables'
import { collectionPath, generatedContentPath, normalizePagePath, publicRoutePattern } from '../shared/public-routing'

describe('public URL patterns', () => {
  it('builds entries, collections and concrete pages without losing value case', () => {
    expect(collectionPath('News_Feed')).toBe('/news_feed')
    expect(generatedContentPath('News_Feed', 'New story', 'id')).toBe('/news_feed/new-story')
    const pattern = publicRoutePattern(normalizePagePath('/User/[userName]/My Posts/[tag]'))
    expect(pattern.names).toEqual(['userName', 'tag'])
    const path = pattern.build({ userName: 'A_B', tag: '음악' })
    expect(path).toBe('/user/A_B/my-posts/음악')
    expect(pattern.match(path)).toEqual({ userName: 'A_B', tag: '음악' })
    expect(pattern.match('/user/A_B/my-posts')).toBeNull()
    expect(() => pattern.build({ userName: 'bad/name', tag: 'x' })).toThrow()
  })

  it.each(['/api/[id]', '/[name]', '/user/[]', '/user/[id]/[id]', '/user/[name]?a=b',
    '/user/first-[id]', '/u/[bad key]', '/u/[a/b]', '/u/[...slug]', '/u/[query.name]'])('rejects ambiguous pattern %s', (path) => {
    expect(() => normalizePagePath(path)).toThrow()
  })
})

describe('page variables', () => {
  it('prefers path values, permits explicit query access and never expands values recursively', () => {
    const vars = pageVariables({ name: 'A' }, new URLSearchParams('name=B&tag=music&tag=art&other={{name}}'))
    expect(variableText('{{name}} {{query.name}} {{ tag }} {{other}} ({{missing}})', vars)).toBe('A B music, art {{name}} ()')
    expect(variableText('{{constructor}} {{__proto__}} {{name.toString()}}', vars)).toBe(' {{__proto__}} {{name.toString()}}')
  })

  it('leaves marks, code, identifiers and structured URLs untouched', () => {
    const vars = pageVariables({}, new URLSearchParams('x=%3Cem%3E'))
    const text = { type: 'text', text: '{{x}}', marks: [{ type: 'link', attrs: { href: '{{x}}' } }] }
    const code = { type: 'codeBlock', content: [text] }
    const block = { type: 'pageBlock', attrs: { component: 'pageCTA', props: { title: '{{x}}', links: [{ label: '{{x}}', to: '{{x}}' }] } } }
    const doc = { type: 'doc', content: [text, code, block] }
    expect(bindPageDocument(doc, vars)).toEqual({ type: 'doc', content: [
      { ...text, text: '<em>' }, code,
      { type: 'pageBlock', attrs: { component: 'pageCTA', props: { title: '<em>', links: [{ label: '<em>', to: '{{x}}' }] } } }
    ] })
    expect(text.text).toBe('{{x}}')
  })
})
