import { Component, Editor, EditorPosition, setIcon, setTooltip, TFile } from 'obsidian'
import type { Markmap } from '@markmap/view'
import autoBind from 'auto-bind'

import { CodeBlockSettings, FileSettings, globalSettings, GlobalSettings } from 'src/settings/filesystem'
import { cssClasses } from 'src/constants'
import { assert, notNullish } from 'src/utilities/utilities'
import { createMarkmap, transformMarkdown, splitMarkdown } from 'src/rendering/renderer-common'
import { renderCodeblocks$ } from 'src/rendering/style-features'
import Callbag, { dragAndDrop, fromEvent } from 'src/utilities/callbag'
import { CodeBlockSettingsDialog } from 'src/settings/dialogs'
import { CodeBlock } from 'src/new/codeBlockHandler'
import { registerInternalLinks } from 'src/internal-links/handle-internal-links'
import { strings } from 'src/translation'
import { updateMarkmapFrontmatter } from 'src/settings/update-markmap-frontmatter'
import { createSettingsProxy } from 'src/settings/proxy'


export type CodeBlockRenderer = ReturnType<typeof CodeBlockRenderer>
export function CodeBlockRenderer(codeBlock: CodeBlock) {
  const { component, containerEl, markdownView, editor, file } = codeBlock

  // createMarkmap should take the full markdown and render
  // transformMarkdown should be merged into this
  const { markmap, svg, getOptions } = createMarkmap({ parent: containerEl, toolbar: false })

  registerInternalLinks(component, svg, () => file)

  const fileSettings: FileSettings = editor
    ? splitMarkdown('file', editor.getValue()).settings
    : getFileSettingsFromCache(file)
  const { settings: codeBlockSettings } = splitMarkdown('codeBlock', codeBlock.markdown)
  const rootNode = transformMarkdown(codeBlock.markdown)
  const settings = new SettingsManager(codeBlock, fileSettings, codeBlockSettings)

  SizeManager(containerEl, svg, settings, { editable: editor !== undefined })

  if (markdownView?.getMode() === 'source' && editor)
    SettingsDialog(codeBlock, codeBlockSettings, fileSettings, editor)

  let fitPadding: number | undefined
  render()
  // Blocks without an editor (embeds, canvas cards) can render before their
  // container has its final size, which makes fit() compute a wrong scale.
  if (editor) markmap.fit()
  else refitOnResize(markmap, svg, component)

  Callbag.subscribe(renderCodeblocks$, render)

  function render() {
    const options = getOptions(settings.merged)
    markmap.setTree(rootNode, options)
    // The padding only takes effect when the map is fitted
    if (fitPadding !== undefined && fitPadding !== options.fitPadding) markmap.fit()
    fitPadding = options.fitPadding

    const { classList } = containerEl.parentElement!
    settings.merged.highlight
      ? classList.add   (cssClasses.highlight)
      : classList.remove(cssClasses.highlight)
  }
}

// Read file-level markmap settings without an editor (embeds / canvas cards)
function getFileSettingsFromCache(file: TFile | undefined) {
  if (!file) return {} as FileSettings
  return (app.metadataCache.getFileCache(file)?.frontmatter?.markmap ?? {}) as FileSettings
}

// fit() measures the live container; embeds and canvas cards may not be laid
// out yet at first render, so re-fit (debounced) until the size settles.
function refitOnResize(markmap: Markmap, svg: SVGSVGElement, component: Component) {
  let lastWidth = -1
  let lastHeight = -1
  let timer: ReturnType<typeof setTimeout> | undefined

  const observer = new ResizeObserver(() => {
    const { width, height } = svg.getBoundingClientRect()
    if (width === lastWidth && height === lastHeight) return
    lastWidth = width
    lastHeight = height
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => markmap.fit(), 200)
  })

  observer.observe(svg)
  component.register(() => {
    observer.disconnect()
    if (timer) clearTimeout(timer)
  })
}

class SettingsManager {
  private newHeight: number | undefined
  private readonly DEFAULT_HEIGHT = 150
  private settings: {
    global: GlobalSettings
    file: FileSettings
    codeBlock: CodeBlockSettings
  }

  constructor(
    private codeBlock: CodeBlock,
    fileSettings: FileSettings,
    codeBlockSettings: CodeBlockSettings
  ) {
    autoBind(this)
    this.settings = {
      global: globalSettings,
      file: fileSettings,
      codeBlock: codeBlockSettings
    }
  }

  get merged(): CodeBlockSettings {
    return { ...this.settings.global, ...this.settings.file, ...this.settings.codeBlock, height: this.height }
  }

  set global(s: GlobalSettings) {
    this.settings.global = s
  }

  set file(s: FileSettings) {
    this.settings.file = s
  }

  get height() {
    return this.newHeight ?? this.settings.codeBlock.height ?? this.DEFAULT_HEIGHT
  }
  set height(height: number) {
    if (height === this.settings.codeBlock.height)
      this.newHeight = undefined
    else
      this.newHeight = height
  }

  saveHeight() {
    if (this.newHeight === undefined) return
    this.updateFrontmatter(this.height)
    this.newHeight = undefined
  }

  private updateFrontmatter(height: number) {
    const editor = this.codeBlock.editor
    const sectionInfo = this.codeBlock.getSectionInfo()
    assert(notNullish, sectionInfo)
    assert(notNullish, editor)
    const lineStart = EditorLine(sectionInfo.lineStart + 1)
    const lineEnd   = EditorLine(sectionInfo.lineEnd)

    const text = editor.getRange(lineStart, lineEnd)

    editor.replaceRange(
      updateMarkmapFrontmatter(text, 'height', height),
      lineStart, lineEnd
    )
  }
}

const EditorLine = (line: number): EditorPosition => ({ line, ch: 0 })

function SizeManager(containerEl: CodeBlock['containerEl'], svg: SVGSVGElement, settings: SettingsManager, { editable }: { editable: boolean }) {
  svg.style.height = settings.height + 'px'

  if (!editable) return

  const resizeHandle = document.createElement('hr')
  containerEl.prepend(resizeHandle)
  resizeHandle.classList.add('workspace-leaf-resize-handle')

  const drag$ = dragAndDrop(resizeHandle)

  Callbag.subscribe(drag$, drag => {
    settings.height += drag.changeFromPrevious.y
    svg.style.height = settings.height + 'px'
  })

  Callbag.subscribe(fromEvent(document, 'mouseup'), settings.saveHeight)
}

function SettingsDialog(codeBlock: CodeBlock, codeBlockSettings: CodeBlockSettings, fileSettings: FileSettings, editor: Editor) {
  const fileSettingsProxy = createSettingsProxy('file', editor, fileSettings)

  const codeBlockProxy = new Proxy(codeBlockSettings, {
    set<Key extends keyof CodeBlockSettings>(_: unknown, key: Key, value: CodeBlockSettings[Key]) {
      codeBlockSettings[key] = value
      updateCodeBlockFrontmatter(key, value)
      return true
    },
    deleteProperty(_, key: keyof CodeBlockSettings) {
      delete codeBlockSettings[key]
      updateCodeBlockFrontmatter(key, undefined)
      return true
    }
  })

  function updateCodeBlockFrontmatter(key: keyof CodeBlockSettings, value: unknown) {
    const sectionInfo = codeBlock.getSectionInfo()
    assert(notNullish, sectionInfo)
    const lineStart = EditorLine(sectionInfo.lineStart + 1)
    const lineEnd   = EditorLine(sectionInfo.lineEnd)

    const text = editor.getRange(lineStart, lineEnd)

    editor.replaceRange(
      updateMarkmapFrontmatter(text, key, value),
      lineStart, lineEnd
    )
  }

  queueMicrotask(() => {
    const embedActions = codeBlock.containerEl.parentElement!
      .querySelector<HTMLElement>(':scope > .embed-actions')
    assert(notNullish, embedActions)

    const action = createDiv('embed-action edit-block-button')
    setIcon(action, 'sliders-horizontal')
    setTooltip(action, strings.blockSettingsButton)
    action.addEventListener('click', () =>
      new CodeBlockSettingsDialog(fileSettingsProxy, codeBlockProxy).open())

    embedActions.prepend(action)
  })
}
