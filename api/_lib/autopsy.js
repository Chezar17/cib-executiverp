// ============================================================
//  NEXUS — Medicolegal Archive · Autopsy Reports
//  Served through api/reports.js (no new serverless function —
//  Vercel Hobby plan is capped at 12).
//
//  ROUTES  (all on /api/reports?autopsy=<action>)
//    GET  list                 → all reports (summary rows)            [View]
//    GET  get&id=              → one full report                       [View]
//    GET  history&id=          → change history of one report          [View]
//    GET  next&year=           → next free file number for that year   [Contribute]
//    GET  cases                → CIB investigation reports + victims   [Contribute]
//    GET  people               → MI members (doctor name suggestions)  [Contribute]
//    POST create               → new report                            [Contribute]
//    POST update&id=           → save changes                          [Contribute own / Manage any]
//    POST delete&id=           → delete (hidden, can be restored in DB)[Contribute own / Manage any]
//    POST relink&id=           → new share link (old link stops)       [Contribute own / Manage any]
//    POST upload               → upload one photo, returns its link    [Contribute]
//    POST gdoc                 → read a shared Google Doc (for import) [Contribute]
//    GET  public&k=<code>      → the shared report — NO LOGIN, read-only
//                                (page: /autopsy?k=<code>)
//
//  Access: section "autopsy" (User Management → Access Control).
//  Default: MI = Manage · CIB = View · Non-CIB = No access.
//
//  History: one line per save. If the same person saves again within
//  15 minutes, the changes are merged into their last line instead of
//  adding a new one — so the history does not fill up with every click.
//
//  DATABASE: run docs/sql/medicolegal.sql first.
// ============================================================

import { randomBytes } from 'crypto'
import { getSupabase as realGetSupabase } from './supabase.js'
import { requireSection as realRequireSection } from './session.js'
import { canModify, levelMessage, OWN_ONLY_MSG } from './access.js'
import { jsonApiError } from './api-error.js'
import { cleanHtml, isRich } from './safe-html.js'
import { labsLinkedTo } from './lab.js'

const T_REPORTS = 'autopsy_reports'
const T_HISTORY = 'autopsy_history'
const SECTION = 'autopsy'
const MERGE_MINUTES = 15
const MAX_CONTENT_CHARS = 2500000      // whole report incl. signature images
const SIG_MAX = 450000                 // one signature image (~330 KB)

const LIST_COLS =
  'id,file_seq,file_year,file_month,file_number,patient_name,manner_of_death,exam_date,' +
  'linked_report_id,linked_case_number,linked_case_title,linked_victim,public_key,' +
  'created_by,created_by_name,created_at,updated_by,updated_by_name,updated_at'

const PHOTO_BUCKET = 'autopsy-photos'   // Supabase Storage (docs/sql/medicolegal-photos.sql)
const PHOTO_MAX_BYTES = 2500000         // the page shrinks photos before uploading
const GDOC_MAX_BYTES = 3000000

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']

export class InputError extends Error {}

// ── Small helpers ─────────────────────────────────────────────
export function newPublicKey() {
  return randomBytes(24).toString('hex')
}

export function clip(v, max) {
  if (v === null || v === undefined) return ''
  return String(v).replace(/\u0000/g, '').replace(/\r\n/g, '\n').slice(0, max)
}
export function line(v, max = 200) { return clip(v, max).replace(/[\n\t]+/g, ' ').trim() }
export function para(v, max = 20000) { return clip(v, max).replace(/[ \t]+$/gm, '').trim() }
/** Long text: formatted (bold, lists…) cleaned to a safe set, or old plain text kept as is */
export function rich(v, max = 20000) {
  if (v === null || v === undefined || v === '') return ''
  const raw = String(v)
  if (!isRich(raw)) return para(raw, max)
  const t = cleanHtml(raw)
  if (t.length > max) throw new InputError('A text box is too long (' + Math.round(t.length / 1000) + 'k characters). Please shorten it.')
  return t
}
/** Photo link: must be https:// (uploaded photos also get an https link) */
export function cleanUrl(v) {
  const t = line(v, 1500)
  if (!t) return ''
  if (!/^https:\/\/[^\s"'<>\\]+$/i.test(t)) throw new InputError('A photo link must be a full web address starting with https:// (' + t.slice(0, 60) + ')')
  return t
}

export function cleanDate(v) {
  const t = String(v || '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return ''
  const d = new Date(t + 'T12:00:00Z')
  return isNaN(d) ? '' : t
}
export function cleanTime(v) {
  const t = String(v || '').trim()
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(t) ? t : ''
}

/** PNG / JPEG / WEBP picture made by the signature box or uploaded, or nothing. */
export function cleanSignature(v) {
  if (v === null || v === undefined || v === '') return ''
  const t = String(v)
  if (t.length > SIG_MAX) throw new InputError('A signature picture is too large. Please use a smaller picture or draw it again.')
  if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(t)) {
    throw new InputError('A signature picture is not valid. Please draw or upload it again.')
  }
  return t
}

export function list(arr, max, fn) {
  if (!Array.isArray(arr)) return []
  return arr.slice(0, max).map(fn).filter(Boolean)
}

const BLOCK_KINDS = ['wounds', 'items', 'text', 'photos']

/** Clean everything the form sends. Unknown fields are dropped. */
export function cleanContent(input) {
  const c = input && typeof input === 'object' ? input : {}
  const patient = c.patient && typeof c.patient === 'object' ? c.patient : {}
  const detail = c.detail && typeof c.detail === 'object' ? c.detail : {}
  const cert = c.certificate && typeof c.certificate === 'object' ? c.certificate : {}

  const out = {
    exam_date:   cleanDate(c.exam_date),
    report_date: cleanDate(c.report_date),
    doctors: list(c.doctors, 30, (d) => {
      const x = { name: line(d?.name, 120), role: line(d?.role, 160) }
      return x.name || x.role ? x : null
    }),
    officers: list(c.officers, 30, (o) => {
      const x = { role: line(o?.role, 120), name: line(o?.name, 160) }
      return x.name || x.role ? x : null
    }),
    patient: {
      name: line(patient.name, 160),
      dob:  cleanDate(patient.dob),
      sex:  ['Male', 'Female', 'Unknown'].includes(patient.sex) ? patient.sex : '',
      age:  line(patient.age, 20),
      identity_note: rich(patient.identity_note, 4000),
    },
    cause_of_death: rich(c.cause_of_death, 40000),
    blocks: list(c.blocks, 40, (b) => {
      if (!b || !BLOCK_KINDS.includes(b.kind)) return null
      const x = {
        id: line(b.id, 40) || randomBytes(6).toString('hex'),
        kind: b.kind,
        preset: line(b.preset, 40),
        title: line(b.title, 160),
        intro: rich(b.intro, 20000),
      }
      if (b.kind === 'wounds') {
        x.variant = b.variant === 'exit' ? 'exit' : 'entry'
        x.rows = list(b.rows, 60, (r) => {
          const y = { code: line(r?.code, 20), location: line(r?.location, 200), size: line(r?.size, 60), notes: line(r?.notes, 600), photo: cleanUrl(r?.photo) }
          return y.code || y.location || y.size || y.notes || y.photo ? y : null
        })
      } else if (b.kind === 'items') {
        x.numbered = b.numbered === true
        x.items = list(b.items, 60, (i) => {
          const y = { label: line(i?.label, 200), text: rich(i?.text, 20000) }
          return y.label || y.text ? y : null
        })
      } else if (b.kind === 'photos') {
        x.photos = list(b.photos, 40, (ph) => {
          const y = { url: cleanUrl(ph?.url), caption: line(ph?.caption, 300) }
          return y.url ? y : null
        })
      } else {
        x.text = rich(b.text, 60000)
      }
      return x
    }),
    detail: {
      manner:      line(detail.manner, 80),
      death_date:  cleanDate(detail.death_date),
      death_time:  cleanTime(detail.death_time),
      death_zone:  line(detail.death_zone, 20),
      blood_type:  line(detail.blood_type, 20),
      organ_donor: line(detail.organ_donor, 80),
    },
    emergency_contact: rich(c.emergency_contact, 6000),
    certificate: {
      statement: rich(cert.statement, 4000),
      forensic: {
        name:  line(cert.forensic?.name, 120),
        title: line(cert.forensic?.title, 160),
        signature: cleanSignature(cert.forensic?.signature),
      },
      director: {
        name:  line(cert.director?.name, 120),
        title: line(cert.director?.title, 160),
        signature: cleanSignature(cert.director?.signature),
      },
    },
    addendum: rich(c.addendum, 40000),
  }
  if (JSON.stringify(out).length > MAX_CONTENT_CHARS) throw new InputError('This report is too large to save. Try smaller signature pictures.')
  return out
}

/** No.19/IV.SAHD/2026 — the month and year follow the examination date. */
export function fileNumber(seq, year, month, office = 'SAHD') {
  const s = Number.isInteger(seq) && seq > 0 ? String(seq) : ''
  const m = ROMAN[(month || 1) - 1] || 'I'
  return 'No.' + s + '/' + m + '.' + office + '/' + (year || new Date().getUTCFullYear())
}

function datePartsFor(content, fallbackIso) {
  const d = content.exam_date || content.report_date || String(fallbackIso || new Date().toISOString()).slice(0, 10)
  return { year: Number(d.slice(0, 4)), month: Number(d.slice(5, 7)) }
}

function cleanSeq(v) {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  if (!Number.isInteger(n) || n < 1 || n > 999999) throw new InputError('The file number must be a whole number (for example 19).')
  return n
}

// ── What changed? (plain words for the history) ───────────────
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
function blockName(b) { return b.title || (b.kind === 'wounds' ? 'Wound table' : b.kind === 'items' ? 'List section' : 'Text section') }

export function describeChanges(before, after, beforeCols, afterCols) {
  const out = []
  const a = before || {}, b = after || {}
  const ac = beforeCols || {}, bc = afterCols || {}
  if (ac.file_number !== bc.file_number) out.push('File number')
  if (a.exam_date !== b.exam_date || a.report_date !== b.report_date) out.push('Examination / report date')
  if (!same(a.doctors, b.doctors)) out.push('Doctors involved')
  if (!same(a.officers, b.officers)) out.push('Officers involved')
  if (!same(a.patient, b.patient)) out.push('Patient information')
  if (a.cause_of_death !== b.cause_of_death) out.push('Cause of death')
  if ((ac.linked_report_id || '') !== (bc.linked_report_id || '') || (ac.linked_victim || '') !== (bc.linked_victim || '')) out.push('Linked CIB case')

  const oldBlocks = Array.isArray(a.blocks) ? a.blocks : []
  const newBlocks = Array.isArray(b.blocks) ? b.blocks : []
  const oldById = new Map(oldBlocks.map((x) => [x.id, x]))
  const newIds = new Set(newBlocks.map((x) => x.id))
  for (const nb of newBlocks) {
    const ob = oldById.get(nb.id)
    if (!ob) out.push('Section added: ' + blockName(nb))
    else if (!same(ob, nb)) out.push('Section edited: ' + blockName(nb))
  }
  for (const ob of oldBlocks) if (!newIds.has(ob.id)) out.push('Section removed: ' + blockName(ob))
  const oldOrder = oldBlocks.filter((x) => newIds.has(x.id)).map((x) => x.id)
  const newOrder = newBlocks.filter((x) => oldById.has(x.id)).map((x) => x.id)
  if (!same(oldOrder, newOrder)) out.push('Section order')

  if (!same(a.detail, b.detail)) out.push('Death details')
  if (a.emergency_contact !== b.emergency_contact) out.push('Emergency contacts')
  const ca = a.certificate || {}, cb = b.certificate || {}
  if ((ca.statement || '') !== (cb.statement || '')) out.push('Certificate statement')
  for (const [k, label] of [['forensic', 'Forensic signer'], ['director', 'Director']]) {
    const x = ca[k] || {}, y = cb[k] || {}
    if ((x.name || '') !== (y.name || '') || (x.title || '') !== (y.title || '')) out.push(label + ' name / title')
    if ((x.signature || '') !== (y.signature || '')) out.push(y.signature ? label + ' signed' : label + ' signature removed')
  }
  if (a.addendum !== b.addendum) out.push('Addendum')
  return out
}

/** Add a history line, or merge into the person's last line if it is recent. */
export async function recordHistory(supabase, reportId, actor, action, changes, table = T_HISTORY) {
  try {
    const now = new Date()
    if (action === 'edit') {
      const { data: last } = await supabase
        .from(table).select('id, actor_badge, action, changes, save_count, updated_at')
        .eq('report_id', reportId).order('id', { ascending: false }).limit(1).maybeSingle()
      const recent = last && last.action === 'edit' && last.actor_badge === actor.badge &&
        now.getTime() - new Date(last.updated_at).getTime() < MERGE_MINUTES * 60 * 1000
      if (recent) {
        const merged = Array.from(new Set([...(Array.isArray(last.changes) ? last.changes : []), ...changes])).slice(0, 60)
        await supabase.from(table)
          .update({ changes: merged, save_count: (last.save_count || 1) + 1, updated_at: now.toISOString() })
          .eq('id', last.id)
        return
      }
    }
    await supabase.from(table).insert([{
      report_id: reportId, actor_badge: actor.badge, actor_name: actor.name || null,
      action, changes: changes.slice(0, 60), save_count: 1,
      created_at: now.toISOString(), updated_at: now.toISOString(),
    }])
  } catch (err) {
    // History must never stop the report from saving
    console.error('autopsy history error:', err)
  }
}

// ── Linked CIB investigation report ───────────────────────────
async function resolveLink(supabase, link) {
  const empty = { linked_report_id: null, linked_case_number: null, linked_case_title: null, linked_victim: null }
  if (!link || typeof link !== 'object' || !link.report_id) return empty
  const id = line(link.report_id, 80)
  const { data, error } = await supabase
    .from('investigation_reports').select('id, case_number, case_title')
    .eq('id', id).eq('is_deleted', false).maybeSingle()
  if (error || !data) throw new InputError('The linked investigation report was not found. Pick it again.')
  return {
    linked_report_id: String(data.id),
    linked_case_number: data.case_number != null ? String(data.case_number) : null,
    linked_case_title: data.case_title || null,
    linked_victim: line(link.victim, 160) || null,
  }
}

async function seqTaken(supabase, seq, year, exceptId) {
  if (!seq) return null
  let q = supabase.from(T_REPORTS).select('id, patient_name').eq('file_year', year).eq('file_seq', seq).eq('is_deleted', false)
  const { data } = await q
  return (data || []).find((r) => r.id !== exceptId) || null
}

async function nextSeq(supabase, year) {
  const { data, error } = await supabase
    .from(T_REPORTS).select('file_seq').eq('file_year', year).eq('is_deleted', false)
    .order('file_seq', { ascending: false }).limit(1)
  if (error) throw error
  const top = data && data[0] && Number.isInteger(data[0].file_seq) ? data[0].file_seq : 0
  return top + 1
}

function rowColumns(content, seq, createdIso) {
  const { year, month } = datePartsFor(content, createdIso)
  return {
    file_seq: seq,
    file_year: year,
    file_month: month,
    file_number: fileNumber(seq, year, month),
    patient_name: content.patient.name || null,
    manner_of_death: content.detail.manner || null,
    exam_date: content.exam_date || null,
  }
}

function withFlags(row, session) {
  return { ...row, can_edit: canModify(session, SECTION, row.created_by) }
}

// ── Photo upload + Google Doc reading (shared by every register) ─
/** POST {data:'data:image/…;base64,…'} → { url } */
export async function handlePhotoUpload(supabase, body, res) {
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+=*)$/.exec(String(body.data || ''))
  if (!m) throw new InputError('Only JPG, PNG or WEBP pictures can be uploaded.')
  const buf = Buffer.from(m[2], 'base64')
  if (buf.length > PHOTO_MAX_BYTES) throw new InputError('This picture is too large to upload. Please use a smaller picture.')
  const now = new Date()
  const ext = m[1] === 'jpeg' ? 'jpg' : m[1]
  const path = now.getUTCFullYear() + '/' + String(now.getUTCMonth() + 1).padStart(2, '0') + '/' + randomBytes(12).toString('hex') + '.' + ext
  const store = supabase.storage.from(PHOTO_BUCKET)
  const { error } = await store.upload(path, buf, { contentType: 'image/' + m[1], upsert: false, cacheControl: '31536000' })
  if (error) {
    const missing = /bucket|not found/i.test(error.message || '')
    return res.status(missing ? 503 : 500).json({
      error: missing
        ? 'Photo uploads are not switched on yet (run docs/sql/medicolegal-photos.sql in Supabase). You can paste a picture link instead.'
        : 'Could not upload the picture. You can paste a picture link instead.',
    })
  }
  const { data } = store.getPublicUrl(path)
  return res.status(200).json({ url: data.publicUrl })
}

/** POST {url:'https://docs.google.com/document/d/…'} → { data: base64 .docx } */
export async function handleGoogleDoc(body, res, deps = {}) {
  const m = /\/document\/d\/([A-Za-z0-9_-]{20,})/.exec(String(body.url || ''))
  if (!m) throw new InputError('That does not look like a Google Docs link. It should contain /document/d/…')
  const doFetch = deps.fetch || fetch
  let r
  try {
    r = await doFetch('https://docs.google.com/document/d/' + m[1] + '/export?format=docx', { redirect: 'follow' })
  } catch (_) {
    throw new InputError('Could not reach Google Docs. Download it as Word (File → Download → .docx) and upload that file instead.')
  }
  const type = String(r.headers.get('content-type') || '')
  if (!r.ok || /text\/html/i.test(type)) {
    throw new InputError('Google Docs did not allow reading this document. Set Share → “Anyone with the link” (Viewer), or download it as Word and upload the file.')
  }
  const buf = Buffer.from(await r.arrayBuffer())
  if (buf.length > GDOC_MAX_BYTES) throw new InputError('This Google Doc is too large to read here (probably big pictures). Download it as Word (.docx) and upload the file instead.')
  return res.status(200).json({ data: buf.toString('base64') })
}

// ── The shared link (no login) ────────────────────────────────
async function handlePublic(req, res, supabase) {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Robots-Tag', 'noindex, nofollow')
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' })
  const key = String(req.query.k || '')
  if (!/^[a-f0-9]{32,96}$/i.test(key)) return res.status(404).json({ error: 'Report not found' })
  const { data, error } = await supabase
    .from(T_REPORTS)
    .select('id, file_number, patient_name, linked_case_number, linked_case_title, linked_victim, content, created_at, updated_at')
    .eq('public_key', key).eq('is_deleted', false).maybeSingle()
  if (error) return jsonApiError(res, 500, 'Could not load this report', { supabase: error, context: 'autopsy public' })
  if (!data) return res.status(404).json({ error: 'Report not found' })
  const { id, ...rest } = data
  // Lab Analysis Reports (Register 02) linked to this autopsy
  const lab_links = await labsLinkedTo(supabase, 'linked_autopsy_id', id)
  return res.status(200).json({ report: { ...rest, lab_links } })
}

// ── ENTRY POINT ───────────────────────────────────────────────
/**
 * deps are only used by the local test harness (fake database / session).
 */
export async function handleAutopsy(req, res, deps = {}) {
  const getSupabase = deps.getSupabase || realGetSupabase
  const requireSection = deps.requireSection || realRequireSection
  res.setHeader('Cache-Control', 'no-store')
  const action = String(req.query?.autopsy || '')

  try {
    if (action === 'public') return await handlePublic(req, res, getSupabase())

    const READ = ['list', 'get', 'history', 'next', 'cases', 'people']
    const WRITE = ['create', 'update', 'delete', 'relink', 'upload', 'gdoc']
    if (!READ.includes(action) && !WRITE.includes(action)) return res.status(404).json({ error: 'Not found' })
    if (READ.includes(action) && req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' })
    if (WRITE.includes(action) && req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

    const needs = ['next', 'cases', 'people', 'create', 'update', 'delete', 'relink', 'upload', 'gdoc'].includes(action) ? 2 : 1
    const session = await requireSection(req, res, SECTION, needs)
    if (!session) return
    const supabase = getSupabase()
    const actor = { badge: session.badge, name: session.name || session.badge }
    const body = req.body && typeof req.body === 'object' ? req.body : {}

    // ── LIST ─────────────────────────────────────────────────
    if (action === 'list') {
      const { data, error } = await supabase
        .from(T_REPORTS).select(LIST_COLS).eq('is_deleted', false)
        .order('updated_at', { ascending: false }).limit(1000)
      if (error) return jsonApiError(res, 500, 'Could not load autopsy reports. Has docs/sql/medicolegal.sql been run?', { supabase: error, context: 'autopsy list' })
      return res.status(200).json({
        reports: (data || []).map((r) => withFlags(r, session)),
        level: session.level,
        me: actor.badge,
      })
    }

    // ── PEOPLE (doctor name suggestions) ─────────────────────
    if (action === 'people') {
      const { data, error } = await supabase.from('users').select('badge, name, rank, is_active').eq('is_mi', true).limit(500)
      if (error) return res.status(200).json({ people: [] })
      const people = (data || []).filter((u) => u.is_active !== false)
        .map((u) => ({ name: u.name || u.badge, rank: u.rank || '' }))
        .sort((x, y) => x.name.localeCompare(y.name))
      return res.status(200).json({ people })
    }

    // ── CASES (to link a CIB investigation report) ───────────
    if (action === 'cases') {
      const { data, error } = await supabase
        .from('investigation_reports').select('id, case_number, case_title, case_status, created_at')
        .eq('is_deleted', false).order('created_at', { ascending: false }).limit(500)
      if (error) return jsonApiError(res, 500, 'Could not load investigation reports', { supabase: error, context: 'autopsy cases' })
      const ids = (data || []).map((r) => r.id)
      let victims = []
      if (ids.length) {
        const v = await supabase.from('ir_victims').select('report_id, full_name, id_code, sort_order')
          .in('report_id', ids).eq('is_deleted', false).order('sort_order')
        victims = v.data || []
      }
      const cases = (data || []).map((r) => ({
        id: String(r.id), case_number: r.case_number, case_title: r.case_title, case_status: r.case_status,
        victims: victims.filter((v) => String(v.report_id) === String(r.id))
          .map((v) => ({ name: v.full_name || '', code: v.id_code || '' })).filter((v) => v.name),
      }))
      return res.status(200).json({ cases })
    }

    if (action === 'upload') return await handlePhotoUpload(supabase, body, res)
    if (action === 'gdoc') return await handleGoogleDoc(body, res, deps)

    // ── NEXT FILE NUMBER ─────────────────────────────────────
    if (action === 'next') {
      const y = Number(req.query.year) || new Date().getUTCFullYear()
      return res.status(200).json({ next: await nextSeq(supabase, y), year: y })
    }

    const id = line(req.query.id || body.id, 80)

    // ── CREATE ───────────────────────────────────────────────
    if (action === 'create') {
      const content = cleanContent(body.content)
      const nowIso = new Date().toISOString()
      const parts = datePartsFor(content, nowIso)
      let seq = cleanSeq(body.file_seq)
      if (!seq) seq = await nextSeq(supabase, parts.year)
      const clash = await seqTaken(supabase, seq, parts.year)
      if (clash) throw new InputError(`File number ${seq} for ${parts.year} is already used (${clash.patient_name || 'another report'}). Pick another number.`)
      const link = await resolveLink(supabase, body.link)
      const row = {
        ...rowColumns(content, seq, nowIso), ...link, content,
        public_key: newPublicKey(),
        created_by: actor.badge, created_by_name: actor.name, created_at: nowIso,
        updated_by: actor.badge, updated_by_name: actor.name, updated_at: nowIso,
        is_deleted: false,
      }
      const { data, error } = await supabase.from(T_REPORTS).insert([row]).select('*').single()
      if (error) return jsonApiError(res, 500, 'Could not save the autopsy report. Has docs/sql/medicolegal.sql been run?', { supabase: error, context: 'autopsy create' })
      await recordHistory(supabase, data.id, actor, 'create', ['Report created'])
      return res.status(201).json({ report: withFlags(data, session) })
    }

    if (!id) throw new InputError('Missing report id.')
    const { data: current, error: curErr } = await supabase
      .from(T_REPORTS).select('*').eq('id', id).eq('is_deleted', false).maybeSingle()
    if (curErr) return jsonApiError(res, 500, 'Could not load this report', { supabase: curErr, context: 'autopsy load' })
    if (!current) return res.status(404).json({ error: 'Report not found or deleted.' })

    // ── GET ONE ──────────────────────────────────────────────
    if (action === 'get') {
      if (!current.public_key) {
        const key = newPublicKey()
        const { error } = await supabase.from(T_REPORTS).update({ public_key: key }).eq('id', id)
        if (!error) current.public_key = key
      }
      const lab_links = await labsLinkedTo(supabase, 'linked_autopsy_id', current.id)
      return res.status(200).json({ report: { ...withFlags(current, session), lab_links }, level: session.level })
    }

    // ── HISTORY ──────────────────────────────────────────────
    if (action === 'history') {
      const { data, error } = await supabase
        .from(T_HISTORY).select('id, actor_badge, actor_name, action, changes, save_count, created_at, updated_at')
        .eq('report_id', id).order('id', { ascending: false }).limit(200)
      if (error) return jsonApiError(res, 500, 'Could not load the history', { supabase: error, context: 'autopsy history' })
      return res.status(200).json({ history: data || [] })
    }

    // Changing needs: Manage, or Contribute + wrote it yourself
    if (!canModify(session, SECTION, current.created_by)) {
      return res.status(403).json({ error: session.level >= 2 ? OWN_ONLY_MSG : levelMessage(SECTION, 2) })
    }

    // ── UPDATE ───────────────────────────────────────────────
    if (action === 'update') {
      // Someone else saved after this person opened the report → warn instead of overwriting
      if (body.base_updated_at && body.force !== true &&
          new Date(body.base_updated_at).getTime() !== new Date(current.updated_at).getTime() &&
          current.updated_by !== actor.badge) {
        return res.status(409).json({
          error: `${current.updated_by_name || current.updated_by || 'Someone'} saved this report after you opened it. Saving now will replace their changes.`,
          code: 'CHANGED_BY_OTHER', updated_at: current.updated_at, updated_by_name: current.updated_by_name,
        })
      }
      const content = cleanContent(body.content)
      const seq = cleanSeq(body.file_seq) || current.file_seq || await nextSeq(supabase, datePartsFor(content, current.created_at).year)
      const cols = rowColumns(content, seq, current.created_at)
      const clash = await seqTaken(supabase, seq, cols.file_year, id)
      if (clash) throw new InputError(`File number ${seq} for ${cols.file_year} is already used (${clash.patient_name || 'another report'}). Pick another number.`)
      const link = await resolveLink(supabase, body.link)
      const next = { ...cols, ...link }
      const changes = describeChanges(current.content, content, current, next)
      if (!changes.length) return res.status(200).json({ report: withFlags(current, session), unchanged: true })
      const nowIso = new Date().toISOString()
      const { data, error } = await supabase.from(T_REPORTS)
        .update({ ...next, content, updated_by: actor.badge, updated_by_name: actor.name, updated_at: nowIso })
        .eq('id', id).select('*').single()
      if (error) return jsonApiError(res, 500, 'Could not save the changes', { supabase: error, context: 'autopsy update' })
      await recordHistory(supabase, id, actor, 'edit', changes)
      return res.status(200).json({ report: withFlags(data, session), changes })
    }

    // ── DELETE ───────────────────────────────────────────────
    if (action === 'delete') {
      const nowIso = new Date().toISOString()
      const { error } = await supabase.from(T_REPORTS)
        .update({ is_deleted: true, deleted_by: actor.badge, deleted_at: nowIso }).eq('id', id)
      if (error) return jsonApiError(res, 500, 'Could not delete the report', { supabase: error, context: 'autopsy delete' })
      await recordHistory(supabase, id, actor, 'delete', ['Report deleted'])
      return res.status(200).json({ ok: true })
    }

    // ── NEW SHARE LINK ───────────────────────────────────────
    if (action === 'relink') {
      const key = newPublicKey()
      const { error } = await supabase.from(T_REPORTS).update({ public_key: key }).eq('id', id)
      if (error) return jsonApiError(res, 500, 'Could not make a new link', { supabase: error, context: 'autopsy relink' })
      await recordHistory(supabase, id, actor, 'relink', ['Share link replaced — the old link no longer works'])
      return res.status(200).json({ public_key: key })
    }
  } catch (err) {
    if (err instanceof InputError) return res.status(400).json({ error: err.message })
    return jsonApiError(res, 500, 'Something went wrong in the Medicolegal Archive', { cause: err, context: 'autopsy ' + action })
  }
}

/** For the CIB court report: autopsy reports linked to an investigation report. */
export async function autopsiesForCase(supabase, reportId) {
  try {
    const { data, error } = await supabase
      .from(T_REPORTS).select('file_number, patient_name, linked_victim, public_key')
      .eq('linked_report_id', String(reportId)).eq('is_deleted', false)
    if (error) return []
    return (data || []).filter((r) => r.public_key)
  } catch (_) {
    return []
  }
}
