import type { Nodes, PhrasingContent, Root } from 'mdast'
import { isLiteralWikiLabel } from '../internal-links/wikilink-syntax'


// Custom inline nodes, rendered by inlineToHtml
export interface FormattingInline { type: 'sub' | 'sup' | 'ins', children: PhrasingContent[] }

interface Delimiter { type: 'delimiter', value: string }
type Token = PhrasingContent | Delimiter

const delimiters = [
  { delimiter: '^', type: 'sup', allowSpace: false },
  { delimiter: '++', type: 'ins', allowSpace: true },
] as const

const isDelimiter = (token: Token): token is Delimiter => token.type === 'delimiter'

// A delimiter opens before a non-space and closes after one. Other inlines count as non-space.
function edge(token: Token | undefined, end: boolean) {
  if (!token) return ''
  if (isDelimiter(token)) return 'x'
  if (token.type === 'text') return (end ? token.value.at(-1) : token.value[0]) ?? ''
  return 'x'
}
const isSpace = (character: string) => /\s/.test(character)

const hasSpace = (tokens: Token[]) => tokens.some(token => token.type === 'text' && /\s/.test(token.value))

// Like the parser's own ==mark==, this pairs delimiters across sibling inlines (`++**a**++`)
function wrap(children: PhrasingContent[], { delimiter, type, allowSpace }: typeof delimiters[number]) {
  const tokens: Token[] = children.flatMap((child): Token[] =>
    child.type !== 'text' ? [child] :
      child.value.split(delimiter).flatMap((part, index): Token[] => [
        ...index ? [{ type: 'delimiter', value: delimiter } as const] : [],
        ...part ? [{ type: 'text', value: part } as const] : [],
      ]))

  const out: Token[] = []
  let open = -1
  tokens.forEach((token, index) => {
    if (!isDelimiter(token)) return void out.push(token)

    if (open >= 0 && out.length > open + 1 && !isSpace(edge(tokens[index - 1], true))) {
      const inner = out.slice(open + 1)
      if (allowSpace || !hasSpace(inner)) {
        out.splice(open)
        out.push({ type, children: formatDelimited(inner as PhrasingContent[]) } as unknown as PhrasingContent)
        open = -1
        return
      }
    }
    out.push(token)
    const next = edge(tokens[index + 1], false)
    if (next && !isSpace(next)) open = out.length - 1
  })

  return out.reduce<PhrasingContent[]>((result, token) => {
    const node: PhrasingContent = isDelimiter(token) ? { type: 'text', value: token.value } : token
    const last = result.at(-1)
    if (last?.type === 'text' && node.type === 'text') last.value += node.value
    else result.push(node.type === 'text' ? { ...node } : node)
    return result
  }, [])
}

const formatDelimited = (children: PhrasingContent[]) =>
  delimiters.reduce(wrap, children)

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
  const children = (node.children as Nodes[]).map((child): Nodes => {
    const subscript = isSubscript(child)
    convert(child)
    return subscript ? { ...child, type: 'sub' } as unknown as Nodes : child
  })
  node.children = formatDelimited(children as PhrasingContent[]) as typeof node.children
}

export const remarkInlineFormatting = () => (tree: Root) => convert(tree)
