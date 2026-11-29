// ============================================================
//  CIB — LEO Public Personnel Roster
//  Source: Office of Administration — "Public Roster | EXEPOLICE"
//  (Google Sheet, shared as "anyone with the link can view")
//
//  Served through api/onboarding.js (no new serverless function):
//    GET /api/onboarding?action=roster            → roster (cached 5 min)
//    GET /api/onboarding?action=roster&fresh=1    → re-read the sheet now
//                                                    (allowed once a minute)
//  Any logged-in user, any classification.
//
//  HOW IT STAYS UP TO DATE
//  Each tab is downloaded as a small CSV text file (fast, no images) and read
//  here, so every change made in the sheet shows up on the page automatically.
//  The tab id numbers (gid) are looked up from the sheet itself; if that ever
//  fails, the ids in TAB_GIDS below are used, and as a last resort the whole
//  sheet is downloaded as one Excel file. Columns are
//  found by their TITLES ("Badge No.", "Name", "Callsign"…), not by position,
//  so moving a column is fine. Renaming a column title or a sheet tab is not:
//  that part is skipped and a warning is shown on the page instead.
// ============================================================

import zlib from 'zlib'

const SHEET_ID = '1uZY3xwo-Zs0RLhsatpqfmkOFvaU3jWUclFrJegrPFpg'
const SHEET_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit`
const EXPORT_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=xlsx`

const HTMLVIEW_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/htmlview`
const csvUrl = (gid) => `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=csv&gid=${gid}`

/**
 * Optional backup: tab name → gid (the number after "gid=" in the address bar
 * when that tab is open). Only used if the automatic lookup fails.
 * Example: 'LSPD_Roster': '123456789',
 */
const TAB_GIDS = {}

const CACHE_MS = 5 * 60 * 1000
const MIN_FRESH_MS = 60 * 1000
const GID_CACHE_MS = 60 * 60 * 1000
const FETCH_TIMEOUT_MS = 12000
const MAX_BYTES = 80 * 1024 * 1024   // Excel fallback only (images make it big)
const MAX_CSV_BYTES = 3 * 1024 * 1024

/** Main department rosters (sheet tab → department). */
const DEPARTMENT_SHEETS = [
  { sheet: 'LSPD_Roster', dept: 'LSPD', name: 'Los Santos Police Department' },
  { sheet: 'LSCS_Roster', dept: 'LSCS', name: "Los Santos County Sheriff's Department" },
  { sheet: 'SASP_Roster', dept: 'SASP', name: 'San Andreas State Police' },
]

/** Unit rosters — used as labels on each person. */
const UNIT_SHEETS = [
  { sheet: 'C.I.B.', unit: 'CIB',            name: 'Central Investigation Bureau' },
  { sheet: 'S.O.D',  unit: 'SOD',            name: 'Special Operations Division' },
  { sheet: 'HEAT',   unit: 'HEAT',           name: 'HEAT Division' },
  { sheet: 'A.O.',   unit: 'Administration', name: 'Administration Office' },
  { sheet: 'P.S.O.', unit: 'PSO',            name: 'Professional Standards Office' },
  { sheet: 'A.U',    unit: 'Air Unit',       name: 'Air Unit' },
  { sheet: 'B.U',    unit: 'Blaze Unit',     name: 'Blaze Unit' },
]

const OVERVIEW_SHEET = 'Wellcome'
const INACTIVE_SHEET = 'InActive'

// ── Tiny .xlsx reader (no extra packages) ─────────────────────

function readZip(buf) {
  let eocd = -1
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66000); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break }
  }
  if (eocd < 0) throw new Error('Not a valid xlsx file')
  const count = buf.readUInt16LE(eocd + 10)
  let p = buf.readUInt32LE(eocd + 16)
  const files = {}
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('Bad zip directory')
    const method = buf.readUInt16LE(p + 10)
    const compSize = buf.readUInt32LE(p + 20)
    const nameLen = buf.readUInt16LE(p + 28)
    const extraLen = buf.readUInt16LE(p + 30)
    const commentLen = buf.readUInt16LE(p + 32)
    const localOff = buf.readUInt32LE(p + 42)
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen)
    files[name] = { method, compSize, localOff }
    p += 46 + nameLen + extraLen + commentLen
  }
  return function read(name) {
    const f = files[name]
    if (!f) return null
    const n = buf.readUInt16LE(f.localOff + 26)
    const e = buf.readUInt16LE(f.localOff + 28)
    const start = f.localOff + 30 + n + e
    const data = buf.subarray(start, start + f.compSize)
    if (f.method === 0) return data.toString('utf8')
    if (f.method === 8) return zlib.inflateRawSync(data).toString('utf8')
    throw new Error('Unsupported zip compression')
  }
}

function xmlDecode(s) {
  return s
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&amp;/g, '&')
}

function textOf(xml) {
  let out = ''
  const re = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>|<t(?:\s[^>]*)?\/>/g
  let m
  while ((m = re.exec(xml))) out += m[1] ? xmlDecode(m[1]) : ''
  return out
}

function colIndex(ref) {
  const letters = /^[A-Z]+/.exec(ref)[0]
  let n = 0
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n - 1
}

/** → { [sheetName]: string[][] } (every cell as trimmed text) */
export function parseXlsx(buf) {
  const read = readZip(buf)
  const wb = read('xl/workbook.xml')
  const rels = read('xl/_rels/workbook.xml.rels') || ''
  if (!wb) throw new Error('Workbook not found in file')

  const relTarget = {}
  for (const m of rels.matchAll(/<Relationship\b[^>]*>/g)) {
    const id = /Id="([^"]+)"/.exec(m[0])?.[1]
    const target = /Target="([^"]+)"/.exec(m[0])?.[1]
    if (id && target) relTarget[id] = target.replace(/^\/?xl\//, '').replace(/^\//, '')
  }

  const shared = []
  const ss = read('xl/sharedStrings.xml')
  if (ss) for (const m of ss.matchAll(/<si>([\s\S]*?)<\/si>/g)) shared.push(textOf(m[1]))

  // Which number styles are dates (so a date cell shows as 29/11/2026, not 46355)
  const dateStyles = new Set()
  const styles = read('xl/styles.xml')
  if (styles) {
    const customDate = new Set()
    for (const m of styles.matchAll(/<numFmt\b[^>]*numFmtId="(\d+)"[^>]*formatCode="([^"]*)"/g)) {
      if (/[dmy]/i.test(m[2].replace(/\[[^\]]*\]|"[^"]*"/g, ''))) customDate.add(Number(m[1]))
    }
    const xfs = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(styles)
    if (xfs) {
      let i = 0
      for (const m of xfs[1].matchAll(/<xf\b[^>]*?(?:\/>|>)/g)) {
        const id = Number(/numFmtId="(\d+)"/.exec(m[0])?.[1] || 0)
        if ((id >= 14 && id <= 22) || (id >= 45 && id <= 47) || customDate.has(id)) dateStyles.add(i)
        i++
      }
    }
  }

  const sheets = {}
  for (const m of wb.matchAll(/<sheet\b[^>]*>/g)) {
    const name = xmlDecode(/name="([^"]*)"/.exec(m[0])?.[1] || '')
    const rid = /r:id="([^"]+)"/.exec(m[0])?.[1] || /\bid="([^"]+)"/.exec(m[0])?.[1]
    const target = relTarget[rid]
    const xml = target ? read('xl/' + target) : null
    if (!name || !xml) continue

    const rows = []
    for (const r of xml.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>|<row\b([^>]*)\/>/g)) {
      const rowNum = Number(/r="(\d+)"/.exec(r[1] || r[3] || '')?.[1] || rows.length + 1) - 1
      const row = []
      for (const c of (r[2] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attrs = c[1]
        const ref = /r="([A-Z]+\d+)"/.exec(attrs)?.[1]
        const t = /\bt="(\w+)"/.exec(attrs)?.[1]
        const s = Number(/\bs="(\d+)"/.exec(attrs)?.[1] || -1)
        const body = c[2] || ''
        const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1]
        let val = ''
        if (t === 's') val = shared[Number(v)] ?? ''
        else if (t === 'inlineStr') val = textOf(body)
        else if (t === 'b') val = v === '1' ? 'TRUE' : 'FALSE'
        else if (t === 'e') val = ''
        else if (v !== undefined) {
          val = xmlDecode(v)
          if (t !== 'str' && /^-?\d+(\.\d+)?(E[+-]?\d+)?$/i.test(val)) {
            const num = Number(val)
            if (dateStyles.has(s) && num > 20000 && num < 80000) val = serialToDate(num)
            else val = Number.isInteger(num) ? String(num) : String(+num.toFixed(4))
          }
        }
        const idx = ref ? colIndex(ref) : row.length
        row[idx] = clean(val)
      }
      for (let i = 0; i < row.length; i++) if (row[i] === undefined) row[i] = ''
      rows[rowNum] = row
    }
    for (let i = 0; i < rows.length; i++) if (!rows[i]) rows[i] = []
    sheets[name] = rows
  }
  return sheets
}

function serialToDate(serial) {
  const d = new Date(Math.round((serial - 25569) * 86400000))
  const dd = String(d.getUTCDate()).padStart(2, '0')
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0')
  return `${dd}/${mm}/${d.getUTCFullYear()}`
}

function clean(v) {
  const s = String(v ?? '').replace(/\r/g, '').replace(/[ \t ]+/g, ' ').trim()
  if (/^#(N\/A|REF!|VALUE!|DIV\/0!|NAME\?|NULL!|NUM!)$/i.test(s)) return ''
  return s
}

// ── Reading the roster ─────────────────────────────────────────

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '')
const cell = (rows, r, c) => (rows[r] && rows[r][c]) || ''

function findCell(rows, test, fromRow = 0) {
  for (let r = fromRow; r < rows.length; r++) {
    const row = rows[r] || []
    for (let c = 0; c < row.length; c++) if (row[c] && test(norm(row[c]), row[c])) return { r, c }
  }
  return null
}

function findHeaderRow(rows, mustHave) {
  for (let r = 0; r < Math.min(rows.length, 40); r++) {
    const keys = (rows[r] || []).map(norm)
    if (mustHave.every((k) => keys.includes(k))) return r
  }
  return -1
}

function headerIndex(row, ...names) {
  const keys = row.map(norm)
  for (const n of names) {
    const i = keys.findIndex((k) => k === n || (n.endsWith('*') && k.startsWith(n.slice(0, -1))))
    if (i !== -1) return i
  }
  return -1
}

/** "LAST UPDATE" cell → value below it (or to its right). */
function lastUpdate(rows) {
  const at = findCell(rows, (k) => k === 'lastupdate')
  if (!at) return ''
  const below = cell(rows, at.r + 1, at.c)
  if (below) return below
  const row = rows[at.r] || []
  for (let c = at.c + 1; c < row.length; c++) if (row[c]) return row[c]
  return ''
}

const STATUS_WORDS = { active: 'Active', onleave: 'OnLeave', inactive: 'InActive' }
const normStatus = (s) => STATUS_WORDS[norm(s)] || s

function readDepartment(rows, def, warnings) {
  const h = findHeaderRow(rows, ['badgeno', 'name'])
  if (h < 0) { warnings.push(`${def.sheet}: could not find the "Badge No." / "Name" titles — skipped.`); return null }
  const hr = rows[h]
  const col = {
    position:   headerIndex(hr, 'position'),
    badge:      headerIndex(hr, 'badgeno', 'badge'),
    name:       headerIndex(hr, 'name'),
    batch:      headerIndex(hr, 'batch'),
    status:     headerIndex(hr, 'status'),
    division:   headerIndex(hr, 'officedivision', 'division', 'office'),
    assignment: headerIndex(hr, 'assignment', 'assigment'),
    callsign:   headerIndex(hr, 'callsign'),
  }
  // "Position" title covers two columns: group (e.g. HIGH COMMAND) + rank (e.g. Captain)
  const rankCol = col.position >= 0 && !hr[col.position + 1] ? col.position + 1 : col.position
  const groupCol = rankCol !== col.position ? col.position : -1

  const people = []
  let group = ''
  for (let r = h + 1; r < rows.length; r++) {
    const row = rows[r] || []
    if (groupCol >= 0 && row[groupCol]) group = row[groupCol]
    const name = col.name >= 0 ? row[col.name] || '' : ''
    const badge = col.badge >= 0 ? row[col.badge] || '' : ''
    if (!name || norm(name) === 'name') continue
    if (!badge && !(rankCol >= 0 && row[rankCol])) continue
    people.push({
      dept:       def.dept,
      group:      titleCase(group),
      rank:       rankCol >= 0 ? row[rankCol] || '' : '',
      badge,
      name,
      batch:      col.batch >= 0 ? row[col.batch] || '' : '',
      status:     normStatus(col.status >= 0 ? row[col.status] || '' : ''),
      division:   col.division >= 0 ? row[col.division] || '' : '',
      assignment: col.assignment >= 0 ? row[col.assignment] || '' : '',
      callsign:   col.callsign >= 0 ? row[col.callsign] || '' : '',
      units:      [],
    })
  }
  if (!people.length) warnings.push(`${def.sheet}: no personnel rows found.`)
  return { people, lastUpdate: lastUpdate(rows) }
}

function readUnit(rows, def, warnings) {
  const h = findHeaderRow(rows, ['name', 'badgeno'])
  if (h < 0) { warnings.push(`${def.sheet}: could not find the "Name" / "Badge No." titles — skipped.`); return null }
  const hr = rows[h]
  const n = headerIndex(hr, 'name')
  const b = headerIndex(hr, 'badgeno', 'badge')
  // "Name" title can cover two columns (section label + name)
  const nameCol = b === n + 1 ? n : (!hr[n + 1] && b === n + 2 ? n + 1 : n)
  const sectionCol = nameCol - 1
  const col = {
    rank:       headerIndex(hr, 'rank'),
    dept:       headerIndex(hr, 'department'),
    assignment: headerIndex(hr, 'assignment', 'assigment'),
    callsign:   headerIndex(hr, 'callsign'),
    status:     headerIndex(hr, 'status'),
  }
  const members = []
  let section = ''
  for (let r = h + 1; r < rows.length; r++) {
    const row = rows[r] || []
    if (sectionCol >= 0 && row[sectionCol]) section = row[sectionCol]
    const name = row[nameCol] || ''
    const badge = row[b] || ''
    if (!name || norm(name) === 'name') continue
    if (!badge && !(col.rank >= 0 && row[col.rank])) continue
    members.push({
      unit: def.unit,
      section: titleCase(section),
      name, badge,
      dept:       col.dept >= 0 ? row[col.dept] || '' : '',
      assignment: col.assignment >= 0 ? row[col.assignment] || '' : '',
      callsign:   col.callsign >= 0 ? row[col.callsign] || '' : '',
      status:     normStatus(col.status >= 0 ? row[col.status] || '' : ''),
    })
  }
  return { members, lastUpdate: lastUpdate(rows) }
}

function readInactive(rows, warnings) {
  const h = findHeaderRow(rows, ['name', 'batch', 'status'])
  if (h < 0) { warnings.push(`${INACTIVE_SHEET}: could not find the "Name" / "Batch" / "Status" titles — skipped.`); return [] }
  const hr = rows[h]
  // The sheet has several lists side by side — one per "Name" title
  const blocks = []
  hr.forEach((v, i) => {
    if (norm(v) !== 'name') return
    const end = hr.findIndex((x, j) => j > i && norm(x) === 'name')
    const slice = (k) => { const j = hr.slice(i, end < 0 ? undefined : end).map(norm).indexOf(k); return j < 0 ? -1 : i + j }
    blocks.push({ name: i, batch: slice('batch'), date: slice('date'), status: slice('status'), dept: '' })
  })
  const out = []
  for (let r = h + 1; r < rows.length; r++) {
    const row = rows[r] || []
    for (const bl of blocks) {
      const v = row[bl.name] || ''
      if (!v) continue
      // Section label like "LSPD INACTIVE" sets the department for this list
      const m = /^(LSPD|LSCS|SASP)\b/i.exec(v)
      if (m && !row[bl.status]) { bl.dept = m[1].toUpperCase(); continue }
      if (norm(v) === 'name') continue
      out.push({
        dept:   bl.dept,
        name:   v,
        batch:  bl.batch >= 0 ? row[bl.batch] || '' : '',
        date:   bl.date >= 0 ? (row[bl.date] || '').replace(/^-$/, '') : '',
        status: normStatus(bl.status >= 0 ? row[bl.status] || '' : ''),
      })
    }
  }
  return out
}

function readOverview(rows, warnings) {
  const out = { departments: {}, topHours: [], divisions: [], lastUpdate: '', rosterStatus: '' }
  if (!rows) { warnings.push(`${OVERVIEW_SHEET}: sheet not found — summary skipped.`); return out }

  const ov = findCell(rows, (k) => k === 'overview')
  const dh = findCell(rows, (k) => k === 'department')
  if (ov && dh) {
    const deptRow = dh.r + 1
    const cols = {}
    ;(rows[deptRow] || []).forEach((v, i) => { if (/^(LSPD|LSCS|SASP)$/i.test(v)) cols[v.toUpperCase()] = i })
    const tot = findCell(rows, (k) => k === 'total', dh.r)
    if (tot && tot.r === dh.r) cols.TOTAL = tot.c
    const keyOf = (label) => {
      const k = norm(label)
      if (k.startsWith('totalpersonnel')) return 'total'
      if (k === 'active') return 'active'
      if (k === 'inactive') return 'inactive'
      if (k === 'onleave') return 'onleave'
      return null
    }
    for (let r = ov.r; r < Math.min(rows.length, ov.r + 12); r++) {
      const key = keyOf(cell(rows, r, ov.c))
      if (!key) continue
      for (const [d, c] of Object.entries(cols)) {
        out.departments[d] = out.departments[d] || {}
        const n = parseInt(String(cell(rows, r, c)).replace(/[^\d]/g, ''), 10)
        out.departments[d][key] = Number.isFinite(n) ? n : null
      }
    }
  }

  const th = findCell(rows, (k) => k.startsWith('tophours'))
  if (th) {
    out.topHoursTitle = titleCase(cell(rows, th.r, th.c))
    const stop = ov ? ov.c : th.c + 6
    for (let r = th.r + 1; r < Math.min(rows.length, th.r + 12); r++) {
      const rank = cell(rows, r, th.c)
      if (!/^\d+$/.test(rank)) { if (out.topHours.length) break; continue }
      const vals = (rows[r] || []).slice(th.c + 1, stop).filter(Boolean)
      if (vals.length) out.topHours.push({ rank: Number(rank), name: vals[0], hours: vals[vals.length - 1] !== vals[0] ? vals[vals.length - 1] : '' })
    }
  }

  const od = findCell(rows, (k) => k === 'officedivision')
  if (od) {
    for (let r = od.r + 1; r < Math.min(rows.length, od.r + 25); r++) {
      const label = cell(rows, r, od.c)
      if (!label) continue
      const row = rows[r] || []
      let val = ''
      for (let c = row.length - 1; c > od.c; c--) if (row[c]) { val = row[c]; break }
      out.divisions.push({ label: label.replace(/\s*:\s*$/, ''), count: Number(val) || 0 })
    }
  }

  const lu = findCell(rows, (k) => k === 'lastupdate')
  if (lu) {
    const row = rows[lu.r] || []
    for (let c = lu.c + 1; c < row.length; c++) if (row[c]) { out.lastUpdate = row[c]; break }
    if (!out.lastUpdate) out.lastUpdate = cell(rows, lu.r + 1, lu.c)
  }
  const rs = findCell(rows, (k) => k === 'rosterstatus')
  if (rs) out.rosterStatus = cell(rows, rs.r + 1, rs.c)
  return out
}

function titleCase(s) {
  const t = String(s || '').trim()
  if (!t) return ''
  if (t !== t.toUpperCase()) return t
  return t.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase())
    .replace(/\b(Cib|Sod|Heat|Sru|Lspd|Lscs|Sasp|Ia|Pso|Grd|Cid)\b/g, (m) => m.toUpperCase())
}

/** Workbook (sheet → rows) → roster for the page. */
export function buildRoster(sheets) {
  const warnings = []
  const departments = {}
  let personnel = []

  for (const def of DEPARTMENT_SHEETS) {
    const rows = sheets[def.sheet]
    if (!rows) { warnings.push(`Sheet "${def.sheet}" not found — ${def.dept} personnel not shown.`); continue }
    const d = readDepartment(rows, def, warnings)
    if (!d) continue
    departments[def.dept] = { name: def.name, lastUpdate: d.lastUpdate, count: d.people.length }
    personnel = personnel.concat(d.people)
  }

  // Attach unit memberships: match by name first, then by badge
  const byName = new Map()
  const byBadge = new Map()
  for (const p of personnel) {
    if (!byName.has(norm(p.name))) byName.set(norm(p.name), p)
    if (p.badge && !byBadge.has(p.badge)) byBadge.set(p.badge, p)
  }
  const units = {}
  for (const def of UNIT_SHEETS) {
    const rows = sheets[def.sheet]
    if (!rows) { warnings.push(`Sheet "${def.sheet}" not found — ${def.unit} labels not shown.`); continue }
    const u = readUnit(rows, def, warnings)
    if (!u) continue
    let matched = 0
    for (const m of u.members) {
      const p = byName.get(norm(m.name)) || (m.badge ? byBadge.get(m.badge) : null)
      if (!p) continue
      matched++
      if (!p.units.some((x) => x.unit === m.unit && x.section === m.section)) {
        p.units.push({ unit: m.unit, section: m.section, assignment: m.assignment, callsign: m.callsign })
      }
    }
    units[def.unit] = { name: def.name, lastUpdate: u.lastUpdate, members: u.members.length, matched }
  }

  const inactive = sheets[INACTIVE_SHEET] ? readInactive(sheets[INACTIVE_SHEET], warnings) : []
  if (!sheets[INACTIVE_SHEET]) warnings.push(`Sheet "${INACTIVE_SHEET}" not found — inactive list not shown.`)

  const overview = readOverview(sheets[OVERVIEW_SHEET], warnings)

  if (!personnel.length) throw new Error('No personnel could be read from the sheet')
  return { departments, units, personnel, inactive, overview, warnings }
}

// ── Fetch + cache ──────────────────────────────────────────────

let cache = null        // { data, at }
let inflight = null
let gidCache = null     // { map, at }

async function fetchWithTimeout(url, ms = FETCH_TIMEOUT_MS) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), ms)
  try {
    return await fetch(url, { redirect: 'follow', signal: ctrl.signal })
  } catch (err) {
    if (err.name === 'AbortError') throw new Error('Google Sheets took too long to answer')
    throw err
  } finally {
    clearTimeout(timer)
  }
}

/** Simple CSV reader (handles quotes, commas and line breaks inside quotes). */
export function parseCsv(text) {
  const rows = []
  let row = [], field = '', q = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (q) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++ } else q = false
      } else field += ch
    } else if (ch === '"') q = true
    else if (ch === ',') { row.push(field); field = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(field); rows.push(row); row = []; field = ''
    } else field += ch
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row) }
  return rows.map((r) => r.map(clean))
}

/** Find each tab's gid from the sheet's public web view. */
export function gidsFromHtml(html) {
  const map = {}
  const add = (name, gid) => { name = xmlDecode(String(name)).trim(); if (name && /^\d+$/.test(gid) && !(name in map)) map[name] = gid }
  // <li id="sheet-button-123"><a ...>Tab name</a></li>
  for (const m of html.matchAll(/id="sheet-button-(\d+)"[^>]*>\s*<a[^>]*>([\s\S]*?)<\/a>/g)) add(m[2].replace(/<[^>]+>/g, ''), m[1])
  // items.push({name: "Tab name", ..., gid: "123"})
  for (const m of html.matchAll(/name:\s*"((?:[^"\\]|\\.)*)"[^}]*?gid:\s*"(\d+)"/g)) add(m[1].replace(/\\(.)/g, '$1'), m[2])
  for (const m of html.matchAll(/"name"\s*:\s*"((?:[^"\\]|\\.)*)"[^}]*?"gid"\s*:\s*"?(\d+)/g)) add(m[1].replace(/\\(.)/g, '$1'), m[2])
  return map
}

async function lookupGids() {
  if (gidCache && Date.now() - gidCache.at < GID_CACHE_MS) return gidCache.map
  let map = {}
  try {
    const r = await fetchWithTimeout(HTMLVIEW_URL)
    if (r.ok) map = gidsFromHtml(await r.text())
  } catch (err) {
    console.warn('Roster gid lookup failed:', err.message)
  }
  map = { ...TAB_GIDS, ...map }
  if (Object.keys(map).length) gidCache = { map, at: Date.now() }
  return map
}

const NEEDED_TABS = [OVERVIEW_SHEET, INACTIVE_SHEET, ...DEPARTMENT_SHEETS.map((d) => d.sheet), ...UNIT_SHEETS.map((u) => u.sheet)]

/** Download every needed tab as CSV, in parallel. → { [sheetName]: rows } */
async function downloadTabsAsCsv() {
  const gids = await lookupGids()
  const found = NEEDED_TABS.filter((t) => gids[t])
  // Need at least the three department rosters to go this way
  if (!DEPARTMENT_SHEETS.every((d) => gids[d.sheet])) return null

  const sheets = {}
  await Promise.all(found.map(async (tab) => {
    const r = await fetchWithTimeout(csvUrl(gids[tab]))
    if (!r.ok) throw new Error(`Google Sheets answered ${r.status} for tab "${tab}". Is the sheet still shared as "anyone with the link"?`)
    if ((r.headers.get('content-type') || '').includes('text/html')) throw new Error('Google Sheets asked for a login. Share the sheet as "anyone with the link can view".')
    const text = await r.text()
    if (text.length > MAX_CSV_BYTES) throw new Error(`Tab "${tab}" is too large`)
    sheets[tab] = parseCsv(text)
  }))
  return sheets
}

/** Last resort: the whole sheet as one Excel file. */
async function downloadWorkbook() {
  const r = await fetchWithTimeout(EXPORT_URL, 25000)
  if (!r.ok) throw new Error(`Google Sheets answered ${r.status}. Is the sheet still shared as "anyone with the link"?`)
  const type = r.headers.get('content-type') || ''
  if (type.includes('text/html')) throw new Error('Google Sheets asked for a login. Share the sheet as "anyone with the link can view".')
  const len = Number(r.headers.get('content-length') || 0)
  if (len > MAX_BYTES) throw new Error('Sheet file is too large')
  const buf = Buffer.from(await r.arrayBuffer())
  if (buf.length > MAX_BYTES) throw new Error('Sheet file is too large')
  return buf
}

async function loadRoster() {
  let sheets = null
  let method = 'csv'
  try {
    sheets = await downloadTabsAsCsv()
  } catch (err) {
    console.warn('Roster CSV download failed, trying Excel file:', err.message)
  }
  if (!sheets) {
    method = 'xlsx'
    sheets = parseXlsx(await downloadWorkbook())
  }
  const roster = buildRoster(sheets)
  return {
    source: {
      office: 'Office of Administration',
      title: 'Public Roster | EXEPOLICE',
      url: SHEET_URL,
    },
    syncedAt: new Date().toISOString(),
    method,
    ...roster,
  }
}

/** Roster data for other server code (PICP uses it to show a person's roster details). */
export async function getRosterData() {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.data
  try {
    if (!inflight) inflight = loadRoster().finally(() => { inflight = null })
    const data = await inflight
    cache = { data, at: Date.now() }
    return data
  } catch (err) {
    if (cache) return cache.data
    throw err
  }
}

export async function handleRoster(req, res) {
  res.setHeader('Cache-Control', 'private, no-store')
  const now = Date.now()
  const wantFresh = req.query?.fresh === '1'
  const age = cache ? now - cache.at : Infinity

  if (cache && (age < CACHE_MS) && !(wantFresh && age >= MIN_FRESH_MS)) {
    return res.status(200).json({ ...cache.data, cached: true })
  }

  try {
    if (!inflight) inflight = loadRoster().finally(() => { inflight = null })
    const data = await inflight
    cache = { data, at: Date.now() }
    return res.status(200).json({ ...data, cached: false })
  } catch (err) {
    console.error('Roster load error:', err)
    if (cache) {
      // Keep showing the last good copy, with a warning
      return res.status(200).json({ ...cache.data, cached: true, stale: true, staleReason: err.message })
    }
    return res.status(502).json({ error: 'Could not read the roster sheet. ' + (err.message || '') })
  }
}
