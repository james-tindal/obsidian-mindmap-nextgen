import type { Nodes, PhrasingContent, Root } from 'mdast'
import { isLiteralWikiLabel } from '../internal-links/wikilink-syntax'


export interface FormattingInline { type: 'sub', children: PhrasingContent[] }

// GFM reads ~x~ and ~~x~~ both as strikethrough, but only the double form is strikethrough.
// The delimiter length is the gap between the node and its first child.
function isSubscript(node: Nodes) {
  if (node.type !== 'delete') return false
  const start = node.position?.start.offset
  const childStart = node.children[0]?.position?.start.offset
  return start !== undefined && childStart !== undefined && childStart - start === 1
}

function convert(node: Nodes) {
  if (isLiteralWikiLabel(node)) return
  if (!('children' in node)) return
  node.children = (node.children as Nodes[]).map((child): Nodes => {
    const subscript = isSubscript(child)
    convert(child)
    return subscript ? { ...child, type: 'sub' } as unknown as Nodes : child
  }) as typeof node.children
}

export const remarkInlineFormatting = () => (tree: Root) => convert(tree)
