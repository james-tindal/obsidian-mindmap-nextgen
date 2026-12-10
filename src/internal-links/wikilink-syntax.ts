import type { Link, Node, Nodes, Root } from 'mdast'
import type { Extension as MdastExtension } from 'mdast-util-from-markdown'
import type { Code, Construct, Extension, State, Tokenizer } from 'micromark-util-types'
import type { Processor } from 'unified'

interface Embed extends Node { type: 'embed', linkText: string }
declare module 'mdast' {
  interface PhrasingContentMap { embed: Embed }
  interface RootContentMap { embed: Embed }
}
declare module 'micromark-util-types' {
  interface TokenTypeMap {
    wikiLink: 'wikiLink'
    wikiTarget: 'wikiTarget'
    wikiMarker: 'wikiMarker'
    wikiEmbed: 'wikiEmbed'
    wikiPath: 'wikiPath'
  }
}

declare module 'unified' {
  interface Data {
    micromarkExtensions?: Extension[]
    fromMarkdownExtensions?: MdastExtension[]
  }
}

const closing: Construct = {
  tokenize(effects, ok, nok) {
    return first
    function first(code: Code) {
      effects.enter('wikiMarker')
      effects.consume(code)
      return second
    }
    function second(code: Code) {
      if (code !== 93) return nok(code)
      effects.consume(code)
      effects.exit('wikiMarker')
      return ok
    }
  }
}

function tokenizer(embed: boolean): Tokenizer {
  return function (effects, ok, nok) {
    const outer = embed ? 'wikiEmbed' : 'wikiLink'
    const body = embed ? 'wikiPath' : 'wikiTarget'
    let length = 0
    function start(code: Code) {
      effects.enter(outer)
      if (embed) {
        if (code !== 33) return nok(code)
        effects.consume(code)
        return bracket
      }
      return bracket(code)
    }
    function bracket(code: Code) {
      if (code !== 91) return nok(code)
      effects.consume(code)
      return secondBracket
    }
    function secondBracket(code: Code) {
      if (code !== 91) return nok(code)
      effects.consume(code)
      effects.enter(body)
      return target
    }
    function target(code: Code): State | undefined {
      if (code === null || code < 0) return nok(code)
      if (code === 93) return effects.check(closing, finishTarget, character)(code)
      if (!embed && code === 124 && !length) return nok(code)
      return character(code)
    }
    function character(code: Code) {
      effects.consume(code)
      length++
      return target
    }
    function finishTarget(code: Code) {
      if (!length) return nok(code)
      effects.exit(body)
      return close(code)
    }
    function close(code: Code) {
      if (code !== 93) return nok(code)
      effects.enter('wikiMarker')
      effects.consume(code)
      effects.exit('wikiMarker')
      return end
    }
    function end(code: Code) {
      if (code !== 93) return nok(code)
      effects.enter('wikiMarker')
      effects.consume(code)
      effects.exit('wikiMarker')
      effects.exit(outer)
      return ok
    }
    return start
  }
}

const syntax: Extension = { text: {
  91: { name: 'wikiLink', tokenize: tokenizer(false) },
  33: { name: 'wikiEmbed', tokenize: tokenizer(true) },
} }
const literalLabels = new WeakMap<Node, string>()
export const isLiteralWikiLabel = (node: Node) => literalLabels.has(node)

const mdast: MdastExtension = {
  enter: {
    wikiLink(token) { this.enter({ type: 'link', url: '', title: null, children: [] }, token) },
    wikiEmbed(token) { this.enter({ type: 'embed', linkText: '' }, token) },
  },
  exit: {
    wikiTarget(token) { (this.stack.at(-1) as Link).url = this.sliceSerialize(token) },
    wikiPath(token) { (this.stack.at(-1) as Embed).linkText = this.sliceSerialize(token) },
    wikiLink(token) {
      const node = this.stack.at(-1) as Link
      const separator = node.url.indexOf('|')
      const label = separator < 0 ? node.url : node.url.slice(separator + 1)
      if (separator >= 0) node.url = node.url.slice(0, separator)
      node.children = [{ type: 'text', value: label }]
      literalLabels.set(node, label)
      this.exit(token)
    },
    wikiEmbed(token) { this.exit(token) },
  }
}

export function remarkObsidianLinks(this: Processor) {
  const data = this.data()
  const extensions = data.micromarkExtensions ??= []
  if (!extensions.includes(syntax)) {
    extensions.push(syntax)
    const compilers = data.fromMarkdownExtensions ??= []
    compilers.push(mdast)
  }
  return (tree: Root) => restoreLiteralLabels(tree)
}

function restoreLiteralLabels(node: Nodes) {
  const label = literalLabels.get(node)
  if (node.type === 'link' && label !== undefined) {
    node.children = [{ type: 'text', value: label }]
    return
  }
  if ('children' in node) node.children.forEach(restoreLiteralLabels)
}
