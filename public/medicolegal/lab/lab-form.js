/* ══════════════════════════════════════════════════════════════
   LAB ANALYSIS REPORT — write / edit / view one report (Register 02)
   /medicolegal/lab/form          → new report
   /medicolegal/lab/form?id=<id>  → open a report
   People with "View" see the finished document + history only.
   Server: api/_lib/lab.js (checks access on every request).
   ══════════════════════════════════════════════════════════════ */
;(function () {
  'use strict'
  ML.setRegister('lab')
  const $ = (id) => document.getElementById(id)
  const esc = ML.esc
  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']
  const DIRECTOR_TITLE = 'Director of San Andreas Health Department'
  const FORENSIC_TITLE = 'Lab and Forensic'
  const TYPES = LabDoc.TYPES
  const RESULTS = LabDoc.RESULTS
  const FINGERS = ['Fingerprint (Thumb)', 'Fingerprint (Index finger)', 'Fingerprint (Middle finger)', 'Fingerprint (Ring finger)', 'Fingerprint (Little finger)']

  /** The usual methods for each analysis type (doctors can change them) */
  const METHODS = {
    dna: [
      ['Visual Inspection', '<p>The evidence was examined for visible biological stains under suitable forensic lighting.</p>'],
      ['Biological Swab Collection', '<p>Biological samples were collected from the evidence, and reference DNA samples were obtained for comparison.</p>'],
      ['Laboratory DNA Analysis', '<ul><li>Biological DNA extraction</li><li>PCR amplification</li><li>STR (Short Tandem Repeat) comparison</li><li>Comparative DNA profiling</li></ul>'],
    ],
    fingerprint: [
      ['Visual Inspection', '<p>The evidence was examined thoroughly under suitable forensic lighting to find possible latent fingerprints.</p>'],
      ['Fingerprint Lifting', '<p>The evidence was photographed with forensic scale documentation, then suitable development and lifting techniques were used to recover and preserve the latent prints for comparison.</p>'],
      ['Comparative Analysis', '<p>The recovered prints were compared with reference fingerprint samples.</p>'],
    ],
    blood: [
      ['Visual Inspection', '<p>The evidence was examined for stains resembling blood.</p>'],
      ['Presumptive Blood Test', '<p>A presumptive test was carried out on the stain.</p>'],
      ['Confirmatory Test', '<p>The stain was confirmed as human blood and prepared for DNA analysis.</p>'],
    ],
    hair: [
      ['Microscopic Examination', '<p>The hair strands were examined under the microscope for colour, shape and structure.</p>'],
      ['Root Analysis', '<p>Strands with roots were selected for DNA analysis.</p>'],
      ['Comparison', '<p>The strands were compared with reference samples.</p>'],
    ],
    saliva: [
      ['Visual & Light Screening', '<p>The area was screened with forensic lighting for possible saliva.</p>'],
      ['Amylase Test', '<p>A presumptive test for saliva was carried out.</p>'],
      ['DNA Extraction & Profiling', '<p>DNA was extracted from the sample and profiled for comparison.</p>'],
    ],
    weapon: [
      ['Visual Inspection', '<p>The weapon was examined for damage, markings and traces.</p>'],
      ['Serial Number Check', '<p>The serial number was recorded and checked.</p>'],
      ['Ballistic Comparison', '<p>Test firing and comparison of projectiles and casings.</p>'],
    ],
    toxicology: [
      ['Sample Collection', '<p>Samples were collected and sealed for testing.</p>'],
      ['Screening Test', '<p>A screening test was carried out for common substances.</p>'],
      ['Confirmatory Analysis', '<p>Positive results were confirmed by laboratory analysis.</p>'],
    ],
  }

  const state = {
    id: new URLSearchParams(location.search).get('id') || '',
    report: null, content: null, seq: null, autoSeq: true,
    link: { report_id: '', autopsy_id: '' },
    cases: [], autopsies: [],
    savedSnap: '', saving: false, canEdit: false, pads: {},
  }

  // ── Helpers ─────────────────────────────────────────────────
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') }
  const uid = () => Math.random().toString(36).slice(2, 10)
  const clone = (x) => JSON.parse(JSON.stringify(x))
  function getPath (obj, path) { return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj) }
  function setPath (obj, path, v) {
    const ks = path.split('.'); let o = obj
    for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null) o[ks[i]] = {}; o = o[ks[i]] }
    o[ks[ks.length - 1]] = v
  }
  const isUrl = (u) => /^https:\/\/[^\s"'<>\\]+$/i.test(String(u || ''))

  function blankContent () {
    const me = sessionStorage.getItem('cib_name') || ''
    return {
      title: '', types: [], place: 'Los Santos', report_date: today(),
      lab: { date: today(), time: '', location: 'Los Santos Medical Service', examiners: [{ name: me, role: FORENSIC_TITLE }] },
      evidence: [], exams: [], results: [],
      conclusion: { examiner: me, date: today(), time: '', text: '' },
      attachments: { intro: '', photos: [] },
      certificate: { forensic: { name: me, title: FORENSIC_TITLE, signature: '' }, director: { name: '', title: DIRECTOR_TITLE, signature: '' } },
      addendum: '',
    }
  }
  function blankExam () {
    return { id: uid(), title: '', evidence_ids: [], info: { type: '', condition: 'Secured in sealed evidence packaging', purpose: '' }, methods: [], findings: '', conclusion: '', remarks: '', comparison: { person: '', rows: [] } }
  }
  function normalize (c) {
    const b = blankContent()
    c = c && typeof c === 'object' ? clone(c) : {}
    const out = Object.assign({}, b, c)
    out.lab = Object.assign({}, b.lab, c.lab || {})
    out.conclusion = Object.assign({}, b.conclusion, c.conclusion || {})
    out.attachments = Object.assign({}, b.attachments, c.attachments || {})
    out.certificate = Object.assign({}, b.certificate, c.certificate || {})
    out.certificate.forensic = Object.assign({}, b.certificate.forensic, (c.certificate || {}).forensic || {})
    out.certificate.director = Object.assign({}, b.certificate.director, (c.certificate || {}).director || {})
    ;['types', 'evidence', 'exams', 'results'].forEach((k) => { if (!Array.isArray(out[k])) out[k] = [] })
    if (!Array.isArray(out.lab.examiners)) out.lab.examiners = []
    if (!Array.isArray(out.attachments.photos)) out.attachments.photos = []
    out.evidence.forEach((e) => { if (!e.id) e.id = uid() })
    out.exams = out.exams.map((x) => {
      const y = Object.assign(blankExam(), x)
      y.info = Object.assign({ type: '', condition: '', purpose: '' }, x.info || {})
      y.comparison = Object.assign({ person: '', rows: [] }, x.comparison || {})
      if (!Array.isArray(y.methods)) y.methods = []
      if (!Array.isArray(y.evidence_ids)) y.evidence_ids = []
      if (!Array.isArray(y.comparison.rows)) y.comparison.rows = []
      return y
    })
    return out
  }

  function fileParts () {
    const d = state.content.lab.date || state.content.report_date || today()
    return { year: Number(d.slice(0, 4)), month: Number(d.slice(5, 7)) }
  }
  function fileNumberText () {
    const p = fileParts()
    return 'No.' + (state.seq || '—') + '/' + (ROMAN[p.month - 1] || '—') + '.SAHD-LAB/' + (p.year || '—')
  }
  const snapshot = () => JSON.stringify({ c: state.content, s: state.seq, l: state.link })
  const isDirty = () => state.canEdit && snapshot() !== state.savedSnap

  // ── Small building blocks ───────────────────────────────────
  function thumb (url) {
    return isUrl(url)
      ? '<img src="' + esc(url) + '" alt="" referrerpolicy="no-referrer" loading="lazy" onerror="this.parentNode.classList.add(\'bad\')"/><span class="af-ph-bad">Can’t load</span>'
      : '<span class="af-ph-empty">No picture</span>'
  }
  /** Compact picture field: thumbnail + link box + upload button */
  function photoField (path, value, label) {
    return '<div class="lf-pf">' +
      '<div class="af-ph-img lf-pf-thumb">' + thumb(value) + '</div>' +
      '<div class="lf-pf-f">' + (label ? '<span class="lf-pf-l">' + esc(label) + '</span>' : '') +
        '<div class="lf-pf-row"><input class="ml-input af-ph-url" data-k="' + path + '" maxlength="1500" placeholder="Picture link (https://…)" value="' + esc(value) + '" aria-label="' + esc((label || 'Picture') + ' link') + '"/>' +
        '<label class="ml-btn ml-btn-sm af-up lf-pf-up" title="Upload from computer" aria-label="Upload ' + esc(label || 'picture') + '">&#8679;<input type="file" accept="image/*" data-pfup="' + path + '" hidden/></label></div>' +
        '<div class="af-ph-warn" hidden></div></div></div>'
  }
  function rtHost (path, placeholder, label, small) {
    return '<div class="rt-host' + (small ? ' rt-host-small' : '') + '" data-rt="' + path + '" data-ph="' + esc(placeholder || '') + '" data-label="' + esc(label || '') + '"></div>'
  }
  function mountRT (root) {
    root.querySelectorAll('[data-rt]').forEach(function (el) {
      if (el.__rt) return
      const path = el.dataset.rt
      el.__rt = RT.mount(el, {
        value: getPath(state.content, path), placeholder: el.dataset.ph, label: el.dataset.label,
        small: el.classList.contains('rt-host-small'),
        onChange: function (v) { setPath(state.content, path, v); renderStatus() },
      })
    })
  }
  function photoWarning (url) {
    if (!url) return ''
    if (!isUrl(url)) return 'The link must start with https://'
    if (/(cdn\.discordapp\.com|media\.discordapp\.net)/i.test(url)) return 'Discord picture links stop working after about a day. Use Imgur, or upload the picture instead.'
    if (/drive\.google\.com|photos\.app\.goo\.gl|photos\.google\.com/i.test(url)) return 'Google Drive / Photos links usually do not show as pictures. Upload the picture instead.'
    return ''
  }
  function checkWarnings (root) {
    root.querySelectorAll('.af-ph-url').forEach(function (inp) {
      const w = inp.closest('.lf-pf, .af-ph').querySelector('.af-ph-warn')
      if (!w) return
      const msg = photoWarning(inp.value.trim()); w.textContent = msg; w.hidden = !msg
    })
  }
  let thumbTimer = null
  function onPhotoInput (inp) {
    checkWarnings(inp.closest('.lf-pf, .af-ph'))
    clearTimeout(thumbTimer)
    thumbTimer = setTimeout(function () {
      const box = inp.closest('.lf-pf, .af-ph').querySelector('.af-ph-img')
      if (box) { box.classList.remove('bad'); box.innerHTML = thumb(inp.value.trim()) }
    }, 400)
  }
  function shrink (file) {
    return new Promise(function (resolve, reject) {
      if (!/^image\//.test(file.type)) return reject(new Error((file.name || 'This file') + ' is not a picture.'))
      const url = URL.createObjectURL(file)
      const img = new Image()
      img.onload = function () {
        const scale = Math.min(1, 1600 / Math.max(img.width, img.height))
        const c = document.createElement('canvas')
        c.width = Math.max(1, Math.round(img.width * scale)); c.height = Math.max(1, Math.round(img.height * scale))
        const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height)
        URL.revokeObjectURL(url)
        let q = 0.82, out = c.toDataURL('image/jpeg', q)
        while (out.length > 2400000 && q > 0.45) { q -= 0.12; out = c.toDataURL('image/jpeg', q) }
        resolve(out)
      }
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('Could not read ' + (file.name || 'the picture') + '.')) }
      img.src = url
    })
  }
  async function uploadOne (file) { return (await ML.api('POST', 'upload', { data: await shrink(file) })).url }
  async function uploadFiles (files, onEach) {
    const list = Array.prototype.slice.call(files || [])
    if (!list.length) return
    ML.toast('Uploading ' + list.length + ' picture' + (list.length > 1 ? 's' : '') + '…')
    let ok = 0
    for (const f of list) {
      try { onEach(await uploadOne(f)); ok++ } catch (e) { ML.toast(e.message, 'error'); if (e.status === 503) break }
    }
    if (ok) ML.toast(ok + ' picture' + (ok > 1 ? 's' : '') + ' uploaded')
  }
  const delBtn = (path, label) => '<button type="button" class="af-x" data-del="' + path + '" title="Remove" aria-label="Remove ' + esc(label) + '">&times;</button>'

  // ── Rendering parts ─────────────────────────────────────────
  function renderTypes () {
    const on = state.content.types
    $('typesHost').innerHTML = Object.keys(TYPES).map((t) =>
      '<label class="lf-type' + (on.indexOf(t) >= 0 ? ' on' : '') + '"><input type="checkbox" data-type="' + t + '"' + (on.indexOf(t) >= 0 ? ' checked' : '') + '/> ' + esc(TYPES[t]) + '</label>').join('')
    const auto = LabDoc.titleOf({ types: on })
    $('fTitle').placeholder = auto
    $('fTitleAuto').textContent = state.content.title ? '' : '(automatic: ' + auto + ')'
  }

  function renderExaminers () {
    $('examinersHost').innerHTML = state.content.lab.examiners.map((e, i) => '<div class="af-row">' +
      '<input class="ml-input" data-k="lab.examiners.' + i + '.name" list="doctorNames" maxlength="120" placeholder="Examiner name" value="' + esc(e.name) + '" aria-label="Examiner ' + (i + 1) + ' name"/>' +
      '<input class="ml-input" data-k="lab.examiners.' + i + '.role" list="examinerRoles" maxlength="160" placeholder="Role, e.g. Lab and Forensic" value="' + esc(e.role) + '" aria-label="Examiner ' + (i + 1) + ' role"/>' +
      delBtn('lab.examiners.' + i, 'examiner ' + (i + 1)) + '</div>').join('') || '<div class="af-none">No examiners added.</div>'
  }

  function renderEvidence () {
    const ev = state.content.evidence
    $('evidenceHost').innerHTML = ev.length ? ev.map((e, i) => '<div class="lf-ev">' +
      '<div class="lf-ev-no">' + (i + 1) + '</div>' +
      '<div class="lf-ev-f">' +
        '<div class="lf-ev-top"><input class="ml-input mono lf-ev-code" data-k="evidence.' + i + '.code" maxlength="30" placeholder="Code (e.g. E-001)" value="' + esc(e.code) + '" aria-label="Evidence code"/>' +
        '<input class="ml-input lf-ev-name" data-k="evidence.' + i + '.name" maxlength="200" placeholder="Evidence, e.g. SwitchBlade A" value="' + esc(e.name) + '" aria-label="Evidence name"/></div>' +
        '<input class="ml-input" data-k="evidence.' + i + '.description" maxlength="600" placeholder="Description (optional), e.g. Blade with a blood-like stain" value="' + esc(e.description) + '" aria-label="Evidence description"/>' +
        photoField('evidence.' + i + '.photo', e.photo, 'Photo of the evidence (optional)') +
      '</div>' + delBtn('evidence.' + i, 'evidence ' + (i + 1)) + '</div>').join('')
      : '<div class="af-none">No evidence added yet.</div>'
    mountRT($('evidenceHost')); checkWarnings($('evidenceHost'))
  }

  function examHtml (x, i, n) {
    const p = 'exams.' + i
    const ev = state.content.evidence.filter((e) => e.name || e.code)
    const chips = ev.length ? ev.map((e) => '<label class="lf-chip' + (x.evidence_ids.indexOf(e.id) >= 0 ? ' on' : '') + '"><input type="checkbox" data-examev="' + i + ':' + e.id + '"' + (x.evidence_ids.indexOf(e.id) >= 0 ? ' checked' : '') + '/> ' + esc(e.name || e.code) + '</label>').join('')
      : '<span class="ml-hint">Add evidence in section 04 first.</span>'
    const types = state.content.types.filter((t) => METHODS[t])
    const methods = x.methods.map((m, j) => '<div class="lf-method">' +
      '<div class="lf-method-h"><input class="ml-input lf-method-t" data-k="' + p + '.methods.' + j + '.title" maxlength="160" placeholder="Method, e.g. Visual Inspection" value="' + esc(m.title) + '" aria-label="Method title"/>' +
      delBtn(p + '.methods.' + j, 'method ' + (j + 1)) + '</div>' +
      rtHost(p + '.methods.' + j + '.text', 'What was done', 'Method description', true) + '</div>').join('')
    const comp = x.comparison
    const rows = comp.rows.map((r, j) => '<div class="lf-cmp">' +
      '<div class="lf-cmp-no">' + (j + 1) + '</div>' +
      '<div class="lf-cmp-f"><input class="ml-input" data-k="' + p + '.comparison.rows.' + j + '.label" list="sampleLabels" maxlength="200" placeholder="Sample, e.g. Fingerprint (Thumb)" value="' + esc(r.label) + '" aria-label="Sample name"/>' +
        '<div class="lf-cmp-ph">' + photoField(p + '.comparison.rows.' + j + '.evidence_photo', r.evidence_photo, 'Evidence sample') +
        photoField(p + '.comparison.rows.' + j + '.reference_photo', r.reference_photo, 'Reference sample' + (comp.person ? ' (' + comp.person + ')' : '')) + '</div></div>' +
      delBtn(p + '.comparison.rows.' + j, 'sample ' + (j + 1)) + '</div>').join('')
    return '<div class="lf-exam" data-i="' + i + '">' +
      '<div class="af-block-h lf-exam-h"><span class="af-kind">Examination ' + (i + 1) + '</span>' +
        '<input class="af-block-title" data-k="' + p + '.title" maxlength="200" value="' + esc(x.title) + '" placeholder="Title, e.g. SwitchBlade A" aria-label="Examination title"/>' +
        '<div class="af-block-tools">' +
          '<button type="button" class="af-ic" data-xmove="' + i + ':-1"' + (i === 0 ? ' disabled' : '') + ' title="Move up" aria-label="Move examination up">&uarr;</button>' +
          '<button type="button" class="af-ic" data-xmove="' + i + ':1"' + (i === n - 1 ? ' disabled' : '') + ' title="Move down" aria-label="Move examination down">&darr;</button>' +
          '<button type="button" class="af-ic af-ic-del" data-xdel="' + i + '" title="Remove examination" aria-label="Remove examination">&times;</button>' +
        '</div></div>' +
      '<div class="af-block-b">' +
        '<div class="lf-sub">Evidence examined</div><div class="lf-chips">' + chips + '</div>' +
        '<div class="lf-sub">Evidence information</div>' +
        '<div class="ml-grid c3"><div><label class="ml-label">Type</label><input class="ml-input" data-k="' + p + '.info.type" maxlength="200" placeholder="e.g. SwitchBlade" value="' + esc(x.info.type) + '"/></div>' +
        '<div><label class="ml-label">Condition</label><input class="ml-input" data-k="' + p + '.info.condition" maxlength="300" value="' + esc(x.info.condition) + '"/></div>' +
        '<div><label class="ml-label">Purpose of examination</label><input class="ml-input" data-k="' + p + '.info.purpose" maxlength="400" placeholder="e.g. DNA identification and blood trace analysis" value="' + esc(x.info.purpose) + '"/></div></div>' +
        '<div class="lf-sub">Examination method</div>' + (methods || '<div class="af-none">No methods yet.</div>') +
        '<div class="lf-btnrow"><button type="button" class="ml-btn ml-btn-sm" data-addmethod="' + i + '">+ Add method</button>' +
          types.map((t) => '<button type="button" class="ml-btn ml-btn-sm ml-btn-ghost" data-presetmethods="' + i + ':' + t + '">+ Usual ' + esc(TYPES[t]) + ' methods</button>').join('') + '</div>' +
        '<div class="lf-sub">Findings</div>' + rtHost(p + '.findings', 'e.g. Human blood traces were found on SwitchBlade A.', 'Findings') +
        '<div class="lf-sub">Forensic conclusion</div>' + rtHost(p + '.conclusion', 'What the findings mean for the investigation', 'Forensic conclusion') +
        '<div class="lf-sub">Remarks <small>optional</small></div>' + rtHost(p + '.remarks', 'e.g. The results may be used as evidence in the criminal investigation.', 'Remarks', true) +
        '<div class="lf-sub">Sample comparison <small>optional — evidence sample next to the reference sample</small></div>' +
        '<div class="ml-grid c2"><div><label class="ml-label">Reference person</label><input class="ml-input" data-k="' + p + '.comparison.person" maxlength="160" placeholder="e.g. Florian Darwin" value="' + esc(comp.person) + '"/></div></div>' +
        '<div class="lf-cmps">' + rows + '</div>' +
        '<div class="lf-btnrow"><button type="button" class="ml-btn ml-btn-sm" data-addsample="' + i + '">+ Add sample</button>' +
        '<button type="button" class="ml-btn ml-btn-sm ml-btn-ghost" data-addfingers="' + i + '">+ Add 5 fingerprints</button></div>' +
      '</div></div>'
  }
  function renderExams () {
    const xs = state.content.exams
    $('examsHost').innerHTML = xs.length ? xs.map((x, i) => examHtml(x, i, xs.length)).join('')
      : '<div class="af-none af-none-big">No examinations yet. Add one for each evidence item that was checked.</div>'
    mountRT($('examsHost')); checkWarnings($('examsHost'))
  }

  function renderResults () {
    const persons = new Set()
    state.content.exams.forEach((x) => x.comparison.person && persons.add(x.comparison.person))
    $('resultsHost').innerHTML = (state.content.results.length ? state.content.results.map((r, i) => '<div class="lf-res">' +
      '<input class="ml-input" data-k="results.' + i + '.person" list="personList" maxlength="160" placeholder="Person or reference, e.g. Ankoow Alrex" value="' + esc(r.person) + '" aria-label="Person"/>' +
      '<select class="ml-select" data-k="results.' + i + '.result" aria-label="Result"><option value="">Result…</option>' + Object.keys(RESULTS).map((k) => '<option value="' + k + '"' + (r.result === k ? ' selected' : '') + '>' + esc(RESULTS[k]) + '</option>').join('') + '</select>' +
      '<input class="ml-input" data-k="results.' + i + '.certainty" maxlength="30" placeholder="Certainty, e.g. 99%" value="' + esc(r.certainty) + '" aria-label="Certainty"/>' +
      '<input class="ml-input" data-k="results.' + i + '.note" maxlength="400" placeholder="Note (optional)" value="' + esc(r.note) + '" aria-label="Note"/>' +
      delBtn('results.' + i, 'result ' + (i + 1)) + '</div>').join('') : '<div class="af-none">No results yet.</div>') +
      '<datalist id="personList">' + Array.from(persons).map((p) => '<option value="' + esc(p) + '"></option>').join('') + '</datalist>'
  }

  function renderAttachments () {
    const ph = state.content.attachments.photos
    $('attHost').innerHTML = ph.map((p, j) => '<div class="af-ph">' +
      '<div class="af-ph-img">' + thumb(p.url) + '</div>' +
      '<input class="ml-input af-ph-url" data-k="attachments.photos.' + j + '.url" maxlength="1500" placeholder="Paste the picture link (https://…)" value="' + esc(p.url) + '" aria-label="Picture link ' + (j + 1) + '"/>' +
      '<div class="af-ph-warn" hidden></div>' +
      '<input class="ml-input" data-k="attachments.photos.' + j + '.caption" maxlength="300" placeholder="Caption" value="' + esc(p.caption) + '" aria-label="Caption ' + (j + 1) + '"/>' +
      '<div class="af-ph-tools">' + delBtn('attachments.photos.' + j, 'photo ' + (j + 1)) + '</div></div>').join('')
    checkWarnings($('attHost'))
  }

  function renderCases () {
    const sel = $('fCase')
    let opts = '<option value="">— Not linked —</option>'
    let found = false
    state.cases.forEach((c) => {
      if (String(c.id) === String(state.link.report_id)) found = true
      opts += '<option value="' + esc(c.id) + '">' + esc((c.case_number || '—') + ' · ' + (c.case_title || 'Untitled case')) + '</option>'
    })
    if (state.link.report_id && !found && state.report) opts += '<option value="' + esc(state.link.report_id) + '">' + esc((state.report.linked_case_number || '—') + ' · ' + (state.report.linked_case_title || 'Linked case')) + '</option>'
    sel.innerHTML = opts; sel.value = state.link.report_id || ''
    // autopsy list — ones from the same case first
    const a = $('fAutopsy')
    const mine = state.autopsies.filter((x) => state.link.report_id && x.case_id === state.link.report_id)
    const rest = state.autopsies.filter((x) => mine.indexOf(x) < 0)
    const opt = (x) => '<option value="' + esc(x.id) + '">' + esc((x.patient_name || 'Unnamed') + ' · ' + (x.file_number || '')) + '</option>'
    let ao = '<option value="">— Not linked —</option>'
    if (mine.length) ao += '<optgroup label="From this CIB case">' + mine.map(opt).join('') + '</optgroup><optgroup label="Other autopsy reports">' + rest.map(opt).join('') + '</optgroup>'
    else ao += rest.map(opt).join('')
    if (state.link.autopsy_id && !state.autopsies.some((x) => x.id === state.link.autopsy_id) && state.report) ao += '<option value="' + esc(state.link.autopsy_id) + '">' + esc((state.report.linked_autopsy_patient || 'Linked') + ' · ' + (state.report.linked_autopsy_file || '')) + '</option>'
    a.innerHTML = ao; a.value = state.link.autopsy_id || ''
    // evidence from the case
    const c = state.cases.find((x) => String(x.id) === String(state.link.report_id))
    const fc = $('fFromCase')
    fc.hidden = !(c && c.evidence.length)
    fc.innerHTML = '<option value="">+ Add from the CIB case…</option>' + (c ? c.evidence.map((e, i) => '<option value="' + i + '">' + esc((e.code ? e.code + ' · ' : '') + e.name) + '</option>').join('') : '')
  }

  function fillStatic () {
    document.querySelectorAll('#afForm [data-k]').forEach(function (el) {
      if (el.closest('#examinersHost, #evidenceHost, #examsHost, #resultsHost, #attHost')) return
      const v = getPath(state.content, el.dataset.k); el.value = v == null ? '' : v
    })
    $('fSeq').value = state.seq || ''
  }

  function renderAll () {
    renderTypes(); renderExaminers(); renderEvidence(); renderExams(); renderResults(); renderAttachments(); fillStatic(); renderCases()
  }

  // ── Status / share / history (same as the autopsy register) ──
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
    $('sbLink').textContent = url.replace(/^https?:\/\//, ''); $('sbLink').title = url
    $('sbOpen').href = url
    $('sbRelink').hidden = !state.canEdit
  }
  async function loadHistory () {
    if (!state.id) { $('sbHistoryPanel').hidden = true; return }
    $('sbHistoryPanel').hidden = false
    try {
      const list = (await ML.api('GET', 'history', null, { id: state.id })).history || []
      const icon = { create: '✚', edit: '✎', delete: '✕', relink: '⟳' }
      const verb = { create: 'created the report', edit: 'edited', delete: 'deleted the report', relink: 'made a new share link' }
      $('sbHistory').innerHTML = list.length ? list.map(function (h) {
        const changes = (h.action === 'edit' && Array.isArray(h.changes)) ? h.changes : []
        const span = h.save_count > 1 && h.created_at !== h.updated_at
          ? ML.fmtDateTime(h.created_at) + ' – ' + new Date(h.updated_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
          : ML.fmtDateTime(h.updated_at)
        return '<li class="af-h-item a-' + esc(h.action) + '"><span class="af-h-ic" aria-hidden="true">' + (icon[h.action] || '•') + '</span>' +
          '<div class="af-h-body"><div><b>' + esc(h.actor_name || h.actor_badge || 'Someone') + '</b> ' + esc(verb[h.action] || h.action) +
          (h.save_count > 1 ? ' <span class="af-h-saves">' + h.save_count + ' saves</span>' : '') + '</div>' +
          (changes.length ? '<ul>' + changes.slice(0, 6).map((c) => '<li>' + esc(c) + '</li>').join('') + (changes.length > 6 ? '<li class="af-h-more">+' + (changes.length - 6) + ' more</li>' : '') + '</ul>' : '') +
          '<time title="' + esc(new Date(h.updated_at).toString()) + '">' + esc(span) + '</time></div></li>'
      }).join('') : '<li class="af-h-empty">No changes recorded yet.</li>'
    } catch (e) { $('sbHistory').innerHTML = '<li class="af-h-empty">' + esc(e.message) + '</li>' }
  }
  function setHeader () {
    const r = state.report
    if (!r) { document.title = 'New Lab Analysis Report — Medicolegal Archive'; return }
    const t = r.title || 'Lab Analysis Report'
    $('afTitle').textContent = t.replace(/\b\w+/g, (w) => w[0] + w.slice(1).toLowerCase())
    $('afKicker').textContent = r.file_number || ''
    $('afCrumb').textContent = r.file_number || 'Report'
    $('afSub').textContent = 'Written by ' + (r.created_by_name || r.created_by || '—') + ' · ' + ML.fmtDateTime(r.created_at) +
      (r.evidence_names ? ' · Evidence: ' + r.evidence_names : '')
    document.title = (r.file_number || 'Lab report') + ' — Lab Analysis Reports'
  }
  function docData (draft) {
    const c = state.cases.find((x) => String(x.id) === String(state.link.report_id)) || {}
    const a = state.autopsies.find((x) => x.id === state.link.autopsy_id) || {}
    const r = state.report || {}
    return {
      file_number: fileNumberText(), content: state.content,
      linked_case_number: c.case_number || (state.link.report_id === r.linked_report_id ? r.linked_case_number : ''),
      linked_case_title: c.case_title || (state.link.report_id === r.linked_report_id ? r.linked_case_title : ''),
      linked_autopsy_file: a.file_number || (state.link.autopsy_id === r.linked_autopsy_id ? r.linked_autopsy_file : ''),
      linked_autopsy_patient: a.patient_name || (state.link.autopsy_id === r.linked_autopsy_id ? r.linked_autopsy_patient : ''),
    }
  }

  // ── Events ──────────────────────────────────────────────────
  function onInput (e) {
    const el = e.target
    if (el.id === 'fSeq') {
      const n = parseInt(el.value, 10)
      state.seq = Number.isInteger(n) && n > 0 ? n : null
      state.autoSeq = !el.value
      if (state.autoSeq && !state.id) fetchNextSeq()
      return renderStatus()
    }
    if (el.dataset.type) {
      const t = el.dataset.type, list = state.content.types
      const i = list.indexOf(t)
      if (el.checked && i < 0) list.push(t); if (!el.checked && i >= 0) list.splice(i, 1)
      renderTypes(); renderExams(); return renderStatus()
    }
    if (el.dataset.examev) {
      const [i, id] = el.dataset.examev.split(':')
      const x = state.content.exams[+i], k = x.evidence_ids.indexOf(id)
      if (el.checked && k < 0) x.evidence_ids.push(id); if (!el.checked && k >= 0) x.evidence_ids.splice(k, 1)
      if (el.checked && !x.title) { const ev = state.content.evidence.find((v) => v.id === id); if (ev) { x.title = ev.name; const ti = document.querySelector('[data-k="exams.' + i + '.title"]'); if (ti) ti.value = x.title } }
      el.parentNode.classList.toggle('on', el.checked)
      return renderStatus()
    }
    const k = el.dataset.k
    if (!k) return
    setPath(state.content, k, el.value)
    if (el.classList.contains('af-ph-url')) onPhotoInput(el)
    if (k === 'title') renderTypes()
    if ((k === 'lab.date' || k === 'report_date') && state.autoSeq && !state.id) fetchNextSeq()
    if (/^evidence\.\d+\.(name|code)$/.test(k)) refreshExamChips()
    if (/^exams\.\d+\.comparison\.person$/.test(k)) renderResultsDatalist()
    renderStatus()
  }
  function refreshExamChips () {
    clearTimeout(refreshExamChips.t)
    refreshExamChips.t = setTimeout(function () {
      state.content.exams.forEach(function (x, i) {
        const host = document.querySelector('.lf-exam[data-i="' + i + '"] .lf-chips')
        if (!host) return
        const ev = state.content.evidence.filter((e) => e.name || e.code)
        host.innerHTML = ev.length ? ev.map((e) => '<label class="lf-chip' + (x.evidence_ids.indexOf(e.id) >= 0 ? ' on' : '') + '"><input type="checkbox" data-examev="' + i + ':' + e.id + '"' + (x.evidence_ids.indexOf(e.id) >= 0 ? ' checked' : '') + '/> ' + esc(e.name || e.code) + '</label>').join('') : '<span class="ml-hint">Add evidence in section 04 first.</span>'
      })
    }, 350)
  }
  function renderResultsDatalist () {
    const persons = new Set(); state.content.exams.forEach((x) => x.comparison.person && persons.add(x.comparison.person))
    const dl = $('personList'); if (dl) dl.innerHTML = Array.from(persons).map((p) => '<option value="' + esc(p) + '"></option>').join('')
  }
  function rerenderFor (path) {
    if (path.startsWith('lab.examiners')) renderExaminers()
    else if (path.startsWith('evidence')) { renderEvidence(); state.content.exams.forEach((x) => { x.evidence_ids = x.evidence_ids.filter((id) => state.content.evidence.some((e) => e.id === id)) }); renderExams() }
    else if (path.startsWith('exams')) renderExams()
    else if (path.startsWith('results')) renderResults()
    else if (path.startsWith('attachments')) renderAttachments()
  }
  function focusIn (sel) { const el = document.querySelector(sel); if (el) el.focus() }

  function onClick (e) {
    const t = e.target.closest('button')
    if (!t) return
    const c = state.content
    const d = t.dataset
    if (d.add === 'examiner') { c.lab.examiners.push({ name: '', role: FORENSIC_TITLE }); renderExaminers(); focusIn('#examinersHost .af-row:last-child input') }
    else if (d.add === 'evidence') { c.evidence.push({ id: uid(), code: '', name: '', description: '', photo: '' }); renderEvidence(); refreshExamChips(); focusIn('#evidenceHost .lf-ev:last-child .lf-ev-name') }
    else if (d.add === 'exam') {
      const x = blankExam()
      const used = new Set([].concat.apply([], c.exams.map((y) => y.evidence_ids)))
      const free = c.evidence.filter((ev) => !used.has(ev.id) && (ev.name || ev.code))
      if (free.length) { x.evidence_ids = [free[0].id]; x.title = free[0].name || free[0].code; x.info.type = free[0].name || '' }
      const types = c.types.filter((ty) => METHODS[ty])
      types.forEach((ty) => METHODS[ty].forEach((m) => x.methods.push({ title: m[0], text: m[1] })))
      if (c.types.indexOf('dna') >= 0) x.info.purpose = 'DNA identification and blood trace analysis'
      else if (c.types.indexOf('fingerprint') >= 0) x.info.purpose = 'Fingerprint identification'
      c.exams.push(x); renderExams()
      const el = document.querySelector('.lf-exam[data-i="' + (c.exams.length - 1) + '"]')
      if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); el.classList.add('af-flash') }
    }
    else if (d.add === 'result') {
      const persons = c.exams.map((x) => x.comparison.person).filter(Boolean)
      const taken = new Set(c.results.map((r) => r.person))
      c.results.push({ person: persons.find((p) => !taken.has(p)) || '', result: 'match', certainty: '', note: '' })
      renderResults(); focusIn('#resultsHost .lf-res:last-child input')
    }
    else if (d.add === 'attphoto') { c.attachments.photos.push({ url: '', caption: '' }); renderAttachments(); focusIn('#attHost .af-ph:last-child .af-ph-url') }
    else if (d.del) {
      const parts = d.del.split('.'); const idx = +parts.pop()
      getPath(c, parts.join('.')).splice(idx, 1)
      rerenderFor(d.del)
    }
    else if (d.addmethod != null) { c.exams[+d.addmethod].methods.push({ title: '', text: '' }); renderExams(); focusIn('.lf-exam[data-i="' + d.addmethod + '"] .lf-method:last-child .lf-method-t') }
    else if (d.presetmethods) {
      const [i, ty] = d.presetmethods.split(':')
      const x = c.exams[+i]
      METHODS[ty].forEach((m) => { if (!x.methods.some((y) => y.title === m[0])) x.methods.push({ title: m[0], text: m[1] }) })
      renderExams()
    }
    else if (d.addsample != null) { c.exams[+d.addsample].comparison.rows.push({ label: '', evidence_photo: '', reference_photo: '' }); renderExams() }
    else if (d.addfingers != null) {
      const rows = c.exams[+d.addfingers].comparison.rows
      FINGERS.forEach((f) => { if (!rows.some((r) => r.label === f)) rows.push({ label: f, evidence_photo: '', reference_photo: '' }) })
      renderExams()
    }
    else if (d.xmove) {
      const [i, dd] = d.xmove.split(':').map(Number), j = i + dd
      if (j < 0 || j >= c.exams.length) return
      const tmp = c.exams[i]; c.exams[i] = c.exams[j]; c.exams[j] = tmp
      renderExams()
    }
    else if (d.xdel != null) {
      const i = +d.xdel, x = c.exams[i]
      ML.confirmBox({ title: 'Remove this examination?', text: '“' + (x.title || 'Examination ' + (i + 1)) + '” and everything in it will be removed when you save.', ok: 'Remove', danger: true })
        .then((ok) => { if (ok) { c.exams.splice(i, 1); renderExams(); renderStatus() } })
      return
    }
    else return
    renderStatus()
  }

  async function fetchNextSeq () {
    try {
      const d = await ML.api('GET', 'next', null, { year: fileParts().year })
      if (state.autoSeq) { state.seq = d.next; $('fSeq').placeholder = 'auto · ' + d.next; renderStatus() }
    } catch (_) {}
  }

  // ── Saving ──────────────────────────────────────────────────
  async function save (force) {
    if (state.saving || !state.canEdit) return
    if (state.report && !isDirty()) { ML.toast('Nothing new to save'); return }
    state.saving = true; renderStatus()
    const payload = {
      content: state.content, file_seq: state.seq,
      link: { report_id: state.link.report_id || '', autopsy_id: state.link.autopsy_id || '' },
      base_updated_at: state.report ? state.report.updated_at : undefined, force: force === true,
    }
    try {
      let data
      if (!state.report) {
        data = await ML.api('POST', 'create', payload)
        state.id = data.report.id
        history.replaceState(null, '', '/medicolegal/lab/form?id=' + encodeURIComponent(state.id))
        ML.toast('Report saved — ' + data.report.file_number)
      } else {
        data = await ML.api('POST', 'update', payload, { id: state.id })
        ML.toast(data.unchanged ? 'Nothing new to save' : 'Changes saved')
      }
      state.report = data.report; state.seq = data.report.file_seq; state.autoSeq = false
      $('fSeq').value = state.seq || ''
      state.savedSnap = snapshot()
      setHeader(); renderShare(); loadHistory()
      $('sbDangerPanel').hidden = !state.canEdit
      $('impBody').hidden = true; $('impToggle').hidden = false; $('impToggle').textContent = 'Show'
    } catch (e) {
      if (e.status === 409 && e.data && e.data.code === 'CHANGED_BY_OTHER') {
        state.saving = false; renderStatus()
        const ok = await ML.confirmBox({ title: 'Someone else saved this report', text: e.message + ' To keep their work, choose “Cancel”, copy anything you typed, then reload the page.', ok: 'Save mine anyway', danger: true })
        if (ok) return save(true)
        return
      }
      ML.toast(e.message, 'error')
    } finally { state.saving = false; renderStatus() }
  }

  function preview () {
    $('afPreviewBody').innerHTML = LabDoc.render(docData(), { draft: isDirty() || !state.report })
    AutopsyDoc.lightbox($('afPreviewBody'))
    $('afPreview').hidden = false; document.body.style.overflow = 'hidden'; $('afPreviewClose').focus()
  }
  function closePreview () { $('afPreview').hidden = true; document.body.style.overflow = '' }

  // ── Import ──────────────────────────────────────────────────
  function impStatus (msg, busy) {
    $('impStatus').hidden = !msg
    $('impStatus').innerHTML = msg ? (busy ? '<span class="ml-spin af-imp-spin"></span>' : '') + esc(msg) : ''
  }
  function dataUrlToFile (u) {
    const m = /^data:([^;]+);base64,(.*)$/.exec(u)
    const bin = atob(m[2]); const a = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i)
    return new File([a], 'picture', { type: m[1] })
  }
  function hasTyped () {
    const c = state.content
    return c.evidence.length > 0 || c.exams.length > 0 || c.results.length > 0 || !!String(c.conclusion.text || '').trim()
  }
  async function runImport (getResult) {
    if (hasTyped()) {
      const ok = await ML.confirmBox({ title: 'Replace what is in the form?', text: 'Importing fills the form from the document and replaces what is there now. You can undo it straight after.', ok: 'Import and replace' })
      if (!ok) return
    }
    impStatus('Reading the document…', true); $('impResult').hidden = true
    let r
    try { r = await getResult() } catch (e) { impStatus(''); ML.toast(e.message, 'error'); return }
    const before = { content: clone(state.content), seq: state.seq, autoSeq: state.autoSeq, link: Object.assign({}, state.link) }
    const c = normalize(r.content)
    ;['forensic', 'director'].forEach((k) => { c.certificate[k].signature = state.content.certificate[k].signature || '' })
    if (!c.certificate.forensic.title) c.certificate.forensic.title = FORENSIC_TITLE
    if (!c.certificate.director.title) c.certificate.director.title = DIRECTOR_TITLE
    state.content = c
    if (r.file_seq) { state.seq = r.file_seq; state.autoSeq = false } else if (!state.id) { state.autoSeq = true; fetchNextSeq() }
    const found = r.found.slice(), warnings = r.warnings.slice()
    // link the autopsy report automatically when a result names its patient
    if (!state.link.autopsy_id) {
      const names = c.results.map((x) => (x.person || '').toLowerCase()).filter(Boolean)
      const hit = state.autopsies.find((a) => a.patient_name && names.indexOf(a.patient_name.toLowerCase()) >= 0)
      if (hit) { state.link.autopsy_id = hit.id; if (hit.case_id && !state.link.report_id) state.link.report_id = hit.case_id; found.push('Linked to autopsy report of ' + hit.patient_name) }
    }
    renderAll(); refreshStaticRT(); renderStatus()
    if (r.images.length) {
      impStatus('Uploading ' + r.images.length + ' picture' + (r.images.length > 1 ? 's' : '') + ' from the document…', true)
      let failed = 0
      for (const im of r.images) {
        try { setPath(state.content, im.path, await uploadOne(dataUrlToFile(im.dataUrl))) }
        catch (e) { failed++; if (e.status === 503) { warnings.push('Pictures could not be added: photo uploads are not switched on yet. Add them by link instead.'); break } }
      }
      if (failed && !warnings.some((w) => /photo uploads/.test(w))) warnings.push(failed + ' picture(s) could not be uploaded.')
      state.content.attachments.photos = state.content.attachments.photos.filter((p) => p.url)
      renderAll()
    }
    impStatus('')
    $('impResult').hidden = false
    $('impResult').innerHTML = '<div class="af-imp-ok"><b>Imported from ' + (r.source === 'pdf' ? 'PDF' : 'the document') + '.</b> Check every part below, then save.</div>' +
      '<ul class="af-imp-found">' + found.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>' +
      (warnings.length ? '<div class="af-imp-warn"><b>Please check:</b><ul>' + warnings.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></div>' : '') +
      '<button type="button" class="ml-btn ml-btn-sm" id="impUndo">Undo import</button>'
    $('impUndo').onclick = function () {
      state.content = before.content; state.seq = before.seq; state.autoSeq = before.autoSeq; state.link = before.link
      renderAll(); refreshStaticRT(); renderStatus(); $('impResult').hidden = true; ML.toast('Import undone')
    }
    ML.toast('Report imported — please check it')
  }
  function refreshStaticRT () {
    document.querySelectorAll('#afForm [data-rt]').forEach(function (el) {
      if (el.closest('#examsHost, #evidenceHost') || !el.__rt) return
      el.__rt.setValue(getPath(state.content, el.dataset.rt))
    })
    ;['forensic', 'director'].forEach((k) => { if (state.pads[k]) state.pads[k].setValue(state.content.certificate[k].signature) })
  }

  // ── Start ───────────────────────────────────────────────────
  function wire () {
    const form = $('afForm')
    form.addEventListener('input', onInput)
    form.addEventListener('change', function (e) {
      const el = e.target
      if (el.type === 'file' && (el.dataset.pfup || el.id === 'attUpload')) {
        const files = el.files
        if (el.dataset.pfup) {
          const path = el.dataset.pfup
          uploadFiles([files[0]], (url) => { setPath(state.content, path, url); rerenderFor(path); renderStatus() })
        } else {
          uploadFiles(files, (url) => {
            const empty = state.content.attachments.photos.find((p) => !String(p.url || '').trim())
            if (empty) empty.url = url; else state.content.attachments.photos.push({ url: url, caption: '' })
            renderAttachments(); renderStatus()
          })
        }
        el.value = ''; return
      }
      if (el.id === 'fCase') { state.link.report_id = el.value; renderCases(); return renderStatus() }
      if (el.id === 'fAutopsy') { state.link.autopsy_id = el.value; return renderStatus() }
      if (el.id === 'fFromCase') {
        const cs = state.cases.find((x) => String(x.id) === String(state.link.report_id))
        const ev = cs && cs.evidence[+el.value]
        if (ev && !state.content.evidence.some((x) => x.code && x.code === ev.code && x.name === ev.name)) {
          state.content.evidence.push({ id: uid(), code: ev.code, name: ev.name, description: ev.summary.slice(0, 600), photo: ev.photo || '' })
          renderEvidence(); refreshExamChips(); renderStatus(); ML.toast('Added ' + (ev.code || ev.name))
        }
        el.value = ''; return
      }
      if (el.tagName === 'SELECT' && el.dataset.k) onInput(e)
    })
    form.addEventListener('click', onClick)
    form.addEventListener('submit', (e) => e.preventDefault())
    $('sbSave').addEventListener('click', () => save())
    $('sbPreview').addEventListener('click', preview)
    $('afPreviewClose').addEventListener('click', closePreview)
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save() }
      if (e.key === 'Escape' && !$('afPreview').hidden && !document.querySelector('.ad-lb')) closePreview()
    })
    $('sbCopy').addEventListener('click', async function () {
      const ok = await ML.copy(ML.shareUrl(state.report.public_key))
      ML.toast(ok ? 'Share link copied' : 'Could not copy the link', ok ? '' : 'error')
    })
    $('sbRelink').addEventListener('click', async function () {
      const ok = await ML.confirmBox({ title: 'Make a new share link?', text: 'The current link will stop working straight away. Anyone who needs the report will need the new link.', ok: 'Make new link', danger: true })
      if (!ok) return
      try { const d = await ML.api('POST', 'relink', {}, { id: state.id }); state.report.public_key = d.public_key; renderShare(); loadHistory(); ML.toast('New share link made') }
      catch (e) { ML.toast(e.message, 'error') }
    })
    $('sbDelete').addEventListener('click', async function () {
      const ok = await ML.confirmBox({ title: 'Delete this lab report?', html: 'The report <b>' + esc(state.report.file_number || '') + '</b> will be removed from the archive and its share link will stop working.', ok: 'Delete report', danger: true })
      if (!ok) return
      try { await ML.api('POST', 'delete', {}, { id: state.id }); state.savedSnap = snapshot(); ML.toast('Report deleted'); setTimeout(() => { location.href = '/medicolegal/lab' }, 700) }
      catch (e) { ML.toast(e.message, 'error') }
    })
    $('impFile').addEventListener('change', function () { const f = this.files[0]; this.value = ''; if (f) runImport(() => LabImport.fromFile(f)) })
    $('impGo').addEventListener('click', function () {
      const u = $('impUrl').value.trim()
      if (!u) { ML.toast('Paste a Google Docs link first, or choose a file.', 'error'); $('impUrl').focus(); return }
      runImport(() => LabImport.fromGoogleDoc(u))
    })
    $('impUrl').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('impGo').click() } })
    $('impToggle').addEventListener('click', function () { const open = $('impBody').hidden; $('impBody').hidden = !open; this.textContent = open ? 'Hide' : 'Show' })
    window.addEventListener('beforeunload', (e) => { if (isDirty()) { e.preventDefault(); e.returnValue = '' } })
    setInterval(() => { if (state.report && !state.saving) renderStatus() }, 30000)
  }

  async function init (lvl) {
    wire()
    try {
      if (state.id) {
        const data = await ML.api('GET', 'get', null, { id: state.id })
        state.report = data.report
        state.canEdit = data.report.can_edit === true
        state.content = normalize(data.report.content)
        state.seq = data.report.file_seq; state.autoSeq = false
        state.link = { report_id: data.report.linked_report_id || '', autopsy_id: data.report.linked_autopsy_id || '' }
      } else {
        if (lvl < 2) { ML.toast('You can only read reports.', 'error'); setTimeout(() => { location.href = '/medicolegal/lab' }, 1200); return }
        state.canEdit = true
        state.content = blankContent()
      }
    } catch (e) {
      $('afLoading').innerHTML = esc(e.message) + '<div style="margin-top:14px"><a class="ml-btn" href="/medicolegal/lab">Back to all reports</a></div>'
      return
    }
    $('afLoading').hidden = true
    $('afSide').hidden = false
    setHeader()
    if (state.canEdit) {
      $('afForm').hidden = false
      renderAll()
      mountRT($('afForm'))
      ;['forensic', 'director'].forEach(function (k) {
        state.pads[k] = SigPad.mount(document.querySelector('[data-pad="' + k + '"]'), {
          value: state.content.certificate[k].signature,
          onChange: function (v) { state.content.certificate[k].signature = v; renderStatus() },
        })
      })
      if (!state.id) fetchNextSeq()
      if (state.id) { $('impBody').hidden = true; $('impToggle').hidden = false }
      $('sbDangerPanel').hidden = !state.report
      ML.api('GET', 'cases').then((d) => { state.cases = d.cases || []; renderCases() }).catch(() => { $('fCaseHint').textContent = 'Could not load CIB investigation reports right now.' })
      ML.api('GET', 'autopsies').then((d) => { state.autopsies = d.autopsies || []; renderCases() }).catch(() => {})
      ML.api('GET', 'people').then((d) => { $('doctorNames').innerHTML = (d.people || []).map((p) => '<option value="' + esc(p.name) + '">' + esc(p.rank || '') + '</option>').join('') }).catch(() => {})
    } else {
      $('afForm').hidden = true
      $('afReadOnly').hidden = false
      $('afReadOnly').innerHTML = '<div class="af-ro-note">You can read this report. Only Medicolegal staff with edit access can change it.</div>' +
        LabDoc.render(Object.assign({}, state.report, { autopsy_link: '' }))
      AutopsyDoc.lightbox($('afReadOnly'))
      $('sbEditBtns').hidden = true
    }
    state.savedSnap = state.report ? snapshot() : ''
    renderStatus(); renderShare(); loadHistory()
  }

  ML.start({ onReady: (lvl) => init(lvl) })
})()
