import type { Code, ListItem, Nodes, Root, Table } from 'mdast'


// The parser turns code blocks and tables into notes. Wrapping each in a list item with a
// custom inline label makes it a child node instead, rendered by inlinesToHtml.
export interface CodeBlockInline { type: 'codeBlockInline', lang?: string | null, value: string }
export interface TableInline { type: 'tableInline', table: Table }

const toInline = (block: Code | Table): CodeBlockInline | TableInline =>
  block.type === 'code'
    ? { type: 'codeBlockInline', lang: block.lang, value: block.value }
    : { type: 'tableInline', table: block }

const toListItem = (block: Code | Table): ListItem => ({
  type: 'listItem',
  spread: false,
  children: [{ type: 'paragraph', children: [toInline(block) as never] }]
})

function convert(node: Root | ListItem) {
  node.children = (node.children as Nodes[]).map((child): Nodes => {
    if (child.type === 'listItem') convert(child)
    if (child.type === 'list') child.children.forEach(convert)
    return child.type === 'code' || child.type === 'table'
      ? { type: 'list', ordered: false, spread: false, children: [toListItem(child)] }
      : child
  }) as typeof node.children
}

// Must come after the plugins that convert inline content, which do not look inside the custom inlines
export const remarkBlockNodes = () => (tree: Root) => convert(tree)
