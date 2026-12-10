import type { MarkmapNode, NodeContext, Paint, Primitive, Theme } from '@markmap/core'
import { createClassicTheme, DEFAULT_COLORS } from '@markmap/render'

import type { CodeBlockSettings } from 'src/settings/filesystem'


type ColorFn = (node: MarkmapNode, ctx: NodeContext) => string

export function nodeColorFn(settings: CodeBlockSettings): ColorFn {
  const branchPalette = settings.color?.length ? settings.color : DEFAULT_COLORS
  // Branches take the palette in turn as they first appear, so neighbours never share a colour
  const branchOrder = new Map<string, number>()
  const branchId = (path: readonly string[]) =>
    settings.colorFreezeLevel > 0 && path.length > settings.colorFreezeLevel ? path[settings.colorFreezeLevel - 1] : path.at(-1)!
  const branchColor = ({ path }: NodeContext) => {
    const id = branchId(path)
    if (!branchOrder.has(id)) branchOrder.set(id, branchOrder.size)
    return branchPalette[branchOrder.get(id)! % branchPalette.length]
  }

  const byColoring = {
    branch: branchColor,
    // Settings count the root as level 1, markmap 1.0 as depth 0
    depth: ({ depth }: NodeContext) =>
      settings.color?.length
        ? settings.color[(depth + 1) % settings.color.length]
        : [settings.depth1Color, settings.depth2Color, settings.depth3Color][depth] ?? settings.defaultColor,
    single: () => settings.defaultColor,
  }[settings.coloring]

  return (node, ctx) => (node.data.nodeColor as string | undefined) ?? byColoring(ctx)
}

const lineHeightPx = (lineHeight: string | number, fontSize: number) =>
  String(lineHeight).endsWith('px') ? parseFloat(String(lineHeight)) : parseFloat(String(lineHeight)) * fontSize

// The classic theme paints with branch colour tokens; swap them for ours
const isBranchPaint = (paint?: Paint) => paint?.startsWith('var(--mm-branch-')

function recolor(primitives: Primitive[], color: string, width: number): Primitive[] {
  return primitives.map(primitive => {
    if (primitive.kind === 'path')
      return { ...primitive, strokeWidth: width, stroke: isBranchPaint(primitive.stroke) ? color : primitive.stroke }
    if (primitive.kind === 'rect')
      return {
        ...primitive,
        fill: isBranchPaint(primitive.fill) ? color : primitive.fill,
        stroke: isBranchPaint(primitive.stroke) ? color : primitive.stroke,
      }
    return primitive
  })
}

export function createTheme(settings: CodeBlockSettings): Theme {
  const classic = createClassicTheme({ color: settings.color, colorDepth: settings.colorFreezeLevel })
  const colorOf = nodeColorFn(settings)
  const thicknessOf = (depth: number) =>
    Number([settings.depth1Thickness, settings.depth2Thickness, settings.depth3Thickness][depth] ?? settings.defaultThickness)

  return {
    ...classic,
    tokens: {
      ...classic.tokens,
      'mm-text': 'var(--text-normal)',
      'mm-bg': 'var(--background-primary)',
      'mm-toggle-bg': 'var(--background-primary)',
      'mm-link': 'var(--link-color)',
    },
    darkTokens: undefined,
    font: {
      ...classic.font,
      family: 'var(--font-text, sans-serif)',
      lineHeight: lineHeightPx(settings.lineHeight, classic.font.size),
    },
    node: {
      ...classic.node,
      padding: [0, settings.paddingX, 0, settings.paddingX],
      minHeight: settings.nodeMinHeight,
      render: (node, box, ctx) =>
        recolor(classic.node.render(node, box, ctx), colorOf(node, ctx), thicknessOf(ctx.depth)),
    },
    edge: {
      render: (from, to, ctx) =>
        recolor(classic.edge.render(from, to, ctx), colorOf(ctx.target, ctx.node), thicknessOf(ctx.node.depth)),
    },
  }
}
