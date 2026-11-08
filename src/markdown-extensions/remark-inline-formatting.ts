import type { Nodes, PhrasingContent, Root, Text } from 'mdast'


// Custom inline nodes, rendered by inlinesToHtml
export interface FormattingInline { type: 'sub' | 'sup' | 'ins', children: PhrasingContent[] }

const delimited = [
  { type: 'sup', regex: /\^(?<inner>[^\s^]+)\^/g },
  { type: 'ins', regex: /\+\+(?<inner>[^+]+)\+\+/g },
] as const

function splitText({ value }: Text): PhrasingContent[] {
  const matches = delimited
    .flatMap(({ type, regex }) => [...value.matchAll(regex)].map(match => ({ type, match })))
    .sort((a, b) => a.match.index - b.match.index)

  const parts: PhrasingContent[] = []
  let end = 0
  for (const { type, match } of matches) {
    if (match.index < end) continue
    if (match.index > end)
      parts.push({ type: 'text', value: value.slice(end, match.index) })
    parts.push({ type, children: [{ type: 'text', value: match.groups!.inner }] } as unknown as PhrasingContent)
    end = match.index + match[0].length
  }
  if (end < value.length)
    parts.push({ type: 'text', value: value.slice(end) })
  return parts
}

// GFM reads ~x~ and ~~x~~ both as strikethrough, but only the double form is strikethrough.
// The delimiter length is the gap between the node and its first child.
function isSubscript(node: Nodes) {
  if (node.type !== 'delete') return false
  const start = node.position?.start.offset
  const childStart = node.children[0]?.position?.start.offset
  return start !== undefined && childStart !== undefined && childStart - start === 1
}

function convert(node: Nodes) {
  if (!('children' in node)) return
  node.children = (node.children as Nodes[]).flatMap((child): Nodes[] => {
    if (child.type === 'text') return splitText(child)
    const subscript = isSubscript(child)
    convert(child)
    return [subscript ? { ...child, type: 'sub' } as unknown as Nodes : child]
  }) as typeof node.children
}

export const remarkInlineFormatting = () => (tree: Root) => convert(tree)
