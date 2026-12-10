export const escapeHtml = (text: string) =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

// Browsers ignore whitespace and control characters inside a url scheme ("java\tscript:")
export const isUnsafeUrl = (url: string) =>
  /^(javascript|data|vbscript):/i.test(url.replace(/[\u0000-\u0020]/g, ''))


const allowedTags = new Set([
  'a', 'abbr', 'b', 'br', 'cite', 'code', 'del', 'em', 'i', 'img', 'ins', 'kbd', 'mark',
  'q', 's', 'samp', 'small', 'span', 'strong', 'sub', 'sup', 'u', 'var',
])
const voidTags = new Set(['br', 'img'])
const globalAttributes = ['class', 'title', 'lang', 'dir', 'style']
const tagAttributes: Record<string, string[]> = {
  a: ['href'],
  img: ['src', 'alt', 'width', 'height'],
}
const urlAttributes = new Set(['href', 'src'])

const tagPattern = /^<(\/?)([a-zA-Z][a-zA-Z0-9]*)([\s\S]*?)\/?>$/
const attributePattern = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g
const entities: Record<string, string> = { amp: '&', quot: '"', lt: '<', gt: '>', apos: "'", '#39': "'" }
const decode = (value: string) => value.replace(/&(amp|quot|lt|gt|apos|#39);/g, (_, name: string) => entities[name])

// Styles that can load resources or run code
const isUnsafeStyle = (style: string) => /url\(|image-set\(|expression\(|@import|\\|behavior|binding/i.test(style)

function sanitizeAttribute(tag: string, name: string, raw: string) {
  const value = decode(raw)
  if (urlAttributes.has(name) && isUnsafeUrl(value)) return undefined
  if (name === 'style' && isUnsafeStyle(value)) return undefined
  return ` ${name}="${escapeHtml(value)}"`
}

/**
 * Rebuilds one html tag from an allowlist of elements and attributes, so labels cannot run
 * script or load resources. Returns undefined for anything else (including comments).
 * Text between tags is escaped separately, so a dropped tag leaves only harmless text.
 */
export function sanitizeTag(html: string): string | undefined {
  const match = tagPattern.exec(html.trim())
  if (!match) return undefined
  const [, closing, rawName, rawAttributes] = match
  const name = rawName.toLowerCase()
  if (!allowedTags.has(name)) return undefined
  if (closing) return voidTags.has(name) ? undefined : `</${name}>`

  const allowed = [...globalAttributes, ...tagAttributes[name] ?? []]
  const attributes = [...rawAttributes.matchAll(attributePattern)]
    .map(([, attribute, double, single, bare]) => {
      const attributeName = attribute.toLowerCase()
      const value = double ?? single ?? bare
      return value === undefined || !allowed.includes(attributeName)
        ? undefined
        : sanitizeAttribute(name, attributeName, value)
    })
    .filter(Boolean)
    .join('')
  return `<${name}${attributes}>`
}
