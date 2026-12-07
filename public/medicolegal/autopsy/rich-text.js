/* ══════════════════════════════════════════════════════════════
   Formatted text box (bold, italic, underline, lists)
   RT.mount(hostElement, { value, placeholder, onChange(html), small })
   · Not in use → shows about 4 lines, with a fade if there is more.
   · Clicked / typing → grows to show everything (up to most of the screen).
   · Pasting from Google Docs / Word keeps bold, italic, underline and
     lists, and drops fonts, colours and sizes.
   Needs autopsy-render.js (AutopsyDoc.html / cleanHtml).
   ══════════════════════════════════════════════════════════════ */
;(function (global) {
  'use strict'

  const BUTTONS = [
    { cmd: 'bold', label: '<b>B</b>', title: 'Bold (Ctrl+B)' },
    { cmd: 'italic', label: '<i>I</i>', title: 'Italic (Ctrl+I)' },
    { cmd: 'underline', label: '<u>U</u>', title: 'Underline (Ctrl+U)' },
    { sep: true },
    { cmd: 'insertUnorderedList', label: '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="4" cy="5" r="1.6"/><circle cx="4" cy="10" r="1.6"/><circle cx="4" cy="15" r="1.6"/><path d="M8 5h9M8 10h9M8 15h9"/></svg>', title: 'Bullet list' },
    { cmd: 'insertOrderedList', label: '<svg viewBox="0 0 20 20" aria-hidden="true"><text x="1.5" y="7" font-size="6.5">1</text><text x="1.5" y="12.5" font-size="6.5">2</text><text x="1.5" y="18" font-size="6.5">3</text><path d="M8 5h9M8 10h9M8 15h9"/></svg>', title: 'Numbered list' },
    { sep: true },
    { cmd: 'removeFormat', label: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 4h10M10 4l-3 12M4 16h6M13 12l4 4M17 12l-4 4"/></svg>', title: 'Clear formatting' },
  ]

  function escText (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') }

  // ── Paste cleaning (keeps only the formatting we use) ─────────
  const SKIP = { script: 1, style: 1, meta: 1, title: 1, head: 1, link: 1, img: 1, svg: 1, iframe: 1, object: 1, video: 1, audio: 1, canvas: 1, input: 1, button: 1, select: 1, textarea: 1, colgroup: 1 }
  const BLOCK = { p: 1, div: 1, h1: 1, h2: 1, h3: 1, h4: 1, h5: 1, h6: 1, blockquote: 1, pre: 1, section: 1, article: 1 }

  function fmtOf (el, parent) {
    const f = { b: parent.b, i: parent.i, u: parent.u }
    const tag = el.tagName.toLowerCase()
    const st = el.style || {}
    if (tag === 'b' || tag === 'strong' || /^h[1-6]$/.test(tag)) f.b = true
    if (tag === 'i' || tag === 'em') f.i = true
    if (tag === 'u') f.u = true
    const fw = String(st.fontWeight || '')
    if (/^(bold|bolder|[6-9]00)$/.test(fw)) f.b = true
    else if (/^(normal|lighter|[1-4]00)$/.test(fw)) f.b = false   // Google Docs wraps everything in <b style="font-weight:normal">
    if (st.fontStyle === 'italic') f.i = true
    else if (st.fontStyle === 'normal') f.i = false
    const td = String(st.textDecorationLine || st.textDecoration || '')
    if (/underline/.test(td)) f.u = true
    return f
  }

  function walk (node, f) {
    if (node.nodeType === 3) {
      const t = node.nodeValue.replace(/\s+/g, ' ')
      if (!t) return ''
      let h = escText(t)
      if (f.u) h = '<u>' + h + '</u>'
      if (f.i) h = '<em>' + h + '</em>'
      if (f.b) h = '<strong>' + h + '</strong>'
      return h
    }
    if (node.nodeType !== 1) return ''
    const tag = node.tagName.toLowerCase()
    if (SKIP[tag]) return ''
    if (tag === 'br') return '<br>'
    const nf = fmtOf(node, f)
    if (tag === 'table') {
      return Array.prototype.map.call(node.querySelectorAll('tr'), function (tr) {
        const cells = Array.prototype.map.call(tr.children, function (td) { return kids(td, nf).replace(/<\/?p>/g, ' ').trim() }).filter(Boolean)
        return cells.length ? '<p>' + cells.join(' — ') + '</p>' : ''
      }).join('')
    }
    const inner = kids(node, nf)
    if (tag === 'ul' || tag === 'ol') return '<' + tag + '>' + inner + '</' + tag + '>'
    if (tag === 'li') return '<li>' + inner.replace(/<\/?p>/g, ' ').trim() + '</li>'
    if (BLOCK[tag]) return '<p>' + inner + '</p>'
    return inner
  }
  function kids (node, f) {
    let h = ''
    node.childNodes.forEach(function (c) { h += walk(c, f) })
    return h
  }

  /** HTML from the clipboard (or an imported file) → our simple formatting */
  function cleanPasted (html) {
    const doc = new DOMParser().parseFromString(String(html || ''), 'text/html')
    return tidy(kids(doc.body, { b: false, i: false, u: false }))
  }
  function plainToParas (text) {
    return String(text || '').replace(/\r\n?/g, '\n').split(/\n{2,}/).map(function (b) {
      return b.trim() ? '<p>' + b.split('\n').map(escText).join('<br>') + '</p>' : ''
    }).join('')
  }

  /** Wrap loose text in paragraphs, then keep only safe formatting */
  function tidy (html) {
    const box = document.createElement('div')
    box.innerHTML = AutopsyDoc.cleanHtml(html)
    const out = []
    let loose = ''
    box.childNodes.forEach(function (n) {
      const isBlock = n.nodeType === 1 && /^(P|UL|OL)$/.test(n.tagName)
      if (isBlock) {
        if (loose.trim()) out.push('<p>' + loose.trim() + '</p>')
        loose = ''
        out.push(n.outerHTML)
      } else if (n.nodeType === 1 && n.tagName === 'LI') {
        if (loose.trim()) out.push('<p>' + loose.trim() + '</p>')
        loose = ''
        out.push('<ul>' + n.outerHTML + '</ul>')
      } else {
        loose += n.nodeType === 3 ? escText(n.nodeValue) : n.outerHTML
      }
    })
    if (loose.trim()) out.push('<p>' + loose.trim() + '</p>')
    return AutopsyDoc.cleanHtml(out.join('')
      .replace(/<p>(\s|&nbsp;|<br>)*<\/p>/g, '<p><br></p>')
      .replace(/(<p><br><\/p>){2,}/g, '<p><br></p>'))
  }

  // ── Lists (done by hand — the browser's own list button is unreliable) ──
  /** Cursor position as character counts inside `root`, so it survives changes */
  function saveSel (root) {
    const sel = window.getSelection()
    if (!sel.rangeCount || !root.contains(sel.anchorNode)) return null
    const r = sel.getRangeAt(0)
    const pre = document.createRange()
    pre.selectNodeContents(root); pre.setEnd(r.startContainer, r.startOffset)
    const start = pre.toString().length
    return { start: start, end: start + r.toString().length }
  }
  function restoreSel (root, saved) {
    if (!saved) return
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    let pos = 0, n, sNode = null, sOff = 0, eNode = null, eOff = 0
    while ((n = walker.nextNode())) {
      const len = n.nodeValue.length
      if (!sNode && saved.start <= pos + len) { sNode = n; sOff = saved.start - pos }
      if (!eNode && saved.end <= pos + len) { eNode = n; eOff = saved.end - pos; break }
      pos += len
    }
    const r = document.createRange()
    if (sNode) { r.setStart(sNode, sOff); r.setEnd(eNode || sNode, eNode ? eOff : sOff) } else { r.selectNodeContents(root); r.collapse(false) }
    const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r)
  }
  function topBlock (root, node) {
    while (node && node.parentNode !== root) node = node.parentNode
    return node
  }
  function toggleList (root, tag) {
    const sel = window.getSelection()
    if (!sel.rangeCount) return
    const saved = saveSel(root)
    const r = sel.getRangeAt(0)
    let first = topBlock(root, r.startContainer === root ? root.childNodes[r.startOffset] || root.lastChild : r.startContainer)
    let last = topBlock(root, r.endContainer === root ? root.childNodes[Math.max(0, r.endOffset - 1)] || root.lastChild : r.endContainer)
    if (!first) return
    const isList = (n) => n && n.nodeType === 1 && /^(UL|OL)$/.test(n.tagName)
    if (isList(first) && first === last) {
      if (first.tagName.toLowerCase() === tag) {
        // already this list → back to plain paragraphs
        const frag = document.createDocumentFragment()
        Array.prototype.slice.call(first.children).forEach(function (li) {
          const p = document.createElement('p'); p.innerHTML = li.innerHTML || '<br>'; frag.appendChild(p)
        })
        root.replaceChild(frag, first)
      } else {
        const nl = document.createElement(tag); nl.innerHTML = first.innerHTML; root.replaceChild(nl, first)
      }
    } else {
      // paragraphs from `first` to `last` → one list
      const blocks = []
      let n = first
      while (n) { blocks.push(n); if (n === last) break; n = n.nextSibling }
      const list = document.createElement(tag)
      blocks.forEach(function (b) {
        if (isList(b)) { Array.prototype.slice.call(b.children).forEach((li) => list.appendChild(li)); return }
        const li = document.createElement('li')
        li.innerHTML = b.nodeType === 1 ? (b.innerHTML || '<br>') : escText(b.nodeValue)
        if (li.textContent.trim() || li.querySelector('br')) list.appendChild(li)
      })
      root.insertBefore(list, first)
      blocks.forEach((b) => b.parentNode === root && root.removeChild(b))
      // join with a matching list right before / after
      const prev = list.previousSibling, next = list.nextSibling
      if (prev && prev.nodeType === 1 && prev.tagName === list.tagName) { while (list.firstChild) prev.appendChild(list.firstChild); root.removeChild(list); if (next && next.nodeType === 1 && next.tagName === prev.tagName) { while (next.firstChild) prev.appendChild(next.firstChild); root.removeChild(next) } }
      else if (next && next.nodeType === 1 && next.tagName === list.tagName) { while (next.firstChild) list.appendChild(next.firstChild); root.removeChild(next) }
    }
    restoreSel(root, saved)
  }

  // A box shrinks when you click away — but only once the click is finished.
  // Shrinking on mouse-down would move the button you are clicking and the
  // click would miss it.
  let pointerIsDown = false
  const pendingShrink = new Set()
  document.addEventListener('pointerdown', function () { pointerIsDown = true }, true)
  document.addEventListener('pointerup', function () {
    pointerIsDown = false
    setTimeout(function () { pendingShrink.forEach(function (f) { f() }); pendingShrink.clear() }, 0)
  }, true)
  function whenClickDone (fn) { if (pointerIsDown) pendingShrink.add(fn); else fn() }

  function mount (host, opts) {
    opts = opts || {}
    host.classList.add('rt')
    if (opts.small) host.classList.add('rt-small')
    host.innerHTML =
      '<div class="rt-bar" role="toolbar" aria-label="Text formatting">' +
        BUTTONS.map(function (b) {
          return b.sep ? '<span class="rt-sep"></span>'
            : '<button type="button" class="rt-btn" data-cmd="' + b.cmd + '" title="' + b.title + '" aria-label="' + b.title + '" tabindex="-1">' + b.label + '</button>'
        }).join('') +
      '</div>' +
      '<div class="rt-area" contenteditable="true" role="textbox" aria-multiline="true" spellcheck="true"></div>' +
      '<button type="button" class="rt-more" tabindex="-1">Show all &#9662;</button>'
    const area = host.querySelector('.rt-area')
    if (opts.placeholder) area.setAttribute('data-placeholder', opts.placeholder)
    if (opts.label) area.setAttribute('aria-label', opts.label)
    area.innerHTML = AutopsyDoc.html(opts.value || '')
    let last = area.innerHTML

    function value () {
      const t = area.textContent.replace(/ /g, ' ').trim()
      return t ? tidy(area.innerHTML).replace(/(<p><br><\/p>)+$/g, '') : ''
    }
    function measure () {
      // "Show all" fade when the text is longer than the small box
      host.classList.toggle('is-long', area.scrollHeight > area.clientHeight + 6)
    }
    function changed () {
      if (!area.textContent.trim() && !area.querySelector('li') && document.activeElement !== area) area.innerHTML = ''
      if (area.innerHTML === last) return
      last = area.innerHTML
      if (typeof opts.onChange === 'function') opts.onChange(value())
    }
    function syncButtons () {
      if (!host.contains(document.activeElement)) return
      const blk = topBlock(area, window.getSelection().anchorNode)
      const inList = blk && blk.nodeType === 1 && /^(UL|OL)$/.test(blk.tagName) ? blk.tagName : ''
      host.querySelectorAll('.rt-btn').forEach(function (b) {
        let on = false
        if (b.dataset.cmd === 'insertUnorderedList') on = inList === 'UL'
        else if (b.dataset.cmd === 'insertOrderedList') on = inList === 'OL'
        else if (b.dataset.cmd !== 'removeFormat') { try { on = document.queryCommandState(b.dataset.cmd) } catch (_) {} }
        b.classList.toggle('on', on)
        b.setAttribute('aria-pressed', on ? 'true' : 'false')
      })
    }

    host.querySelector('.rt-bar').addEventListener('mousedown', function (e) { e.preventDefault() })   // keep the cursor in the text
    host.querySelector('.rt-bar').addEventListener('click', function (e) {
      const b = e.target.closest('.rt-btn'); if (!b) return
      if (document.activeElement !== area) area.focus()
      try { document.execCommand('styleWithCSS', false, false) } catch (_) {}
      const cmd = b.dataset.cmd
      if (cmd === 'insertUnorderedList') toggleList(area, 'ul')
      else if (cmd === 'insertOrderedList') toggleList(area, 'ol')
      else {
        document.execCommand(cmd, false, null)
        if (cmd === 'removeFormat') {
          const blk = topBlock(area, window.getSelection().anchorNode)
          if (blk && blk.nodeType === 1 && /^(UL|OL)$/.test(blk.tagName)) toggleList(area, blk.tagName.toLowerCase())
        }
      }
      changed(); syncButtons()
    })
    host.querySelector('.rt-more').addEventListener('mousedown', function (e) { e.preventDefault(); area.focus() })
    area.addEventListener('focus', function () {
      try { document.execCommand('defaultParagraphSeparator', false, 'p') } catch (_) {}
      // an empty box starts with a real first paragraph, so lists and bold behave
      if (!area.innerHTML.trim()) {
        area.innerHTML = '<p><br></p>'
        const r = document.createRange(); r.setStart(area.firstChild, 0); r.collapse(true)
        const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r)
      }
      host.classList.add('is-open')
      syncButtons()
    })
    area.addEventListener('blur', function () {
      changed()
      host.querySelectorAll('.rt-btn.on').forEach(function (b) { b.classList.remove('on'); b.setAttribute('aria-pressed', 'false') })
      whenClickDone(function () {
        if (document.activeElement === area) return
        host.classList.remove('is-open')
        area.scrollTop = 0
        setTimeout(measure, 230)
      })
    })
    area.addEventListener('input', changed)
    area.addEventListener('keyup', syncButtons)
    area.addEventListener('mouseup', syncButtons)
    area.addEventListener('paste', function (e) {
      const cd = e.clipboardData
      if (!cd) return
      e.preventDefault()
      const h = cd.getData('text/html')
      const clean = h ? cleanPasted(h) : plainToParas(cd.getData('text/plain'))
      document.execCommand('insertHTML', false, clean || '')
      changed()
    })
    area.addEventListener('drop', function (e) { e.preventDefault() })   // no dragged-in pictures or links

    requestAnimationFrame(measure)
    return {
      setValue: function (v) { area.innerHTML = AutopsyDoc.html(v || ''); last = area.innerHTML; requestAnimationFrame(measure) },
      focus: function () { area.focus() },
    }
  }

  global.RT = { mount: mount, cleanPasted: cleanPasted, plainToParas: plainToParas, tidy: tidy }
})(window)
