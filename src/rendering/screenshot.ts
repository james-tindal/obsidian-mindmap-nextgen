import { Notice } from 'obsidian'
import type { Markmap } from '@markmap/view'
import d3SvgToPng from 'd3-svg-to-png'

import { globalSettings, ScreenshotBgStyle } from 'src/settings/filesystem'


export interface ScreenshotColors {
  background: string;
  text: string;
}

export async function takeScreenshot(
  markmap: Markmap,
  frontmatterColors: ScreenshotColors
) {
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
  let pngDataUrl: string
  try {
    cells.forEach(cell => { cell.style.whiteSpace = 'nowrap' })
    prepareSvgDom(screenshotSettings, markmap)
    pngDataUrl = await createPng(screenshotSettings, markmap)
  } finally {
    for (const { element, value, priority } of colors) {
      if (value) element.style.setProperty('color', value, priority)
      else element.style.removeProperty('color')
    }
    cells.forEach((cell, i) => { cell.style.whiteSpace = whiteSpaces[i] })
  }
  copyImageToClipboard(pngDataUrl)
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

function createPng({ background }: ScreenshotColors, markmap: Markmap) {
  const svg = markmap.element as SVGSVGElement

  markmap.fit()
  // fit() animates the view, and the capture must wait until it has settled
  return new Promise(resolve => setTimeout(resolve, (markmap.options.duration ?? 0) + 50)).then(() =>
    d3SvgToPng(svg, 'markmap.png', {
      scale: 2 / markmap.transform.k,
      format: 'png',
      download: false,
      background,
      quality: 1,
    }))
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
