import type { Inline } from '@markmap/core'
import { loadMathJax, loadPrism, renderMath } from 'obsidian'
import type { CodeBlockInline, TableInline } from 'src/markdown-extensions/remark-block-nodes'
import type { RawHtmlInline } from 'src/markdown-extensions/remark-raw-html'
import type { FormattingInline } from 'src/markdown-extensions/remark-inline-formatting'
import { escapeHtml, isUnsafeUrl } from 'src/markdown-extensions/sanitize-html'


let mathLoading: Promise<void> | undefined
let mathLoaded = false
/** Starts loading MathJax on first use. Math labels show their TeX until it settles. */
export function loadMath() {
  mathLoading ??= loadMathJax().then(() => { mathLoaded = true })
  return mathLoading
}
export const mathPendingClass = 'mmng-math-pending'
export const pendingMath = () => mathLoaded ? undefined : loadMath()

interface Prism { languages: Record<string, unknown>, highlight(code: string, grammar: unknown, language: string): string }
let prism: Prism | undefined
let prismLoading: Promise<void> | undefined
/** Starts loading Prism on first use. Code blocks are shown without highlighting until it settles. */
export function loadCode() {
  prismLoading ??= loadPrism().then(loaded => { prism = loaded as Prism })
  return prismLoading
}
export const codePendingClass = 'mmng-code-pending'
export const pendingCode = () => prism ? undefined : loadCode()

function highlight(value: string, lang: string | null | undefined) {
  const grammar = lang && prism?.languages[lang]
  return prism && lang && grammar ? prism.highlight(value, grammar, lang) : escapeHtml(value)
}

export interface EmbedInline { type: 'embed', linkText: string }

export function inlinesToHtml(content: readonly Inline[]): string {
  return content.map(inlineToHtml).join('')
}

function tableToHtml({ children: [header, ...rows], align }: TableInline['table']) {
  const alignment = align ?? []
  const cells = (tag: string, row: typeof header) =>
    `<tr>${row.children.map((cell, column) => {
      const align = alignment[column]
      return `<${tag}${align ? ` class="mmng-align-${align}"` : ''}>${inlinesToHtml(cell.children as Inline[])}</${tag}>`
    }).join('')}</tr>`
  return `<table><thead>${cells('th', header)}</thead><tbody>${rows.map(row => cells('td', row)).join('')}</tbody></table>`
}

const imageDimension = (name: 'width' | 'height', value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? ` ${name}="${value}"` : ''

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
      if (!prism) void loadCode()
      const classes = [lang && `language-${escapeHtml(lang)}`, !prism && codePendingClass].filter(Boolean).join(' ')
      return `<pre><code${classes ? ` class="${classes}"` : ''}>${highlight(value, lang)}</code></pre>`
    }
    case 'tableInline' as Inline['type']:
      return tableToHtml((inline as unknown as TableInline).table)
    case 'rawHtml' as Inline['type']:
      return (inline as unknown as RawHtmlInline).value
    case 'inlineMath' as Inline['type']:
    {
      const { value } = inline as unknown as { value: string }
      if (mathLoaded) return renderMath(value, false).outerHTML
      void loadMath()
      return `<span class="${mathPendingClass}">${escapeHtml(value)}</span>`
    }
    case 'image':
      return isUnsafeUrl(inline.url)
        ? ''
        : `<img src="${escapeHtml(inline.url)}" alt="${escapeHtml(inline.alt ?? '')}"${imageDimension('width', inline.data && 'width' in inline.data ? inline.data.width : undefined)}${imageDimension('height', inline.data && 'height' in inline.data ? inline.data.height : undefined)}>`
    case 'embed' as Inline['type']:
      return `<mmng-embed linkText="${escapeHtml((inline as unknown as EmbedInline).linkText)}"></mmng-embed>`
    case 'footnoteReference':
      return `<sup>${escapeHtml(inline.label ?? inline.identifier)}</sup>`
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
