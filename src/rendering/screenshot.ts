import { Notice } from 'obsidian'
import type { Markmap } from '@markmap/view'
import d3SvgToPng from 'd3-svg-to-png'

import { globalSettings, ScreenshotBgStyle } from 'src/settings/filesystem'


export interface ScreenshotColors {
  background: string;
  text: string;
}

const captures = new WeakMap<Markmap, { restore: () => void }>()

export async function takeScreenshot(
  markmap: Markmap,
  frontmatterColors: ScreenshotColors
) {
  captures.get(markmap)?.restore()
  const capture = { restore: () => {} }
  captures.set(markmap, capture)
  const isCurrent = () => captures.get(markmap) === capture
  const themeColors = getThemeColors(markmap)
  const screenshotSettings = getScreenshotSettings(frontmatterColors, themeColors)
  const elements = [markmap.element as SVGSVGElement, ...markmap.element.querySelectorAll('div')]
  const colors = elements.map(element => ({
    element,
    value: element.style.getPropertyValue('color'),
    priority: element.style.getPropertyPriority('color'),
  }))
  // The capture inlines each cell's width, so wider text in the image would wrap and overflow the node
  const cells = [...markmap.element.querySelectorAll<HTMLElement>('td, th')]
  const whiteSpaces = cells.map(cell => cell.style.whiteSpace)
  let restored = false
  let fontStyle: SVGStyleElement | undefined
  capture.restore = () => {
    if (restored) return
    restored = true
    fontStyle?.remove()
    for (const { element, value, priority } of colors) {
      if (value) element.style.setProperty('color', value, priority)
      else element.style.removeProperty('color')
    }
    cells.forEach((cell, i) => { cell.style.whiteSpace = whiteSpaces[i] })
  }
  try {
    fontStyle = await createFontStyle(markmap.element as SVGSVGElement)
    if (!isCurrent()) return
    markmap.element.appendChild(fontStyle)
    cells.forEach(cell => { cell.style.whiteSpace = 'nowrap' })
    prepareSvgDom(screenshotSettings, markmap)
    const pngDataUrl = await createPng(screenshotSettings, markmap, isCurrent)
    if (isCurrent() && pngDataUrl) copyImageToClipboard(pngDataUrl)
  } finally {
    capture.restore()
    if (isCurrent()) captures.delete(markmap)
  }
}

export async function createFontStyle(svg: SVGSVGElement) {
  const families = new Set(
    [svg, ...svg.querySelectorAll('*')].flatMap(element =>
      getComputedStyle(element).fontFamily.split(',').map(family => family.trim().replace(/^['"]|['"]$/g, '').toLowerCase()))
  )
  const rules: string[] = []
  async function collect(ruleList: CSSRuleList, baseUrl: string) {
    for (const rule of ruleList) {
      if (rule instanceof CSSFontFaceRule && families.has(rule.style.fontFamily.replace(/^['"]|['"]$/g, '').toLowerCase())) {
        const source = rule.style.getPropertyValue('src')
        const urls = [...source.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/g)]
        let embedded = source
        for (const match of urls) {
          if (match[2].startsWith('data:')) continue
          const url = new URL(match[2], baseUrl).href
          try {
            const response = await fetch(url)
            if (!response.ok) throw new Error(`Failed to load screenshot font ${url}: ${response.status}`)
            const blob = await response.blob()
            const data = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader()
              reader.onload = () => resolve(reader.result as string)
              reader.onerror = () => reject(reader.error)
              reader.readAsDataURL(blob)
            })
            embedded = embedded.replace(match[0], `url("${data}")`)
          } catch (error) {
            console.warn(`Screenshot font source could not be embedded: ${url}`, error)
          }
        }
        const declarations = rule.style.cssText.replace(source, embedded)
        rules.push(`@font-face { ${declarations} }`)
      } else if (rule instanceof CSSImportRule && rule.styleSheet) {
        let importedRules: CSSRuleList
        try {
          importedRules = rule.styleSheet.cssRules
        } catch (error) {
          if (!(error instanceof DOMException) || error.name !== 'SecurityError') throw error
          console.warn(`Screenshot skipped stylesheet: ${rule.styleSheet.href}`, error)
          continue
        }
        await collect(importedRules, rule.styleSheet.href || baseUrl)
      } else if (rule instanceof CSSGroupingRule) {
        await collect(rule.cssRules, baseUrl)
      }
    }
  }
  for (const sheet of Array.from(document.styleSheets)) {
    await collect(sheet.cssRules, sheet.href || document.baseURI)
  }
  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style')
  style.textContent = rules.join('\n')
  return style
}

const getThemeColors = (markmap: Markmap): ScreenshotColors => ({
  text: getComputedStyle(markmap.element).color,
  background: getComputedStyle(markmap.element.parentElement!).backgroundColor
})

function getScreenshotSettings(
  frontmatterColors: ScreenshotColors,
  themeColors: ScreenshotColors
): ScreenshotColors {

  const globalSettingsBGC = {
    [ScreenshotBgStyle.Transparent]: 'transparent',
    [ScreenshotBgStyle.Color]: globalSettings.screenshotBgColor,
    [ScreenshotBgStyle.Theme]: themeColors.background
  }[ globalSettings.screenshotBgStyle ]

  const frontmatterBGC = frontmatterColors?.background

  const background = frontmatterBGC || globalSettingsBGC

  const text =
    frontmatterColors?.text ||
    globalSettings.screenshotTextColorEnabled && globalSettings.screenshotTextColor ||
    themeColors.text

  return { background, text }
}

function prepareSvgDom({ text }: ScreenshotColors, markmap: Markmap) {
  setTextColor(text, markmap)
}

function setTextColor(textColor: string, markmap: Markmap) {
  const svg = markmap.element as SVGSVGElement

  svg.style.color = textColor

  svg
    .querySelectorAll('div')
    .forEach(div => {
      div.style.color = textColor
    })
}

function createPng({ background }: ScreenshotColors, markmap: Markmap, isCurrent: () => boolean) {
  const svg = markmap.element as SVGSVGElement

  markmap.fit()
  // fit() animates the view, and the capture must wait until it has settled
  return new Promise(resolve => setTimeout(resolve, (markmap.options.duration ?? 0) + 50)).then(() =>
    isCurrent() ? d3SvgToPng(svg, 'markmap.png', {
      scale: 2 / markmap.transform.k,
      format: 'png',
      download: false,
      background,
      quality: 1,
    }) : undefined)
}

function copyImageToClipboard(pngDataUrl: string) {
  const blob = dataURItoBlob(pngDataUrl)

  navigator.clipboard
    .write([new ClipboardItem({ 'image/png': blob })])
    .then(() => {
      new Notice('Image copied to clipboard')
    })
}

function dataURItoBlob(dataURI: string) {
  var byteString = atob(dataURI.split(',')[1])

  var mimeString = dataURI.split(',')[0].split(':')[1].split(';')[0]

  var ab = new ArrayBuffer(byteString.length)

  var ia = new Uint8Array(ab)

  for (var i = 0; i < byteString.length; i++) {
    ia[i] = byteString.charCodeAt(i)
  }

  var blob = new Blob([ab], { type: mimeString })
  return blob
}
