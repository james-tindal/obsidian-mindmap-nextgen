import type { Nodes, PhrasingContent, Root } from 'mdast'


// Each non-text inline occupies one position so aliases can span formatted siblings.
const wikilinkRegex = /\[\[(?<link>[^|\]\uFFFC]+)(?:\|(?<displayText>[^\]]+))?\]\]/g

function splitContent(content: Nodes[]): Nodes[] {
  let offset = 0
  const spans = content.map(node => {
    const value = node.type === 'text' ? node.value : '\uFFFC'
    const start = offset
    offset += value.length
    return { node, value, start, end: offset }
  })
  const value = spans.map(span => span.value).join('')
  const slice = (start: number, end: number): Nodes[] => spans.flatMap(span => {
    if (span.end <= start || span.start >= end) return []
    return [span.node.type === 'text'
      ? { ...span.node, value: span.value.slice(Math.max(0, start - span.start), end - span.start) }
      : span.node]
  })
  const parts: Nodes[] = []
  let end = 0
  for (const match of value.matchAll(wikilinkRegex)) {
    const { link, displayText } = match.groups!
    parts.push(...slice(end, match.index))
    const children = displayText
      ? slice(match.index + 2 + link.length + 1, match.index + match[0].length - 2) as PhrasingContent[]
      : [{ type: 'text' as const, value: link }]
    parts.push({ type: 'link', url: link, title: null, children })
    end = match.index + match[0].length
  }
  parts.push(...slice(end, value.length))
  return parts
}

function convert(node: Nodes) {
  if (!('children' in node)) return
  node.children.forEach(child => convert(child))
  node.children = splitContent(node.children as Nodes[]) as typeof node.children
}

export const remarkWikilinks = () => (tree: Root) => convert(tree)
