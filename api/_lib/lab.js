// ============================================================
//  NEXUS — Medicolegal Archive · Register 02 · Lab Analysis Reports
//  (Forensic Laboratory Analysis: DNA, fingerprints, blood, hair,
//   saliva, weapons, toxicology …)
//  Served through api/reports.js (no new serverless function —
//  Vercel Hobby plan is capped at 12).
//
//  ROUTES  (all on /api/reports?lab=<action>)
//    GET  list                 → all reports (summary rows)            [View]
//    GET  get&id=              → one full report                       [View]
//    GET  history&id=          → change history                        [View]
//    GET  next&year=           → next free file number                 [Contribute]
//    GET  cases                → CIB investigation reports + evidence  [Contribute]
//    GET  autopsies            → autopsy reports (to link)             [Contribute]
//    GET  people               → MI members (name suggestions)         [Contribute]
//    POST create · update&id= · delete&id= · relink&id=                [Contribute own / Manage any]
//    POST upload               → upload one photo                      [Contribute]
//    POST gdoc                 → read a shared Google Doc (import)     [Contribute]
//    GET  public&k=<code>      → the shared report — NO LOGIN, read-only (page: /lab?k=<code>)
//
//  Access: section "lab" (User Management → Access Control).
//  Default: MI = Manage · CIB = View · Non-CIB = No access.
//  History: same as autopsy — quick saves by one person are merged.
//  DATABASE: run docs/sql/medicolegal-lab.sql first.
// ============================================================

import { randomBytes } from 'crypto'
import { getSupabase as realGetSupabase } from './supabase.js'
import { requireSection as realRequireSection } from './session.js'
import { canModify, levelMessage, OWN_ONLY_MSG } from './access.js'
import { jsonApiError } from './api-error.js'
import {
  InputError, line, rich, cleanUrl, cleanDate, cleanTime, cleanSignature, list,
  newPublicKey, fileNumber, recordHistory, handlePhotoUpload, handleGoogleDoc,
} from './autopsy.js'

const T_REPORTS = 'lab_reports'
const T_HISTORY = 'lab_history'
const SECTION = 'lab'
const OFFICE = 'SAHD-LAB'
const MAX_CONTENT_CHARS = 2500000

export const TYPES = {
  dna: 'DNA', fingerprint: 'Fingerprint', blood: 'Blood', hair: 'Hair & Fibre', saliva: 'Saliva',
  weapon: 'Weapon & Ballistics', toxicology: 'Toxicology', other: 'Other',
}
export const RESULTS = {
  match: 'Match', no_match: 'No match', inconclusive: 'Inconclusive', excluded: 'Excluded', insufficient: 'Insufficient sample',
}

const LIST_COLS =
  'id,file_seq,file_year,file_month,file_number,title,analysis_types,evidence_names,subjects,report_date,' +
  'linked_report_id,linked_case_number,linked_case_title,linked_autopsy_id,linked_autopsy_file,linked_autopsy_patient,public_key,' +
  'created_by,created_by_name,created_at,updated_by,updated_by_name,updated_at'

function uid() { return randomBytes(6).toString('hex') }
const person = (p) => ({ name: line(p?.name, 120), title: line(p?.title, 160), signature: cleanSignature(p?.signature) })

/** Clean everything the form sends. Unknown fields are dropped. */
export function cleanLabContent(input) {
  const c = input && typeof input === 'object' ? input : {}
  const lab = c.lab && typeof c.lab === 'object' ? c.lab : {}
  const concl = c.conclusion && typeof c.conclusion === 'object' ? c.conclusion : {}
  const att = c.attachments && typeof c.attachments === 'object' ? c.attachments : {}
  const cert = c.certificate && typeof c.certificate === 'object' ? c.certificate : {}
  const out = {
    title: line(c.title, 160),
    types: Array.isArray(c.types) ? Array.from(new Set(c.types.filter((t) => TYPES[t]))).slice(0, 8) : [],
    place: line(c.place, 80),
    report_date: cleanDate(c.report_date),
    lab: {
      date: cleanDate(lab.date),
      time: cleanTime(lab.time),
      location: line(lab.location, 160),
      examiners: list(lab.examiners, 20, (e) => {
        const x = { name: line(e?.name, 120), role: line(e?.role, 160) }
        return x.name || x.role ? x : null
      }),
    },
    evidence: list(c.evidence, 60, (e) => {
      const x = { id: line(e?.id, 40) || uid(), code: line(e?.code, 30), name: line(e?.name, 200), description: line(e?.description, 600), photo: cleanUrl(e?.photo) }
      return x.code || x.name || x.description || x.photo ? x : null
    }),
    exams: list(c.exams, 30, (x) => {
      if (!x || typeof x !== 'object') return null
      const info = x.info && typeof x.info === 'object' ? x.info : {}
      const comp = x.comparison && typeof x.comparison === 'object' ? x.comparison : {}
      return {
        id: line(x.id, 40) || uid(),
        title: line(x.title, 200),
        evidence_ids: Array.isArray(x.evidence_ids) ? x.evidence_ids.map((v) => line(v, 40)).filter(Boolean).slice(0, 60) : [],
        info: { type: line(info.type, 200), condition: line(info.condition, 300), purpose: line(info.purpose, 400) },
        methods: list(x.methods, 20, (m) => {
          const y = { title: line(m?.title, 160), text: rich(m?.text, 20000) }
          return y.title || y.text ? y : null
        }),
        findings: rich(x.findings, 30000),
        conclusion: rich(x.conclusion, 30000),
        remarks: rich(x.remarks, 20000),
        comparison: {
          person: line(comp.person, 160),
          rows: list(comp.rows, 30, (r) => {
            const y = { label: line(r?.label, 200), evidence_photo: cleanUrl(r?.evidence_photo), reference_photo: cleanUrl(r?.reference_photo) }
            return y.label || y.evidence_photo || y.reference_photo ? y : null
          }),
        },
      }
    }),
    results: list(c.results, 30, (r) => {
      const y = { person: line(r?.person, 160), result: RESULTS[r?.result] ? r.result : '', certainty: line(r?.certainty, 30), note: line(r?.note, 400) }
      return y.person || y.result || y.note ? y : null
    }),
    conclusion: { examiner: line(concl.examiner, 120), date: cleanDate(concl.date), time: cleanTime(concl.time), text: rich(concl.text, 40000) },
    attachments: {
      intro: rich(att.intro, 8000),
      photos: list(att.photos, 60, (p) => {
        const y = { url: cleanUrl(p?.url), caption: line(p?.caption, 300) }
        return y.url ? y : null
      }),
    },
    certificate: { forensic: person(cert.forensic), director: person(cert.director) },
    addendum: rich(c.addendum, 40000),
  }
  if (JSON.stringify(out).length > MAX_CONTENT_CHARS) throw new InputError('This report is too large to save. Try smaller signature pictures.')
  return out
}

/** Title shown on the document: the typed one, or made from the analysis types */
export function labTitle(c) {
  if (c.title) return c.title
  const names = (c.types || []).filter((t) => t !== 'other').map((t) => TYPES[t].replace(' & ', ' & ').toUpperCase())
  return (names.length ? names.join(' & ') + ' ANALYSIS REPORT' : 'LABORATORY ANALYSIS REPORT')
}

function columns(content, seq, createdIso) {
  const d = content.lab.date || content.report_date || String(createdIso || new Date().toISOString()).slice(0, 10)
  const year = Number(d.slice(0, 4)), month = Number(d.slice(5, 7))
  const subjects = content.results
    .filter((r) => r.person || r.result)
    .map((r) => (RESULTS[r.result] || 'Result') + (r.person ? ': ' + r.person : '') + (r.certainty ? ' (' + r.certainty + ')' : ''))
    .join(' · ')
  return {
    file_seq: seq, file_year: year, file_month: month,
    file_number: fileNumber(seq, year, month, OFFICE),
    title: labTitle(content),
    analysis_types: content.types.join(','),
    evidence_names: content.evidence.map((e) => e.name || e.code).filter(Boolean).join(', ').slice(0, 600) || null,
    subjects: subjects.slice(0, 600) || null,
    report_date: content.report_date || content.lab.date || null,
  }
}

// ── What changed? (plain words for the history) ───────────────
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
export function describeLabChanges(a, b, ac, bc) {
  a = a || {}; b = b || {}; ac = ac || {}; bc = bc || {}
  const out = []
  if (ac.file_number !== bc.file_number) out.push('File number')
  if (a.title !== b.title || !same(a.types, b.types)) out.push('Report title / analysis type')
  if (a.place !== b.place || a.report_date !== b.report_date) out.push('Place / date of report')
  if (!same(a.lab, b.lab)) out.push('Examination details')
  if ((ac.linked_report_id || '') !== (bc.linked_report_id || '')) out.push('Linked CIB case')
  if ((ac.linked_autopsy_id || '') !== (bc.linked_autopsy_id || '')) out.push('Linked autopsy report')
  if (!same(a.evidence, b.evidence)) out.push('Evidence identified')
  const oldX = Array.isArray(a.exams) ? a.exams : [], newX = Array.isArray(b.exams) ? b.exams : []
  const byId = new Map(oldX.map((x) => [x.id, x]))
  const ids = new Set(newX.map((x) => x.id))
  const nm = (x) => x.title || 'Examination'
  newX.forEach((x) => {
    const o = byId.get(x.id)
    if (!o) out.push('Examination added: ' + nm(x))
    else if (!same(o, x)) {
      const parts = []
      if (!same(o.info, x.info) || o.title !== x.title || !same(o.evidence_ids, x.evidence_ids)) parts.push('evidence information')
      if (!same(o.methods, x.methods)) parts.push('methods')
      if (o.findings !== x.findings) parts.push('findings')
      if (o.conclusion !== x.conclusion) parts.push('conclusion')
      if (o.remarks !== x.remarks) parts.push('remarks')
      if (!same(o.comparison, x.comparison)) parts.push('sample comparison')
      out.push('Examination edited: ' + nm(x) + (parts.length ? ' (' + parts.join(', ') + ')' : ''))
    }
  })
  oldX.forEach((x) => { if (!ids.has(x.id)) out.push('Examination removed: ' + nm(x)) })
  const oo = oldX.filter((x) => ids.has(x.id)).map((x) => x.id), no = newX.filter((x) => byId.has(x.id)).map((x) => x.id)
  if (!same(oo, no)) out.push('Examination order')
  if (!same(a.results, b.results)) out.push('Results summary')
  if (!same(a.conclusion, b.conclusion)) out.push('Overall conclusion')
  if (!same(a.attachments, b.attachments)) out.push('Attachments')
  const ca = a.certificate || {}, cb = b.certificate || {}
  for (const [k, label] of [['forensic', 'Forensic signer'], ['director', 'Director']]) {
    const x = ca[k] || {}, y = cb[k] || {}
    if ((x.name || '') !== (y.name || '') || (x.title || '') !== (y.title || '')) out.push(label + ' name / title')
    if ((x.signature || '') !== (y.signature || '')) out.push(y.signature ? label + ' signed' : label + ' signature removed')
  }
  if ((a.addendum || '') !== (b.addendum || '')) out.push('Addendum')
  return out
}

// ── Links to a CIB case and an autopsy report ─────────────────
async function resolveLinks(supabase, body) {
  const out = {
    linked_report_id: null, linked_case_number: null, linked_case_title: null,
    linked_autopsy_id: null, linked_autopsy_file: null, linked_autopsy_patient: null,
  }
  const cid = line(body?.link?.report_id, 80)
  if (cid) {
    const { data, error } = await supabase.from('investigation_reports').select('id, case_number, case_title').eq('id', cid).eq('is_deleted', false).maybeSingle()
    if (error || !data) throw new InputError('The linked investigation report was not found. Pick it again.')
    out.linked_report_id = String(data.id)
    out.linked_case_number = data.case_number != null ? String(data.case_number) : null
    out.linked_case_title = data.case_title || null
  }
  const aid = line(body?.link?.autopsy_id, 80)
  if (aid) {
    const { data, error } = await supabase.from('autopsy_reports').select('id, file_number, patient_name').eq('id', aid).eq('is_deleted', false).maybeSingle()
    if (error || !data) throw new InputError('The linked autopsy report was not found. Pick it again.')
    out.linked_autopsy_id = String(data.id)
    out.linked_autopsy_file = data.file_number || null
    out.linked_autopsy_patient = data.patient_name || null
  }
  return out
}

async function nextSeq(supabase, year) {
  const { data, error } = await supabase.from(T_REPORTS).select('file_seq').eq('file_year', year).eq('is_deleted', false)
    .order('file_seq', { ascending: false }).limit(1)
  if (error) throw error
  const top = data && data[0] && Number.isInteger(data[0].file_seq) ? data[0].file_seq : 0
  return top + 1
}
async function seqTaken(supabase, seq, year, exceptId) {
  if (!seq) return null
  const { data } = await supabase.from(T_REPORTS).select('id, title').eq('file_year', year).eq('file_seq', seq).eq('is_deleted', false)
  return (data || []).find((r) => r.id !== exceptId) || null
}
function cleanSeq(v) {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  if (!Number.isInteger(n) || n < 1 || n > 999999) throw new InputError('The file number must be a whole number (for example 7).')
  return n
}
const withFlags = (row, session) => ({ ...row, can_edit: canModify(session, SECTION, row.created_by) })

// ── The shared link (no login) ────────────────────────────────
async function handlePublic(req, res, supabase) {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Robots-Tag', 'noindex, nofollow')
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' })
  const key = String(req.query.k || '')
  if (!/^[a-f0-9]{32,96}$/i.test(key)) return res.status(404).json({ error: 'Report not found' })
  const { data, error } = await supabase.from(T_REPORTS)
    .select('file_number, title, linked_report_id, linked_case_number, linked_case_title, linked_autopsy_id, linked_autopsy_file, linked_autopsy_patient, content, created_at, updated_at')
    .eq('public_key', key).eq('is_deleted', false).maybeSingle()
  if (error) return jsonApiError(res, 500, 'Could not load this report', { supabase: error, context: 'lab public' })
  if (!data) return res.status(404).json({ error: 'Report not found' })
  // Share link of the linked autopsy report (if it still exists)
  let autopsy_link = null
  if (data.linked_autopsy_id) {
    try {
      const { data: a } = await supabase.from('autopsy_reports').select('public_key').eq('id', data.linked_autopsy_id).eq('is_deleted', false).maybeSingle()
      if (a && a.public_key) autopsy_link = '/autopsy?k=' + a.public_key
    } catch (_) {}
  }
  const { linked_report_id, linked_autopsy_id, ...rest } = data
  return res.status(200).json({ report: { ...rest, autopsy_link } })
}

// ── ENTRY POINT ───────────────────────────────────────────────
export async function handleLab(req, res, deps = {}) {
  const getSupabase = deps.getSupabase || realGetSupabase
  const requireSection = deps.requireSection || realRequireSection
  res.setHeader('Cache-Control', 'no-store')
  const action = String(req.query?.lab || '')
  try {
    if (action === 'public') return await handlePublic(req, res, getSupabase())

    const READ = ['list', 'get', 'history', 'next', 'cases', 'autopsies', 'people']
    const WRITE = ['create', 'update', 'delete', 'relink', 'upload', 'gdoc']
    if (!READ.includes(action) && !WRITE.includes(action)) return res.status(404).json({ error: 'Not found' })
    if (READ.includes(action) && req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' })
    if (WRITE.includes(action) && req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

    const needs = ['list', 'get', 'history'].includes(action) ? 1 : 2
    const session = await requireSection(req, res, SECTION, needs)
    if (!session) return
    const supabase = getSupabase()
    const actor = { badge: session.badge, name: session.name || session.badge }
    const body = req.body && typeof req.body === 'object' ? req.body : {}

    if (action === 'upload') return await handlePhotoUpload(supabase, body, res)
    if (action === 'gdoc') return await handleGoogleDoc(body, res, deps)

    if (action === 'list') {
      const { data, error } = await supabase.from(T_REPORTS).select(LIST_COLS).eq('is_deleted', false)
        .order('updated_at', { ascending: false }).limit(1000)
      if (error) return jsonApiError(res, 500, 'Could not load lab reports. Has docs/sql/medicolegal-lab.sql been run?', { supabase: error, context: 'lab list' })
      return res.status(200).json({ reports: (data || []).map((r) => withFlags(r, session)), level: session.level, me: actor.badge })
    }

    if (action === 'people') {
      const { data, error } = await supabase.from('users').select('badge, name, rank, is_active').eq('is_mi', true).limit(500)
      if (error) return res.status(200).json({ people: [] })
      return res.status(200).json({ people: (data || []).filter((u) => u.is_active !== false).map((u) => ({ name: u.name || u.badge, rank: u.rank || '' })).sort((x, y) => x.name.localeCompare(y.name)) })
    }

    if (action === 'cases') {
      const { data, error } = await supabase.from('investigation_reports').select('id, case_number, case_title, case_status, created_at')
        .eq('is_deleted', false).order('created_at', { ascending: false }).limit(500)
      if (error) return jsonApiError(res, 500, 'Could not load investigation reports', { supabase: error, context: 'lab cases' })
      const ids = (data || []).map((r) => r.id)
      let ev = []
      if (ids.length) {
        const v = await supabase.from('ir_evidences').select('report_id, id_code, name, summary, image_url, sort_order').in('report_id', ids).eq('is_deleted', false).order('sort_order')
        ev = v.data || []
      }
      return res.status(200).json({
        cases: (data || []).map((r) => ({
          id: String(r.id), case_number: r.case_number, case_title: r.case_title, case_status: r.case_status,
          evidence: ev.filter((e) => String(e.report_id) === String(r.id))
            .map((e) => ({ code: e.id_code || '', name: e.name || '', summary: e.summary || '', photo: /^https:\/\//i.test(e.image_url || '') ? e.image_url : '' }))
            .filter((e) => e.name || e.code),
        })),
      })
    }

    if (action === 'autopsies') {
      const { data, error } = await supabase.from('autopsy_reports').select('id, file_number, patient_name, exam_date, linked_report_id')
        .eq('is_deleted', false).order('updated_at', { ascending: false }).limit(500)
      if (error) return res.status(200).json({ autopsies: [] })
      return res.status(200).json({ autopsies: (data || []).map((a) => ({ id: String(a.id), file_number: a.file_number, patient_name: a.patient_name, exam_date: a.exam_date, case_id: a.linked_report_id || '' })) })
    }

    if (action === 'next') {
      const y = Number(req.query.year) || new Date().getUTCFullYear()
      return res.status(200).json({ next: await nextSeq(supabase, y), year: y })
    }

    const id = line(req.query.id || body.id, 80)

    if (action === 'create') {
      const content = cleanLabContent(body.content)
      const nowIso = new Date().toISOString()
      let seq = cleanSeq(body.file_seq)
      const cols0 = columns(content, 1, nowIso)
      if (!seq) seq = await nextSeq(supabase, cols0.file_year)
      const cols = columns(content, seq, nowIso)
      const clash = await seqTaken(supabase, seq, cols.file_year)
      if (clash) throw new InputError(`File number ${seq} for ${cols.file_year} is already used (${clash.title || 'another report'}). Pick another number.`)
      const links = await resolveLinks(supabase, body)
      const row = {
        ...cols, ...links, content, public_key: newPublicKey(),
        created_by: actor.badge, created_by_name: actor.name, created_at: nowIso,
        updated_by: actor.badge, updated_by_name: actor.name, updated_at: nowIso, is_deleted: false,
      }
      const { data, error } = await supabase.from(T_REPORTS).insert([row]).select('*').single()
      if (error) return jsonApiError(res, 500, 'Could not save the lab report. Has docs/sql/medicolegal-lab.sql been run?', { supabase: error, context: 'lab create' })
      await recordHistory(supabase, data.id, actor, 'create', ['Report created'], T_HISTORY)
      return res.status(201).json({ report: withFlags(data, session) })
    }

    if (!id) throw new InputError('Missing report id.')
    const { data: current, error: curErr } = await supabase.from(T_REPORTS).select('*').eq('id', id).eq('is_deleted', false).maybeSingle()
    if (curErr) return jsonApiError(res, 500, 'Could not load this report', { supabase: curErr, context: 'lab load' })
    if (!current) return res.status(404).json({ error: 'Report not found or deleted.' })

    if (action === 'get') {
      if (!current.public_key) {
        const key = newPublicKey()
        const { error } = await supabase.from(T_REPORTS).update({ public_key: key }).eq('id', id)
        if (!error) current.public_key = key
      }
      return res.status(200).json({ report: withFlags(current, session), level: session.level })
    }
    if (action === 'history') {
      const { data, error } = await supabase.from(T_HISTORY).select('id, actor_badge, actor_name, action, changes, save_count, created_at, updated_at')
        .eq('report_id', id).order('id', { ascending: false }).limit(200)
      if (error) return jsonApiError(res, 500, 'Could not load the history', { supabase: error, context: 'lab history' })
      return res.status(200).json({ history: data || [] })
    }

    if (!canModify(session, SECTION, current.created_by)) {
      return res.status(403).json({ error: session.level >= 2 ? OWN_ONLY_MSG : levelMessage(SECTION, 2) })
    }

    if (action === 'update') {
      if (body.base_updated_at && body.force !== true &&
          new Date(body.base_updated_at).getTime() !== new Date(current.updated_at).getTime() &&
          current.updated_by !== actor.badge) {
        return res.status(409).json({
          error: `${current.updated_by_name || current.updated_by || 'Someone'} saved this report after you opened it. Saving now will replace their changes.`,
          code: 'CHANGED_BY_OTHER', updated_at: current.updated_at, updated_by_name: current.updated_by_name,
        })
      }
      const content = cleanLabContent(body.content)
      const tmp = columns(content, 1, current.created_at)
      const seq = cleanSeq(body.file_seq) || current.file_seq || await nextSeq(supabase, tmp.file_year)
      const cols = columns(content, seq, current.created_at)
      const clash = await seqTaken(supabase, seq, cols.file_year, id)
      if (clash) throw new InputError(`File number ${seq} for ${cols.file_year} is already used (${clash.title || 'another report'}). Pick another number.`)
      const links = await resolveLinks(supabase, body)
      const next = { ...cols, ...links }
      const changes = describeLabChanges(current.content, content, current, next)
      if (!changes.length) return res.status(200).json({ report: withFlags(current, session), unchanged: true })
      const nowIso = new Date().toISOString()
      const { data, error } = await supabase.from(T_REPORTS)
        .update({ ...next, content, updated_by: actor.badge, updated_by_name: actor.name, updated_at: nowIso })
        .eq('id', id).select('*').single()
      if (error) return jsonApiError(res, 500, 'Could not save the changes', { supabase: error, context: 'lab update' })
      await recordHistory(supabase, id, actor, 'edit', changes, T_HISTORY)
      return res.status(200).json({ report: withFlags(data, session), changes })
    }

    if (action === 'delete') {
      const { error } = await supabase.from(T_REPORTS).update({ is_deleted: true, deleted_by: actor.badge, deleted_at: new Date().toISOString() }).eq('id', id)
      if (error) return jsonApiError(res, 500, 'Could not delete the report', { supabase: error, context: 'lab delete' })
      await recordHistory(supabase, id, actor, 'delete', ['Report deleted'], T_HISTORY)
      return res.status(200).json({ ok: true })
    }

    if (action === 'relink') {
      const key = newPublicKey()
      const { error } = await supabase.from(T_REPORTS).update({ public_key: key }).eq('id', id)
      if (error) return jsonApiError(res, 500, 'Could not make a new link', { supabase: error, context: 'lab relink' })
      await recordHistory(supabase, id, actor, 'relink', ['Share link replaced — the old link no longer works'], T_HISTORY)
      return res.status(200).json({ public_key: key })
    }
  } catch (err) {
    if (err instanceof InputError) return res.status(400).json({ error: err.message })
    return jsonApiError(res, 500, 'Something went wrong in the lab register', { cause: err, context: 'lab ' + action })
  }
}

/** Lab reports linked to a CIB case or an autopsy report (for their documents) */
export async function labsLinkedTo(supabase, field, id) {
  try {
    const { data, error } = await supabase.from(T_REPORTS).select('file_number, title, evidence_names, subjects, public_key')
      .eq(field, String(id)).eq('is_deleted', false)
    if (error) return []
    return (data || []).filter((r) => r.public_key).map((r) => ({
      file_number: r.file_number, title: r.title, evidence: r.evidence_names || '', subjects: r.subjects || '', link: '/lab?k=' + r.public_key,
    }))
  } catch (_) {
    return []
  }
}
