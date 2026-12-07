/* ══════════════════════════════════════════════════════════════
   LAB ANALYSIS REPORT — document layout (Register 02)
   Used by the share link (/lab?k=<code>) and the editor's preview.
   Same look as the autopsy report: Health Department header,
   sections lettered A, B, C…, photos open full size.
   Needs autopsy-render.js (AutopsyDoc) loaded first.
   ══════════════════════════════════════════════════════════════ */
;(function (global) {
  'use strict'

  const TYPES = { dna: 'DNA', fingerprint: 'Fingerprint', blood: 'Blood', hair: 'Hair & Fibre', saliva: 'Saliva', weapon: 'Weapon & Ballistics', toxicology: 'Toxicology', other: 'Other' }
  const RESULTS = { match: 'Match', no_match: 'No match', inconclusive: 'Inconclusive', excluded: 'Excluded', insufficient: 'Insufficient sample' }

  function esc (s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;')
  }
  function has (v) {
    if (v === null || v === undefined) return false
    const t = String(v).replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim()
    return t !== '' && !/^[-–—_.]+$/.test(t)
  }
  const html = (v) => AutopsyDoc.html(v)
  function safeUrl (u) { return /^https?:\/\/[^\s"'<>\\]+$/i.test(String(u || '')) ? String(u) : '' }
  function longDate (iso) {
    if (!has(iso)) return ''
    const d = new Date(String(iso).slice(0, 10) + 'T12:00:00')
    return isNaN(d) ? esc(iso) : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
  }
  function kvRows (pairs) {
    const rows = pairs.filter((p) => has(p[1]))
    if (!rows.length) return ''
    return '<table class="ad-kv"><tbody>' + rows.map((p) => '<tr><th>' + esc(p[0]) + '</th><td>' + (p[2] || esc(p[1])) + '</td></tr>').join('') + '</tbody></table>'
  }

  /** Title: the typed one, or made from the analysis types */
  function titleOf (c) {
    if (has(c.title)) return c.title
    const names = (c.types || []).filter((t) => t !== 'other' && TYPES[t]).map((t) => TYPES[t].toUpperCase())
    return names.length ? names.join(' & ') + ' ANALYSIS REPORT' : 'LABORATORY ANALYSIS REPORT'
  }

  /**
   * data = { file_number, content, linked_case_number, linked_case_title,
   *          linked_autopsy_file, linked_autopsy_patient, autopsy_link, updated_at }
   */
  function render (data, opts) {
    opts = opts || {}
    const c = data.content || {}
    const lab = c.lab || {}
    const fileNo = has(data.file_number) ? data.file_number : 'No./—.SAHD-LAB/—'
    let secNo = 0, figNo = 0
    const letter = AutopsyDoc.letter

    function section (title, body, cls) {
      if (!body) return ''
      const L = letter(secNo++)
      return '<section class="ad-sec' + (cls ? ' ' + cls : '') + '"><h2 class="ad-h"><span class="ad-l">' + L + '.</span> ' + esc(title) + '</h2>' + body + '</section>'
    }
    function plain (title, body, cls) {
      return body ? '<section class="ad-sec' + (cls ? ' ' + cls : '') + '"><h2 class="ad-h">' + esc(title) + '</h2>' + body + '</section>' : ''
    }
    function figure (url, caption, small) {
      const u = safeUrl(url)
      if (!u) return small ? '<span class="ad-muted">—</span>' : ''
      figNo++
      return '<figure class="ad-fig' + (small ? ' ad-fig-cell' : '') + '">' +
        '<a class="ad-fig-img" href="' + esc(u) + '" target="_blank" rel="noopener noreferrer" data-ad-photo>' +
          '<img src="' + esc(u) + '" alt="' + esc(caption || ('Figure ' + figNo)) + '" loading="lazy" referrerpolicy="no-referrer" onerror="this.closest(\'figure\').classList.add(\'ad-broken\')"/>' +
          '<span class="ad-fig-broken">Picture could not be loaded</span></a>' +
        '<figcaption><b>Figure ' + figNo + '</b>' + (has(caption) ? ' — ' + esc(caption) : '') + '</figcaption></figure>'
    }
    const gallery = (f) => f ? '<div class="ad-gallery">' + f + '</div>' : ''

    let out = '<header class="ad-head">' +
      '<img class="ad-logo" src="/images/sahd-logo.png" alt="San Andreas Health Department"/>' +
      '<div class="ad-org">HEALTH DEPARTMENT</div><div class="ad-state">STATE OF SAN ANDREAS</div>' +
      '<div class="ad-rule"></div>' +
      '<h1 class="ad-title">' + esc(titleOf(c)) + '</h1>' +
      '<div class="ad-file">[Local file ' + esc(fileNo) + ']</div>' +
      ((has(c.place) || has(c.report_date)) ? '<div class="ad-dates"><span>' + esc([c.place, longDate(c.report_date)].filter(has).join(', ')) + '</span></div>' : '') +
      (opts.draft ? '<div class="ad-draft">PREVIEW — NOT YET SAVED</div>' : '') +
      '</header>'

    // A. Examination details
    const exams = (lab.examiners || []).filter((e) => has(e.name))
    const caseLine = has(data.linked_case_number) ? 'CIB Case ' + esc(data.linked_case_number) + (has(data.linked_case_title) ? ' — ' + esc(data.linked_case_title) : '') : ''
    const auLine = has(data.linked_autopsy_file)
      ? (/^\/autopsy\?k=[a-f0-9]{32,96}$/i.test(data.autopsy_link || '')
        ? '<a class="ad-link" href="' + esc(data.autopsy_link) + '" target="_blank" rel="noopener noreferrer">Autopsy Report ' + esc(data.linked_autopsy_file) + '</a>'
        : 'Autopsy Report ' + esc(data.linked_autopsy_file)) + (has(data.linked_autopsy_patient) ? ' <span class="ad-muted">(' + esc(data.linked_autopsy_patient) + ')</span>' : '')
      : ''
    const types = (c.types || []).filter((t) => TYPES[t]).map((t) => TYPES[t]).join(', ')
    out += section('Examination Details', kvRows([
      ['Laboratory Date', lab.date, longDate(lab.date)],
      ['Time of Testing', lab.time],
      ['Laboratory Location', lab.location],
      ['Examiner' + (exams.length > 1 ? 's' : ''), exams.length ? 'x' : '', exams.map((e) => '<strong>' + esc(e.name) + '</strong>' + (has(e.role) ? ' <span class="ad-muted">(' + esc(e.role) + ')</span>' : '')).join('<br>')],
      ['Analysis Type', types],
      ['Related Case', caseLine ? 'x' : '', caseLine],
      ['Related Autopsy', auLine ? 'x' : '', auLine],
    ]))

    // B. Evidence identified
    const ev = (c.evidence || []).filter((e) => has(e.name) || has(e.code) || has(e.description))
    const evById = {}
    ev.forEach((e) => { evById[e.id] = e })
    if (ev.length) {
      const showCode = ev.some((e) => has(e.code)), showDesc = ev.some((e) => has(e.description))
      out += section('Evidence Identified',
        '<table class="ad-table"><thead><tr><th>No</th>' + (showCode ? '<th>Code</th>' : '') + '<th>Evidence</th>' + (showDesc ? '<th>Description</th>' : '') + '</tr></thead><tbody>' +
        ev.map((e, i) => '<tr><td class="ad-code">' + (i + 1) + '</td>' + (showCode ? '<td class="ad-code">' + esc(e.code) + '</td>' : '') +
          '<td><strong>' + esc(e.name) + '</strong></td>' + (showDesc ? '<td>' + esc(e.description) + '</td>' : '') + '</tr>').join('') +
        '</tbody></table>' +
        gallery(ev.map((e) => figure(e.photo, [e.code, e.name].filter(has).join(' · '))).join('')))
    }

    // C… one section per examination
    ;(c.exams || []).forEach(function (x) {
      const L = letter(secNo)
      let sub = 0
      const part = (t, body) => body ? '<div class="ad-part"><h3 class="ad-sub-h"><span class="ad-l">' + L + '.' + (++sub) + '</span> ' + esc(t) + '</h3>' + body + '</div>' : ''
      const info = x.info || {}
      const examined = (x.evidence_ids || []).map((id) => evById[id]).filter(Boolean).map((e) => esc(e.name || e.code)).join(', ')
      let body = ''
      body += part('Evidence Information', kvRows([
        ['Evidence Examined', examined ? 'x' : '', examined],
        ['Type', info.type], ['Condition', info.condition], ['Purpose of Examination', info.purpose],
      ]))
      const methods = (x.methods || []).filter((m) => has(m.title) || has(m.text))
      body += part('Examination Method', methods.map((m) => '<div class="ad-method">' + (has(m.title) ? '<div class="ad-method-t">' + esc(m.title) + '</div>' : '') + (has(m.text) ? '<div class="ad-text">' + html(m.text) + '</div>' : '') + '</div>').join(''))
      body += part('Findings', has(x.findings) ? '<div class="ad-text">' + html(x.findings) + '</div>' : '')
      body += part('Forensic Conclusion', has(x.conclusion) ? '<div class="ad-text ad-cod">' + html(x.conclusion) + '</div>' : '')
      body += part('Remarks', has(x.remarks) ? '<div class="ad-text">' + html(x.remarks) + '</div>' : '')
      const comp = x.comparison || {}
      const rows = (comp.rows || []).filter((r) => has(r.label) || safeUrl(r.evidence_photo) || safeUrl(r.reference_photo))
      if (rows.length) {
        body += part('Sample Comparison',
          '<table class="ad-table ad-compare"><thead><tr><th>No</th><th>Sample</th><th>Evidence Sample</th><th>Reference Sample' + (has(comp.person) ? ' (' + esc(comp.person) + ')' : '') + '</th></tr></thead><tbody>' +
          rows.map((r, i) => '<tr><td class="ad-code">' + (i + 1) + '</td><td>' + esc(r.label) + '</td>' +
            '<td>' + figure(r.evidence_photo, 'Evidence — ' + (r.label || 'sample ' + (i + 1)), true) + '</td>' +
            '<td>' + figure(r.reference_photo, 'Reference' + (has(comp.person) ? ' (' + comp.person + ')' : '') + ' — ' + (r.label || 'sample ' + (i + 1)), true) + '</td></tr>').join('') +
          '</tbody></table>')
      }
      if (!body) return
      out += section('Examination' + (has(x.title) ? ' — ' + x.title : ''), body, 'ad-exam')
    })

    // Results summary
    const res = (c.results || []).filter((r) => has(r.person) || has(r.result))
    if (res.length) {
      out += section('Results Summary',
        '<table class="ad-table"><thead><tr><th>Person / Reference</th><th>Result</th><th>Certainty</th>' + (res.some((r) => has(r.note)) ? '<th>Note</th>' : '') + '</tr></thead><tbody>' +
        res.map((r) => '<tr><td><strong>' + esc(r.person) + '</strong></td><td><span class="ad-res r-' + esc(r.result || 'none') + '">' + esc(RESULTS[r.result] || '—') + '</span></td>' +
          '<td class="ad-nowrap">' + esc(r.certainty || '—') + '</td>' + (res.some((x) => has(x.note)) ? '<td>' + esc(r.note) + '</td>' : '') + '</tr>').join('') +
        '</tbody></table>')
    }

    // Overall conclusion
    const cc = c.conclusion || {}
    const when = [longDate(cc.date), esc(cc.time || '')].filter(Boolean).join(' – ')
    out += section('Conclusion', (has(cc.examiner) || when ? kvRows([['Examiner', cc.examiner], ['Date & Time', when ? 'x' : '', when]]) : '') +
      (has(cc.text) ? '<div class="ad-text ad-cod ad-after">' + html(cc.text) + '</div>' : '') || '')

    // Attachments (Lampiran)
    const att = c.attachments || {}
    const figs = (att.photos || []).map((p) => figure(p.url, p.caption)).join('')
    out += section('Attachments', (has(att.intro) ? '<div class="ad-text">' + html(att.intro) + '</div>' : '') + gallery(figs))

    // Signatures
    const cert = c.certificate || {}
    const f = cert.forensic || {}, d = cert.director || {}
    function signer (s, fallback) {
      const img = has(s.signature) && /^data:image\/(png|jpeg|webp);base64,/.test(s.signature) ? '<img class="ad-sig-img" src="' + esc(s.signature) + '" alt="Signature of ' + esc(s.name || '') + '"/>' : '<div class="ad-sig-blank"></div>'
      return '<div class="ad-signer">' + img + '<div class="ad-sig-line"></div><div class="ad-sig-name">' + (has(s.name) ? esc(s.name) : '&nbsp;') + '</div><div class="ad-sig-title">' + esc(has(s.title) ? s.title : fallback) + '</div></div>'
    }
    if (has(f.name) || has(d.name) || has(f.signature) || has(d.signature)) {
      out += '<section class="ad-sec ad-cert"><div class="ad-signed">The undersigned,</div><div class="ad-signers">' +
        signer(f, 'Lab and Forensic') + signer(d, 'Director of San Andreas Health Department') + '</div></section>'
    }
    out += '<div class="ad-file ad-file-end">[Local file ' + esc(fileNo) + ']</div>'
    out += plain('Addendum', has(c.addendum) ? '<div class="ad-text">' + html(c.addendum) + '</div>' : '', 'ad-addendum')
    if (has(data.updated_at) && !opts.draft) {
      out += '<div class="ad-stamp">Document last updated ' + esc(new Date(data.updated_at).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })) + '</div>'
    }
    return '<article class="ad-doc ad-lab">' + out + '</article>'
  }

  global.LabDoc = { render: render, titleOf: titleOf, TYPES: TYPES, RESULTS: RESULTS }
})(window)
