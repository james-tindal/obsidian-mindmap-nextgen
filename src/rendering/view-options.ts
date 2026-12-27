import type { ContentPlugin } from '@markmap/core'
import type { ViewOptions } from '@markmap/view'

import type { CodeBlockSettings } from 'src/settings/filesystem'
import { createTheme } from './theme'


export const getViewOptions = (settings: CodeBlockSettings, plugins: readonly ContentPlugin[]): ViewOptions => ({
  theme: createTheme(settings),
  plugins,
  // An emptied number field gives NaN
  fitPadding: Math.max(0, settings.fitPadding || 0),
  duration: settings.animationDuration,
  wrapWidth: settings.maxWidth,
  levelGap: settings.spacingHorizontal,
  siblingGap: settings.spacingVertical,
  foldLevel: settings.initialExpandLevel < 0 ? undefined : settings.initialExpandLevel,
})
