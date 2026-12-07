// ============================================================
//  Safe formatted text (used by the autopsy reports)
//  The text boxes send simple formatted text: paragraphs, bold,
//  italic, underline and lists. Everything else is removed here,
//  so nothing harmful can reach the public share link.
//  Allowed: <p> <br> <strong> <em> <u> <ul> <ol> <li>  (no attributes)
// ============================================================

const ALLOWED = {
  p: 'p', div: 'p', h1: 'p', h2: 'p', h3: 'p', h4: 'p', h5: 'p', h6: 'p',
  br: 'br', strong: 'strong', b: 'strong', em: 'em', i: 'em', u: 'u',
  ul: 'ul', ol: 'ol', li: 'li',
}
const DROP_WITH_CONTENT = /<(script|style|head|title|xml|template|iframe|object|embed|svg|math|noscript|select|textarea)\b[\s\S]*?<\/\1\s*>/gi

/** True if the text contains formatting tags (new style), false for old plain text */
export function isRich(v) {
  return /<\/?(p|br|strong|em|u|ul|ol|li|b|i|div)\b/i.test(String(v || ''))
}

export function cleanHtml(input) {
  let s = String(input == null ? '' : input).replace(/\u0000/g, '')
  s = s.replace(/<!--[\s\S]*?-->/g, '').replace(DROP_WITH_CONTENT, '')
  const parts = s.split(/(<\/?[a-zA-Z][^>]*>)/)
  const out = []
  const stack = []
  const closeTo = (tag) => {
    const idx = stack.lastIndexOf(tag)
    if (idx < 0) return
    while (stack.length > idx) out.push('</' + stack.pop() + '>')
  }
  for (const part of parts) {
    if (!part) continue
    if (part[0] === '<' && /^<\/?[a-zA-Z]/.test(part)) {
      const m = /^<(\/)?([a-zA-Z][a-zA-Z0-9]*)/.exec(part)
      if (!m) continue
      const tag = ALLOWED[m[2].toLowerCase()]
      if (!tag) continue
      if (tag === 'br') { out.push('<br>'); continue }
      if (m[1]) { closeTo(tag); continue }
      if (tag === 'p' && stack.includes('p')) closeTo('p')
      if (tag === 'li' && stack[stack.length - 1] === 'li') closeTo('li')
      out.push('<' + tag + '>')
      stack.push(tag)
    } else {
      out.push(part.replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'))
    }
  }
  while (stack.length) out.push('</' + stack.pop() + '>')
  return out.join('')
    .replace(/<(strong|em|u)><\/\1>/g, '')
    .replace(/(<p>(\s|&nbsp;|<br>)*<\/p>\s*)+$/g, '')
    .replace(/^(\s*<p>(\s|&nbsp;|<br>)*<\/p>)+/g, '')
    .trim()
}
