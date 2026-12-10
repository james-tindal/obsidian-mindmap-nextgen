// @vitest-environment happy-dom
import { afterEach, expect, test, vi } from 'vitest'

vi.mock('src/settings/filesystem', () => ({ globalSettings: {}, ScreenshotBgStyle: {} }))
vi.mock('d3-svg-to-png', () => ({ default: vi.fn() }))
vi.mock('obsidian', () => ({ Notice: vi.fn() }))

import { createFontStyle } from './screenshot'

afterEach(() => {
  document.head.innerHTML = ''
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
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
