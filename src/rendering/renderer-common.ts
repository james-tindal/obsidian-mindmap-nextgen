import { defaultContentPlugins } from '@markmap/render'
import { parse } from '@markmap/parse'
import remarkMath from 'remark-math'
import { Markmap } from '@markmap/view'
import { createToolbar } from '@markmap/toolbar'
import * as yaml from 'yaml'

import { CodeBlockSettings, FileSettings } from 'src/settings/filesystem'
import { remarkWikilinks } from 'src/internal-links/remark-wikilinks'
import { applyNodeParams, remarkNodeParams } from 'src/node-params/node-params'
import { remarkEmbeds } from 'src/embeds/remark-embeds'
import { remarkBlockNodes } from 'src/markdown-extensions/remark-block-nodes'
import { remarkRawHtml } from 'src/markdown-extensions/remark-raw-html'
import { remarkInlineFormatting } from 'src/markdown-extensions/remark-inline-formatting'
import 'src/embeds/embeds' // registers the mmng-embed element
import { createDomHtmlMeasurer, createHtmlNodesPlugin } from 'src/html-nodes/html-nodes'
import { getViewOptions } from './view-options'
import { getFrontMatterInfo } from 'obsidian'


export function transformMarkdown(markdown: string) {
  // Embeds must come before wikilinks, which would otherwise take the [[...]] inside ![[...]]
  const { root } = parse(markdown, { plugins: [remarkMath, remarkInlineFormatting, remarkEmbeds, remarkWikilinks, remarkNodeParams, remarkRawHtml, remarkBlockNodes] })
  applyNodeParams(root)
  return root
}

export function splitMarkdown<Type extends 'file' | 'codeBlock'>(type: Type, markdown: string) {
  const { frontmatter, contentStart } = getFrontMatterInfo(markdown)
  const body = markdown.slice(0, contentStart)
  const parsed = yaml.parse(frontmatter) ?? {}
  type Settings =
    Type extends 'file' ? FileSettings : CodeBlockSettings
  const settings = ('markmap' in parsed ? parsed.markmap : {}) as Settings
  return { body, settings }
}


export function createMarkmap(options: { parent: Element, toolbar: false }): { svg: SVGSVGElement, markmap: Markmap, getOptions: (settings: CodeBlockSettings) => ReturnType<typeof getViewOptions> }
export function createMarkmap(options: { parent: Element, toolbar: true }): { svg: SVGSVGElement, markmap: Markmap, getOptions: (settings: CodeBlockSettings) => ReturnType<typeof getViewOptions>, toolbar: HTMLDivElement }
export function createMarkmap({ parent, toolbar }: { parent: Element, toolbar: boolean }): any {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  parent.append(svg)
  const markmap = Markmap.create(svg)

  // The html plugin goes first so the built-in plugins can add checkboxes and note markers around the label
  const plugins = [createHtmlNodesPlugin(createDomHtmlMeasurer(() => parent)), ...defaultContentPlugins]
  const getOptions = (settings: CodeBlockSettings) => getViewOptions(settings, plugins)

  return toolbar
    ? { svg, markmap, getOptions, toolbar: addToolbar(markmap, parent) }
    : { svg, markmap, getOptions }
}

function addToolbar(markmap: Markmap, parent: Element) {
  const { element } = createToolbar(markmap)
  parent.append(element)
  return element
}
