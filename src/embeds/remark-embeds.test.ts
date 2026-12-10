import { describe, expect, test } from 'vitest'
import { parse } from '@markmap/parse'

import { remarkEmbeds } from './remark-embeds'
import { remarkWikilinks } from 'src/internal-links/remark-wikilinks'
import { inlinesToHtml } from 'src/html-nodes/inlines-to-html'


const html = (markdown: string) =>
  inlinesToHtml(parse(markdown, { plugins: [remarkEmbeds, remarkWikilinks] }).root.children[0].content)

describe('remarkEmbeds', () => {
  test('![[note]] becomes an embed element', () => {
    expect(html('# R\n- ![[note]]')).toBe('<mmng-embed linkText="note"></mmng-embed>')
  })

  test.each(['**file**', '*file*', '~file~', '==file==', '^file^', '++file++'])('keeps embed path %s literal', path => {
    expect(html(`# R\n- ![[${path}|200]]`)).toBe(`<mmng-embed linkText="${path}|200"></mmng-embed>`)
  })

  test('the link text keeps subpaths and sizes', () => {
    expect(html('# R\n- ![[note#Heading]]')).toBe('<mmng-embed linkText="note#Heading"></mmng-embed>')
    expect(html('# R\n- ![[image.png|200]]')).toBe('<mmng-embed linkText="image.png|200"></mmng-embed>')
  })

  test('the link text is escaped in the attribute', () => {
    expect(html('# R\n- ![[a"b]]')).toBe('<mmng-embed linkText="a&quot;b"></mmng-embed>')
  })

  test('text around an embed is preserved', () => {
    expect(html('# R\n- before ![[x]] after')).toBe('before <mmng-embed linkText="x"></mmng-embed> after')
  })

  test('an embed is not also turned into a wikilink', () => {
    expect(html('# R\n- ![[x]] [[y]]')).toBe('<mmng-embed linkText="x"></mmng-embed> <a href="y">y</a>')
  })

  test('text without embeds is unchanged', () => {
    expect(html('# R\n- plain ![alt] text')).toBe('plain ![alt] text')
  })
})
