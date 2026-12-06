/* ============================================================
   CIB — Court Investigation Report (public link /report/<code>)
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
  function has(v) { return v !== null && v !== undefined && String(v).trim() !== '' }
  const EMPTY = '<span class="rv-empty">Not yet filled</span>'
  /** Value, or "Not yet filled" */
  function val(v) { return has(v) ? esc(v) : EMPTY }
  /** Long text keeps its line breaks */
  function text(v) { return has(v) ? `<p class="rv-text">${esc(v)}</p>` : EMPTY }
  function kv(label, valueHtml, wide) {
    return `<div${wide ? ' class="wide"' : ''}><span class="rv-k">${esc(label)}</span><span class="rv-v">${valueHtml}</span></div>`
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

  const STATUS = {
    NOT_IDENTIFIED: 'Not identified', GOVT_EMPLOYEE: 'Government employee', NON_GOVT: 'Non government employee',
    GOVT_CONTRACT: 'Government contract', CITATION: 'Citation issued', NA: 'N/A',
  }
  const DISP = { ARRESTED: 'Arrested', NOT_ARRESTED: 'Not arrested', RELEASED: 'Released', NA: 'N/A' }

  // ── Photos (same crop maths as the report form) ───────────
  function photoBox(url, orientation, crop) {
    const u = safeUrl(url)
    if (!u) return ''
    const o = ['landscape', 'square'].includes(orientation) ? orientation : ''
    return `<div class="rv-photo ${o}" data-src="${esc(u)}" data-crop="${esc(crop ? JSON.stringify(crop) : '')}" role="img" aria-label="Photo"></div>`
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

  function section(letter, title, body) {
    return `<section class="rv-sec">
      <div class="rv-sec-h"><span class="rv-sec-l">${letter}</span><span class="rv-sec-t">${esc(title)}</span></div>
      <div class="rv-sec-b">${body}</div>
    </section>`
  }
  function none(what) { return `<p class="rv-empty">No ${esc(what)} recorded.</p>` }

  // ── A. Classification ─────────────────────────────────────
  function secA(r) {
    let suspects = Array.isArray(r.classification_suspects) ? r.classification_suspects : []
    // Older reports only had one status / disposition for all suspects
    if (!suspects.length && (has(r.suspect_status) || has(r.suspect_disposition))) {
      suspects = [{ name: null, occupation: null, affiliation: null, status: r.suspect_status, disposition: r.suspect_disposition }]
    }
    const rows = suspects.map((x, i) => `<tr>
        <td class="rv-num" data-l="#">${i + 1}</td>
        <td data-l="Name">${val(x.name)}</td>
        <td data-l="Occupation">${val(x.occupation)}</td>
        <td data-l="Affiliation">${val(x.affiliation)}</td>
        <td data-l="Suspect Status">${val(STATUS[x.status] || x.status)}</td>
        <td data-l="Disposition">${val(DISP[x.disposition] || x.disposition)}</td>
      </tr>`).join('')
    const place = r.specific_location || r.address
    return section('A', 'Case Classification', `
      <div class="rv-kv">
        ${kv('Case Title', val(r.case_title), true)}
        ${kv('Case Number', val(r.case_number))}
        ${kv('Highest Type of Offense', val(r.offense_type))}
        ${kv('MDW Incident Number', val(r.mdw_incident_number))}
        ${kv('Location of Incident', val(place))}
        ${kv('Date of Incident', fmtDate(r.date_of_offense))}
        ${kv('Time of Incident', val(r.time_of_offense))}
        ${kv('Day of Incident', val((dateOnly(r.date_of_offense) && dateOnly(r.date_of_offense).toLocaleDateString('en-GB', { weekday: 'long' })) || r.day_of_offense))}
        ${kv('Reported to Lead Investigator', fmtDate(r.date_reported, true))}
        ${kv('Lead Investigator', val(r.lead_investigators))}
        ${kv('Prosecutor', val(r.prosecutor))}
        ${kv('First Responder LEO — Name & Rank', val(r.first_responder_name))}
        ${kv('First Responder SAHD — Name & Rank', val(r.medic_involved_name))}
      </div>
      <div class="rv-sub">Suspects</div>
      ${suspects.length ? `<table class="rv-table"><thead><tr><th>#</th><th>Name</th><th>Occupation</th><th>Affiliation</th><th>Suspect Status</th><th>Disposition</th></tr></thead><tbody>${rows}</tbody></table>` : none('suspects')}
    `)
  }

  // ── B. Incident ───────────────────────────────────────────
  function secB(r) {
    const list = r.debrief_entries || []
    const tl = list.map((d) => `<div class="rv-tl-item">
        <div class="rv-tl-date">${dateOnly(d.date_of_incident) ? fmtDate(d.date_of_incident, true) : 'Date not given'}</div>
        <div class="rv-tl-title">${has(d.title) ? esc(d.title) : 'Untitled entry'}</div>
        ${has(d.content) ? `<p class="rv-text">${esc(d.content)}</p>` : ''}
      </div>`).join('')
    return section('B', 'Debrief of Incident', `
      ${has(r.incident_report_optional) ? `<div class="rv-sub">Incident Report</div><div class="rv-box">${text(r.incident_report_optional)}</div>
        ${has(r.incident_report_written_by) ? `<div class="rv-sign-meta">Written by ${esc(r.incident_report_written_by)}</div>` : ''}` : ''}
      <div class="rv-sub">Incident Timeline</div>
      ${list.length ? `<div class="rv-tl">${tl}</div>` : none('incident entries')}
    `)
  }

  // ── C. Suspect profiles ───────────────────────────────────
  function secC(r) {
    const list = r.suspects || []
    const cards = list.map((s, i) => {
      const photo = photoBox(s.mugshot_url, s.mugshot_orientation, s.mugshot_crop)
      const rec = safeUrl(s.interrogation_url)
      return `<article class="rv-card${photo ? '' : ' no-photo'}">
        ${photo}
        <div>
          <div class="rv-card-id">SUSPECT ${esc(s.id_code || 's.' + (i + 1))}</div>
          <h3 class="rv-card-name">${has(s.full_name) ? esc(s.full_name) : 'Unidentified suspect'}</h3>
          <div class="rv-kv cols-3">
            ${kv('Date of Birth', has(s.dob) ? fmtDate(s.dob) : EMPTY)}
            ${kv('Sex', val(s.sex === 'M' ? 'Male' : s.sex === 'F' ? 'Female' : s.sex))}
            ${kv('Age', val(s.age))}
            ${kv('Race', val(s.race))}
            ${kv('Occupation', val(s.welfare_occupation))}
            ${kv('Affiliation', val(s.affiliation))}
            ${has(s.telephone) ? kv('Phone Number', val(s.telephone)) : ''}
          </div>
          <div class="rv-card-notes">
            <span class="rv-k">Description</span>${text(s.description)}
            <span class="rv-k">Reason of Suspicion</span>${text(s.reason_of_suspicion)}
            <span class="rv-k">Interrogation Summary</span>${text(s.interrogation_summary)}
            ${rec ? `<span class="rv-k">Interrogation Recording</span><a class="rv-link" href="${esc(rec)}" target="_blank" rel="noopener noreferrer">${esc(rec)}</a>` : ''}
          </div>
        </div>
      </article>`
    }).join('')
    return section('C', 'Suspect Profiles', list.length ? cards : none('suspect profiles'))
  }

  // ── D. Victims ────────────────────────────────────────────
  function secD(r) {
    const list = r.victims || []
    const cards = list.map((v, i) => {
      const wo = String(v.welfare_occupation || '')
      const welfare = wo.split(' / ')[0] || ''
      const occ = wo.split(' / ').slice(1).join(' / ')
      const photo = photoBox(v.photo_url, v.photo_orientation, v.photo_crop)
      return `<article class="rv-card${photo ? '' : ' no-photo'}">
        ${photo}
        <div>
          <div class="rv-card-id">VICTIM ${esc(v.id_code || 'v.' + (i + 1))}</div>
          <h3 class="rv-card-name">${has(v.full_name) ? esc(v.full_name) : 'Unidentified victim'}</h3>
          <div class="rv-kv cols-3">
            ${kv('Welfare', val(welfare))}
            ${kv('Occupation', val(occ))}
            ${kv('Age', val(v.age))}
            ${kv('Sex', val(v.sex === 'M' ? 'Male' : v.sex === 'F' ? 'Female' : v.sex))}
            ${kv('Race', val(v.race))}
            ${kv('Family / Contact', val([v.family_contact_name, v.family_contact_phone].filter(has).join(' · ')))}
          </div>
          <div class="rv-card-notes">
            ${has(v.cause_of_death) ? `<span class="rv-k">Cause of Death</span>${text(v.cause_of_death)}` : ''}
            ${has(v.cause_of_injury) ? `<span class="rv-k">Cause of Injury</span>${text(v.cause_of_injury)}` : ''}
            ${has(v.medical_debrief) ? `<span class="rv-k">Medical Debrief</span>${text(v.medical_debrief)}` : ''}
            ${has(v.autopsy_summary) || has(v.autopsy_by) ? `<span class="rv-k">Autopsy${has(v.autopsy_by) ? ' — performed by ' + esc(v.autopsy_by) : ''}</span>${text(v.autopsy_summary)}` : ''}
          </div>
        </div>
      </article>`
    }).join('')
    return section('D', 'Victim Profiles', list.length ? cards : none('victims'))
  }

  // ── E. Witnesses ──────────────────────────────────────────
  function secE(r) {
    const list = r.witnesses || []
    const cards = list.map((w, i) => `<article class="rv-card no-photo">
        <div>
          <div class="rv-card-id">WITNESS ${esc(w.id_code || 'w.' + (i + 1))}${w.is_expert ? '<span class="rv-badge">Expert witness</span>' : ''}</div>
          <h3 class="rv-card-name">${has(w.full_name) ? esc(w.full_name) : 'Unnamed witness'}</h3>
          <div class="rv-kv cols-3">
            ${kv('Status', val(w.status))}
            ${kv('Welfare', val(w.welfare))}
            ${kv(w.is_expert ? 'Expertise' : 'Occupation', val(w.is_expert ? (w.expertise || w.occupation) : w.occupation))}
          </div>
          <span class="rv-k" style="margin-top:10px">Affidavit / Testimony</span>
          ${has(w.content) ? `<blockquote class="rv-quote">${esc(w.content)}</blockquote>` : EMPTY}
        </div>
      </article>`).join('')
    return section('E', 'Witness Affidavits', list.length ? cards : none('witnesses'))
  }

  // ── F. Evidence ───────────────────────────────────────────
  function secF(r) {
    const list = r.evidences || []
    const cards = list.map((e, i) => {
      const orient = e.image_crop_aspect === 'square' ? 'square' : (e.image_orientation || 'landscape')
      const photo = photoBox(e.image_url, orient, e.image_crop)
      return `<article class="rv-card exhibit${photo ? '' : ' no-photo'}">
        ${photo}
        <div>
          <div class="rv-card-id">EXHIBIT ${esc(e.id_code || 'e.' + (i + 1))}</div>
          <h3 class="rv-card-name">${has(e.name) ? esc(e.name) : 'Unnamed evidence'}</h3>
          <div class="rv-kv cols-3">
            ${kv('Evidence Was', val(e.was_status))}
            ${kv('Status', val(e.evidence_status))}
            ${kv('Date of Retrieval', has(e.date_of_retrieval) ? fmtDate(e.date_of_retrieval) : EMPTY)}
          </div>
          <div class="rv-card-notes"><span class="rv-k">Summary of Evidence</span>${text(e.summary)}</div>
        </div>
      </article>`
    }).join('')
    return section('F', 'Evidence', list.length ? cards : none('evidence'))
  }

  // ── G. Closure ────────────────────────────────────────────
  function secG(r) {
    const status = String(r.case_status || 'OPEN').toUpperCase()
    const sig = /^data:image\/png;base64,/.test(r.lead_signature || '') ? r.lead_signature : ''
    const lead = r.lead_investigators || r.closure_detective_name
    return section('G', 'Investigation Closure', `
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
        <div>
          ${sig ? `<div class="rv-sign-img"><img src="${esc(sig)}" alt="Signature of the Lead Investigator"/></div>` : '<div class="rv-sign-empty">Not signed yet</div>'}
          <div class="rv-sign-line">
            <div class="rv-sign-name">${has(lead) ? esc(lead) : '&nbsp;'}</div>
            <div class="rv-sign-role">Lead Investigator · Central Investigation Bureau</div>
            ${sig && r.lead_signed_at ? `<div class="rv-sign-meta">Signed electronically${has(r.lead_signed_by) ? ' by ' + esc(r.lead_signed_by) : ''} on ${esc(fmtDateTime(r.lead_signed_at))}</div>` : ''}
          </div>
        </div>
        <div>
          <div class="rv-sign-empty"></div>
          <div class="rv-sign-line">
            <div class="rv-sign-name">${has(r.report_date_submitted) ? fmtDate(r.report_date_submitted) : '&nbsp;'}</div>
            <div class="rv-sign-role">Date Submitted</div>
          </div>
        </div>
      </div>
    `)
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
