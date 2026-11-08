import { describe, expect, test, vi } from 'vitest'

vi.hoisted(() => {
  const g = globalThis as any
  g.CSSStyleRule = class { selectorText = '.markmap'; style = { removeProperty() {} } }
  g.createEl = () => ({ sheet: { cssRules: [new g.CSSStyleRule()] } })
  g.document = { head: {} }
  g.HTMLElement = class {}
  g.customElements = { get: () => undefined, define() {} }
})
vi.mock('obsidian', () => ({
  MarkdownRenderer: {}, parseLinktext: () => ({}), TFile: class {}, getFrontMatterInfo: () => ({}),
}))
vi.mock('markmap-toolbar/dist/style.css', () => ({}))
vi.mock('src/core/main', () => ({ plugin: { registerHoverLinkSource() {} } }))
vi.mock('src/views/get-active-file', () => ({ getActiveFile: () => undefined }))
vi.mock('src/views/view', () => ({ default: { instances: [] } }))
vi.mock('src/views/views', () => ({ default: new Map() }))

import { getOptions } from './renderer-common'

type Coloring = 'depth' | 'branch' | 'single'
type Settings = Parameters<typeof getOptions>[0]

const base = {
  animationDuration: 500,
  nodeMinHeight: 16,
  spacingVertical: 5,
  spacingHorizontal: 80,
  paddingX: 8,
  initialExpandLevel: -1,
  maxWidth: 0,
  colorFreezeLevel: 0,
  coloring: 'depth',
  depth1Color: '#d1',
  depth2Color: '#d2',
  depth3Color: '#d3',
  defaultColor: '#def',
} as unknown as Settings

const settings = (overrides: Record<string, unknown>) => ({ ...base, ...overrides }) as Settings

// The shape markmap passes to the colour function
const node = (path: string, depth: number, nodeColor?: string) =>
  ({ state: { path, depth }, payload: nodeColor ? { nodeColor } : {} }) as any

const colorOf = (s: Settings, ...args: [string, number, string?]) => {
  const { color } = getOptions(s)
  if (!color) throw new Error('getOptions returned no colour function')
  return color(node(...args))
}

describe('getOptions: layout options', () => {
  test('passes the layout settings through to markmap', () => {
    const options = getOptions(settings({
      nodeMinHeight: 20, spacingVertical: 7, spacingHorizontal: 90, paddingX: 3, initialExpandLevel: 2, maxWidth: 150,
    }))
    expect(options).toMatchObject({
      nodeMinHeight: 20, spacingVertical: 7, spacingHorizontal: 90, paddingX: 3, initialExpandLevel: 2, maxWidth: 150,
    })
  })

  test('maps animationDuration to duration and disables autoFit', () => {
    const options = getOptions(settings({ animationDuration: 123 }))
    expect(options).toMatchObject({ duration: 123, autoFit: false, fitRatio: 1 })
  })
})

describe('getOptions: colouring matrix', () => {
  const colorLists = [undefined, ['#c1', '#c2']]

  describe.each(['depth', 'branch', 'single'] as Coloring[])('%s colouring', coloring => {
    describe.each([0, 1, 2])('colorFreezeLevel %s', colorFreezeLevel => {
      describe.each(colorLists)('color list %j', color => {
        const s = settings({ coloring, colorFreezeLevel, color })

        test('returns a colour function', () => {
          expect(getOptions(s).color).toBeTypeOf('function')
        })

        test('a nodeColor on the node wins', () => {
          expect(colorOf(s, '1.1', 2, '#abcdef')).toBe('#abcdef')
        })

        test('a node without nodeColor gets a colour', () => {
          expect(colorOf(s, '1.1', 2)).toBeTruthy()
        })
      })
    })
  })

  test('depth: depth 1-3 colours, then the default colour', () => {
    const s = settings({ coloring: 'depth' })
    expect([1, 2, 3, 4, 5].map(depth => colorOf(s, '1', depth))).toEqual(['#d1', '#d2', '#d3', '#def', '#def'])
  })

  test('depth with a colour list: cycles by depth', () => {
    const s = settings({ coloring: 'depth', color: ['#c1', '#c2'] })
    expect([0, 1, 2, 3].map(depth => colorOf(s, '1', depth))).toEqual(['#c1', '#c2', '#c1', '#c2'])
  })

  test('single: always the default colour', () => {
    const s = settings({ coloring: 'single' })
    expect([1, 2, 5].map(depth => colorOf(s, '1.1', depth))).toEqual(['#def', '#def', '#def'])
  })

  test('branch: sibling branches get different colours', () => {
    const s = settings({ coloring: 'branch' })
    expect(colorOf(s, '1.1', 2)).not.toBe(colorOf(s, '1.2', 2))
  })

  test('branch: descendants share their branch colour only past the freeze level', () => {
    const s = settings({ coloring: 'branch', colorFreezeLevel: 2 })
    expect(colorOf(s, '1.1.1', 3)).toBe(colorOf(s, '1.1', 2))
    expect(colorOf(s, '1.2', 2)).not.toBe(colorOf(s, '1.1', 2))
  })

  test('branch with freeze level 1: the whole map is one colour', () => {
    const s = settings({ coloring: 'branch', colorFreezeLevel: 1 })
    expect(colorOf(s, '1.2.1', 3)).toBe(colorOf(s, '1.1', 2))
  })

  test('branch with a colour list: uses only those colours', () => {
    const s = settings({ coloring: 'branch', color: ['#c1', '#c2'] })
    for (const path of ['1.1', '1.2', '1.3', '1.4'])
      expect(['#c1', '#c2']).toContain(colorOf(s, path, 2))
  })
})
