/* ══════════════════════════════════════════════════════════════
   AUTOPSY REPORT — write / edit / view one report
   /medicolegal/autopsy/form          → new report
   /medicolegal/autopsy/form?id=<id>  → open a report
   People with "View" see the finished document + history only.
   Server: api/_lib/autopsy.js (checks access on every request).
   ══════════════════════════════════════════════════════════════ */
;(function () {
  'use strict'
  const $ = (id) => document.getElementById(id)
  const esc = ML.esc
  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']
  const DIRECTOR_TITLE = 'Director of San Andreas Health Department'
  const FORENSIC_TITLE = 'Lab and Forensic'

  // ── Section presets (the "Add section" buttons) ─────────────
  const PRESETS = [
    { group: 'Wounds', key: 'entry', kind: 'wounds', variant: 'entry', title: 'Gunshot Entry Wounds', rows: [{ code: 'G1' }] },
    { group: 'Wounds', key: 'exit', kind: 'wounds', variant: 'exit', title: 'Gunshot Exit Wounds', rows: [{ code: 'P1' }] },
    { group: 'Findings', key: 'summary', kind: 'items', title: 'Summary of Findings' },
    { group: 'Findings', key: 'external', kind: 'items', title: 'Additional External Findings' },
    { group: 'Findings', key: 'trace', kind: 'items', title: 'Trace Evidence Findings', items: [{ label: 'Facial Area' }] },
    { group: 'Findings', key: 'sharp', kind: 'items', title: 'Sharp Force Injury' },
    { group: 'Findings', key: 'thoracic', kind: 'items', numbered: true, title: 'Internal Examination — Thoracic Injuries' },
    { group: 'Findings', key: 'abdominal', kind: 'items', numbered: true, title: 'Internal Examination — Abdominal Injuries' },
    { group: 'Findings', key: 'list', kind: 'items', title: '', label: 'Custom list' },
    { group: 'Opinion & debrief', key: 'mechanism', kind: 'text', title: 'Mechanism of Death' },
    { group: 'Opinion & debrief', key: 'analysis', kind: 'text', title: 'Forensic Analysis' },
    { group: 'Opinion & debrief', key: 'opinion', kind: 'text', title: 'Final Forensic Opinion' },
    { group: 'Opinion & debrief', key: 'officer', kind: 'text', title: 'Officer Debrief' },
    { group: 'Opinion & debrief', key: 'doctor', kind: 'text', title: 'Doctor Debrief' },
    { group: 'Opinion & debrief', key: 'text', kind: 'text', title: '', label: 'Custom text' },
  ]
  const KIND_LABEL = { wounds: 'Wound table', items: 'List', text: 'Text' }
  const ITEM_HINT = {
    summary: ['', 'e.g. Seven gunshot entry wounds (G1–G7).'],
    external: ['e.g. Posterior thorax', 'e.g. Contusion inferior to the shoulder region.'],
    trace: ['e.g. Chest Area', 'e.g. Latent fingerprint patterns identified…'],
    sharp: ['', 'e.g. Distinct incised wound on the anterior chest, eagle-shaped pattern.'],
    thoracic: ['e.g. Right-sided massive hemothorax, G4', 'e.g. Extensive accumulation of blood within the right pleural cavity.'],
    abdominal: ['e.g. G5 and G7', 'e.g. Projectile fragments lodged within the large intestine (colon).'],
  }

  const state = {
    id: new URLSearchParams(location.search).get('id') || '',
    report: null,          // last saved row from the server
    content: null,         // what the form currently holds
    seq: null, autoSeq: true,
    link: { report_id: '', victim: '' },
    cases: [],
    savedSnap: '',
    saving: false,
    canEdit: false,
    pads: {},
  }

  // ── Small helpers ───────────────────────────────────────────
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') }
  const uid = () => Math.random().toString(36).slice(2, 10)

  function blankContent () {
    const me = sessionStorage.getItem('cib_name') || ''
    return {
      exam_date: today(), report_date: today(),
      doctors: [{ name: me, role: '' }],
      officers: [],
      patient: { name: '', dob: '', sex: '', age: '' },
      cause_of_death: '',
      blocks: [],
      detail: { manner: '', death_date: '', death_time: '', death_zone: 'UTC+7', blood_type: '', organ_donor: '' },
      emergency_contact: '',
      certificate: {
        statement: AutopsyDoc.DEFAULT_STATEMENT,
        forensic: { name: '', title: FORENSIC_TITLE, signature: '' },
        director: { name: '', title: DIRECTOR_TITLE, signature: '' },
      },
      addendum: '',
    }
  }
  /** Fill missing parts so older / partial reports open cleanly */
  function normalize (c) {
    const b = blankContent()
    c = c && typeof c === 'object' ? JSON.parse(JSON.stringify(c)) : {}
    const out = Object.assign({}, b, c)
    out.patient = Object.assign({}, b.patient, c.patient || {})
    out.detail = Object.assign({}, b.detail, c.detail || {})
    out.certificate = Object.assign({}, b.certificate, c.certificate || {})
    out.certificate.forensic = Object.assign({}, b.certificate.forensic, (c.certificate || {}).forensic || {})
    out.certificate.director = Object.assign({}, b.certificate.director, (c.certificate || {}).director || {})
    if (!Array.isArray(out.doctors)) out.doctors = []
    if (!Array.isArray(out.officers)) out.officers = []
    if (!Array.isArray(out.blocks)) out.blocks = []
    out.blocks.forEach(function (x) {
      if (!x.id) x.id = uid()
      if (x.kind === 'wounds' && !Array.isArray(x.rows)) x.rows = []
      if (x.kind === 'items' && !Array.isArray(x.items)) x.items = []
    })
    return out
  }

  function getPath (obj, path) { return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj) }
  function setPath (obj, path, v) {
    const ks = path.split('.')
    let o = obj
    for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null) o[ks[i]] = {}; o = o[ks[i]] }
    o[ks[ks.length - 1]] = v
  }

  function fileParts () {
    const d = state.content.exam_date || state.content.report_date || today()
    return { year: Number(d.slice(0, 4)), month: Number(d.slice(5, 7)) }
  }
  function fileNumberText () {
    const p = fileParts()
    return 'No.' + (state.seq || '—') + '/' + (ROMAN[p.month - 1] || '—') + '.SAHD/' + (p.year || '—')
  }

  function snapshot () { return JSON.stringify({ c: state.content, s: state.seq, l: state.link }) }
  function isDirty () { return state.canEdit && snapshot() !== state.savedSnap }

  // ── Static fields ───────────────────────────────────────────
  function fillStatic () {
    document.querySelectorAll('#afForm [data-k]').forEach(function (el) {
      const v = getPath(state.content, el.dataset.k)
      el.value = v == null ? '' : v
    })
    $('fSeq').value = state.seq || ''
    updateAgeHint()
  }

  function updateAgeHint () {
    const p = state.content.patient
    const a = AutopsyDoc.ageAt(p.dob, state.content.exam_date || state.content.detail.death_date)
    $('fPAgeAuto').textContent = a && !p.age ? '(' + a + ' from date of birth)' : ''
    $('fPAge').placeholder = a ? a + ' (from date of birth)' : 'Worked out from date of birth'
  }

  // ── People rows (doctors / officers) ────────────────────────
  function renderPeople () {
    $('doctorsHost').innerHTML = state.content.doctors.map(function (d, i) {
      return '<div class="af-row">' +
        '<input class="ml-input" data-k="doctors.' + i + '.name" list="doctorNames" maxlength="120" placeholder="Doctor name" value="' + esc(d.name) + '" aria-label="Doctor ' + (i + 1) + ' name"/>' +
        '<input class="ml-input" data-k="doctors.' + i + '.role" list="doctorRoles" maxlength="160" placeholder="Role, e.g. Attending of Forensic Medicine" value="' + esc(d.role) + '" aria-label="Doctor ' + (i + 1) + ' role"/>' +
        '<button type="button" class="af-x" data-del="doctors.' + i + '" title="Remove" aria-label="Remove doctor ' + (i + 1) + '">&times;</button></div>'
    }).join('') || '<div class="af-none">No doctors added.</div>'
    $('officersHost').innerHTML = state.content.officers.map(function (o, i) {
      return '<div class="af-row">' +
        '<input class="ml-input" data-k="officers.' + i + '.role" list="officerRoles" maxlength="120" placeholder="Role, e.g. Primary Detective" value="' + esc(o.role) + '" aria-label="Officer ' + (i + 1) + ' role"/>' +
        '<input class="ml-input" data-k="officers.' + i + '.name" maxlength="160" placeholder="Officer name" value="' + esc(o.name) + '" aria-label="Officer ' + (i + 1) + ' name"/>' +
        '<button type="button" class="af-x" data-del="officers.' + i + '" title="Remove" aria-label="Remove officer ' + (i + 1) + '">&times;</button></div>'
    }).join('') || '<div class="af-none">No officers added.</div>'
  }

  // ── Findings sections ───────────────────────────────────────
  function renderPalette () {
    const groups = {}
    PRESETS.forEach(function (p) { (groups[p.group] = groups[p.group] || []).push(p) })
    $('palette').innerHTML = '<div class="af-palette-h">+ Add a section</div>' + Object.keys(groups).map(function (g) {
      return '<div class="af-palette-g"><span>' + esc(g) + '</span>' + groups[g].map(function (p) {
        return '<button type="button" class="af-pchip k-' + p.kind + '" data-preset="' + p.key + '">' + esc(p.label || p.title) + '</button>'
      }).join('') + '</div>'
    }).join('')
  }

  function blockHtml (b, i, n) {
    const p = 'blocks.' + i
    const preset = PRESETS.find((x) => x.key === b.preset) || {}
    let body = ''
    if (b.kind === 'wounds') {
      const exit = b.variant === 'exit'
      body = '<div class="af-wt-wrap"><table class="af-wt"><thead><tr><th>Wound</th>' + (exit ? '' : '<th>Location</th>') + '<th>Size</th><th>Notes <small>optional</small></th><th></th></tr></thead><tbody>' +
        b.rows.map(function (r, j) {
          return '<tr>' +
            '<td><input class="ml-input mono af-code" data-k="' + p + '.rows.' + j + '.code" maxlength="20" value="' + esc(r.code) + '" aria-label="Wound code"/></td>' +
            (exit ? '' : '<td><input class="ml-input" data-k="' + p + '.rows.' + j + '.location" maxlength="200" placeholder="e.g. Thoracic region" value="' + esc(r.location) + '" aria-label="Location"/></td>') +
            '<td><input class="ml-input af-size" data-k="' + p + '.rows.' + j + '.size" maxlength="60" placeholder="1 × 0.8 cm" value="' + esc(r.size) + '" aria-label="Size"/></td>' +
            '<td><input class="ml-input" data-k="' + p + '.rows.' + j + '.notes" maxlength="600" placeholder="' + (exit ? 'e.g. Irregular margins' : 'e.g. Intermediate range, abrasion collar') + '" value="' + esc(r.notes) + '" aria-label="Notes"/></td>' +
            '<td><button type="button" class="af-x" data-del="' + p + '.rows.' + j + '" title="Remove row" aria-label="Remove wound ' + esc(r.code || j + 1) + '">&times;</button></td></tr>'
        }).join('') + '</tbody></table></div>' +
        '<button type="button" class="ml-btn ml-btn-sm af-add" data-addrow="' + i + '">+ Add wound</button>' +
        '<label class="ml-label af-mt">Note under the table <small>optional</small></label>' +
        '<textarea class="ml-textarea af-short" data-k="' + p + '.intro" placeholder="e.g. The exit wounds are larger and irregular compared with the entry wounds…">' + esc(b.intro) + '</textarea>'
    } else if (b.kind === 'items') {
      const h = ITEM_HINT[b.preset] || ['Label (optional)', 'Finding']
      body = '<label class="ml-label">Opening sentence <small>optional</small></label>' +
        '<textarea class="ml-textarea af-short" data-k="' + p + '.intro">' + esc(b.intro) + '</textarea>' +
        '<div class="af-items">' + b.items.map(function (it, j) {
          return '<div class="af-item"><span class="af-item-n">' + (b.numbered ? (j + 1) + '.' : '•') + '</span>' +
            '<div class="af-item-f"><input class="ml-input af-item-label" data-k="' + p + '.items.' + j + '.label" maxlength="200" placeholder="' + esc(h[0] || 'Label (optional)') + '" value="' + esc(it.label) + '" aria-label="Item label"/>' +
            '<textarea class="ml-textarea af-item-text" data-k="' + p + '.items.' + j + '.text" placeholder="' + esc(h[1] || 'Finding') + '" aria-label="Item text">' + esc(it.text) + '</textarea></div>' +
            '<button type="button" class="af-x" data-del="' + p + '.items.' + j + '" title="Remove" aria-label="Remove item ' + (j + 1) + '">&times;</button></div>'
        }).join('') + '</div>' +
        '<div class="af-item-tools"><button type="button" class="ml-btn ml-btn-sm af-add" data-additem="' + i + '">+ Add item</button>' +
        '<label class="af-check"><input type="checkbox" data-numbered="' + i + '"' + (b.numbered ? ' checked' : '') + '/> Numbered list</label></div>'
    } else {
      body = '<textarea class="ml-textarea af-tall" data-k="' + p + '.text" placeholder="Write here…">' + esc(b.text) + '</textarea>'
    }
    return '<div class="af-block k-' + b.kind + '" data-i="' + i + '">' +
      '<div class="af-block-h">' +
        '<span class="af-kind">' + esc(KIND_LABEL[b.kind]) + (b.kind === 'wounds' ? ' · ' + (b.variant === 'exit' ? 'exit' : 'entry') : '') + '</span>' +
        '<input class="af-block-title" data-k="' + p + '.title" maxlength="160" value="' + esc(b.title) + '" placeholder="' + esc(preset.label ? 'Section title' : 'Section title') + '" aria-label="Section title"/>' +
        '<div class="af-block-tools">' +
          '<button type="button" class="af-ic" data-move="' + i + ':-1"' + (i === 0 ? ' disabled' : '') + ' title="Move up" aria-label="Move section up">&uarr;</button>' +
          '<button type="button" class="af-ic" data-move="' + i + ':1"' + (i === n - 1 ? ' disabled' : '') + ' title="Move down" aria-label="Move section down">&darr;</button>' +
          '<button type="button" class="af-ic af-ic-del" data-delblock="' + i + '" title="Remove section" aria-label="Remove section">&times;</button>' +
        '</div></div>' +
      '<div class="af-block-b">' + body + '</div></div>'
  }

  function renderBlocks () {
    const bl = state.content.blocks
    $('blocksHost').innerHTML = bl.length
      ? bl.map((b, i) => blockHtml(b, i, bl.length)).join('')
      : '<div class="af-none af-none-big">No findings sections yet. Pick one below — for example <b>Gunshot Entry Wounds</b> or <b>Final Forensic Opinion</b>.</div>'
  }

  function nextCode (rows, fallback) {
    let prefix = fallback, max = 0
    rows.forEach(function (r) {
      const m = String(r.code || '').match(/^([A-Za-z]+)(\d+)$/)
      if (m) { prefix = m[1]; max = Math.max(max, Number(m[2])) }
    })
    return prefix + (max + 1)
  }

  // ── Linked case ─────────────────────────────────────────────
  function renderCases () {
    const sel = $('fCase')
    const cur = state.link.report_id
    let opts = '<option value="">— Not linked —</option>'
    let found = false
    state.cases.forEach(function (c) {
      if (String(c.id) === String(cur)) found = true
      opts += '<option value="' + esc(c.id) + '">' + esc((c.case_number || '—') + ' · ' + (c.case_title || 'Untitled case')) + '</option>'
    })
    if (cur && !found && state.report) {
      opts += '<option value="' + esc(cur) + '">' + esc((state.report.linked_case_number || '—') + ' · ' + (state.report.linked_case_title || 'Linked case')) + '</option>'
    }
    sel.innerHTML = opts
    sel.value = cur || ''
    syncVictims()
  }
  function syncVictims () {
    const c = state.cases.find((x) => String(x.id) === String(state.link.report_id))
    $('fVictim').disabled = !state.link.report_id
    $('fVictim').placeholder = state.link.report_id ? (c && c.victims.length ? 'Pick or type the victim name' : 'Type the victim name') : 'Pick a case first'
    $('fVictim').value = state.link.victim || ''
    $('victimList').innerHTML = (c ? c.victims : []).map((v) => '<option value="' + esc(v.name) + '">' + esc(v.code ? v.code : '') + '</option>').join('')
  }

  // ── Status panel ────────────────────────────────────────────
  function renderStatus () {
    $('sbFile').textContent = fileNumberText()
    $('fFilePreview').textContent = fileNumberText() + (state.autoSeq && !state.id ? ' · next free number' : '')
    const st = $('sbState')
    let cls = '', txt = ''
    if (state.saving) { cls = 'saving'; txt = 'Saving…' }
    else if (!state.report) { cls = 'new'; txt = 'Not saved yet' }
    else if (isDirty()) { cls = 'dirty'; txt = 'Unsaved changes' }
    else { cls = 'ok'; txt = 'Saved ' + ML.ago(state.report.updated_at) + ' by ' + (state.report.updated_by_name || state.report.updated_by || '—') }
    st.className = 'af-status-line ' + cls
    st.innerHTML = '<span class="af-dot"></span><span>' + esc(txt) + '</span>'
    $('sbSave').disabled = state.saving || (state.report && !isDirty())
    $('sbSave').textContent = state.report ? 'Save changes' : 'Save report'
  }

  function renderShare () {
    const r = state.report
    $('sbSharePanel').hidden = !r || !r.public_key
    if (!r || !r.public_key) return
    const url = ML.shareUrl(r.public_key)
    $('sbLink').textContent = url.replace(/^https?:\/\//, '')
    $('sbLink').title = url
    $('sbOpen').href = url
    $('sbRelink').hidden = !state.canEdit
  }

  async function loadHistory () {
    if (!state.id) { $('sbHistoryPanel').hidden = true; return }
    $('sbHistoryPanel').hidden = false
    try {
      const data = await ML.api('GET', 'history', null, { id: state.id })
      const list = data.history || []
      const icon = { create: '✚', edit: '✎', delete: '✕', relink: '⟳' }
      const verb = { create: 'created the report', edit: 'edited', delete: 'deleted the report', relink: 'made a new share link' }
      $('sbHistory').innerHTML = list.length ? list.map(function (h) {
        const changes = (h.action === 'edit' && Array.isArray(h.changes)) ? h.changes : []
        const shown = changes.slice(0, 6)
        const span = h.save_count > 1 && h.created_at !== h.updated_at
          ? ML.fmtDateTime(h.created_at) + ' – ' + new Date(h.updated_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
          : ML.fmtDateTime(h.updated_at)
        return '<li class="af-h-item a-' + esc(h.action) + '">' +
          '<span class="af-h-ic" aria-hidden="true">' + (icon[h.action] || '•') + '</span>' +
          '<div class="af-h-body"><div><b>' + esc(h.actor_name || h.actor_badge || 'Someone') + '</b> ' + esc(verb[h.action] || h.action) +
          (h.save_count > 1 ? ' <span class="af-h-saves">' + h.save_count + ' saves</span>' : '') + '</div>' +
          (shown.length ? '<ul>' + shown.map((c) => '<li>' + esc(c) + '</li>').join('') + (changes.length > 6 ? '<li class="af-h-more">+' + (changes.length - 6) + ' more</li>' : '') + '</ul>' : '') +
          '<time title="' + esc(new Date(h.updated_at).toString()) + '">' + esc(span) + '</time></div></li>'
      }).join('') : '<li class="af-h-empty">No changes recorded yet.</li>'
    } catch (e) {
      $('sbHistory').innerHTML = '<li class="af-h-empty">' + esc(e.message) + '</li>'
    }
  }

  function setHeader () {
    const r = state.report
    const name = (state.content && state.content.patient.name) || (r && r.patient_name) || ''
    if (!r) {
      $('afTitle').textContent = 'New Autopsy Report'
      $('afKicker').textContent = 'New report'
      $('afCrumb').textContent = 'New report'
      document.title = 'New Autopsy Report — Medicolegal Archive'
      return
    }
    $('afTitle').textContent = name ? 'Autopsy Report — ' + name : 'Autopsy Report'
    $('afKicker').textContent = r.file_number || ''
    $('afCrumb').textContent = r.file_number || 'Report'
    $('afSub').textContent = 'Written by ' + (r.created_by_name || r.created_by || '—') + ' · ' + ML.fmtDateTime(r.created_at) +
      (r.linked_case_number ? ' · CIB case ' + r.linked_case_number : '')
    document.title = (name || 'Autopsy Report') + ' · ' + (r.file_number || '') + ' — Medicolegal Archive'
  }

  // ── Building the form ───────────────────────────────────────
  function buildEditor () {
    $('afForm').hidden = false
    $('afReadOnly').hidden = true
    renderPalette()
    renderPeople()
    renderBlocks()
    fillStatic()
    renderCases()
    ;['forensic', 'director'].forEach(function (k) {
      state.pads[k] = SigPad.mount(document.querySelector('[data-pad="' + k + '"]'), {
        value: state.content.certificate[k].signature,
        onChange: function (v) { state.content.certificate[k].signature = v; renderStatus() },
      })
    })
  }

  function buildReadOnly () {
    $('afForm').hidden = true
    $('afReadOnly').hidden = false
    $('afReadOnly').innerHTML =
      '<div class="af-ro-note">You can read this report. Only Medicolegal staff with edit access can change it.</div>' +
      AutopsyDoc.render(state.report)
    $('sbEditBtns').hidden = true
  }

  // ── Events ──────────────────────────────────────────────────
  function onInput (e) {
    const el = e.target
    if (el.id === 'fSeq') {
      const n = parseInt(el.value, 10)
      state.seq = Number.isInteger(n) && n > 0 ? n : null
      state.autoSeq = !el.value
      if (state.autoSeq && !state.id) fetchNextSeq()
      renderStatus(); return
    }
    if (el.id === 'fVictim') { state.link.victim = el.value; renderStatus(); return }
    if (el.dataset.numbered != null) {
      state.content.blocks[+el.dataset.numbered].numbered = el.checked
      renderBlocks(); renderStatus(); return
    }
    const k = el.dataset.k
    if (!k) return
    setPath(state.content, k, el.value)
    if (k === 'patient.dob' || k === 'patient.age' || k === 'exam_date' || k === 'detail.death_date') updateAgeHint()
    if ((k === 'exam_date' || k === 'report_date') && state.autoSeq && !state.id) fetchNextSeq()
    if (k === 'patient.name') setHeaderLive()
    renderStatus()
  }
  function setHeaderLive () {
    if (!state.report) return
    const n = state.content.patient.name
    $('afTitle').textContent = n ? 'Autopsy Report — ' + n : 'Autopsy Report'
  }

  function onClick (e) {
    const t = e.target.closest('button, [data-preset]')
    if (!t) return
    const c = state.content
    if (t.dataset.add === 'doctor') { c.doctors.push({ name: '', role: '' }); renderPeople(); focusLast('#doctorsHost') }
    else if (t.dataset.add === 'officer') { c.officers.push({ role: '', name: '' }); renderPeople(); focusLast('#officersHost') }
    else if (t.dataset.del) {
      const parts = t.dataset.del.split('.')
      const idx = +parts.pop()
      getPath(c, parts.join('.')).splice(idx, 1)
      if (parts[0] === 'blocks') renderBlocks(); else renderPeople()
    } else if (t.dataset.preset) {
      const p = PRESETS.find((x) => x.key === t.dataset.preset)
      const b = { id: uid(), kind: p.kind, preset: p.key, title: p.title, intro: '' }
      if (p.kind === 'wounds') { b.variant = p.variant; b.rows = JSON.parse(JSON.stringify(p.rows)) }
      if (p.kind === 'items') { b.numbered = !!p.numbered; b.items = p.items ? JSON.parse(JSON.stringify(p.items)) : [{ label: '', text: '' }] }
      if (p.kind === 'text') b.text = ''
      c.blocks.push(b)
      renderBlocks()
      const el = document.querySelector('.af-block[data-i="' + (c.blocks.length - 1) + '"]')
      if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.add('af-flash'); const f = el.querySelector('.af-block-b input, .af-block-b textarea'); if (f) setTimeout(() => f.focus({ preventScroll: true }), 350) }
    } else if (t.dataset.addrow != null) {
      const b = c.blocks[+t.dataset.addrow]
      b.rows.push({ code: nextCode(b.rows, b.variant === 'exit' ? 'P' : 'G'), location: '', size: '', notes: '' })
      renderBlocks()
      const rows = document.querySelectorAll('.af-block[data-i="' + t.dataset.addrow + '"] tbody tr')
      const last = rows[rows.length - 1]; if (last) { const f = last.querySelectorAll('input')[1]; if (f) f.focus() }
    } else if (t.dataset.additem != null) {
      c.blocks[+t.dataset.additem].items.push({ label: '', text: '' })
      renderBlocks()
      const items = document.querySelectorAll('.af-block[data-i="' + t.dataset.additem + '"] .af-item')
      const last = items[items.length - 1]; if (last) last.querySelector('input').focus()
    } else if (t.dataset.move) {
      const [i, d] = t.dataset.move.split(':').map(Number)
      const j = i + d
      if (j < 0 || j >= c.blocks.length) return
      const tmp = c.blocks[i]; c.blocks[i] = c.blocks[j]; c.blocks[j] = tmp
      renderBlocks()
      const moved = document.querySelector('.af-block[data-i="' + j + '"]')
      if (moved) { moved.classList.add('af-flash'); const btn = moved.querySelector('[data-move="' + j + ':' + d + '"]') || moved.querySelector('.af-block-title'); if (btn && !btn.disabled) btn.focus() }
    } else if (t.dataset.delblock != null) {
      const i = +t.dataset.delblock
      const b = c.blocks[i]
      const empty = isBlockEmpty(b)
      const go = empty ? Promise.resolve(true) : ML.confirmBox({ title: 'Remove this section?', text: '“' + (b.title || KIND_LABEL[b.kind]) + '” and everything typed in it will be removed when you save.', ok: 'Remove section', danger: true })
      go.then(function (ok) { if (!ok) return; c.blocks.splice(i, 1); renderBlocks(); renderStatus() })
      return
    } else return
    renderStatus()
  }
  function isBlockEmpty (b) {
    const t = (v) => String(v || '').trim()
    if (t(b.intro) || t(b.text)) return false
    if ((b.rows || []).some((r) => t(r.location) || t(r.size) || t(r.notes))) return false
    if ((b.items || []).some((i) => t(i.label) || t(i.text))) return false
    return true
  }
  function focusLast (sel) {
    const ins = document.querySelectorAll(sel + ' .af-row')
    const last = ins[ins.length - 1]; if (last) last.querySelector('input').focus()
  }

  async function fetchNextSeq () {
    const y = fileParts().year
    try {
      const d = await ML.api('GET', 'next', null, { year: y })
      if (state.autoSeq) { state.seq = d.next; $('fSeq').placeholder = 'auto · ' + d.next; renderStatus() }
    } catch (_) {}
  }

  // ── Saving ──────────────────────────────────────────────────
  function payload (force) {
    return {
      content: state.content,
      file_seq: state.seq,
      link: state.link.report_id ? { report_id: state.link.report_id, victim: state.link.victim } : null,
      base_updated_at: state.report ? state.report.updated_at : undefined,
      force: force === true,
    }
  }

  async function save (force) {
    if (state.saving || !state.canEdit) return
    if (state.report && !isDirty()) { ML.toast('Nothing new to save'); return }
    state.saving = true; renderStatus()
    try {
      let data
      if (!state.report) {
        data = await ML.api('POST', 'create', payload())
        state.id = data.report.id
        history.replaceState(null, '', '/medicolegal/autopsy/form?id=' + encodeURIComponent(state.id))
        ML.toast('Report saved — ' + data.report.file_number)
      } else {
        data = await ML.api('POST', 'update', payload(force), { id: state.id })
        ML.toast(data.unchanged ? 'Nothing new to save' : 'Changes saved')
      }
      state.report = data.report
      state.seq = data.report.file_seq
      state.autoSeq = false
      $('fSeq').value = state.seq || ''
      state.savedSnap = snapshot()
      setHeader(); renderShare(); loadHistory()
      $('sbDangerPanel').hidden = !state.canEdit
    } catch (e) {
      if (e.status === 409 && e.data && e.data.code === 'CHANGED_BY_OTHER') {
        state.saving = false; renderStatus()
        const ok = await ML.confirmBox({
          title: 'Someone else saved this report',
          text: e.message + ' To keep their work, choose “Cancel”, copy anything you typed, then reload the page.',
          ok: 'Save mine anyway', danger: true,
        })
        if (ok) return save(true)
        return
      }
      ML.toast(e.message, 'error')
    } finally {
      state.saving = false; renderStatus()
    }
  }

  function preview () {
    $('afPreviewBody').innerHTML = AutopsyDoc.render({
      file_number: fileNumberText(),
      content: state.content,
      linked_case_number: (state.cases.find((c) => String(c.id) === String(state.link.report_id)) || {}).case_number || (state.report && state.link.report_id === state.report.linked_report_id ? state.report.linked_case_number : ''),
      linked_case_title: (state.cases.find((c) => String(c.id) === String(state.link.report_id)) || {}).case_title || '',
      linked_victim: state.link.report_id ? state.link.victim : '',
    }, { draft: isDirty() || !state.report })
    $('afPreview').hidden = false
    document.body.style.overflow = 'hidden'
    $('afPreviewClose').focus()
  }
  function closePreview () { $('afPreview').hidden = true; document.body.style.overflow = '' }

  // ── Start ───────────────────────────────────────────────────
  function wire () {
    const form = $('afForm')
    form.addEventListener('input', onInput)
    form.addEventListener('change', function (e) {
      if (e.target.id === 'fCase') {
        state.link.report_id = e.target.value
        state.link.victim = ''
        syncVictims()
        const c = state.cases.find((x) => String(x.id) === String(state.link.report_id))
        if (c && c.victims.length === 1) {
          state.link.victim = c.victims[0].name; $('fVictim').value = state.link.victim
          if (!state.content.patient.name) { state.content.patient.name = c.victims[0].name; $('fPName').value = c.victims[0].name }
        }
        renderStatus()
      } else if (e.target.id === 'fVictim') {
        if (!state.content.patient.name && e.target.value) { state.content.patient.name = e.target.value; $('fPName').value = e.target.value }
      } else if (e.target.dataset.numbered != null) onInput(e)
    })
    form.addEventListener('click', onClick)
    form.addEventListener('submit', function (e) { e.preventDefault() })
    $('sbSave').addEventListener('click', function () { save() })
    $('sbPreview').addEventListener('click', preview)
    $('afPreviewClose').addEventListener('click', closePreview)
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save() }
      if (e.key === 'Escape' && !$('afPreview').hidden) closePreview()
    })
    $('sbCopy').addEventListener('click', async function () {
      const ok = await ML.copy(ML.shareUrl(state.report.public_key))
      ML.toast(ok ? 'Share link copied' : 'Could not copy the link', ok ? '' : 'error')
    })
    $('sbRelink').addEventListener('click', async function () {
      const ok = await ML.confirmBox({ title: 'Make a new share link?', text: 'The current link will stop working straight away. Anyone who needs the report will need the new link.', ok: 'Make new link', danger: true })
      if (!ok) return
      try {
        const d = await ML.api('POST', 'relink', {}, { id: state.id })
        state.report.public_key = d.public_key
        renderShare(); loadHistory(); ML.toast('New share link made')
      } catch (e) { ML.toast(e.message, 'error') }
    })
    $('sbDelete').addEventListener('click', async function () {
      const ok = await ML.confirmBox({ title: 'Delete this autopsy report?', html: 'The report <b>' + esc(state.report.file_number || '') + '</b> will be removed from the archive and its share link will stop working.', ok: 'Delete report', danger: true })
      if (!ok) return
      try {
        await ML.api('POST', 'delete', {}, { id: state.id })
        state.savedSnap = snapshot()
        ML.toast('Report deleted')
        setTimeout(function () { location.href = '/medicolegal/autopsy' }, 700)
      } catch (e) { ML.toast(e.message, 'error') }
    })
    window.addEventListener('beforeunload', function (e) {
      if (isDirty()) { e.preventDefault(); e.returnValue = '' }
    })
    setInterval(function () { if (state.report && !state.saving) renderStatus() }, 30000)
  }

  async function init (lvl) {
    wire()
    try {
      if (state.id) {
        const data = await ML.api('GET', 'get', null, { id: state.id })
        state.report = data.report
        state.canEdit = data.report.can_edit === true
        state.content = normalize(data.report.content)
        state.seq = data.report.file_seq
        state.autoSeq = false
        state.link = { report_id: data.report.linked_report_id || '', victim: data.report.linked_victim || '' }
      } else {
        if (lvl < 2) { ML.toast('You can only read reports.', 'error'); setTimeout(() => { location.href = '/medicolegal/autopsy' }, 1200); return }
        state.canEdit = true
        state.content = blankContent()
      }
    } catch (e) {
      $('afLoading').innerHTML = esc(e.message) + '<div style="margin-top:14px"><a class="ml-btn" href="/medicolegal/autopsy">Back to all reports</a></div>'
      return
    }

    $('afLoading').hidden = true
    $('afSide').hidden = false
    setHeader()
    if (state.canEdit) {
      buildEditor()
      if (!state.id) fetchNextSeq()
      $('sbDangerPanel').hidden = !state.report
      // Lists for the form (not needed to start typing)
      ML.api('GET', 'cases').then(function (d) { state.cases = d.cases || []; renderCases() }).catch(function () {
        $('fCaseHint').textContent = 'Could not load CIB investigation reports right now.'
      })
      ML.api('GET', 'people').then(function (d) {
        $('doctorNames').innerHTML = (d.people || []).map((p) => '<option value="' + esc(p.name) + '">' + esc(p.rank || '') + '</option>').join('')
      }).catch(function () {})
    } else {
      buildReadOnly()
    }
    state.savedSnap = state.report ? snapshot() : ''
    renderStatus(); renderShare(); loadHistory()
  }

  ML.start({ onReady: function (lvl) { init(lvl) } })
})()
