// @vitest-environment happy-dom
import { afterEach, expect, test, vi } from 'vitest'

vi.mock('src/settings/filesystem', () => ({ globalSettings: {}, ScreenshotBgStyle: {} }))
vi.mock('d3-svg-to-png', () => ({ default: vi.fn() }))
vi.mock('obsidian', () => ({ Notice: vi.fn() }))

import d3SvgToPng from 'd3-svg-to-png'
import type { Markmap } from '@markmap/view'
import { createFontStyle, takeScreenshot } from './screenshot'

afterEach(() => {
  document.head.innerHTML = ''
  document.body.innerHTML = ''
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

test('a newer capture supersedes the first without corrupting styles or copying its result', async () => {
  vi.useFakeTimers()
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.style.color = 'green'
  document.body.append(svg)
  const markmap = { element: svg, fit: vi.fn(), options: { duration: 0 }, transform: { k: 1 } } as unknown as Markmap
  const write = vi.fn().mockResolvedValue(undefined)
  vi.spyOn(navigator.clipboard, 'write').mockImplementation(write)
  vi.stubGlobal('ClipboardItem', class {})
  let finishFirst!: (value: string) => void
  let finishSecond!: (value: string) => void
  vi.mocked(d3SvgToPng)
    .mockImplementationOnce(() => new Promise(resolve => { finishFirst = resolve }))
    .mockImplementationOnce(() => new Promise(resolve => { finishSecond = resolve }))

  const first = takeScreenshot(markmap, { text: 'red', background: 'white' })
  await vi.advanceTimersByTimeAsync(50)
  expect(svg.style.color).toBe('red')
  const second = takeScreenshot(markmap, { text: 'blue', background: 'white' })
  await vi.advanceTimersByTimeAsync(50)
  expect(svg.style.color).toBe('blue')
  finishFirst('data:image/png;base64,AA==')
  await first
  expect(svg.style.color).toBe('blue')
  expect(write).not.toHaveBeenCalled()
  finishSecond('data:image/png;base64,AQ==')
  await second
  expect(svg.style.color).toBe('green')
  expect(write).toHaveBeenCalledOnce()
})

test('embeds imported fonts using the imported stylesheet URL', async () => {
  // happy-dom does not implement CSS imports, so supply the browser's rule shape.
  vi.stubGlobal('CSSImportRule', class {})
  const imported = new CSSStyleSheet()
  imported.replaceSync('@font-face { font-family: Example; src: url("./example.woff2"); }')
  Object.defineProperty(imported, 'href', { value: 'https://fixture.invalid/fonts/imported.css' })
  const rule = Object.create(CSSImportRule.prototype)
  Object.defineProperty(rule, 'styleSheet', { value: imported })
  const outer = new CSSStyleSheet()
  Object.defineProperty(outer, 'cssRules', { value: [rule] })
  Object.defineProperty(outer, 'href', { value: 'https://fixture.invalid/main.css' })
  vi.spyOn(document, 'styleSheets', 'get').mockReturnValue(
    Object.assign([outer], { item: (index: number) => index === 0 ? outer : null }))
  vi.spyOn(window, 'getComputedStyle').mockReturnValue({ fontFamily: 'Example' } as CSSStyleDeclaration)
  const fetch = vi.fn(async () => ({ ok: true, blob: async () => new Blob(['font'], { type: 'font/woff2' }) }))
  vi.stubGlobal('fetch', fetch)

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  const fonts = await createFontStyle(svg)

  expect(fetch).toHaveBeenCalledWith('https://fixture.invalid/fonts/example.woff2')
  expect(fonts.textContent).toContain('data:font/woff2;base64,')
})

test.each(['SecurityError', 'UnexpectedError'])('handles imported stylesheet access errors selectively: %s', async name => {
  vi.stubGlobal('CSSImportRule', class {})
  const error = new DOMException('Cannot access rules', name)
  const imported = new CSSStyleSheet()
  Object.defineProperty(imported, 'cssRules', { get: () => { throw error } })
  Object.defineProperty(imported, 'href', { value: 'https://fixture.invalid/imported.css' })
  const rule = Object.create(CSSImportRule.prototype)
  Object.defineProperty(rule, 'styleSheet', { value: imported })
  const sheet = document.createElement('style')
  sheet.textContent = '@font-face { font-family: Example; src: url("data:font/woff2;base64,AAAA"); }'
  document.head.append(sheet)
  const readable = sheet.sheet!
  Object.defineProperty(readable, 'cssRules', { value: [rule, ...readable.cssRules] })
  vi.spyOn(window, 'getComputedStyle').mockReturnValue({ fontFamily: 'Example' } as CSSStyleDeclaration)
  const warning = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')

  if (name === 'SecurityError') {
    const fonts = await createFontStyle(svg)
    expect(fonts.textContent).toContain('data:font/woff2;base64,AAAA')
    expect(warning).toHaveBeenCalledWith('Screenshot skipped stylesheet: https://fixture.invalid/imported.css', error)
  } else {
    await expect(createFontStyle(svg)).rejects.toBe(error)
    expect(warning).not.toHaveBeenCalled()
  }
})

test.each([false, true])('a failed font source does not prevent font collection (network error: %s)', async networkError => {
  const sheet = document.createElement('style')
  sheet.textContent = '@font-face { font-family: Example; src: url("data:font/woff2;base64,AAAA"), url("https://fixture.invalid/missing.woff"); }'
  document.head.append(sheet)
  vi.spyOn(window, 'getComputedStyle').mockReturnValue({ fontFamily: 'Example' } as CSSStyleDeclaration)
  const warning = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const fetch = vi.fn(async () => {
    if (networkError) throw new Error('Network unavailable')
    return { ok: false, status: 404 }
  })
  vi.stubGlobal('fetch', fetch)

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  const fonts = await createFontStyle(svg)

  expect(fonts.textContent).toContain('data:font/woff2;base64,AAAA')
  expect(warning).toHaveBeenCalledOnce()
  expect(fetch).toHaveBeenCalledOnce()
})
