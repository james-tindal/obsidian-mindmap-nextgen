import type { Inline } from '@markmap/core'
import { renderMath } from 'obsidian'
import type { CodeBlockInline, TableInline } from 'src/markdown-extensions/remark-block-nodes'
import type { RawHtmlInline } from 'src/markdown-extensions/remark-raw-html'
import type { FormattingInline } from 'src/markdown-extensions/remark-inline-formatting'


const escapeHtml = (text: string) =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

export interface EmbedInline { type: 'embed', linkText: string }

const isUnsafeUrl = (url: string) => /^\s*(javascript|data|vbscript):/i.test(url)

export function inlinesToHtml(content: readonly Inline[]): string {
  return content.map(inlineToHtml).join('')
}

function tableToHtml({ children: [header, ...rows] }: TableInline['table']) {
  const cells = (tag: string, row: typeof header) =>
    `<tr>${row.children.map(cell => `<${tag}>${inlinesToHtml(cell.children as Inline[])}</${tag}>`).join('')}</tr>`
  return `<table><thead>${cells('th', header)}</thead><tbody>${rows.map(row => cells('td', row)).join('')}</tbody></table>`
}

function inlineToHtml(inline: Inline): string {
  switch (inline.type) {
    case 'text':
      return escapeHtml(inline.value)
    case 'strong':
      return `<strong>${inlinesToHtml(inline.children)}</strong>`
    case 'emphasis':
      return `<em>${inlinesToHtml(inline.children)}</em>`
    case 'delete':
      return `<del>${inlinesToHtml(inline.children)}</del>`
    case 'inlineCode':
      return `<code>${escapeHtml(inline.value)}</code>`
    case 'mark' as Inline['type']:
      return `<mark>${inlinesToHtml((inline as unknown as { children: Inline[] }).children)}</mark>`
    case 'sub' as Inline['type']:
    case 'sup' as Inline['type']:
    case 'ins' as Inline['type']: {
      const { type, children } = inline as unknown as FormattingInline
      return `<${type}>${inlinesToHtml(children)}</${type}>`
    }
    case 'codeBlockInline' as Inline['type']: {
      const { lang, value } = inline as unknown as CodeBlockInline
      return `<pre><code${lang ? ` class="language-${escapeHtml(lang)}"` : ''}>${escapeHtml(value)}</code></pre>`
    }
    case 'tableInline' as Inline['type']:
      return tableToHtml((inline as unknown as TableInline).table)
    case 'rawHtml' as Inline['type']:
      return (inline as unknown as RawHtmlInline).value
    case 'inlineMath' as Inline['type']:
      return renderMath((inline as unknown as { value: string }).value, false).outerHTML
    case 'image':
      return isUnsafeUrl(inline.url)
        ? ''
        : `<img src="${escapeHtml(inline.url)}" alt="${escapeHtml(inline.alt ?? '')}">`
    case 'embed' as Inline['type']:
      return `<mmng-embed linkText="${escapeHtml((inline as unknown as EmbedInline).linkText)}"></mmng-embed>`
    case 'break':
      return '<br>'
    case 'link':
      return isUnsafeUrl(inline.url)
        ? inlinesToHtml(inline.children)
        : `<a href="${escapeHtml(inline.url)}">${inlinesToHtml(inline.children)}</a>`
    default:
      throw new Error(`inlinesToHtml: unsupported inline type "${inline.type}"`)
  }
}
