/* ══════════════════════════════════════════════════════════════
   AUTOPSY REPORT — document layout
   Turns a saved report into the formal Health Department document.
   Used by the share link (/autopsy?k=<code>) AND the editor's preview,
   so both always look the same.
   · Sections are lettered A, B, C… (empty sections are skipped, so the
     letters never jump). Certificate of Death and Addendum are unlettered.
   · A findings section with no title continues the section before it.
   · Text boxes hold formatted text (bold, italic, underline, lists).
     Older reports with plain text (**bold**, "- " bullets) still work.
   · Photos are numbered Figure 1, 2, 3… and open full size when clicked.
   ══════════════════════════════════════════════════════════════ */
;(function (global) {
  'use strict'

  const DEFAULT_STATEMENT = 'This document certifies that the above-named individual has been examined and determined deceased based on the forensic findings described in this report.'

  function esc (s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#039;')
  }
  function has (v) {
    if (v === null || v === undefined) return false
    const t = String(v).replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim()
    return t !== '' && !/^[-–—_.]+$/.test(t)
  }

  // ── Formatted text ────────────────────────────────────────────
  const ALLOWED = {
    p: 'p', div: 'p', h1: 'p', h2: 'p', h3: 'p', h4: 'p', h5: 'p', h6: 'p',
    br: 'br', strong: 'strong', b: 'strong', em: 'em', i: 'em', u: 'u',
    ul: 'ul', ol: 'ol', li: 'li',
  }
  /** Keep only safe formatting (same rules as the server: api/_lib/safe-html.js) */
  function cleanHtml (input) {
    let s = String(input == null ? '' : input).replace(/\u0000/g, '')
    s = s.replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<(script|style|head|title|xml|template|iframe|object|embed|svg|math|noscript|select|textarea)\b[\s\S]*?<\/\1\s*>/gi, '')
    const parts = s.split(/(<\/?[a-zA-Z][^>]*>)/)
    const out = [], stack = []
    function closeTo (tag) {
      const idx = stack.lastIndexOf(tag)
      if (idx < 0) return
      while (stack.length > idx) out.push('</' + stack.pop() + '>')
    }
    parts.forEach(function (part) {
      if (!part) return
      if (part[0] === '<' && /^<\/?[a-zA-Z]/.test(part)) {
        const m = /^<(\/)?([a-zA-Z][a-zA-Z0-9]*)/.exec(part)
        const tag = m && ALLOWED[m[2].toLowerCase()]
        if (!tag) return
        if (tag === 'br') { out.push('<br>'); return }
        if (m[1]) { closeTo(tag); return }
        if (tag === 'p' && stack.indexOf('p') >= 0) closeTo('p')
        if (tag === 'li' && stack[stack.length - 1] === 'li') closeTo('li')
        out.push('<' + tag + '>'); stack.push(tag)
      } else {
        out.push(part.replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'))
      }
    })
    while (stack.length) out.push('</' + stack.pop() + '>')
    return out.join('')
      .replace(/<(strong|em|u)><\/\1>/g, '')
      .replace(/(<p>(\s|&nbsp;|<br>)*<\/p>\s*)+$/g, '')
      .replace(/^(\s*<p>(\s|&nbsp;|<br>)*<\/p>)+/g, '')
      .trim()
  }
  function isRich (v) { return /<\/?(p|br|strong|em|u|ul|ol|li|b|i|div)\b/i.test(String(v || '')) }

  /** Old plain text: **bold** inside a line */
  function inline (t) {
    return esc(t).replace(/\*\*([^*\n][^*]*?)\*\*/g, '<strong>$1</strong>')
  }
  /** Old plain text → formatted text (paragraphs, "- " bullets, **bold**) */
  function plainToHtml (text) {
    if (!has(text)) return ''
    return String(text).split(/\n{2,}/).map(function (b) {
      let html = '', list = [], para = []
      function flushList () { if (list.length) { html += '<ul>' + list.join('') + '</ul>'; list = [] } }
      function flushPara () { if (para.length) { html += '<p>' + para.join('<br>') + '</p>'; para = [] } }
      b.split('\n').forEach(function (l) {
        if (/^\s*[-*•]\s+/.test(l)) { flushPara(); list.push('<li>' + inline(l.replace(/^\s*[-*•]\s+/, '')) + '</li>') }
        else { flushList(); if (l.trim()) para.push(inline(l)) }
      })
      flushPara(); flushList()
      return html
    }).join('')
  }
  /** Any text box value → safe formatted HTML */
  function html (v) {
    if (!has(v)) return ''
    return isRich(v) ? cleanHtml(v) : plainToHtml(v)
  }
  /** Same, without the outer paragraph when it is just one (for list items) */
  function htmlInline (v) {
    const h = html(v)
    const m = /^<p>([\s\S]*)<\/p>$/.exec(h)
    return m && m[1].indexOf('<p>') < 0 ? m[1] : h
  }

  function longDate (iso) {
    if (!has(iso)) return ''
    const d = new Date(String(iso).slice(0, 10) + 'T12:00:00')
    if (isNaN(d)) return esc(iso)
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
  }
  function shortDate (iso) {
    if (!has(iso)) return ''
    const d = new Date(String(iso).slice(0, 10) + 'T12:00:00')
    if (isNaN(d)) return esc(iso)
    const p = function (n) { return String(n).padStart(2, '0') }
    return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear()
  }
  function ageAt (dob, at) {
    if (!has(dob) || !has(at)) return ''
    const a = new Date(dob + 'T12:00:00'), b = new Date(String(at).slice(0, 10) + 'T12:00:00')
    if (isNaN(a) || isNaN(b) || b < a) return ''
    let y = b.getFullYear() - a.getFullYear()
    if (b.getMonth() < a.getMonth() || (b.getMonth() === a.getMonth() && b.getDate() < a.getDate())) y--
    return y >= 0 && y < 150 ? String(y) : ''
  }
  function safeUrl (u) { return /^https?:\/\/[^\s"'<>\\]+$/i.test(String(u || '')) ? String(u) : '' }

  /** A, B, … Z, AA, AB … */
  function letter (n) {
    let s = ''
    n += 1
    while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26) }
    return s
  }

  function kvRows (pairs) {
    const rows = pairs.filter(function (p) { return has(p[1]) })
    if (!rows.length) return ''
    return '<table class="ad-kv"><tbody>' + rows.map(function (p) {
      return '<tr><th>' + esc(p[0]) + '</th><td>' + (p[2] || inline(p[1])) + '</td></tr>'
    }).join('') + '</tbody></table>'
  }

  /**
   * data = { file_number, content, linked_case_number, linked_case_title, linked_victim, updated_at }
   * opts = { logo: '/images/sahd-logo.png', draft: true|false }
   */
  function render (data, opts) {
    opts = opts || {}
    const c = data.content || {}
    const p = c.patient || {}
    const d = c.detail || {}
    const cert = c.certificate || {}
    const logo = opts.logo || '/images/sahd-logo.png'
    const fileNo = has(data.file_number) ? data.file_number : 'No./—.SAHD/—'
    let secNo = 0
    let figNo = 0

    function section (title, body, cls) {
      if (!body) return ''
      const L = letter(secNo++)
      return '<section class="ad-sec' + (cls ? ' ' + cls : '') + '"><h2 class="ad-h"><span class="ad-l">' + L + '.</span> ' + esc(title) + '</h2>' + body + '</section>'
    }
    function plainSection (title, body, cls) {
      if (!body) return ''
      return '<section class="ad-sec' + (cls ? ' ' + cls : '') + '"><h2 class="ad-h">' + esc(title) + '</h2>' + body + '</section>'
    }
    function continued (body) { return body ? '<div class="ad-sec ad-cont">' + body + '</div>' : '' }

    function figure (url, caption) {
      const u = safeUrl(url)
      if (!u) return ''
      figNo++
      return '<figure class="ad-fig">' +
        '<a class="ad-fig-img" href="' + esc(u) + '" target="_blank" rel="noopener noreferrer" data-ad-photo>' +
          '<img src="' + esc(u) + '" alt="' + esc(caption || ('Figure ' + figNo)) + '" loading="lazy" referrerpolicy="no-referrer" onerror="this.closest(\'figure\').classList.add(\'ad-broken\')"/>' +
          '<span class="ad-fig-broken">Picture could not be loaded</span>' +
        '</a>' +
        '<figcaption><b>Figure ' + figNo + '</b>' + (has(caption) ? ' — ' + esc(caption) : '') + '</figcaption></figure>'
    }
    function gallery (figs) { return figs ? '<div class="ad-gallery">' + figs + '</div>' : '' }

    function block (b) {
      const intro = html(b.intro)
      let body = ''
      if (b.kind === 'wounds') {
        const rows = (b.rows || []).filter(function (r) { return has(r.code) || has(r.location) || has(r.size) || has(r.notes) || safeUrl(r.photo) })
        if (rows.length) {
          const exit = b.variant === 'exit'
          const showLoc = !exit || rows.some(function (r) { return has(r.location) })
          const showNotes = rows.some(function (r) { return has(r.notes) })
          const head = '<tr><th>Wound</th>' + (showLoc ? '<th>Location</th>' : '') + '<th>Size</th>' + (showNotes ? '<th>Notes</th>' : '') + '</tr>'
          const tb = rows.map(function (r) {
            return '<tr><td class="ad-code">' + esc(r.code) + (safeUrl(r.photo) ? ' <span class="ad-cam" title="Photo below">&#9635;</span>' : '') + '</td>' +
              (showLoc ? '<td>' + inline(r.location) + '</td>' : '') +
              '<td class="ad-nowrap">' + esc(r.size) + '</td>' + (showNotes ? '<td>' + inline(r.notes) + '</td>' : '') + '</tr>'
          }).join('')
          body += '<table class="ad-table"><thead>' + head + '</thead><tbody>' + tb + '</tbody></table>'
          body += gallery(rows.map(function (r) {
            return figure(r.photo, [r.code, r.location].filter(has).join(' · ') + (has(r.notes) ? ' — ' + r.notes : ''))
          }).join(''))
        }
        if (intro) body += '<div class="ad-text ad-after">' + intro + '</div>'
      } else if (b.kind === 'items') {
        const items = (b.items || []).filter(function (i) { return has(i.label) || has(i.text) })
        const tag = b.numbered ? 'ol' : 'ul'
        if (intro) body += '<div class="ad-text">' + intro + '</div>'
        if (items.length) {
          body += '<' + tag + ' class="ad-items">' + items.map(function (i) {
            const label = has(i.label) ? '<strong>' + inline(i.label) + (has(i.text) ? ':' : '') + '</strong> ' : ''
            return '<li>' + label + (has(i.text) ? htmlInline(i.text) : '') + '</li>'
          }).join('') + '</' + tag + '>'
        }
      } else if (b.kind === 'photos') {
        if (intro) body += '<div class="ad-text">' + intro + '</div>'
        body += gallery((b.photos || []).map(function (ph) { return figure(ph.url, ph.caption) }).join(''))
      } else {
        const t = html(b.text)
        if (t) body = '<div class="ad-text">' + t + '</div>'
      }
      if (!body) return ''
      return has(b.title) ? section(b.title, body) : continued(body)
    }

    function signer (s, fallbackTitle) {
      s = s || {}
      const img = has(s.signature) && /^data:image\/(png|jpeg|webp);base64,/.test(s.signature)
        ? '<img class="ad-sig-img" src="' + esc(s.signature) + '" alt="Signature of ' + esc(s.name || '') + '"/>'
        : '<div class="ad-sig-blank"></div>'
      return '<div class="ad-signer">' + img + '<div class="ad-sig-line"></div>' +
        '<div class="ad-sig-name">' + (has(s.name) ? esc(s.name) : '&nbsp;') + '</div>' +
        '<div class="ad-sig-title">' + esc(has(s.title) ? s.title : fallbackTitle) + '</div></div>'
    }

    let out = ''
    out += '<header class="ad-head">' +
      '<img class="ad-logo" src="' + esc(logo) + '" alt="San Andreas Health Department"/>' +
      '<div class="ad-org">HEALTH DEPARTMENT</div>' +
      '<div class="ad-state">STATE OF SAN ANDREAS</div>' +
      '<div class="ad-rule"></div>' +
      '<h1 class="ad-title">AUTOPSY REPORT</h1>' +
      '<div class="ad-file">[Local file ' + esc(fileNo) + ']</div>' +
      ((has(c.exam_date) || has(c.report_date))
        ? '<div class="ad-dates">' +
          (has(c.exam_date) ? '<span><b>Date of Examination:</b> ' + longDate(c.exam_date) + '</span>' : '') +
          (has(c.report_date) ? '<span><b>Date of Report:</b> ' + longDate(c.report_date) + '</span>' : '') +
          '</div>'
        : '') +
      (opts.draft ? '<div class="ad-draft">PREVIEW — NOT YET SAVED</div>' : '') +
      '</header>'

    const docs = (c.doctors || []).filter(function (x) { return has(x.name) })
    out += section('Doctors Involved', docs.length ? '<ul class="ad-people">' + docs.map(function (x) {
      return '<li><strong>' + esc(x.name) + '</strong>' + (has(x.role) ? ' <span>(' + esc(x.role) + ')</span>' : '') + '</li>'
    }).join('') + '</ul>' : '')
    const offs = (c.officers || []).filter(function (x) { return has(x.name) })
    out += section('Officers Involved', offs.length ? '<ul class="ad-people">' + offs.map(function (x) {
      return '<li>' + (has(x.role) ? '<span class="ad-role">' + esc(x.role) + ':</span> ' : '') + '<strong>' + esc(x.name) + '</strong></li>'
    }).join('') + '</ul>' : '')

    const age = has(p.age) ? p.age : ageAt(p.dob, c.exam_date || d.death_date)
    const caseLine = has(data.linked_case_number)
      ? 'CIB Case ' + esc(data.linked_case_number) + (has(data.linked_case_title) ? ' — ' + esc(data.linked_case_title) : '') +
        (has(data.linked_victim) ? ' <span class="ad-muted">(victim: ' + esc(data.linked_victim) + ')</span>' : '')
      : ''
    out += section('Patient Information', kvRows([
      ['Patient Name', p.name, has(p.name) ? '<strong>' + esc(p.name) + '</strong>' : ''],
      ['Date of Birth', p.dob, shortDate(p.dob)],
      ['Sex', p.sex],
      ['Age', age, age ? esc(age) + ' years' : ''],
      ['Related Case', caseLine ? 'x' : '', caseLine],
    ]) + (has(p.identity_note) ? '<div class="ad-text ad-after">' + html(p.identity_note) + '</div>' : ''))

    out += section('Cause of Death', has(c.cause_of_death) ? '<div class="ad-text ad-cod">' + html(c.cause_of_death) + '</div>' : '')

    ;(c.blocks || []).forEach(function (b) { out += block(b) })

    let tod = ''
    if (has(d.death_date) || has(d.death_time)) {
      tod = [longDate(d.death_date), esc(d.death_time || '')].filter(Boolean).join(' – ') + (has(d.death_zone) ? ' ' + esc(d.death_zone) : '')
    }
    out += section('Detail Description', kvRows([
      ['Manner of Death', d.manner, has(d.manner) ? '<strong>' + esc(d.manner) + '</strong>' : ''],
      ['Time of Death', tod ? 'x' : '', tod],
      ['Blood Type', d.blood_type],
      ['Organ Donor', d.organ_donor],
    ]))

    out += section('Emergency Contacts', has(c.emergency_contact) ? '<div class="ad-text">' + html(c.emergency_contact) + '</div>' : '')

    // Lab Analysis Reports (Register 02) linked to this autopsy
    const labs = (data.lab_links || []).filter((l) => /^\/lab\?k=[a-f0-9]{32,96}$/i.test(l.link || ''))
    out += section('Related Laboratory Analyses', labs.length ? '<ul class="ad-links">' + labs.map(function (l) {
      return '<li><a class="ad-link" href="' + esc(l.link) + '" target="_blank" rel="noopener noreferrer">' + esc(l.title || 'Lab Analysis Report') + ' — ' + esc(l.file_number || '') + '</a>' +
        (has(l.evidence) ? '<div class="ad-muted">Evidence: ' + esc(l.evidence) + '</div>' : '') +
        (has(l.subjects) ? '<div class="ad-muted">Result: ' + esc(l.subjects) + '</div>' : '') + '</li>'
    }).join('') + '</ul>' : '')

    const f = cert.forensic || {}, dir = cert.director || {}
    const anySigner = has(f.name) || has(dir.name) || has(f.signature) || has(dir.signature)
    out += '<section class="ad-sec ad-cert"><h2 class="ad-h">Certificate of Death</h2>' +
      '<div class="ad-text ad-cert-text">' + (html(cert.statement) || '<p>' + esc(DEFAULT_STATEMENT) + '</p>') + '</div>' +
      (anySigner
        ? '<div class="ad-signed">Signed,</div><div class="ad-signers">' +
          signer(f, 'Lab and Forensic') + signer(dir, 'Director of San Andreas Health Department') + '</div>'
        : '<p class="ad-muted">Not yet signed.</p>') +
      '</section>'

    out += '<div class="ad-file ad-file-end">[Local file ' + esc(fileNo) + ']</div>'
    out += plainSection('Addendum', has(c.addendum) ? '<div class="ad-text">' + html(c.addendum) + '</div>' : '', 'ad-addendum')
    if (has(data.updated_at) && !opts.draft) {
      out += '<div class="ad-stamp">Document last updated ' + esc(new Date(data.updated_at).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })) + '</div>'
    }
    return '<article class="ad-doc">' + out + '</article>'
  }

  // ── Full-size picture viewer ──────────────────────────────────
  function lightbox (root) {
    if (!root || root.__adLightbox) return
    root.__adLightbox = true
    root.addEventListener('click', function (e) {
      const a = e.target.closest('[data-ad-photo]')
      if (!a || !root.contains(a)) return
      if (a.closest('figure').classList.contains('ad-broken')) return
      e.preventDefault()
      const figs = Array.prototype.slice.call(root.querySelectorAll('figure.ad-fig:not(.ad-broken)'))
      let i = figs.indexOf(a.closest('figure'))
      const box = document.createElement('div')
      box.className = 'ad-lb'
      box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Photo')
      box.innerHTML = '<button type="button" class="ad-lb-x" aria-label="Close">&times;</button>' +
        '<button type="button" class="ad-lb-nav prev" aria-label="Previous photo">&#8249;</button>' +
        '<figure><img alt=""/><figcaption></figcaption></figure>' +
        '<button type="button" class="ad-lb-nav next" aria-label="Next photo">&#8250;</button>'
      function show () {
        const f = figs[i]
        box.querySelector('img').src = f.querySelector('img').src
        box.querySelector('img').alt = f.querySelector('img').alt
        box.querySelector('figcaption').innerHTML = f.querySelector('figcaption').innerHTML +
          ' <a href="' + esc(f.querySelector('img').src) + '" target="_blank" rel="noopener noreferrer">Open original &#8599;</a>'
        box.querySelector('.prev').hidden = figs.length < 2
        box.querySelector('.next').hidden = figs.length < 2
      }
      function close () { box.remove(); document.removeEventListener('keydown', onKey); a.focus() }
      function move (d) { i = (i + d + figs.length) % figs.length; show() }
      function onKey (ev) { if (ev.key === 'Escape') close(); if (ev.key === 'ArrowLeft') move(-1); if (ev.key === 'ArrowRight') move(1) }
      box.addEventListener('click', function (ev) {
        if (ev.target.closest('.ad-lb-x') || ev.target === box) return close()
        if (ev.target.closest('.prev')) return move(-1)
        if (ev.target.closest('.next')) return move(1)
      })
      document.addEventListener('keydown', onKey)
      document.body.appendChild(box)
      show()
      box.querySelector('.ad-lb-x').focus()
    })
  }

  global.AutopsyDoc = {
    render: render, html: html, plainToHtml: plainToHtml, cleanHtml: cleanHtml, isRich: isRich,
    lightbox: lightbox, DEFAULT_STATEMENT: DEFAULT_STATEMENT, ageAt: ageAt, letter: letter,
  }
})(window)
