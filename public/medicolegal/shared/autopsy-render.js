/* ══════════════════════════════════════════════════════════════
   AUTOPSY REPORT — document layout
   Turns a saved report into the formal Health Department document.
   Used by the share link (/autopsy/<code>) AND the editor's preview,
   so both always look the same.
   Text fields support **bold** and lines starting with "- " (bullets).
   Empty parts are left out.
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
    const t = String(v).trim()
    return t !== '' && !/^[-–—_.]+$/.test(t)
  }
  /** **bold** inside already-escaped text */
  function inline (t) {
    return esc(t).replace(/\*\*([^*\n][^*]*?)\*\*/g, '<strong>$1</strong>')
  }
  /** Paragraphs + "- " bullet lines */
  function rich (text) {
    if (!has(text)) return ''
    const blocks = String(text).split(/\n{2,}/)
    return blocks.map(function (b) {
      const lines = b.split('\n')
      if (lines.every(function (l) { return /^\s*[-*•]\s+/.test(l) || !l.trim() })) {
        return '<ul>' + lines.filter(function (l) { return l.trim() })
          .map(function (l) { return '<li>' + inline(l.replace(/^\s*[-*•]\s+/, '')) + '</li>' }).join('') + '</ul>'
      }
      let html = '', list = []
      function flush () { if (list.length) { html += '<ul>' + list.join('') + '</ul>'; list = [] } }
      let para = []
      function flushPara () { if (para.length) { html += '<p>' + para.join('<br/>') + '</p>'; para = [] } }
      lines.forEach(function (l) {
        if (/^\s*[-*•]\s+/.test(l)) { flushPara(); list.push('<li>' + inline(l.replace(/^\s*[-*•]\s+/, '')) + '</li>') }
        else { flush(); if (l.trim()) para.push(inline(l)) }
      })
      flushPara(); flush()
      return html
    }).join('')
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

  function section (title, body, cls) {
    if (!body) return ''
    return '<section class="ad-sec' + (cls ? ' ' + cls : '') + '"><h2 class="ad-h">' + esc(title) + '</h2>' + body + '</section>'
  }
  function kvRows (pairs) {
    const rows = pairs.filter(function (p) { return has(p[1]) })
    if (!rows.length) return ''
    return '<table class="ad-kv"><tbody>' + rows.map(function (p) {
      return '<tr><th>' + esc(p[0]) + '</th><td>' + (p[2] || inline(p[1])) + '</td></tr>'
    }).join('') + '</tbody></table>'
  }

  function block (b) {
    const title = has(b.title) ? b.title : (b.kind === 'wounds' ? (b.variant === 'exit' ? 'Exit Wounds' : 'Entry Wounds') : 'Findings')
    const intro = rich(b.intro)
    if (b.kind === 'wounds') {
      const rows = (b.rows || []).filter(function (r) { return has(r.code) || has(r.location) || has(r.size) || has(r.notes) })
      if (!rows.length && !intro) return ''
      const exit = b.variant === 'exit'
      const showLoc = !exit || rows.some(function (r) { return has(r.location) })
      const showNotes = rows.some(function (r) { return has(r.notes) })
      const head = '<tr><th>Wound</th>' + (showLoc ? '<th>Location</th>' : '') + '<th>Size</th>' + (showNotes ? '<th>Notes</th>' : '') + '</tr>'
      const body = rows.map(function (r) {
        return '<tr><td class="ad-code">' + esc(r.code) + '</td>' + (showLoc ? '<td>' + inline(r.location) + '</td>' : '') +
          '<td class="ad-nowrap">' + esc(r.size) + '</td>' + (showNotes ? '<td>' + inline(r.notes) + '</td>' : '') + '</tr>'
      }).join('')
      return section(title, (rows.length ? '<table class="ad-table"><thead>' + head + '</thead><tbody>' + body + '</tbody></table>' : '') + (intro ? '<div class="ad-text ad-after">' + intro + '</div>' : ''))
    }
    if (b.kind === 'items') {
      const items = (b.items || []).filter(function (i) { return has(i.label) || has(i.text) })
      if (!items.length && !intro) return ''
      const tag = b.numbered ? 'ol' : 'ul'
      const list = items.length ? '<' + tag + ' class="ad-items">' + items.map(function (i) {
        const label = has(i.label) ? '<strong>' + inline(i.label) + (has(i.text) ? ':' : '') + '</strong> ' : ''
        const text = has(i.text) ? rich(i.text).replace(/^<p>/, '').replace(/<\/p>$/, '') : ''
        return '<li>' + label + text + '</li>'
      }).join('') + '</' + tag + '>' : ''
      return section(title, (intro ? '<div class="ad-text">' + intro + '</div>' : '') + list)
    }
    const txt = rich(b.text)
    return section(title, txt ? '<div class="ad-text">' + txt + '</div>' : '')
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
    let html = ''

    // Header
    html += '<header class="ad-head">' +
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

    // Doctors / officers
    const docs = (c.doctors || []).filter(function (x) { return has(x.name) })
    html += section('Doctors Involved', docs.length ? '<ul class="ad-people">' + docs.map(function (x) {
      return '<li><strong>' + esc(x.name) + '</strong>' + (has(x.role) ? ' <span>(' + esc(x.role) + ')</span>' : '') + '</li>'
    }).join('') + '</ul>' : '')
    const offs = (c.officers || []).filter(function (x) { return has(x.name) })
    html += section('Officers Involved', offs.length ? '<ul class="ad-people">' + offs.map(function (x) {
      return '<li>' + (has(x.role) ? '<span class="ad-role">' + esc(x.role) + ':</span> ' : '') + '<strong>' + esc(x.name) + '</strong></li>'
    }).join('') + '</ul>' : '')

    // Patient
    const age = has(p.age) ? p.age : ageAt(p.dob, c.exam_date || d.death_date)
    const caseLine = has(data.linked_case_number)
      ? 'CIB Case ' + esc(data.linked_case_number) + (has(data.linked_case_title) ? ' — ' + esc(data.linked_case_title) : '') +
        (has(data.linked_victim) ? ' <span class="ad-muted">(victim: ' + esc(data.linked_victim) + ')</span>' : '')
      : ''
    html += section('Patient Information', kvRows([
      ['Patient Name', p.name, has(p.name) ? '<strong>' + esc(p.name) + '</strong>' : ''],
      ['Date of Birth', p.dob, shortDate(p.dob)],
      ['Sex', p.sex],
      ['Age', age, age ? esc(age) + ' years' : ''],
      ['Related Case', caseLine ? 'x' : '', caseLine],
    ]))

    // Cause of death
    html += section('Cause of Death', has(c.cause_of_death) ? '<div class="ad-text ad-cod">' + rich(c.cause_of_death) + '</div>' : '')

    // Findings (in the order the doctor arranged them)
    ;(c.blocks || []).forEach(function (b) { html += block(b) })

    // Detail description
    let tod = ''
    if (has(d.death_date) || has(d.death_time)) {
      tod = [longDate(d.death_date), esc(d.death_time || '')].filter(Boolean).join(' – ') + (has(d.death_zone) ? ' ' + esc(d.death_zone) : '')
    }
    html += section('Detail Description', kvRows([
      ['Manner of Death', d.manner, has(d.manner) ? '<strong>' + esc(d.manner) + '</strong>' : ''],
      ['Time of Death', tod ? 'x' : '', tod],
      ['Blood Type', d.blood_type],
      ['Organ Donor', d.organ_donor],
    ]))

    html += section('Emergency Contacts', has(c.emergency_contact) ? '<div class="ad-text">' + rich(c.emergency_contact) + '</div>' : '')

    // Certificate
    const f = cert.forensic || {}, dir = cert.director || {}
    const anySigner = has(f.name) || has(dir.name) || has(f.signature) || has(dir.signature)
    html += '<section class="ad-sec ad-cert"><h2 class="ad-h">Certificate of Death</h2>' +
      '<p class="ad-cert-text"><strong>' + inline(has(cert.statement) ? cert.statement : DEFAULT_STATEMENT) + '</strong></p>' +
      (anySigner
        ? '<div class="ad-signed">Signed,</div><div class="ad-signers">' +
          signer(f, 'Lab and Forensic') + signer(dir, 'Director of San Andreas Health Department') + '</div>'
        : '<p class="ad-muted">Not yet signed.</p>') +
      '</section>'

    html += '<div class="ad-file ad-file-end">[Local file ' + esc(fileNo) + ']</div>'
    if (has(c.addendum)) {
      html += '<section class="ad-sec ad-addendum"><h2 class="ad-h">Addendum</h2><div class="ad-text">' + rich(c.addendum) + '</div></section>'
    }
    if (has(data.updated_at) && !opts.draft) {
      html += '<div class="ad-stamp">Document last updated ' + esc(new Date(data.updated_at).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })) + '</div>'
    }
    return '<article class="ad-doc">' + html + '</article>'
  }

  global.AutopsyDoc = { render: render, rich: rich, DEFAULT_STATEMENT: DEFAULT_STATEMENT, ageAt: ageAt }
})(window)
