import type { Nodes, PhrasingContent, Root, Text } from 'mdast'


const embedRegex = /!\[\[(?<linkText>[^\]]+)]]/g

function splitText({ value }: Text): PhrasingContent[] {
  const parts: PhrasingContent[] = []
  let end = 0
  for (const match of value.matchAll(embedRegex)) {
    if (match.index > end)
      parts.push({ type: 'text', value: value.slice(end, match.index) })
    parts.push({ type: 'embed', linkText: match.groups!.linkText } as unknown as PhrasingContent)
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

/** Turns `![[note]]` in text into `embed` inlines. Must run before the wikilink plugin. */
export const remarkEmbeds = () => (tree: Root) => convert(tree)
