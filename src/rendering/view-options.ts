import type { ContentPlugin } from '@markmap/core'
import type { ViewOptions } from '@markmap/view'

import type { CodeBlockSettings } from 'src/settings/filesystem'
import { createTheme } from './theme'


function fitPadding(value: unknown): number {
  if (typeof value !== 'number' && typeof value !== 'string') return 0
  const pixels = Number(value)
  return Number.isFinite(pixels) ? Math.max(0, pixels) : 0
}

export const getViewOptions = (settings: CodeBlockSettings, plugins: readonly ContentPlugin[]): ViewOptions => ({
  theme: createTheme(settings),
  plugins,
  // An emptied number field gives NaN, and frontmatter can hold anything
  fitPadding: fitPadding(settings.fitPadding),
  duration: settings.animationDuration,
  wrapWidth: settings.maxWidth,
  levelGap: settings.spacingHorizontal,
  siblingGap: settings.spacingVertical,
  foldLevel: settings.initialExpandLevel < 0 ? undefined : settings.initialExpandLevel,
})
