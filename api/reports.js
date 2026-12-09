// ============================================================
//  CIB – Investigation Reports API
//  GET  /api/reports                    → list all reports (summary rows)
//  GET  /api/reports?nextCaseNumber=1   → preview next case number
//  GET  /api/reports?imageProxy=1&url= → fetch allow-listed HTTPS image for Cropper (same-origin blob)
//  POST /api/reports                     → create new report + all sub-items
//  *    /api/reports?board=…             → Detective Case Board (api/_lib/case-board.js)
//  GET  /api/reports?public=<code>      → COURT REPORT (no login): the report that the
//                                          link /report?k=<code> shows. Read-only.
//  GET  /api/reports?people=cib         → CIB detectives (Lead Investigator list)
//  *    /api/reports?autopsy=…          → Medicolegal Archive · Autopsy Reports (api/_lib/autopsy.js)
//  *    /api/reports?lab=…              → Medicolegal Archive · Lab Analysis Reports (api/_lib/lab.js)
//  *    /api/reports?osint=…            → OSINT city map (api/_lib/osint.js)
// ============================================================
import { randomBytes } from 'crypto'
import { allowMethods } from './_lib/http.js'
import { requireSection } from './_lib/session.js'
import { levelMessage } from './_lib/access.js'
import { getSupabase } from './_lib/supabase.js'
import { getNextCaseNumber } from './_lib/ir-case-number.js'
import { jsonApiError } from './_lib/api-error.js'
import { handleReportImageProxy } from './_lib/image-proxy-handler.js'
import { handleCaseBoard } from './_lib/case-board.js'
import { handleAutopsy, autopsiesForCase } from './_lib/autopsy.js'
import { handleLab, labsLinkedTo } from './_lib/lab.js'
import { handleOsint } from './_lib/osint.js'

// ── Report v2 helpers (shared with api/reports/[id].js) ──────
export const SUSPECT_STATUSES = ['NOT_IDENTIFIED', 'GOVT_EMPLOYEE', 'NON_GOVT']
export const SUSPECT_DISPOSITIONS = ['ARRESTED', 'NOT_ARRESTED']
const SIG_MAX = 400000 // ~300 KB image

/** Secret code for the court report link — 48 random characters, impossible to guess */
export function newPublicKey() {
  return randomBytes(24).toString('hex')
}

function clip(v, max) {
  if (v == null) return null
  const t = String(v).replace(/\u0000/g, '').trim().slice(0, max)
  return t || null
}

/** Section A suspects: [{ name, occupation, affiliation, status, disposition }] */
export function sanitizeClassSuspects(list) {
  if (!Array.isArray(list)) return []
  return list.slice(0, 40).map((x) => ({
    name:        clip(x?.name, 160),
    occupation:  clip(x?.occupation, 160),
    affiliation: clip(x?.affiliation, 160),
    status:      SUSPECT_STATUSES.includes(x?.status) ? x.status : null,
    disposition: SUSPECT_DISPOSITIONS.includes(x?.disposition) ? x.disposition : null,
  })).filter((x) => x.name || x.occupation || x.affiliation || x.status || x.disposition)
}

/** Signature must be a PNG image made by the signature box, or nothing */
export function cleanSignature(v) {
  if (v == null || v === '') return null
  const t = String(v)
  if (t.length > SIG_MAX) return undefined
  return /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(t) ? t : undefined
}

/** Fields only the server may set */
export const SERVER_ONLY_FIELDS = ['public_key', 'lead_signed_at', 'lead_signed_by']

// Never shown on the public court report
const PRIVATE_MAIN = ['id', 'public_key', 'created_by', 'modified_by', 'deleted_by', 'deleted_at',
  'is_deleted', 'lead_investigator_badge']
const PRIVATE_SUB = ['id', 'report_id', 'created_by', 'modified_by', 'modified_at', 'updated_at',
  'created_at', 'is_deleted', 'deleted_at', 'deleted_by']
function strip(obj, keys) {
  const o = { ...obj }
  keys.forEach((k) => { delete o[k] })
  return o
}

/** The court report: anyone with the link may read it, nobody may change it */
async function handlePublicReport(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Robots-Tag', 'noindex, nofollow')
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' })
  const key = String(req.query.public || '')
  if (!/^[a-f0-9]{32,96}$/i.test(key)) return res.status(404).json({ error: 'Report not found' })
  const supabase = getSupabase()
  const { data: report, error } = await supabase
    .from('investigation_reports').select('*')
    .eq('public_key', key).eq('is_deleted', false).maybeSingle()
  if (error) return jsonApiError(res, 500, 'Could not load this report', { supabase: error, context: 'reports public' })
  if (!report) return res.status(404).json({ error: 'Report not found' })
  const tables = ['ir_debrief_entries', 'ir_suspects', 'ir_victims', 'ir_witnesses', 'ir_evidences']
  const subs = await Promise.all(tables.map((t) =>
    supabase.from(t).select('*').eq('report_id', report.id).eq('is_deleted', false).order('sort_order')))
  const bad = subs.find((x) => x.error)
  if (bad) return jsonApiError(res, 500, 'Could not load this report', { supabase: bad.error, context: 'reports public sub' })
  const [debrief, suspects, victims, witnesses, evidences] = subs.map((x) => (x.data || []).map((r) => strip(r, PRIVATE_SUB)))
  // Autopsy reports (Medicolegal Archive) linked to this case — their own share links
  const autopsies = await autopsiesForCase(supabase, report.id)
  const labs = await labsLinkedTo(supabase, 'linked_report_id', report.id)
  return res.status(200).json({
    report: {
      ...strip(report, PRIVATE_MAIN),
      debrief_entries: debrief, suspects, victims, witnesses, evidences,
      autopsies: autopsies.map((a) => ({ file_number: a.file_number, patient_name: a.patient_name, victim: a.linked_victim, link: '/autopsy?k=' + a.public_key })),
      labs,
    },
  })
}

function actorFrom(req, session) {
  return req.headers['x-actor'] || session.badge || null
}

/** Server-owned audit fields for ir_* child rows (never trust client). */
function irSubRowAudit(actor) {
  const now = new Date().toISOString()
  return {
    created_by: actor,
    modified_at: now,
    modified_by: actor,
    updated_at: now,
    is_deleted: false,
  }
}

export default async function handler(req, res) {
  try {
    // Detective Case Board (kanban) shares this function — see api/_lib/case-board.js
    if (req.query?.board) return handleCaseBoard(req, res)
    // Medicolegal Archive · Autopsy Reports — see api/_lib/autopsy.js
    if (req.query?.autopsy != null) return handleAutopsy(req, res)
    // Medicolegal Archive · Lab Analysis Reports — see api/_lib/lab.js
    if (req.query?.lab != null) return handleLab(req, res)
    // OSINT city map — see api/_lib/osint.js (public read when switched on)
    if (req.query?.osint != null) return handleOsint(req, res)
    // Court report link — the only part of this API that needs no login
    if (req.query?.public != null) return handlePublicReport(req, res)

    if (!allowMethods(req, res, ['GET', 'POST', 'OPTIONS'])) return

    // Preflight for JSON POST + custom headers — no auth on OPTIONS.
    if (req.method === 'OPTIONS') {
      res.status(204).end()
      return
    }

    // At least "View" on Investigation Reports (api/_lib/access.js)
    const session = await requireSection(req, res, 'reports', 1)
    if (!session) return

    const supabase = getSupabase()

    // ── GET: image proxy for Cropper (CDN without CORS) ───────
    const iq = req.query?.imageProxy
    if (
      req.method === 'GET' &&
      (iq === '1' || iq === 'true' || String(iq || '').toLowerCase() === 'yes')
    ) {
      await handleReportImageProxy(req, res)
      return
    }

    // ── GET: CIB detectives for the Lead Investigator list ────
    if (req.method === 'GET' && req.query?.people === 'cib') {
      const { data, error } = await supabase
        .from('users').select('badge,name,rank,is_active').eq('CIB', true)
        .order('name', { ascending: true }).limit(500)
      if (error) return jsonApiError(res, 500, 'Failed to load CIB detectives', { supabase: error, context: 'reports people' })
      const people = (data || []).filter((u) => u.is_active !== false)
        .map((u) => ({ badge: u.badge, name: u.name || u.badge, rank: u.rank || '' }))
      return res.status(200).json({ people })
    }

    // ── GET: next case number (preview for new form) ─────────
    if (req.method === 'GET' && (req.query?.nextCaseNumber === '1' || req.query?.next === '1')) {
      try {
        const next_case_number = await getNextCaseNumber(supabase)
        return res.status(200).json({ next_case_number })
      } catch (e) {
        return jsonApiError(res, 500, e?.message || 'Next case number failed', {
          cause: e,
          context: 'reports GET nextCaseNumber',
        })
      }
    }

    // ── GET: list reports ────────────────────────────────────
    if (req.method === 'GET') {
      const { data, error } = await supabase
        .from('investigation_reports')
        .select(
          'id,case_number,case_title,category,offense_type,date_of_offense,case_status,lead_investigators,public_key,created_at,created_by,updated_at,modified_at,modified_by,is_deleted',
        )
        .eq('is_deleted', false)
        .order('created_at', { ascending: false })

      if (error) {
        return jsonApiError(res, 500, 'Failed to list investigation reports', {
          supabase: error,
          context: 'reports GET list',
        })
      }
      return res.status(200).json({ reports: data || [] })
    }

    // ── POST: create new report ──────────────────────────────
    if (req.method === 'POST') {
      if (session.level < 2) return res.status(403).json({ error: levelMessage('reports', 2) })
      const {
        victims = [], suspects = [], witnesses = [],
        evidences = [], debrief_entries = [],
        ...main
      } = req.body || {}

      const signature = cleanSignature(main.lead_signature)
      if (signature === undefined) return res.status(400).json({ error: 'The signature image is not valid. Please sign again.' })
      const nextCase = await getNextCaseNumber(supabase)
      const actor = actorFrom(req, session)
      const nowIso = new Date().toISOString()
      const row = {
      case_number:              nextCase,
      case_title:               main.case_title               || null,
      category:                 main.category                 || 'A',
      offense_type:             main.offense_type             || null,
      mdw_incident_number:      main.mdw_incident_number      || null,
      building_number:          main.building_number          || null,
      address:                  main.address                  || null,
      bureau_name:              main.bureau_name              || 'CID',
      agency_code:              main.agency_code              || null,
      specific_location:        main.specific_location        || null,
      location_code:            main.location_code            || null,
      date_of_offense:          main.date_of_offense          || null,
      time_of_offense:          main.time_of_offense          || null,
      day_of_offense:           main.day_of_offense           || null,
      date_reported:            main.date_reported            || null,
      day_reported:             main.day_reported             || null,
      jurisdiction_lspd:        !!main.jurisdiction_lspd,
      jurisdiction_sast:        !!main.jurisdiction_sast,
      jurisdiction_lscs:        !!main.jurisdiction_lscs,
      jurisdiction_state:       !!main.jurisdiction_state,
      lead_investigators:       main.lead_investigators       || null,
      prosecutor:               main.prosecutor               || null,
      prosecutor_time_start:    main.prosecutor_time_start    || null,
      prosecutor_time_end:      main.prosecutor_time_end      || null,
      suspect_status:           main.suspect_status           || null,
      suspect_disposition:      main.suspect_disposition      || null,
      suspect_notes:            main.suspect_notes            || null,
      closure_summary:          main.closure_summary          || null,
      closure_forensic:         main.closure_forensic         || null,
      closure_suspect_id:       main.closure_suspect_id       || null,
      closure_final_disposition:main.closure_final_disposition|| null,
      closure_time_received:    main.closure_time_received    || null,
      closure_time_arrived:     main.closure_time_arrived     || null,
      closure_type:             main.closure_type             || 'CID',
      closure_detective_name:   main.closure_detective_name   || null,
      closure_date:             main.closure_date             || null,
      closure_returned_to_service: main.closure_returned_to_service || null,
      case_referred_to:         main.case_referred_to         || null,
      case_status:              main.case_status              || 'OPEN',
      prosecutor_final_name:    main.prosecutor_final_name    || null,
      prosecutor_final_occupation: main.prosecutor_final_occupation || null,
      detective_how_closed:     main.detective_how_closed     || null,
      detective_suspect_developed: !!main.detective_suspect_developed,
      detective_suspect_arrested:  !!main.detective_suspect_arrested,
      detective_entered_forensics: !!main.detective_entered_forensics,
      detective_evidence_recovered:!!main.detective_evidence_recovered,
      detective_value_of_property: main.detective_value_of_property || null,
      detective_cleared_forensics: !!main.detective_cleared_forensics,
      detective_referred_to:    main.detective_referred_to    || null,
      detective_date_referral:  main.detective_date_referral  || null,
      first_responder_name:       main.first_responder_name       || null,
      first_responder_occupation: main.first_responder_occupation || null,
      medic_involved_name:        main.medic_involved_name        || null,
      medic_involved_role:        main.medic_involved_role        || null,
      incident_report_optional:   main.incident_report_optional   || null,
      incident_report_written_by: main.incident_report_written_by || null,
      // ── Report v2 ──
      public_key:               newPublicKey(),
      classification_suspects:  sanitizeClassSuspects(main.classification_suspects),
      lead_investigator_badge:  clip(main.lead_investigator_badge, 120),
      report_date_completed:    main.report_date_completed    || null,
      report_date_submitted:    main.report_date_submitted    || null,
      lead_signature:           signature,
      lead_signed_by:           signature ? (session.name || session.badge) : null,
      lead_signed_at:           signature ? nowIso : null,
      is_deleted:               false,
      created_by:               actor,
      modified_at:              nowIso,
      modified_by:              actor,
    }

      const { data: report, error: mainErr } = await supabase
        .from('investigation_reports')
        .insert(row)
        .select()
        .single()

      if (mainErr) {
        return jsonApiError(res, 500, 'Failed to insert investigation report', {
          supabase: mainErr,
          context: 'reports POST insert main',
        })
      }
      const reportId = report.id

      try {
        await insertSubItems(
          supabase,
          reportId,
          { victims, suspects, witnesses, evidences, debrief_entries },
          actor,
        )
      } catch (e) {
        return jsonApiError(res, 500, e?.message || 'Failed to save related rows (victims/suspects/etc.)', {
          cause: e,
          context: 'reports POST insertSubItems',
          ...(e?.supabase && { supabase: e.supabase }),
        })
      }

      return res.status(201).json({ report })
    }
  } catch (e) {
    return jsonApiError(res, 500, e?.message || 'Unexpected error in reports handler', {
      cause: e,
      context: 'reports handler',
    })
  }
}

export async function insertSubItems(
  supabase,
  reportId,
  { victims, suspects, witnesses, evidences, debrief_entries },
  actor,
) {
  const audit = irSubRowAudit(actor)
  const inserts = []

  if (victims?.length)
    inserts.push(supabase.from('ir_victims').insert(
      victims.map((v, i) => ({ ...sanitizeVictim(v), ...audit, report_id: reportId, sort_order: i })),
    ))
  if (suspects?.length)
    inserts.push(supabase.from('ir_suspects').insert(
      suspects.map((s, i) => ({ ...sanitizeSuspect(s), ...audit, report_id: reportId, sort_order: i })),
    ))
  if (witnesses?.length)
    inserts.push(supabase.from('ir_witnesses').insert(
      witnesses.map((w, i) => ({ ...sanitizeWitness(w), ...audit, report_id: reportId, sort_order: i })),
    ))
  if (evidences?.length)
    inserts.push(supabase.from('ir_evidences').insert(
      evidences.map((e, i) => ({ ...sanitizeEvidence(e), ...audit, report_id: reportId, sort_order: i })),
    ))
  if (debrief_entries?.length)
    inserts.push(supabase.from('ir_debrief_entries').insert(
      debrief_entries.map((d, i) => ({ ...sanitizeDebrief(d), ...audit, report_id: reportId, sort_order: i })),
    ))

  if (inserts.length) {
    const results = await Promise.all(inserts)
    const bad = results.find((r) => r?.error)
    if (bad?.error) {
      const err = new Error(bad.error.message || bad.error.details || 'Database rejected sub-item insert')
      err.supabase = bad.error
      throw err
    }
  }
}

/** Normalized crop { nx, ny, nw, nh } ∈ [0,1]; optional for PDF/UI framing. */
function sanitizeNormCrop(c) {
  if (!c || typeof c !== 'object') return null
  const nx = Number(c.nx)
  const ny = Number(c.ny)
  const nw = Number(c.nw)
  const nh = Number(c.nh)
  if (![nx, ny, nw, nh].every((n) => Number.isFinite(n))) return null
  if (nw < 1e-4 || nh < 1e-4 || nx < 0 || ny < 0 || nx + nw > 1.0001 || ny + nh > 1.0001) return null
  return { nx, ny, nw, nh }
}

function sanitizePortraitLandscape(val, fallback) {
  const s = String(val || '').toLowerCase()
  if (s === 'landscape' || s === 'portrait' || s === 'square') return s
  return fallback
}

function sanitizeVictim(v) {
  return {
    id_code: v.id_code || null, full_name: v.full_name || null,
    age: v.age || null, sex: v.sex || null, race: v.race || null,
    telephone: v.telephone || null, welfare_occupation: v.welfare_occupation || null,
    notes: v.notes || null, family: v.family || null,
    autopsy_by: v.autopsy_by || null, autopsy_summary: v.autopsy_summary || null,
    photo_url: v.photo_url || null,
    photo_orientation: sanitizePortraitLandscape(v.photo_orientation, 'portrait'),
    photo_crop: sanitizeNormCrop(v.photo_crop),
    cause_of_death: v.cause_of_death || null,
    cause_of_injury: v.cause_of_injury || null,
    family_contact_name: v.family_contact_name || null,
    family_contact_phone: v.family_contact_phone || null,
    medical_debrief: v.medical_debrief || null,
  }
}
function sanitizeSuspect(s) {
  return {
    id_code: s.id_code || null, full_name: s.full_name || null,
    description: s.description || null, dob: s.dob || null,
    sex: s.sex || null, age: s.age || null, race: s.race || null,
    telephone: s.telephone || null, welfare_occupation: s.welfare_occupation || null,
    family: s.family || null, interrogation_url: s.interrogation_url || null,
    interrogation_summary: s.interrogation_summary || null,
    mugshot_url: s.mugshot_url || null,
    mugshot_orientation: sanitizePortraitLandscape(s.mugshot_orientation, 'portrait'),
    mugshot_crop: sanitizeNormCrop(s.mugshot_crop),
    affiliation: s.affiliation || null,
    reason_of_suspicion: s.reason_of_suspicion || null,
  }
}
function sanitizeWitness(w) {
  return {
    id_code: w.id_code || null, full_name: w.full_name || null,
    status: w.status || null, welfare: w.welfare || null,
    occupation: w.welfare_occupation ?? w.occupation ?? null,
    content: w.content || null,
    is_expert: !!w.is_expert,
    expertise: w.expertise || null,
  }
}
function sanitizeEvidence(e) {
  const aspect = String(e.image_crop_aspect || e.crop_aspect || 'free').toLowerCase()
  const cropAspect = aspect === 'square' ? 'square' : 'free'
  return {
    id_code: e.id_code || null, name: e.name || null,
    was_status: e.was_status ?? e.evidence_was ?? null,
    evidence_status: e.evidence_status || null,
    date_of_retrieval: e.date_of_retrieval || null,
    image_url: e.image_url || null,
    image_orientation: sanitizePortraitLandscape(e.image_orientation, 'landscape'),
    image_crop: sanitizeNormCrop(e.image_crop),
    image_crop_aspect: cropAspect,
    summary: e.summary || null,
  }
}
function sanitizeDebrief(d) {
  return {
    title: d.title || null, date_of_incident: d.date_of_incident || null,
    content: d.content || null,
  }
}
