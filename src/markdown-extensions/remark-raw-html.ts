import type { Nodes, Root } from 'mdast'


// The parser drops inline html from labels, so it is renamed to survive until inlinesToHtml
export interface RawHtmlInline { type: 'rawHtml', value: string }

const isMarkmapDirective = (value: string) => /^<!--\s*markmap:/.test(value.trim())

function convert(node: Nodes) {
  if (!('children' in node)) return
  node.children = (node.children as Nodes[]).map((child): Nodes => {
    convert(child)
    return child.type === 'html' && !isMarkmapDirective(child.value)
      ? { ...child, type: 'rawHtml' } as unknown as Nodes
      : child
  }) as typeof node.children
}

// Block-level html is dropped by the parser, so only html inside a heading or list item label matters
export const remarkRawHtml = () => (tree: Root) => convert(tree)
