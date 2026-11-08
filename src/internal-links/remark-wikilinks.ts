import type { Nodes, PhrasingContent, Root, Text } from 'mdast'


const wikilinkRegex = /\[\[(?<link>[^|\]]+)\|?((?<displayText>[^\]]+))?\]\]/g

function splitText({ value }: Text): PhrasingContent[] {
  const parts: PhrasingContent[] = []
  let end = 0
  for (const match of value.matchAll(wikilinkRegex)) {
    const { link, displayText } = match.groups!
    if (match.index > end)
      parts.push({ type: 'text', value: value.slice(end, match.index) })
    parts.push({ type: 'link', url: link, title: null, children: [{ type: 'text', value: displayText || link }] })
    end = match.index + match[0].length
  }
  if (end < value.length)
    parts.push({ type: 'text', value: value.slice(end) })
  return parts
}

function convert(node: Nodes) {
  if (!('children' in node)) return
  node.children = (node.children as Nodes[]).flatMap((child): Nodes[] => {
    if (child.type === 'text') return splitText(child)
    convert(child)
    return [child]
  }) as typeof node.children
}

export const remarkWikilinks = () => (tree: Root) => convert(tree)
