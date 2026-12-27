import type { ViewOptions } from '@markmap/view'
import type { MarkmapNode } from '@markmap/core'
import { Component, TFile } from 'obsidian'

import { FileSettings, globalSettings } from 'src/settings/filesystem'
import { ScreenshotColors, takeScreenshot } from 'src/rendering/screenshot'
import { createMarkmap, transformMarkdown, splitMarkdown } from './renderer-common'
import { MindmapTab } from 'src/utilities/types'
import { registerInternalLinks } from 'src/internal-links/handle-internal-links'


export type TabRenderer = ReturnType<typeof TabRenderer>
export function TabRenderer(containerEl: MindmapTab.View['containerEl'], component: Component) {
  const contentEl = containerEl.children[1]
  const { svg, markmap, toolbar, getOptions } = createMarkmap({ parent: contentEl, toolbar: true })

  const state: {
    file?: TFile
    hasRendered: boolean
    root?: MarkmapNode
    screenshotColors?: ScreenshotColors
    markmapOptions?: ViewOptions
  } = {
    hasRendered: false
  }

  let renderSequence = 0
  // A changed padding only takes effect when the map is fitted
  let paddingNeedsFit = false

  registerInternalLinks(component, svg, () => state.file)

  return { collapseAll, firstRender, render,
    takeScreenshot: () => takeScreenshot(markmap, state.screenshotColors!),
    toolbar: {
      get hidden() { return toolbar.hidden },
      toggle: () => 
        toolbar.hidden
        ? toolbar.hidden = false
        : toolbar.hidden = true
    }
  }

  function collapseAll() {
    markmap.foldAll()
  }

  async function firstRender(file: TFile) {
    if (state.hasRendered) return
    state.hasRendered = true
    const root = await render(file)
    if (root) await fitWhenMeasured(root)
  }

  async function fitWhenMeasured(root: MarkmapNode) {
    while (state.root === root && markmap.result?.pending) await markmap.result.pending
    if (state.root !== root) return
    paddingNeedsFit = false
    markmap.fit()
  }

  async function render(file: TFile, content?: string) {
    state.file = file

    if (!state.hasRendered) return

    const sequence = ++renderSequence
    const markdown = content ?? await app.vault.cachedRead(file)
    if (sequence !== renderSequence) return

    const rootNode = transformMarkdown(markdown)
    const { settings: fileSettings } = splitMarkdown('file', markdown)
    const settings: FileSettings = { ...globalSettings, ...fileSettings }
    const markmapOptions = getOptions(settings)

    if (settings.titleAsRootNode)
      addTitleToRootNode(rootNode, file.basename)

    const previousOptions = state.markmapOptions
    state.markmapOptions = markmapOptions

    markmap.setTree(rootNode, markmapOptions)
    state.root = rootNode
    if (previousOptions && previousOptions.fitPadding !== markmapOptions.fitPadding) paddingNeedsFit = true
    if (paddingNeedsFit) void fitWhenMeasured(rootNode)
    return rootNode
  }

  function addTitleToRootNode(root: MarkmapNode, title: string) {
    if (root.content.length === 0) root.content = [{ type: 'text', value: title }]
  }
}
