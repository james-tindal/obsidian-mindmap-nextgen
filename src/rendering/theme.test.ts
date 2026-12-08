import { describe, expect, test } from 'vitest'
import { parse } from '@markmap/parse'
import { approximateMeasurer, renderTree } from '@markmap/render'
import type { NodeContext, Primitive } from '@markmap/core'

import { createTheme, nodeColorFn } from './theme'
import type { CodeBlockSettings } from 'src/settings/filesystem'


type Coloring = 'depth' | 'branch' | 'single'

const base = {
  nodeMinHeight: 16,
  paddingX: 8,
  lineHeight: '1em',
  colorFreezeLevel: 0,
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

const settings = (overrides: Record<string, unknown> = {}) => ({ ...base, ...overrides }) as CodeBlockSettings

const ctx = (path: string[], depth = path.length - 1) => ({ path, depth }) as unknown as NodeContext
const node = (nodeColor?: string) => ({ data: nodeColor ? { nodeColor } : {} }) as any
const colorOf = (s: CodeBlockSettings, path: string[], depth?: number, nodeColor?: string) =>
  nodeColorFn(s)(node(nodeColor), ctx(path, depth))

describe('nodeColorFn: colouring matrix', () => {
  describe.each(['depth', 'branch', 'single'] as Coloring[])('%s colouring', coloring => {
    describe.each([0, 1, 2])('colorFreezeLevel %s', colorFreezeLevel => {
      describe.each([undefined, ['#c1', '#c2']])('color list %j', color => {
        const s = settings({ coloring, colorFreezeLevel, color })

        test('a nodeColor on the node wins', () => {
          expect(colorOf(s, ['r', 'a', 'b'], 2, '#abcdef')).toBe('#abcdef')
        })

        test('a node without nodeColor gets a colour', () => {
          expect(colorOf(s, ['r', 'a', 'b'], 2)).toBeTruthy()
        })
      })
    })
  })

  test('depth: levels 1-3 (the root is level 1) get the depth colours, then the default colour', () => {
    const s = settings({ coloring: 'depth' })
    expect([0, 1, 2, 3, 4].map(depth => colorOf(s, ['r'], depth))).toEqual(['#d1', '#d2', '#d3', '#def', '#def'])
  })

  test('depth with a colour list: cycles by level, starting at the second colour for the root', () => {
    const s = settings({ coloring: 'depth', color: ['#c1', '#c2'] })
    expect([0, 1, 2, 3].map(depth => colorOf(s, ['r'], depth))).toEqual(['#c2', '#c1', '#c2', '#c1'])
  })

  test('single: always the default colour', () => {
    const s = settings({ coloring: 'single' })
    expect([1, 2, 5].map(depth => colorOf(s, ['r'], depth))).toEqual(['#def', '#def', '#def'])
  })

  test('branch: each branch gets a different colour until the palette runs out', () => {
    const fn = nodeColorFn(settings({ coloring: 'branch' }))
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j']
    const colors = ids.map(id => fn(node(), ctx(['r', id], 1)))
    expect(new Set(colors).size).toBe(10)
  })

  test('branch: the same branch keeps its colour', () => {
    const fn = nodeColorFn(settings({ coloring: 'branch' }))
    const first = fn(node(), ctx(['r', 'a'], 1))
    fn(node(), ctx(['r', 'b'], 1))
    expect(fn(node(), ctx(['r', 'a'], 1))).toBe(first)
  })

  test('branch: a node past the freeze level takes its ancestor colour', () => {
    const fn = nodeColorFn(settings({ coloring: 'branch', colorFreezeLevel: 2 }))
    const branch = fn(node(), ctx(['r', 'a'], 1))
    expect(fn(node(), ctx(['r', 'a', 'x'], 2))).toBe(branch)
    expect(fn(node(), ctx(['r', 'a', 'x', 'y'], 3))).toBe(branch)
    expect(fn(node(), ctx(['r', 'b'], 1))).not.toBe(branch)
  })

  test('branch with freeze level 1: the whole map is one colour', () => {
    const fn = nodeColorFn(settings({ coloring: 'branch', colorFreezeLevel: 1 }))
    const root = fn(node(), ctx(['r'], 0))
    expect(fn(node(), ctx(['r', 'a'], 1))).toBe(root)
    expect(fn(node(), ctx(['r', 'b', 'c'], 2))).toBe(root)
  })

  test('branch with a colour list: uses only those colours, one per branch in turn', () => {
    const fn = nodeColorFn(settings({ coloring: 'branch', color: ['#c1', '#c2'] }))
    const colors = ['a', 'b', 'c', 'd'].map(id => fn(node(), ctx(['r', id], 1)))
    expect(colors).toEqual(['#c1', '#c2', '#c1', '#c2'])
  })
})

describe('createTheme', () => {
  const flatten = (primitives: Primitive[]): Primitive[] =>
    primitives.flatMap(p => p.kind === 'group' ? [p, ...flatten(p.children)] : [p])
  const render = (s: CodeBlockSettings, markdown = '# R\n## A\n### B\n#### C') =>
    flatten(renderTree(parse(markdown).root, { measurer: approximateMeasurer, theme: createTheme(s) }).primitives)
  const paths = (primitives: Primitive[]) => primitives.filter(p => p.kind === 'path') as any[]

  test('lines use the colour of the colouring mode', () => {
    const strokes = new Set(paths(render(settings())).map(p => p.stroke))
    expect([...strokes]).toEqual(expect.arrayContaining(['#d1', '#d2', '#d3']))
    expect([...strokes].every(stroke => String(stroke).startsWith('#'))).toBe(true)
  })

  test('line thickness follows the depth settings', () => {
    const widths = new Set(paths(render(settings())).map(p => p.strokeWidth))
    expect([...widths].sort()).toEqual([1, 1.5, 3])
  })

  test('deeper lines use the default thickness', () => {
    const widths = paths(render(settings({ depth1Thickness: '9' }), '# R\n## A\n### B\n#### C\n##### D')).map(p => p.strokeWidth)
    expect(widths).toContain(9)
    expect(widths.filter(w => w === 1).length).toBeGreaterThan(0)
  })

  test('paddingX and nodeMinHeight come from the settings', () => {
    const theme = createTheme(settings({ paddingX: 3, nodeMinHeight: 30 }))
    expect(theme.node.padding).toEqual([0, 3, 0, 3])
    expect(theme.node.minHeight).toBe(30)
  })

  test('lineHeight in em scales with the font size', () => {
    expect(createTheme(settings({ lineHeight: '1.5em' })).font.lineHeight).toBe(createTheme(settings()).font.size * 1.5)
  })

  test.each([1.5, '1.5', '1.5em'])('lineHeight %j preserves the decimal multiplier', lineHeight => {
    const theme = createTheme(settings({ lineHeight }))
    expect(theme.font.lineHeight).toBe(theme.font.size * 1.5)
  })

  test('lineHeight in pixels is independent of the font size', () => {
    expect(createTheme(settings({ lineHeight: '24px' })).font.lineHeight).toBe(24)
  })

  test('text takes its colour from Obsidian', () => {
    expect(createTheme(settings()).tokens['mm-text']).toBe('var(--text-normal)')
  })
})
