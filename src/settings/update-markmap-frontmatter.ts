import { getFrontMatterInfo } from 'obsidian'
import { isAlias, isMap, isScalar, parseDocument } from 'yaml'

export function updateMarkmapFrontmatter(markdown: string, key: string | symbol, value: unknown) {
  const { frontmatter, contentStart } = getFrontMatterInfo(markdown)
  const doc = parseDocument(frontmatter)
  if (doc.errors.length) throw doc.errors[0]

  let markmap = doc.get('markmap', true)
  if (isAlias(markmap)) markmap = doc.createNode(markmap.toJS(doc))
  if (markmap === undefined) markmap = doc.createNode({})
  if (isScalar(markmap) && markmap.value === null) {
    const mapping = doc.createNode({})
    mapping.anchor = markmap.anchor
    markmap = mapping
  }
  if (!isMap(markmap)) throw new Error('markmap settings must be a YAML mapping')
  if (value === undefined) markmap.delete(key)
  else markmap.set(key, value)
  if (markmap.items.length || markmap.anchor) doc.set('markmap', markmap)
  else doc.delete('markmap')

  const body = markdown.slice(contentStart)
  return isMap(doc.contents) && doc.contents.items.length ? `---\n${doc.toString()}---\n${body}` : body
}
