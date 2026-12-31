import { describe, expect, test } from 'vitest'

import { getViewOptions } from './view-options'
import type { CodeBlockSettings } from 'src/settings/filesystem'


const base = {
  animationDuration: 500,
  nodeMinHeight: 16,
  spacingVertical: 5,
  spacingHorizontal: 80,
  paddingX: 8,
  initialExpandLevel: -1,
  maxWidth: 0,
  colorFreezeLevel: 0,
  lineHeight: '1em',
  coloring: 'depth',
  depth1Color: '#d1',
  depth2Color: '#d2',
  depth3Color: '#d3',
  defaultColor: '#def',
  defaultThickness: '1',
  depth1Thickness: '3',
  depth2Thickness: '1.5',
  depth3Thickness: '1',
} as unknown as CodeBlockSettings

const options = (overrides: Record<string, unknown> = {}) =>
  getViewOptions({ ...base, ...overrides } as CodeBlockSettings, [])

describe('getViewOptions', () => {
  test('maps the layout settings to markmap 1.0 options', () => {
    expect(options({ spacingVertical: 7, spacingHorizontal: 90, maxWidth: 150, initialExpandLevel: 2 }))
      .toMatchObject({ siblingGap: 7, levelGap: 90, wrapWidth: 150, foldLevel: 2 })
  })

  test('initialExpandLevel -1 leaves foldLevel out so everything is expanded', () => {
    expect(options({ initialExpandLevel: -1 }).foldLevel).toBeUndefined()
  })

  test.each([20, '20'])('fitPadding %s keeps space around the map', fitPadding => {
    expect(options({ fitPadding }).fitPadding).toBe(20)
  })

  test.each([0, undefined, null, NaN, -5, 'bad', Infinity, true, [[20]], { toString: 'pixels' }])('fitPadding %s fits the map to the edges of its container', fitPadding => {
    expect(options({ fitPadding }).fitPadding).toBe(0)
  })

  test('animationDuration becomes duration', () => {
    expect(options({ animationDuration: 123 }).duration).toBe(123)
  })

  test('uses the theme built from the settings', () => {
    expect(options({ paddingX: 3 }).theme?.node.padding).toEqual([0, 3, 0, 3])
  })

  test('passes the content plugins through', () => {
    const plugins = [{ name: 'x' }]
    expect(getViewOptions(base, plugins).plugins).toBe(plugins)
  })
})
