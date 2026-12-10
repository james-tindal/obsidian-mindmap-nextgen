import type { AtomRenderer, ContentPlugin, FontStyle, Inline, Size } from '@markmap/core'
import { finishRenderMath } from 'obsidian'
import { codePendingClass, inlinesToHtml, mathPendingClass, pendingCode, pendingMath } from './inlines-to-html'


// `Inline` is mdast phrasing content, so our own inline type is cast in and out of it.
export interface HtmlInline { type: 'html', value: string }
const asInline = (inline: HtmlInline) => inline as unknown as Inline
const isHtmlInline = (inline: Inline): inline is Inline & HtmlInline => inline.type === 'html'

export interface HtmlSize extends Size {
  /** Settles when content measured without its final size (images, embeds) is ready to measure again. */
  ready?: Promise<unknown>
}
export type HtmlMeasurer = (html: string, font: FontStyle, wrapWidth?: number) => HtmlSize

const XHTML = 'http://www.w3.org/1999/xhtml'

const fontCss = (font: FontStyle) =>
  `font:${font.style} ${font.weight} ${font.size}px/${font.lineHeight}px ${font.family}`

function pendingContent(el: Element): Promise<unknown>[] {
  const images = Array.from(el.querySelectorAll('img'))
    .filter(img => !img.complete)
    .map(img => new Promise(resolve => {
      img.addEventListener('load', resolve, { once: true })
      img.addEventListener('error', resolve, { once: true })
    }))
  // Math is sized by a stylesheet that Obsidian only adds once rendering is finished
  if (el.querySelector('mjx-container')) images.push(finishRenderMath())
  if (!el.querySelector('mmng-embed')) return images

  // Embeds replace their own element once rendered, then load their file content
  const embeds = new Promise<void>(resolve => {
    const check = () => el.querySelector('mmng-embed') ? setTimeout(check, 50) : setTimeout(resolve, 200)
    check()
  })
  return [...images, embeds]
}

const isShown = (el: Element) => el.isConnected && el.getClientRects().length > 0

function whenShown(el: Element) {
  return new Promise<void>(resolve => {
    const check = () => isShown(el) ? resolve() : setTimeout(check, 50)
    check()
  })
}

/**
 * Labels are measured in the document body, which is always laid out. Embeds look for their
 * workspace leaf above them, so they are measured in `host` once it is attached and visible.
 */
export function createDomHtmlMeasurer(host: () => Element = () => document.body): HtmlMeasurer {
  const settled = new Map<string, Size>()

  return (html, font, wrapWidth) => {
    const key = JSON.stringify([html, font, wrapWidth])
    const known = settled.get(key)
    if (known) return known

    const mountPoint = html.includes('<mmng-embed') ? host() : document.body
    if (!isShown(mountPoint)) return { width: 0, height: 0, ready: whenShown(mountPoint) }

    const el = document.createElement('div')
    el.style.cssText = `${fontCss(font)};position:absolute;visibility:hidden;` +
      (wrapWidth ? `width:${wrapWidth}px` : 'white-space:nowrap')
    el.innerHTML = html
    mountPoint.append(el)

    const measure = (): Size => {
      const style = getComputedStyle(el)
      return { width: Math.ceil(parseFloat(style.width)), height: Math.ceil(parseFloat(style.height)) }
    }

    const pending = pendingContent(el)
    if (!pending.length) {
      const size = measure()
      el.remove()
      return size
    }

    const ready = Promise.all(pending).then(() => {
      settled.set(key, measure())
      el.remove()
    })
    return { ...measure(), ready }
  }
}

function withColors(html: string, { bgColor, textColor }: Record<string, unknown>) {
  const styles = [
    bgColor && `background-color: ${bgColor}`,
    textColor && `color: ${textColor}`,
  ].filter(Boolean)
  return styles.length ? `<span style="${styles.join('; ')}">${html}</span>` : html
}

export function createHtmlNodesPlugin(measureHtml: HtmlMeasurer): ContentPlugin {
  const htmlAtom: AtomRenderer<Inline & HtmlInline> = {
    measure: (inline, { font }, { wrapWidth, defer }) => {
      const { width, height, ready } = measureHtml(inline.value, font, wrapWidth)
      if (ready) defer?.(ready)
      const template = document.createElement('template')
      template.innerHTML = inline.value
      const math = template.content.querySelector(`.${mathPendingClass}`) && pendingMath()
      const code = template.content.querySelector(`.${codePendingClass}`) && pendingCode()
      if (math) defer?.(math)
      if (code) defer?.(code)
      return { width, height, baseline: height }
    },
    render: (inline, box, { font }) => [{
      kind: 'custom',
      backends: ['svg'],
      svg: () =>
        `<foreignObject x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}">` +
        `<div xmlns="${XHTML}" style="${fontCss(font)}">${inline.value}</div>` +
        `</foreignObject>`
    }]
  }

  return {
    name: 'mmng-html-nodes',
    transform: (content, node) =>
      content.length === 1 && isHtmlInline(content[0])
        ? content
        : [asInline({ type: 'html', value: withColors(inlinesToHtml(content), node.data) })],
    atoms: { html: htmlAtom } as ContentPlugin['atoms']
  }
}
