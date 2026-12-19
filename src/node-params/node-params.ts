import type { Inline, MarkmapNode } from '@markmap/core'
import type { Nodes, Root } from 'mdast'
import type { TableInline } from 'src/markdown-extensions/remark-block-nodes'
import { parseNodeParams } from './parser'


// `Inline` is mdast phrasing content, so our own inline type is cast in and out of it.
interface NodeParamsInline { type: 'nodeParams', value: string }
const isNodeParams = (inline: Inline): inline is Inline & NodeParamsInline => (inline.type as string) === 'nodeParams'

const labelParents = ['heading', 'paragraph', 'strong', 'emphasis', 'delete', 'link', 'ins', 'sub', 'sup', 'mark']
const comment = (html: string) => html.trim().match(/^<!--([\s\S]*?)-->$/)?.[1]
const isMarkmapDirective = (body: string) => /^\s*markmap:/.test(body)

function convert(node: Nodes) {
  if (!('children' in node)) return
  node.children = (node.children as Nodes[]).map((child): Nodes => {
    const body = child.type === 'html' && labelParents.includes(node.type) ? comment(child.value) : undefined
    if (body === undefined || isMarkmapDirective(body))
      return (convert(child), child)
    return { type: 'nodeParams', value: body } as unknown as Nodes
  }) as typeof node.children
}

/** Keeps `<!-- nodeColor: … -->` comments in labels, which the parser would drop as raw HTML. */
export const remarkNodeParams = () => (tree: Root) => convert(tree)

export function applyNodeParams(node: MarkmapNode, inheritedNodeColor?: string) {
  const comments: (Inline & NodeParamsInline)[] = []
  function removeParams(content: Inline[]): Inline[] {
    return content.filter(inline => {
      if (isNodeParams(inline)) {
        comments.push(inline)
        return false
      }
      if (inline.type === ('tableInline' as Inline['type'])) {
        const { table } = inline as unknown as TableInline
        for (const row of table.children)
          for (const cell of row.children)
            cell.children = removeParams(cell.children)
      } else if ('children' in inline) inline.children = removeParams(inline.children)
      return true
    })
  }
  node.content = removeParams(node.content)
  const last = node.content.at(-1)
  if (last?.type === 'text')
    last.value = last.value.trimEnd()

  const { nodeColor: newNodeColor, bgColor, color: textColor, fold } =
    parseNodeParams(comments.map(({ value }) => value).join(';'))

  const nodeColor = newNodeColor ?? inheritedNodeColor
  if (nodeColor) node.data.nodeColor = nodeColor
  if (bgColor) node.data.bgColor = bgColor
  if (textColor) node.data.textColor = textColor
  if (fold === 'this') node.data.fold = true
  if (fold === 'tree') node.data.foldAll = true

  node.children.forEach(child => applyNodeParams(child, nodeColor))
}
