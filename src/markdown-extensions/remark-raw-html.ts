import type { Nodes, Root } from 'mdast'
import { sanitizeTag } from './sanitize-html'


// The parser drops inline html from labels, so it is renamed to survive until inlinesToHtml
export interface RawHtmlInline { type: 'rawHtml', value: string }

const isMarkmapDirective = (value: string) => /^<!--\s*markmap:/.test(value.trim())

// Only these become node labels. Html anywhere else is dropped by the parser and must stay that way.
const isLabelRoot = (child: Nodes, parent: Nodes, index: number) =>
  child.type === 'heading' || child.type === 'tableCell' ||
  (parent.type === 'listItem' && index === 0 && child.type === 'paragraph')

function convert(node: Nodes, inLabel: boolean) {
  if (!('children' in node)) return
  node.children = (node.children as Nodes[]).flatMap((child, index): Nodes[] => {
    if (child.type !== 'html') {
      convert(child, inLabel || isLabelRoot(child, node, index))
      return [child]
    }
    if (!inLabel || isMarkmapDirective(child.value)) return [child]
    const value = sanitizeTag(child.value)
    return value === undefined ? [] : [{ ...child, type: 'rawHtml', value } as unknown as Nodes]
  }) as typeof node.children
}

export const remarkRawHtml = () => (tree: Root) => convert(tree, false)
