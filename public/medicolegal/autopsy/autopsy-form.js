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
    { group: 'Photos', key: 'photos', kind: 'photos', title: 'Photographs' },
    { group: 'Photos', key: 'imaging', kind: 'photos', title: 'Imaging (MRI / X-ray / CT)' },
    { group: 'Photos', key: 'scene', kind: 'photos', title: 'Crime Scene Photographs' },
    { group: 'Photos', key: 'body', kind: 'photos', title: 'Body Photographs' },
  ]
  const KIND_LABEL = { wounds: 'Wound table', items: 'List', text: 'Text', photos: 'Photos' }
  const openPhotoRows = new Set()   // wound rows whose photo box is open ("block:row")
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

  function rtHost (path, placeholder, label, small) {
    return '<div class="rt-host' + (small ? ' rt-host-small' : '') + '" data-rt="' + path + '" data-ph="' + esc(placeholder || '') + '" data-label="' + esc(label || '') + '"></div>'
  }
  function thumb (url) {
    return isUrl(url)
      ? '<img src="' + esc(url) + '" alt="" referrerpolicy="no-referrer" loading="lazy" onerror="this.parentNode.classList.add(\'bad\')"/><span class="af-ph-bad">Can’t load this picture</span>'
      : '<span class="af-ph-empty">No picture yet</span>'
  }
  function isUrl (u) { return /^https:\/\/[^\s"'<>\\]+$/i.test(String(u || '')) }

  function blockHtml (b, i, n) {
    const p = 'blocks.' + i
    let body = ''
    if (b.kind === 'wounds') {
      const exit = b.variant === 'exit'
      const cols = exit ? 5 : 6
      body = '<div class="af-wt-wrap"><table class="af-wt"><thead><tr><th>Wound</th>' + (exit ? '' : '<th>Location</th>') + '<th>Size</th><th>Notes <small>optional</small></th><th>Photo</th><th></th></tr></thead><tbody>' +
        b.rows.map(function (r, j) {
          const key = i + ':' + j
          const open = openPhotoRows.has(key)
          const phBtn = isUrl(r.photo)
            ? '<button type="button" class="af-ph-mini" data-photorow="' + key + '" title="Change photo" aria-label="Photo for ' + esc(r.code || 'wound') + '"><img src="' + esc(r.photo) + '" alt="" referrerpolicy="no-referrer"/></button>'
            : '<button type="button" class="ml-btn ml-btn-sm af-ph-add" data-photorow="' + key + '" aria-expanded="' + open + '">+ Photo</button>'
          let row = '<tr>' +
            '<td><input class="ml-input mono af-code" data-k="' + p + '.rows.' + j + '.code" maxlength="20" value="' + esc(r.code) + '" aria-label="Wound code"/></td>' +
            (exit ? '' : '<td><input class="ml-input" data-k="' + p + '.rows.' + j + '.location" maxlength="200" placeholder="e.g. Thoracic region" value="' + esc(r.location) + '" aria-label="Location"/></td>') +
            '<td><input class="ml-input af-size" data-k="' + p + '.rows.' + j + '.size" maxlength="60" placeholder="1 × 0.8 cm" value="' + esc(r.size) + '" aria-label="Size"/></td>' +
            '<td><input class="ml-input" data-k="' + p + '.rows.' + j + '.notes" maxlength="600" placeholder="' + (exit ? 'e.g. Irregular margins' : 'e.g. Intermediate range, abrasion collar') + '" value="' + esc(r.notes) + '" aria-label="Notes"/></td>' +
            '<td class="af-ph-cell">' + phBtn + '</td>' +
            '<td><button type="button" class="af-x" data-del="' + p + '.rows.' + j + '" title="Remove row" aria-label="Remove wound ' + esc(r.code || j + 1) + '">&times;</button></td></tr>'
          if (open) {
            row += '<tr class="af-ph-row"><td colspan="' + cols + '"><div class="af-ph-line">' +
              '<div class="af-ph-img sm">' + thumb(r.photo) + '</div>' +
              '<div class="af-ph-fields"><label class="ml-label">Photo of wound ' + esc(r.code || '') + '</label>' +
              '<input class="ml-input af-ph-url" data-k="' + p + '.rows.' + j + '.photo" maxlength="1500" placeholder="Paste the picture link (https://…)" value="' + esc(r.photo) + '"/>' +
              '<div class="af-ph-warn" hidden></div>' +
              '<div class="af-ph-acts"><label class="ml-btn ml-btn-sm af-up">Upload from computer<input type="file" accept="image/*" data-upload-row="' + key + '" hidden/></label>' +
              (r.photo ? '<button type="button" class="ml-btn ml-btn-sm ml-btn-ghost" data-photo-clear="' + key + '">Remove photo</button>' : '') +
              '<button type="button" class="ml-btn ml-btn-sm ml-btn-ghost" data-photorow="' + key + '">Close</button></div>' +
              '</div></div></td></tr>'
          }
          return row
        }).join('') + '</tbody></table></div>' +
        '<button type="button" class="ml-btn ml-btn-sm af-add" data-addrow="' + i + '">+ Add wound</button>' +
        '<label class="ml-label af-mt">Note under the table <small>optional</small></label>' +
        rtHost(p + '.intro', 'e.g. The exit wounds are larger and irregular compared with the entry wounds…', 'Note under the table')
    } else if (b.kind === 'items') {
      const h = ITEM_HINT[b.preset] || ['Label (optional)', 'Finding']
      body = '<label class="ml-label">Opening sentence <small>optional</small></label>' +
        rtHost(p + '.intro', '', 'Opening sentence', true) +
        '<div class="af-items">' + b.items.map(function (it, j) {
          return '<div class="af-item"><span class="af-item-n">' + (b.numbered ? (j + 1) + '.' : '•') + '</span>' +
            '<div class="af-item-f"><input class="ml-input af-item-label" data-k="' + p + '.items.' + j + '.label" maxlength="200" placeholder="' + esc(h[0] || 'Label (optional)') + '" value="' + esc(it.label) + '" aria-label="Item label"/>' +
            rtHost(p + '.items.' + j + '.text', h[1] || 'Finding', 'Item text', true) + '</div>' +
            '<button type="button" class="af-x" data-del="' + p + '.items.' + j + '" title="Remove" aria-label="Remove item ' + (j + 1) + '">&times;</button></div>'
        }).join('') + '</div>' +
        '<div class="af-item-tools"><button type="button" class="ml-btn ml-btn-sm af-add" data-additem="' + i + '">+ Add item</button>' +
        '<label class="af-check"><input type="checkbox" data-numbered="' + i + '"' + (b.numbered ? ' checked' : '') + '/> Numbered list</label></div>'
    } else if (b.kind === 'photos') {
      body = '<label class="ml-label">Note above the photos <small>optional</small></label>' +
        rtHost(p + '.intro', '', 'Note above the photos', true) +
        '<div class="af-photos">' + (b.photos || []).map(function (ph, j) {
          return '<div class="af-ph" data-ph="' + i + ':' + j + '">' +
            '<div class="af-ph-img">' + thumb(ph.url) + '</div>' +
            '<input class="ml-input af-ph-url" data-k="' + p + '.photos.' + j + '.url" maxlength="1500" placeholder="Paste the picture link (https://…)" value="' + esc(ph.url) + '" aria-label="Picture link ' + (j + 1) + '"/>' +
            '<div class="af-ph-warn" hidden></div>' +
            '<input class="ml-input" data-k="' + p + '.photos.' + j + '.caption" maxlength="300" placeholder="Caption, e.g. MRI – thorax" value="' + esc(ph.caption) + '" aria-label="Caption ' + (j + 1) + '"/>' +
            '<div class="af-ph-tools">' +
              '<button type="button" class="af-ic" data-phmove="' + i + ':' + j + ':-1"' + (j === 0 ? ' disabled' : '') + ' title="Move left" aria-label="Move photo earlier">&larr;</button>' +
              '<button type="button" class="af-ic" data-phmove="' + i + ':' + j + ':1"' + (j === b.photos.length - 1 ? ' disabled' : '') + ' title="Move right" aria-label="Move photo later">&rarr;</button>' +
              '<button type="button" class="af-ic af-ic-del" data-del="' + p + '.photos.' + j + '" title="Remove photo" aria-label="Remove photo ' + (j + 1) + '">&times;</button>' +
            '</div></div>'
        }).join('') + '</div>' +
        '<div class="af-ph-btns"><button type="button" class="ml-btn ml-btn-sm" data-addphoto="' + i + '">+ Add photo by link</button>' +
        '<label class="ml-btn ml-btn-sm af-up">Upload from computer<input type="file" accept="image/*" multiple data-upload-block="' + i + '" hidden/></label></div>' +
        '<div class="ml-hint">Tip: right-click a picture on the web → <b>Copy image address</b>, then paste it here. Discord picture links stop working after about a day — use Imgur, or upload.</div>'
    } else {
      body = rtHost(p + '.text', 'Write here…', b.title || 'Text')
    }
    return '<div class="af-block k-' + b.kind + '" data-i="' + i + '">' +
      '<div class="af-block-h">' +
        '<span class="af-kind">' + esc(KIND_LABEL[b.kind]) + (b.kind === 'wounds' ? ' · ' + (b.variant === 'exit' ? 'exit' : 'entry') : '') + '</span>' +
        '<input class="af-block-title" data-k="' + p + '.title" maxlength="160" value="' + esc(b.title) + '" placeholder="Section title — leave empty to continue the section above" aria-label="Section title"/>' +
        '<div class="af-block-tools">' +
          '<button type="button" class="af-ic" data-move="' + i + ':-1"' + (i === 0 ? ' disabled' : '') + ' title="Move up" aria-label="Move section up">&uarr;</button>' +
          '<button type="button" class="af-ic" data-move="' + i + ':1"' + (i === n - 1 ? ' disabled' : '') + ' title="Move down" aria-label="Move section down">&darr;</button>' +
          '<button type="button" class="af-ic af-ic-del" data-delblock="' + i + '" title="Remove section" aria-label="Remove section">&times;</button>' +
        '</div></div>' +
      '<div class="af-block-b">' + body + '</div></div>'
  }

  /** Turn every empty formatted-text placeholder inside `root` into a text box */
  function mountRT (root) {
    root.querySelectorAll('[data-rt]').forEach(function (el) {
      if (el.__rt) return
      const path = el.dataset.rt
      el.__rt = RT.mount(el, {
        value: getPath(state.content, path),
        placeholder: el.dataset.ph,
        label: el.dataset.label,
        small: el.classList.contains('rt-host-small'),
        onChange: function (v) { setPath(state.content, path, v); renderStatus() },
      })
    })
  }

  function renderBlocks () {
    const bl = state.content.blocks
    $('blocksHost').innerHTML = bl.length
      ? bl.map((b, i) => blockHtml(b, i, bl.length)).join('')
      : '<div class="af-none af-none-big">No findings sections yet. Pick one below — for example <b>Gunshot Entry Wounds</b>, <b>Photographs</b> or <b>Final Forensic Opinion</b>.</div>'
    mountRT($('blocksHost'))
    checkPhotoWarnings($('blocksHost'))
  }

  // ── Photos ──────────────────────────────────────────────────
  function photoWarning (url) {
    if (!url) return ''
    if (!isUrl(url)) return 'The link must start with https://'
    if (/(cdn\.discordapp\.com|media\.discordapp\.net)/i.test(url)) return 'Discord picture links stop working after about a day. Use Imgur, or upload the picture instead.'
    if (/drive\.google\.com|photos\.app\.goo\.gl|photos\.google\.com/i.test(url)) return 'Google Drive / Photos links usually do not show as pictures. Upload the picture instead.'
    return ''
  }
  function checkPhotoWarnings (root) {
    root.querySelectorAll('.af-ph-url').forEach(function (inp) {
      const w = inp.parentNode.querySelector('.af-ph-warn')
      if (!w) return
      const msg = photoWarning(inp.value.trim())
      w.textContent = msg; w.hidden = !msg
    })
  }
  let thumbTimer = null
  function onPhotoUrlInput (inp) {
    checkPhotoWarnings(inp.parentNode)
    clearTimeout(thumbTimer)
    thumbTimer = setTimeout(function () {
      const box = inp.closest('.af-ph, .af-ph-line')
      const img = box && box.querySelector('.af-ph-img')
      if (img) { img.classList.remove('bad'); img.innerHTML = thumb(inp.value.trim()) }
    }, 400)
  }

  /** Shrink a picture in the browser (max 1600 px) so uploads stay small */
  function shrink (file) {
    return new Promise(function (resolve, reject) {
      if (!/^image\//.test(file.type)) return reject(new Error(file.name + ' is not a picture.'))
      const url = URL.createObjectURL(file)
      const img = new Image()
      img.onload = function () {
        const max = 1600
        const scale = Math.min(1, max / Math.max(img.width, img.height))
        const c = document.createElement('canvas')
        c.width = Math.max(1, Math.round(img.width * scale)); c.height = Math.max(1, Math.round(img.height * scale))
        const ctx = c.getContext('2d')
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height)
        ctx.drawImage(img, 0, 0, c.width, c.height)
        URL.revokeObjectURL(url)
        let q = 0.82, out = c.toDataURL('image/jpeg', q)
        while (out.length > 2400000 && q > 0.45) { q -= 0.12; out = c.toDataURL('image/jpeg', q) }
        resolve(out)
      }
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('Could not read ' + file.name + '.')) }
      img.src = url
    })
  }
  async function uploadOne (fileOrDataUrl) {
    const data = typeof fileOrDataUrl === 'string' ? fileOrDataUrl : await shrink(fileOrDataUrl)
    const r = await ML.api('POST', 'upload', { data: data })
    return r.url
  }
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
    mountRT($('afForm'))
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
    AutopsyDoc.lightbox($('afReadOnly'))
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
    if (el.classList.contains('af-ph-url')) onPhotoUrlInput(el)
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
      if (parts[0] === 'blocks') { openPhotoRows.clear(); renderBlocks() } else renderPeople()
    } else if (t.dataset.preset) {
      const p = PRESETS.find((x) => x.key === t.dataset.preset)
      const b = { id: uid(), kind: p.kind, preset: p.key, title: p.title, intro: '' }
      if (p.kind === 'wounds') { b.variant = p.variant; b.rows = JSON.parse(JSON.stringify(p.rows)) }
      if (p.kind === 'items') { b.numbered = !!p.numbered; b.items = p.items ? JSON.parse(JSON.stringify(p.items)) : [{ label: '', text: '' }] }
      if (p.kind === 'text') b.text = ''
      if (p.kind === 'photos') b.photos = [{ url: '', caption: '' }]
      c.blocks.push(b)
      renderBlocks()
      const el = document.querySelector('.af-block[data-i="' + (c.blocks.length - 1) + '"]')
      if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.add('af-flash'); const f = el.querySelector('.af-block-b .af-ph-url, .af-block-b input:not([type=file]), .af-block-b .rt-area'); if (f) setTimeout(() => f.focus({ preventScroll: true }), 350) }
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
      openPhotoRows.clear()
      renderBlocks()
      const moved = document.querySelector('.af-block[data-i="' + j + '"]')
      if (moved) { moved.classList.add('af-flash'); const btn = moved.querySelector('[data-move="' + j + ':' + d + '"]') || moved.querySelector('.af-block-title'); if (btn && !btn.disabled) btn.focus() }
    } else if (t.dataset.addphoto != null) {
      const b = c.blocks[+t.dataset.addphoto]
      b.photos.push({ url: '', caption: '' })
      renderBlocks()
      const cards = document.querySelectorAll('.af-block[data-i="' + t.dataset.addphoto + '"] .af-ph')
      const last = cards[cards.length - 1]; if (last) last.querySelector('.af-ph-url').focus()
    } else if (t.dataset.phmove) {
      const [bi, j, d] = t.dataset.phmove.split(':').map(Number)
      const arr = c.blocks[bi].photos, k = j + d
      if (k < 0 || k >= arr.length) return
      const tmp = arr[j]; arr[j] = arr[k]; arr[k] = tmp
      renderBlocks()
    } else if (t.dataset.photorow) {
      const key = t.dataset.photorow
      if (openPhotoRows.has(key)) openPhotoRows.delete(key); else openPhotoRows.add(key)
      renderBlocks()
      const inp = document.querySelector('.af-block[data-i="' + key.split(':')[0] + '"] .af-ph-row .af-ph-url')
      if (inp && openPhotoRows.has(key)) inp.focus()
      return
    } else if (t.dataset.photoClear) {
      const [bi, j] = t.dataset.photoClear.split(':').map(Number)
      c.blocks[bi].rows[j].photo = ''
      renderBlocks()
    } else if (t.dataset.delblock != null) {
      const i = +t.dataset.delblock
      const b = c.blocks[i]
      const empty = isBlockEmpty(b)
      const go = empty ? Promise.resolve(true) : ML.confirmBox({ title: 'Remove this section?', text: '“' + (b.title || KIND_LABEL[b.kind]) + '” and everything typed in it will be removed when you save.', ok: 'Remove section', danger: true })
      go.then(function (ok) { if (!ok) return; c.blocks.splice(i, 1); openPhotoRows.clear(); renderBlocks(); renderStatus() })
      return
    } else return
    renderStatus()
  }
  function isBlockEmpty (b) {
    const t = (v) => String(v || '').trim()
    if (t(b.intro) || t(b.text)) return false
    if ((b.rows || []).some((r) => t(r.location) || t(r.size) || t(r.notes))) return false
    if ((b.items || []).some((i) => t(i.label) || t(i.text))) return false
    if ((b.photos || []).some((ph) => t(ph.url) || t(ph.caption))) return false
    if ((b.rows || []).some((r) => t(r.photo))) return false
    return true
  }
  function focusLast (sel) {
    const ins = document.querySelectorAll(sel + ' .af-row')
    const last = ins[ins.length - 1]; if (last) last.querySelector('input').focus()
  }

  // ── Import an existing report ───────────────────────────────
  function refreshEditor () {
    openPhotoRows.clear()
    renderPeople(); renderBlocks(); fillStatic()
    document.querySelectorAll('#afForm [data-rt]').forEach(function (el) {
      if (!el.closest('#blocksHost') && el.__rt) el.__rt.setValue(getPath(state.content, el.dataset.rt))
    })
    ;['forensic', 'director'].forEach(function (k) { if (state.pads[k]) state.pads[k].setValue(state.content.certificate[k].signature) })
    renderCases(); renderStatus(); setHeaderLive()
  }
  function hasTyped () {
    const c = state.content
    return !!(c.patient.name || String(c.cause_of_death || '').trim() || c.blocks.length || c.officers.length || c.detail.manner)
  }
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

  async function runImport (getResult) {
    if (hasTyped()) {
      const ok = await ML.confirmBox({ title: 'Replace what is in the form?', text: 'Importing fills the form from the document and replaces what is there now. You can undo it straight after.', ok: 'Import and replace' })
      if (!ok) return
    }
    impStatus('Reading the document…', true)
    $('impResult').hidden = true
    let r
    try { r = await getResult() } catch (e) { impStatus(''); ML.toast(e.message, 'error'); return }
    const before = { content: JSON.parse(JSON.stringify(state.content)), seq: state.seq, autoSeq: state.autoSeq, link: Object.assign({}, state.link) }

    const c = normalize(r.content)
    if (!String(c.certificate.statement || '').trim()) c.certificate.statement = AutopsyDoc.DEFAULT_STATEMENT
    if (!c.certificate.forensic.title) c.certificate.forensic.title = FORENSIC_TITLE
    if (!c.certificate.director.title) c.certificate.director.title = DIRECTOR_TITLE
    if (!c.doctors.length) c.doctors = [{ name: '', role: '' }]
    if (!c.detail.death_zone && c.detail.death_time) c.detail.death_zone = 'UTC+7'
    // keep signatures already drawn in this form
    ;['forensic', 'director'].forEach(function (k) { c.certificate[k].signature = state.content.certificate[k].signature || '' })
    state.content = c
    if (r.file_seq) { state.seq = r.file_seq; state.autoSeq = false }
    else if (!state.id) { state.autoSeq = true; fetchNextSeq() }
    const found = r.found.slice()
    // link to the CIB case automatically when the patient is a victim there
    if (!state.link.report_id && c.patient.name) {
      const key = c.patient.name.trim().toLowerCase()
      const hit = state.cases.find((cs) => cs.victims.some((v) => v.name.trim().toLowerCase() === key))
      if (hit) { state.link = { report_id: String(hit.id), victim: c.patient.name }; found.push('Linked to CIB case ' + (hit.case_number || '')) }
    }
    refreshEditor()

    // pictures inside the document → upload → Photos section
    const warnings = r.warnings.slice()
    if (r.images.length) {
      impStatus('Uploading ' + r.images.length + ' picture' + (r.images.length > 1 ? 's' : '') + ' from the document…', true)
      const block = c.blocks.find((b) => b.kind === 'photos' && !b.photos.length)
      let done = 0
      for (const im of r.images) {
        try { block.photos.push({ url: await uploadOne(dataUrlToFile(im.dataUrl)), caption: im.caption || '' }); done++ }
        catch (e) { warnings.push(e.status === 503 ? 'Pictures could not be added: photo uploads are not switched on yet. Add them by link instead.' : 'A picture could not be uploaded: ' + e.message); if (e.status === 503) break }
      }
      if (!block.photos.length) c.blocks.splice(c.blocks.indexOf(block), 1)
      renderBlocks()
    }
    impStatus('')
    $('impResult').hidden = false
    $('impResult').innerHTML =
      '<div class="af-imp-ok"><b>Imported from ' + (r.source === 'pdf' ? 'PDF' : 'the document') + '.</b> Check every part below, then save.</div>' +
      '<ul class="af-imp-found">' + found.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>' +
      (warnings.length ? '<div class="af-imp-warn"><b>Please check:</b><ul>' + warnings.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></div>' : '') +
      '<button type="button" class="ml-btn ml-btn-sm" id="impUndo">Undo import</button>'
    $('impUndo').onclick = function () {
      state.content = before.content; state.seq = before.seq; state.autoSeq = before.autoSeq; state.link = before.link
      refreshEditor()
      $('impResult').hidden = true
      ML.toast('Import undone')
    }
    ML.toast('Report imported — please check it')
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
    AutopsyDoc.lightbox($('afPreviewBody'))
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
      const up = e.target
      if (up.type === 'file' && (up.dataset.uploadBlock != null || up.dataset.uploadRow)) {
        const files = up.files
        if (up.dataset.uploadBlock != null) {
          const b = state.content.blocks[+up.dataset.uploadBlock]
          uploadFiles(files, function (url) {
            const empty = b.photos.find((ph) => !String(ph.url || '').trim())
            if (empty) empty.url = url; else b.photos.push({ url: url, caption: '' })
            renderBlocks(); renderStatus()
          })
        } else {
          const [bi, j] = up.dataset.uploadRow.split(':').map(Number)
          uploadFiles([files[0]], function (url) { state.content.blocks[bi].rows[j].photo = url; renderBlocks(); renderStatus() })
        }
        up.value = ''
        return
      }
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
    $('impFile').addEventListener('change', function () {
      const f = this.files[0]; this.value = ''
      if (f) runImport(function () { return AutopsyImport.fromFile(f) })
    })
    $('impGo').addEventListener('click', function () {
      const u = $('impUrl').value.trim()
      if (!u) { ML.toast('Paste a Google Docs link first, or choose a file.', 'error'); $('impUrl').focus(); return }
      runImport(function () { return AutopsyImport.fromGoogleDoc(u) })
    })
    $('impUrl').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); $('impGo').click() } })
    $('impToggle').addEventListener('click', function () {
      const open = $('impBody').hidden
      $('impBody').hidden = !open
      this.textContent = open ? 'Hide' : 'Show'
    })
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
      if (state.id) { $('impBody').hidden = true; $('impToggle').hidden = false }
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
