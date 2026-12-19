import { getFrontMatterInfo } from 'obsidian'
import { isMap, parseDocument } from 'yaml'

import type { CodeBlockSettings } from './filesystem'

export function updateMarkmapFrontmatter<Settings extends object = CodeBlockSettings>(markdown: string, update: (settings: Settings) => void) {
  const { frontmatter, contentStart } = getFrontMatterInfo(markdown)
  const doc = parseDocument(frontmatter)
  if (doc.errors.length) throw doc.errors[0]

  const markmap = doc.get('markmap', true)
  if (markmap !== undefined && !isMap(markmap)) throw new Error('markmap settings must be a YAML mapping')
  const settings = (markmap?.toJSON() ?? {}) as Settings
  update(settings)
  if (Object.keys(settings).length) doc.set('markmap', settings)
  else doc.delete('markmap')

  const body = markdown.slice(contentStart)
  return doc.contents ? `---\n${doc.toString()}---\n${body}` : body
}
