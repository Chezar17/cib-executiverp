/* ============================================================
   CIB — Court Investigation Report
   Link: /report?k=<code>   (page: public/report.html)
   Reads the report with the code in the link — no login needed —
   and lays it out as a formal document. Read-only.
   ============================================================ */
;(function () {
  'use strict'

  const $ = (id) => document.getElementById(id)
  const paper = $('rvPaper')

  // ── Which report? /report?k=<code>  (the form /report/<code> is also accepted)
  function linkCode() {
    const m = location.pathname.match(/\/report\/([A-Fa-f0-9]{32,96})\/?$/)
    if (m) return m[1]
    const q = new URLSearchParams(location.search).get('k')
    return q && /^[A-Fa-f0-9]{32,96}$/.test(q) ? q : ''
  }

  // ── Helpers ───────────────────────────────────────────────
  function esc(s) {
    if (s === null || s === undefined) return ''
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;')
  }
  /** Filled in? A lone "-" (often typed to mean "nothing") counts as empty. */
  function has(v) {
    if (v === null || v === undefined) return false
    const t = String(v).trim()
    return t !== '' && !/^[-–—_.]+$/.test(t)
  }
  const EMPTY = '<span class="rv-empty">Not yet filled</span>'

  /** Plain text made safe, with web links turned into clickable links */
  function linkify(raw) {
    const s = String(raw)
    const re = /https?:\/\/[^\s<>"']+/g
    let out = ''
    let last = 0
    let m
    while ((m = re.exec(s))) {
      let url = m[0]
      const trail = url.match(/[).,;:!?\]]+$/)        // don't swallow sentence punctuation
      if (trail) url = url.slice(0, -trail[0].length)
      out += esc(s.slice(last, m.index))
      out += `<a class="rv-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(url)}</a>`
      last = m.index + url.length
      re.lastIndex = last
    }
    return out + esc(s.slice(last))
  }
  /** Value (main report fields): shows "Not yet filled" when empty */
  function val(v) { return has(v) ? linkify(v) : EMPTY }
  /** Long text (main report fields): keeps line breaks */
  function text(v) { return has(v) ? `<p class="rv-text">${linkify(v)}</p>` : EMPTY }
  function kv(label, valueHtml, wide) {
    return `<div${wide ? ' class="wide"' : ''}><span class="rv-k">${esc(label)}</span><span class="rv-v">${valueHtml}</span></div>`
  }
  /** Detail grid for profiles: only the filled fields; nothing when all are empty */
  function details(pairs) {
    const cells = pairs.filter(([, v]) => has(v)).map(([k, v, html]) => kv(k, html || linkify(v)))
    return cells.length ? `<div class="rv-kv auto">${cells.join('')}</div>` : ''
  }
  /** Notes for profiles: only the filled ones */
  function notes(pairs) {
    const parts = pairs.filter(([, v]) => has(v))
      .map(([k, v]) => `<div class="rv-note"><span class="rv-k">${esc(k)}</span><p class="rv-text">${linkify(v)}</p></div>`)
    return parts.length ? `<div class="rv-card-notes">${parts.join('')}</div>` : ''
  }
  function dateOnly(s) {
    if (!has(s)) return null
    const d = new Date(String(s).slice(0, 10) + 'T12:00:00')
    return isNaN(d) ? null : d
  }
  function fmtDate(s, withDay) {
    const d = dateOnly(s)
    if (!d) return has(s) ? esc(s) : EMPTY
    const t = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' })
    return esc(withDay ? `${t} (${d.toLocaleDateString('en-GB', { weekday: 'long' })})` : t)
  }
  function fmtDateTime(iso) {
    const d = new Date(iso)
    return isNaN(d) ? '' : d.toLocaleString('en-GB', { day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' })
  }
  function caseNo(r) { return has(r.case_number) ? String(r.case_number) : '—' }
  function safeUrl(u) { return has(u) && /^https?:\/\/[^\s"'<>]+$/i.test(String(u).trim()) ? String(u).trim() : '' }
  function sexLabel(s) { return s === 'M' ? 'Male' : s === 'F' ? 'Female' : s }

  const STATUS = {
    NOT_IDENTIFIED: 'Not identified', GOVT_EMPLOYEE: 'Government employee', NON_GOVT: 'Non government employee',
    GOVT_CONTRACT: 'Government contract', CITATION: 'Citation issued', NA: 'N/A',
  }
  const DISP = { ARRESTED: 'Arrested', NOT_ARRESTED: 'Not arrested', RELEASED: 'Released', NA: 'N/A' }

  // ── Photos (same crop maths as the report form) ───────────
  //  Every photo can be clicked to open the full picture (see Viewer below).
  function photoBox(url, orientation, crop, caption) {
    const u = safeUrl(url)
    if (!u) return ''
    const o = ['landscape', 'square'].includes(orientation) ? orientation : ''
    return `<button type="button" class="rv-photo ${o}" data-src="${esc(u)}" data-crop="${esc(crop ? JSON.stringify(crop) : '')}" data-caption="${esc(caption || '')}" aria-label="Open photo: ${esc(caption || 'photo')}"><span class="rv-zoom-hint" aria-hidden="true">&#128269;</span></button>`
  }
  function applyPhotos() {
    document.querySelectorAll('.rv-photo[data-src]').forEach((el) => {
      el.style.backgroundImage = 'url("' + el.dataset.src.replace(/["\\\n]/g, '') + '")'
      let c = null
      try { c = el.dataset.crop ? JSON.parse(el.dataset.crop) : null } catch (_) {}
      if (c && [c.nx, c.ny, c.nw, c.nh].every(Number.isFinite) && (c.nw < 0.999 || c.nh < 0.999)) {
        const px = c.nw >= 0.999 ? 50 : (c.nx / (1 - c.nw)) * 100
        const py = c.nh >= 0.999 ? 50 : (c.ny / (1 - c.nh)) * 100
        el.style.backgroundSize = (100 / c.nw).toFixed(4) + '% ' + (100 / c.nh).toFixed(4) + '%'
        el.style.backgroundPosition = px.toFixed(3) + '% ' + py.toFixed(3) + '%'
      }
    })
  }

  function section(id, letter, title, body, count) {
    return `<section class="rv-sec" id="sec-${id}">
      <div class="rv-sec-h"><span class="rv-sec-l">${letter}</span><span class="rv-sec-t">${esc(title)}</span>${count != null ? `<span class="rv-sec-n">${count}</span>` : ''}</div>
      <div class="rv-sec-b">${body}</div>
    </section>`
  }
  function none(what) { return `<p class="rv-none">No ${esc(what)} recorded.</p>` }

  /** One profile box: photo (if any) + id + name + details + notes */
  function card(kind, photo, idText, name, extraTop, detailHtml, notesHtml) {
    return `<article class="rv-card ${kind}${photo ? '' : ' no-photo'}">
      <div class="rv-card-head">
        ${photo}
        <div class="rv-card-main">
          <div class="rv-card-id">${idText}</div>
          <h3 class="rv-card-name">${name}</h3>
          ${extraTop || ''}
          ${detailHtml}
        </div>
      </div>
      ${notesHtml}
    </article>`
  }

  // ── A. Classification ─────────────────────────────────────
  function classSuspects(r) {
    let list = Array.isArray(r.classification_suspects) ? r.classification_suspects : []
    // Older reports only had one status / disposition for all suspects
    if (!list.length && (has(r.suspect_status) || has(r.suspect_disposition))) {
      list = [{ name: null, occupation: null, affiliation: null, status: r.suspect_status, disposition: r.suspect_disposition }]
    }
    return list
  }
  function secA(r) {
    const suspects = classSuspects(r)
    const dash = '<span class="rv-empty">—</span>'
    const cell = (v) => has(v) ? linkify(v) : dash
    const rows = suspects.map((x, i) => `<tr>
        <td class="rv-num" data-l="#">${i + 1}</td>
        <td data-l="Name">${cell(x.name)}</td>
        <td data-l="Occupation">${cell(x.occupation)}</td>
        <td data-l="Affiliation">${cell(x.affiliation)}</td>
        <td data-l="Suspect Status">${cell(STATUS[x.status] || x.status)}</td>
        <td data-l="Disposition">${cell(DISP[x.disposition] || x.disposition)}</td>
      </tr>`).join('')
    const place = has(r.specific_location) ? r.specific_location : r.address
    const d = dateOnly(r.date_of_offense)
    return section('a', 'A', 'Case Classification', `
      <div class="rv-kv">
        ${kv('Case Title', val(r.case_title), true)}
        ${kv('Case Number', val(r.case_number))}
        ${kv('Highest Type of Offense', val(r.offense_type))}
        ${kv('MDW Incident Number', val(r.mdw_incident_number))}
        ${kv('Location of Incident', val(place))}
        ${kv('Date of Incident', d ? fmtDate(r.date_of_offense, true) : EMPTY)}
        ${kv('Time of Incident', val(r.time_of_offense))}
        ${kv('Reported to Lead Investigator', fmtDate(r.date_reported, true))}
        ${kv('Lead Investigator', val(r.lead_investigators))}
        ${kv('Prosecutor', val(r.prosecutor))}
        ${kv('First Responder LEO — Name & Rank', val(r.first_responder_name))}
        ${kv('First Responder SAHD — Name & Rank', val(r.medic_involved_name), true)}
      </div>
      <div class="rv-sub">Suspects</div>
      ${suspects.length ? `<table class="rv-table"><thead><tr><th>#</th><th>Name</th><th>Occupation</th><th>Affiliation</th><th>Suspect Status</th><th>Disposition</th></tr></thead><tbody>${rows}</tbody></table>` : none('suspects')}
    `)
  }

  // ── B. Incident ───────────────────────────────────────────
  function secB(r) {
    const list = (r.debrief_entries || []).filter((d) => has(d.title) || has(d.content) || has(d.date_of_incident))
    const tl = list.map((d) => `<div class="rv-tl-item">
        <div class="rv-tl-date">${dateOnly(d.date_of_incident) ? fmtDate(d.date_of_incident, true) : 'Date not given'}</div>
        <div class="rv-tl-title">${has(d.title) ? esc(d.title) : 'Untitled entry'}</div>
        ${has(d.content) ? `<p class="rv-text">${linkify(d.content)}</p>` : ''}
      </div>`).join('')
    return section('b', 'B', 'Debrief of Incident', `
      ${has(r.incident_report_optional) ? `<div class="rv-sub">Incident Report</div><div class="rv-box">${text(r.incident_report_optional)}
        ${has(r.incident_report_written_by) ? `<div class="rv-written">Written by ${esc(r.incident_report_written_by)}</div>` : ''}</div>` : ''}
      <div class="rv-sub">Incident Timeline</div>
      ${list.length ? `<div class="rv-tl">${tl}</div>` : none('incident entries')}
    `, list.length || null)
  }

  // ── C. Suspect profiles ───────────────────────────────────
  function secC(r) {
    const list = r.suspects || []
    const cards = list.map((s, i) => {
      const name = has(s.full_name) ? s.full_name : 'Unidentified suspect'
      const rec = safeUrl(s.interrogation_url)
      return card('suspect',
        photoBox(s.mugshot_url, s.mugshot_orientation, s.mugshot_crop, 'Suspect — ' + name),
        'SUSPECT ' + esc(s.id_code || 's.' + (i + 1)),
        esc(name), '',
        details([
          ['Date of Birth', s.dob, dateOnly(s.dob) ? fmtDate(s.dob) : null],
          ['Sex', sexLabel(s.sex)], ['Age', s.age], ['Race', s.race],
          ['Occupation', s.welfare_occupation], ['Affiliation', s.affiliation], ['Phone Number', s.telephone],
          ['Interrogation Recording', rec, rec ? `<a class="rv-link" href="${esc(rec)}" target="_blank" rel="noopener noreferrer">Open recording &#8599;</a>` : null],
        ]),
        notes([['Description', s.description], ['Reason of Suspicion', s.reason_of_suspicion], ['Interrogation Summary', s.interrogation_summary]]))
    }).join('')
    return section('c', 'C', 'Suspect Profiles', list.length ? cards : none('suspect profiles'), list.length || null)
  }

  // ── D. Victims ────────────────────────────────────────────
  /** Autopsy reports (Medicolegal Archive) linked to this case */
  function autopsyLinks(items) {
    if (!items.length) return ''
    return `<div class="rv-autopsy">${items.map((a) =>
      `<a class="rv-link rv-autopsy-link" href="${esc(a.link)}" target="_blank" rel="noopener noreferrer">&#9877; Autopsy Report ${esc(a.file_number || '')}${has(a.patient_name) ? ' — ' + esc(a.patient_name) : ''} &#8599;</a>`).join('')}</div>`
  }
  function secD(r) {
    const list = r.victims || []
    const autopsies = (r.autopsies || []).filter((a) => a && /^\/autopsy(\/|\?k=)[a-f0-9]+$/i.test(a.link || ''))
    const key = (x) => String(x || '').trim().toLowerCase()
    const used = new Set()
    const forVictim = (v) => autopsies.filter((a, i) => {
      const hit = has(v.full_name) && (key(a.victim) === key(v.full_name) || (!has(a.victim) && key(a.patient_name) === key(v.full_name)))
      if (hit) used.add(i)
      return hit
    })
    const cards = list.map((v, i) => {
      const wo = String(v.welfare_occupation || '')
      const welfare = wo.split(' / ')[0] || ''
      const occ = wo.split(' / ').slice(1).join(' / ')
      const name = has(v.full_name) ? v.full_name : 'Unidentified victim'
      const fam = [v.family_contact_name, v.family_contact_phone].filter(has).join(' · ')
      const welfareChip = has(welfare) ? `<span class="rv-pill w-${esc(welfare.toLowerCase())}">${esc(welfare)}</span>` : ''
      return card('victim',
        photoBox(v.photo_url, v.photo_orientation, v.photo_crop, 'Victim — ' + name),
        'VICTIM ' + esc(v.id_code || 'v.' + (i + 1)),
        esc(name) + welfareChip, '',
        details([['Occupation', occ], ['Age', v.age], ['Sex', sexLabel(v.sex)], ['Race', v.race], ['Family / Contact', fam]]),
        notes([
          ['Cause of Death', v.cause_of_death], ['Cause of Injury', v.cause_of_injury],
          ['Medical Debrief', v.medical_debrief],
          ['Autopsy' + (has(v.autopsy_by) ? ' — performed by ' + v.autopsy_by : ''), has(v.autopsy_summary) ? v.autopsy_summary : (has(v.autopsy_by) ? 'Performed — no summary given.' : null)],
        ]) + autopsyLinks(forVictim(v)))
    }).join('')
    const rest = autopsies.filter((a, i) => !used.has(i))
    const restHtml = rest.length ? `<div class="rv-sub">Linked Autopsy Reports</div>${autopsyLinks(rest)}` : ''
    return section('d', 'D', 'Victim Profiles', (list.length ? cards : none('victims')) + restHtml, list.length || null)
  }

  // ── E. Witnesses ──────────────────────────────────────────
  function secE(r) {
    const list = r.witnesses || []
    const cards = list.map((w, i) => {
      const testimony = has(w.content)
        ? `<div class="rv-card-notes"><div class="rv-note"><span class="rv-k">Affidavit / Testimony</span><blockquote class="rv-quote">${linkify(w.content)}</blockquote></div></div>`
        : `<div class="rv-card-notes"><div class="rv-note"><span class="rv-k">Affidavit / Testimony</span>${EMPTY}</div></div>`
      return card('witness', '',
        'WITNESS ' + esc(w.id_code || 'w.' + (i + 1)) + (w.is_expert ? '<span class="rv-badge">Expert witness</span>' : ''),
        has(w.full_name) ? esc(w.full_name) : 'Unnamed witness', '',
        details([['Status', w.status], ['Welfare', w.welfare], [w.is_expert ? 'Expertise' : 'Occupation', w.is_expert ? (w.expertise || w.occupation) : w.occupation]]),
        testimony)
    }).join('')
    return section('e', 'E', 'Witness Affidavits', list.length ? cards : none('witnesses'), list.length || null)
  }

  // ── F. Evidence ───────────────────────────────────────────
  function secF(r) {
    const list = r.evidences || []
    const cards = list.map((e, i) => {
      const orient = e.image_crop_aspect === 'square' ? 'square' : (e.image_orientation || 'landscape')
      const name = has(e.name) ? e.name : 'Unnamed evidence'
      const idc = esc(e.id_code || 'e.' + (i + 1))
      return card('exhibit',
        photoBox(e.image_url, orient, e.image_crop, 'Exhibit ' + (e.id_code || 'e.' + (i + 1)) + ' — ' + name),
        'EXHIBIT ' + idc, esc(name), '',
        details([['Evidence Was', e.was_status], ['Status', e.evidence_status], ['Date of Retrieval', e.date_of_retrieval, dateOnly(e.date_of_retrieval) ? fmtDate(e.date_of_retrieval) : null]]),
        notes([['Summary of Evidence', e.summary]]))
    }).join('')
    const labs = (r.labs || []).filter((l) => l && /^\/lab\?k=[a-f0-9]+$/i.test(l.link || ''))
    const labHtml = labs.length ? `<div class="rv-sub">Laboratory Analyses (Health Department)</div><div class="rv-autopsy">${labs.map((l) =>
      `<a class="rv-link rv-autopsy-link" href="${esc(l.link)}" target="_blank" rel="noopener noreferrer">&#9879; ${esc(l.title || 'Lab Analysis Report')} ${esc(l.file_number || '')}${has(l.evidence) ? ' — ' + esc(l.evidence) : ''} &#8599;</a>`).join('')}</div>` : ''
    return section('f', 'F', 'Evidence', (list.length ? cards : none('evidence')) + labHtml, list.length || null)
  }

  // ── G. Closure ────────────────────────────────────────────
  function secG(r) {
    const status = String(r.case_status || 'OPEN').toUpperCase()
    const sig = /^data:image\/png;base64,/.test(r.lead_signature || '') ? r.lead_signature : ''
    const lead = has(r.lead_investigators) ? r.lead_investigators : r.closure_detective_name
    return section('g', 'G', 'Investigation Closure', `
      <div class="rv-sub">I. Summary of Investigation</div>
      <div class="rv-box">${text(r.closure_summary)}</div>
      <div class="rv-sub">II. Forensic Findings &amp; Cause of Death</div>
      <div class="rv-box">${text(r.closure_forensic)}</div>
      ${has(r.closure_suspect_id) ? `<div class="rv-sub">III. Suspect Identification &amp; Culpability</div><div class="rv-box">${text(r.closure_suspect_id)}</div>` : ''}
      ${has(r.closure_final_disposition) ? `<div class="rv-sub">IV. Final Disposition</div><div class="rv-box">${text(r.closure_final_disposition)}</div>` : ''}
      <div class="rv-sub">Case Referred To &amp; Detective Status</div>
      <div class="rv-kv">
        ${kv('Case Status', `<span class="rv-chip st-${esc(status.toLowerCase())}">${esc(status)}</span>`)}
        ${kv('Lead Investigator', val(lead))}
        ${kv('Investigation Report — Date Completed', fmtDate(r.report_date_completed))}
        ${kv('Investigation Report — Date Submitted', fmtDate(r.report_date_submitted))}
      </div>
      <div class="rv-sign">
        ${sig ? `<div class="rv-sign-img"><img src="${esc(sig)}" alt="Signature of the Lead Investigator"/></div>` : '<div class="rv-sign-empty">Not signed yet</div>'}
        <div class="rv-sign-line">
          <div class="rv-sign-name">${has(lead) ? esc(lead) : '&nbsp;'}</div>
          <div class="rv-sign-role">Lead Investigator · Central Investigation Bureau</div>
          ${sig && r.lead_signed_at ? `<div class="rv-sign-meta">Signed electronically${has(r.lead_signed_by) ? ' by ' + esc(r.lead_signed_by) : ''} on ${esc(fmtDateTime(r.lead_signed_at))}</div>` : ''}
        </div>
      </div>
    `)
  }

  // ── Contents (screen only) ────────────────────────────────
  function contents(r) {
    const n = (x) => (Array.isArray(x) ? x.length : 0)
    const items = [
      ['a', 'A', 'Case Classification', n(classSuspects(r)) ? n(classSuspects(r)) + ' suspect' + (n(classSuspects(r)) > 1 ? 's' : '') : ''],
      ['b', 'B', 'Debrief of Incident', n(r.debrief_entries) ? n(r.debrief_entries) + ' entr' + (n(r.debrief_entries) > 1 ? 'ies' : 'y') : ''],
      ['c', 'C', 'Suspect Profiles', n(r.suspects) || ''],
      ['d', 'D', 'Victim Profiles', n(r.victims) || ''],
      ['e', 'E', 'Witness Affidavits', n(r.witnesses) || ''],
      ['f', 'F', 'Evidence', n(r.evidences) ? n(r.evidences) + ' exhibit' + (n(r.evidences) > 1 ? 's' : '') : ''],
      ['g', 'G', 'Investigation Closure', ''],
    ]
    return `<nav class="rv-toc" aria-label="Contents">
      <div class="rv-toc-h">Contents</div>
      <ol>${items.map(([id, l, t, c]) => `<li><a href="#sec-${id}"><span class="rv-toc-l">${l}</span><span class="rv-toc-t">${esc(t)}</span>${c !== '' ? `<span class="rv-toc-c">${esc(c)}</span>` : ''}</a></li>`).join('')}</ol>
    </nav>`
  }

  // ── Whole document ────────────────────────────────────────
  function render(r) {
    const status = String(r.case_status || 'OPEN').toUpperCase()
    const signed = /^data:image\/png;base64,/.test(r.lead_signature || '')
    const updated = r.modified_at || r.updated_at || r.created_at
    document.title = `CASE ${caseNo(r)} · ${r.case_title || 'Investigation Report'} — Central Investigation Bureau`
    // Case number in the top corner of every printed page
    const st = document.createElement('style')
    st.textContent = `@page { @top-right { content: "CASE NO. ${caseNo(r).replace(/["\\]/g, '')}"; font-family: 'Roboto Mono', monospace; font-size: 7.5pt; color: #6a7386; } }`
    document.head.appendChild(st)

    paper.innerHTML = `
      <div class="rv-mast">
        <img class="rv-mast-logo" src="/images/cib-logo.png" alt="Central Investigation Bureau seal" onerror="this.style.visibility='hidden'"/>
        <div>
          <div class="rv-mast-state">State of San Andreas</div>
          <div class="rv-mast-org">Central Investigation Bureau</div>
          <div class="rv-mast-unit">Criminal Investigation Division</div>
        </div>
        <div class="rv-caseno"><div class="rv-caseno-l">CASE NO.</div><div class="rv-caseno-v">${esc(caseNo(r))}</div></div>
      </div>
      <div class="rv-rule"></div>
      <div class="rv-doc-type"><h1>INVESTIGATION REPORT</h1><span class="rv-form-id">FORM 0001 · OFFICIAL DOCUMENT</span></div>
      <div class="rv-title">${has(r.case_title) ? esc(r.case_title) : '<span class="rv-empty">Untitled case</span>'}</div>
      <div class="rv-chips">
        <span class="rv-chip st-${esc(status.toLowerCase())}">Case ${esc(status)}</span>
        <span class="rv-chip ${signed ? 'signed' : 'unsigned'}">${signed ? '&#10003; Signed by Lead Investigator' : 'Not signed yet'}</span>
        ${updated ? `<span class="rv-updated">Last updated ${esc(fmtDateTime(updated))}</span>` : ''}
      </div>
      <div class="rv-notice">This investigation report is prepared for court proceedings. It always shows the latest version saved by the Central Investigation Bureau; parts marked &ldquo;Not yet filled&rdquo; have not been completed.</div>
      ${contents(r)}
      ${secA(r)}${secB(r)}${secC(r)}${secD(r)}${secE(r)}${secF(r)}${secG(r)}
      <div class="rv-end">END OF REPORT</div>
      <div class="rv-foot">
        <span>CENTRAL INVESTIGATION BUREAU · STATE OF SAN ANDREAS</span>
        <span>CASE NO. ${esc(caseNo(r))}${updated ? ' · VERSION OF ' + esc(fmtDateTime(updated)).toUpperCase() : ''}</span>
      </div>`
    applyPhotos()
  }

  function showError(title, msg) {
    paper.innerHTML = `<div class="rv-error">
      <img src="/images/cib-logo.png" alt="" onerror="this.remove()"/>
      <h1>${esc(title)}</h1><p>${esc(msg)}</p></div>`
  }

  function toast(msg) {
    const t = $('rvToast')
    t.textContent = msg
    t.classList.add('show')
    clearTimeout(toast._t)
    toast._t = setTimeout(() => t.classList.remove('show'), 2200)
  }

  // ── Photo viewer: click a photo to see the full picture ───
  //  Zoom: mouse wheel, + / − buttons, double-click, or pinch on a phone.
  //  Move around: drag. Next / previous: arrows or ← →. Close: Esc, ✕ or click outside.
  const Viewer = (function () {
    let box, img, cap, count, list = [], idx = 0
    let scale = 1, tx = 0, ty = 0
    const pointers = new Map()
    let pinchStart = null, dragStart = null, lastFocus = null

    function build() {
      box = document.createElement('div')
      box.className = 'rv-lb'
      box.hidden = true
      box.setAttribute('role', 'dialog')
      box.setAttribute('aria-modal', 'true')
      box.setAttribute('aria-label', 'Photo viewer')
      box.innerHTML = `
        <div class="rv-lb-top">
          <div class="rv-lb-cap"><span class="rv-lb-count"></span><span class="rv-lb-text"></span></div>
          <div class="rv-lb-tools">
            <button type="button" data-a="out" title="Zoom out (−)">&minus;</button>
            <button type="button" data-a="reset" title="Fit to screen (0)" class="rv-lb-pct">100%</button>
            <button type="button" data-a="in" title="Zoom in (+)">+</button>
            <a class="rv-lb-orig" target="_blank" rel="noopener noreferrer" title="Open the original picture in a new tab">Open original &#8599;</a>
            <button type="button" data-a="close" title="Close (Esc)" class="rv-lb-x">&times;</button>
          </div>
        </div>
        <button type="button" class="rv-lb-nav prev" data-a="prev" title="Previous (←)" aria-label="Previous photo">&#8249;</button>
        <div class="rv-lb-stage"><img alt="" draggable="false"/></div>
        <button type="button" class="rv-lb-nav next" data-a="next" title="Next (→)" aria-label="Next photo">&#8250;</button>
        <div class="rv-lb-help">Scroll or pinch to zoom · drag to move · double-click to zoom</div>`
      document.body.appendChild(box)
      img = box.querySelector('.rv-lb-stage img')
      cap = box.querySelector('.rv-lb-text')
      count = box.querySelector('.rv-lb-count')
      const stage = box.querySelector('.rv-lb-stage')

      box.addEventListener('click', (e) => {
        const a = e.target.closest('[data-a]')
        if (a) {
          const act = a.dataset.a
          if (act === 'close') close()
          else if (act === 'in') zoomAt(scale * 1.4)
          else if (act === 'out') zoomAt(scale / 1.4)
          else if (act === 'reset') resetView()
          else if (act === 'prev') show(idx - 1)
          else if (act === 'next') show(idx + 1)
          return
        }
        if (e.target === box || e.target === stage) close()   // click outside the picture
      })
      stage.addEventListener('wheel', (e) => {
        e.preventDefault()
        zoomAt(scale * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX, e.clientY)
      }, { passive: false })
      img.addEventListener('dblclick', (e) => { scale > 1.05 ? resetView() : zoomAt(2.5, e.clientX, e.clientY) })
      img.addEventListener('pointerdown', (e) => {
        e.preventDefault()
        img.setPointerCapture(e.pointerId)
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
        if (pointers.size === 2) {
          const [p1, p2] = [...pointers.values()]
          pinchStart = { d: Math.hypot(p1.x - p2.x, p1.y - p2.y), scale }
          dragStart = null
        } else {
          dragStart = { x: e.clientX, y: e.clientY, tx, ty }
        }
      })
      img.addEventListener('pointermove', (e) => {
        if (!pointers.has(e.pointerId)) return
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
        if (pointers.size === 2 && pinchStart) {
          const [p1, p2] = [...pointers.values()]
          const d = Math.hypot(p1.x - p2.x, p1.y - p2.y)
          zoomAt(pinchStart.scale * d / pinchStart.d, (p1.x + p2.x) / 2, (p1.y + p2.y) / 2)
        } else if (dragStart && scale > 1) {
          tx = dragStart.tx + (e.clientX - dragStart.x)
          ty = dragStart.ty + (e.clientY - dragStart.y)
          apply()
        }
      })
      const up = (e) => {
        pointers.delete(e.pointerId)
        if (pointers.size < 2) pinchStart = null
        if (!pointers.size) dragStart = null
      }
      img.addEventListener('pointerup', up)
      img.addEventListener('pointercancel', up)
      img.addEventListener('load', () => box.classList.remove('loading'))
      img.addEventListener('error', () => { box.classList.remove('loading'); cap.textContent += ' — picture could not be loaded' })

      document.addEventListener('keydown', (e) => {
        if (box.hidden) return
        if (e.key === 'Escape') close()
        else if (e.key === 'ArrowLeft') show(idx - 1)
        else if (e.key === 'ArrowRight') show(idx + 1)
        else if (e.key === '+' || e.key === '=') zoomAt(scale * 1.4)
        else if (e.key === '-') zoomAt(scale / 1.4)
        else if (e.key === '0') resetView()
        else return
        e.preventDefault()
      })
    }
    function apply() {
      img.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`
      box.querySelector('.rv-lb-pct').textContent = Math.round(scale * 100) + '%'
      img.classList.toggle('zoomed', scale > 1.01)
    }
    function resetView() { scale = 1; tx = 0; ty = 0; apply() }
    /** Zoom, keeping the point under the pointer still */
    function zoomAt(next, cx, cy) {
      next = Math.min(8, Math.max(1, next))
      if (cx != null) {
        const r = img.getBoundingClientRect()
        const ox = cx - (r.left + r.width / 2)
        const oy = cy - (r.top + r.height / 2)
        tx -= ox * (next / scale - 1)
        ty -= oy * (next / scale - 1)
      }
      scale = next
      if (scale === 1) { tx = 0; ty = 0 }
      apply()
    }
    function show(i) {
      if (!list.length) return
      idx = (i + list.length) % list.length
      const it = list[idx]
      box.classList.add('loading')
      img.src = it.src
      img.alt = it.caption || 'Photo'
      cap.textContent = it.caption || ''
      count.textContent = list.length > 1 ? (idx + 1) + ' / ' + list.length : ''
      box.querySelector('.rv-lb-orig').href = it.src
      box.querySelectorAll('.rv-lb-nav').forEach((b) => { b.hidden = list.length < 2 })
      resetView()
    }
    function open(el) {
      if (!box) build()
      list = [...document.querySelectorAll('.rv-photo[data-src]')].map((p) => ({ src: p.dataset.src, caption: p.dataset.caption }))
      lastFocus = el
      box.hidden = false
      document.body.classList.add('rv-lb-open')
      show(list.findIndex((x) => x.src === el.dataset.src && x.caption === el.dataset.caption))
      box.querySelector('.rv-lb-x').focus()
    }
    function close() {
      box.hidden = true
      document.body.classList.remove('rv-lb-open')
      img.removeAttribute('src')
      if (lastFocus) lastFocus.focus()
    }
    return { open }
  })()
  paper.addEventListener('click', (e) => {
    const p = e.target.closest('.rv-photo[data-src]')
    if (p) Viewer.open(p)
  })

  // ── Toolbar ───────────────────────────────────────────────
  $('rvPrint').addEventListener('click', () => window.print())
  $('rvCopy').addEventListener('click', async () => {
    const code = linkCode()
    const url = code ? location.origin + '/report?k=' + code : location.href
    try { await navigator.clipboard.writeText(url) }
    catch (_) {
      const ta = document.createElement('textarea'); ta.value = url; document.body.appendChild(ta); ta.select()
      try { document.execCommand('copy') } catch (__) {} ta.remove()
    }
    toast('Link copied')
  })

  // ── Load ──────────────────────────────────────────────────
  async function load() {
    const code = linkCode()
    if (!code) { showError('Report not found', 'This link is not complete. Please check that you copied the whole link.'); return }
    try {
      const res = await fetch('/api/reports?public=' + encodeURIComponent(code), { cache: 'no-store' })
      const data = await res.json().catch(() => ({}))
      if (res.status === 404) { showError('Report not found', 'This report does not exist or has been removed.'); return }
      if (!res.ok || !data.report) throw new Error(data.error || 'HTTP ' + res.status)
      render(data.report)
    } catch (e) {
      showError('Could not load the report', 'Please refresh the page in a moment. (' + (e.message || 'network error') + ')')
    }
  }
  load()
})()
