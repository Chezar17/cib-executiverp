// ============================================================
//  NEXUS — OSINT State of San Andreas map (places, gang locations, photos)
//  Served through api/reports.js (no new serverless function —
//  Vercel Hobby plan is capped at 12).
//
//  ROUTES  (all on /api/reports?osint=<action>)
//    GET  config            → who am I here, is the map public?          [anyone]
//    GET  list              → categories + places (+ gangs not yet pinned) [public or View]
//    GET  history&id=       → change history of one place                [Contribute]
//    POST save              → add / change a place                       [Contribute own · Manage any]
//    POST delete&id=        → remove a place (the gang profile stays)    [Contribute own · Manage any]
//    POST category          → add / change a category                    [Manage]
//    POST category-delete&id=                                            [Manage]
//    POST upload            → upload one photo, returns its link         [Contribute]
//    POST setting           → { public?, view?, water?, zones? }         [Super Admin]
//    POST area-save / area-delete&id=   → drawn zones (gang territory, jurisdiction)  [Contribute own · Manage any]
//    POST upload-link       → copies a pasted picture link into our storage   [Contribute]
//    *    brief-…            → Intelligence Briefings (api/_lib/briefing.js)
//    POST views-save        → the view buttons at the bottom of the map        [Manage]
//    GET  homicides         → homicide reports that can get a pin                [Reports View + Contribute]
//    GET  incident-for&report=  /  POST incident-save / incident-delete  → used by the report form
//
//  Access (User Management → Access Control):
//    "OSINT · State of San Andreas map" View = see the map · Contribute/Manage = add & edit
//    "OSINT · Restricted places"   View = also see places marked "restricted"
//  Defaults: CIB = Manage + sees restricted · everyone else = View only.
//  Public visitors (no login) only see places marked "public", and only
//  while the Super Admin has the map set to Public.
//
//  DATABASE: run docs/sql/osint.sql first.
// ============================================================

import { randomBytes } from 'crypto'
import { getSupabase as realGetSupabase } from './supabase.js'
import { getSessionFromToken, getSessionToken } from './session.js'
import { canModify, levelMessage, OWN_ONLY_MSG } from './access.js'
import { jsonApiError } from './api-error.js'
import { line, para, cleanUrl, cleanDate, recordHistory, InputError } from './autopsy.js'
import { handleBriefing } from './briefing.js'

const T_CAT = 'osint_categories'
const T_PLACE = 'osint_places'
const T_HISTORY = 'osint_history'
const T_SETTINGS = 'site_settings'
const T_GANGS = 'gangs'
const T_AREA = 'osint_areas'
const T_REPORTS = 'investigation_reports'
const AREA_KINDS = ['gang', 'jurisdiction', 'other']
const HOMICIDE_RE = /homicide|murder/i
const REPORT_LINK = '/reports/form/report-form.html?id='
const SECTION = 'osint'
const SECTION_RESTRICTED = 'osint_restricted'
const PHOTO_BUCKET = 'osint-photos'
const PHOTO_MAX_BYTES = 2500000
const LORE_TYPES = ['sighting', 'ghost', 'legend', 'ufo', 'cryptid', 'other']
const ICONS = ['pin', 'eye', 'skull', 'gang', 'restaurant', 'gas', 'store', 'clothing', 'bar', 'hospital', 'police', 'mechanic', 'bank', 'house', 'car', 'weapon', 'drug', 'star']
const THREATS = ['critical', 'high', 'medium', 'low']

export class OsintError extends Error {}
function fail (msg) { throw new OsintError(msg) }

// ── Who is asking ─────────────────────────────────────────────
async function whoIs (req, deps) {
  const get = deps.getSession || (async (r) => getSessionFromToken(getSessionToken(r)))
  try { return await get(req) } catch (_) { return null }
}
function levelOf (s) { return (s && s.access && s.access.sections && s.access.sections[SECTION]) || 0 }
function reportsLevel (s) { return (s && s.access && s.access.sections && s.access.sections.reports) || 0 }
function seesRestricted (s) {
  if (!s) return false
  const a = (s.access && s.access.sections) || {}
  return (a[SECTION_RESTRICTED] || 0) >= 1 || (a[SECTION] || 0) >= 2
}
async function readSetting (supabase, key) {
  try {
    const { data, error } = await supabase.from(T_SETTINGS).select('value').eq('key', key).maybeSingle()
    if (error || !data) return undefined
    return data.value
  } catch (_) { return undefined }
}
async function isPublic (supabase) {
  const v = await readSetting(supabase, 'osint_public')
  return v === undefined || (v !== false && v !== 'false')
}
async function saveSetting (supabase, key, value, badge) {
  const { error } = await supabase.from(T_SETTINGS).upsert([{ key, value, updated_at: new Date().toISOString(), updated_by: badge }], { onConflict: 'key' })
  if (error) throw error
}
// The 3D map and the satellite map lined up: 3+ matching points → numbers that convert one into the other
function cleanFlat (f) {
  if (f === null) return null
  if (!f || !Array.isArray(f.pairs) || f.pairs.length < 3 || f.pairs.length > 12) fail('Line up the maps with at least 3 points.')
  const pairs = f.pairs.map((q) => {
    if (!q || !Array.isArray(q.p) || q.p.length !== 3 || !Array.isArray(q.q) || q.q.length !== 2) fail('Invalid line-up point.')
    return { p: q.p.map(num), q: q.q.map(num) }
  })
  if (!Array.isArray(f.m) || f.m.length !== 6) fail('Invalid line-up.')
  return { pairs, m: f.m.map(num), z: num(f.z || 0) }
}
function cleanZones (z) {
  if (!Array.isArray(z)) fail('Invalid sound zones.')
  return z.slice(0, 80).map((q) => {
    if (!q || !['city', 'forest', 'sea'].includes(q.type)) fail('Invalid sound zone.')
    const r = num(q.r); if (!(r > 0)) fail('Invalid sound zone.')
    return { type: q.type, x: num(q.x), y: num(q.y), z: num(q.z), r }
  })
}
function cleanView (v) {
  if (v === null) return null
  if (!v || typeof v !== 'object') fail('Invalid map view.')
  const arr = (a) => { if (!Array.isArray(a) || a.length !== 3) fail('Invalid map view.'); return a.map(num) }
  const out = { position: arr(v.position), target: arr(v.target) }
  if (typeof v.frame === 'string') out.frame = line(v.frame, 20)
  return out
}

// ── Cleaning what the page sends ──────────────────────────────
function num (v) { const n = Number(v); if (!Number.isFinite(n) || Math.abs(n) > 1e7) fail('Invalid map position.'); return n }
function point (v) {
  if (v === null || v === undefined || v === '') return null
  if (typeof v !== 'object') fail('Invalid map position.')
  return { x: num(v.x), y: num(v.y), z: num(v.z) }
}
function cleanColor (v) {
  const t = String(v || '').trim()
  return /^#[0-9a-fA-F]{6}$/.test(t) ? t : '#C9A84C'
}
function cleanPhotos (arr) {
  if (!Array.isArray(arr)) return []
  return arr.slice(0, 24).map((p) => ({ url: cleanUrl(p && p.url), caption: line(p && p.caption, 160) })).filter((p) => p.url)
}
function cleanDetails (arr) {
  if (!Array.isArray(arr)) return []
  return arr.slice(0, 40).map((d) => ({ k: line(d && d.k, 60), v: line(d && d.v, 300) })).filter((d) => d.k && d.v)
}
function cleanTags (arr) {
  if (!Array.isArray(arr)) return []
  return Array.from(new Set(arr.slice(0, 30).map((t) => line(t, 40).toLowerCase()).filter(Boolean)))
}
function cleanList (arr) {
  if (!Array.isArray(arr)) return []
  return arr.slice(0, 300).map((x) => line(x, 120)).filter(Boolean)
}
function cleanPinIcon (v) { return cleanUrl(v) || null }
function cleanLogo (v) {
  if (!v) return null
  const t = String(v)
  if (/^https:\/\//i.test(t)) return cleanUrl(t)
  if (t.length < 3500000 && /^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/]+=*$/.test(t)) return t
  fail('The gang logo must be an image link (https://…) or a small picture.')
}

function placeOut (p, cats) {
  const c = cats ? cats.find((x) => String(x.id) === String(p.category_id)) : null
  return {
    id: p.id, category_id: p.category_id, gang_id: p.gang_id || null, name: p.name, area: p.area || '',
    description: p.description || '', details: p.details || [], tags: p.tags || [], photos: p.photos || [],
    pos: p.pos || null, eye: p.eye || null, pin_icon: p.pin_icon || '', report_id: p.report_id || null, visibility: p.visibility || 'public', verified_at: p.verified_at || null,
    created_by: p.created_by || null, created_by_name: p.created_by_name || null, created_at: p.created_at,
    updated_by_name: p.updated_by_name || null, updated_at: p.updated_at, is_gang: !!(c && c.is_gang), is_incident: !!(c && c.is_incident), is_lore: !!(c && c.is_lore),
    lore_type: p.lore_type || '', lore_seen_at: p.lore_seen_at || null
  }
}

// Homicide incident pins: everything shown comes from the Investigation Report.
// Visibility decides who gets the pin at all (Everyone = anyone, Restricted = restricted-places access).
const REPORT_COLS = 'id,case_number,case_title,offense_type,date_of_offense,time_of_offense,case_status,lead_investigators,incident_report_optional,is_deleted'
function cleanPic (u) { return cleanUrl(u) || '' }
async function reportDetails (supabase, ids) {
  const out = new Map()
  if (!ids.length) return out
  const { data: reps } = await supabase.from(T_REPORTS).select(REPORT_COLS).in('id', ids)
  const live = (reps || []).filter((r) => !r.is_deleted)
  if (!live.length) return out
  const liveIds = live.map((r) => r.id)
  const [v, su, w] = await Promise.all([
    supabase.from('ir_victims').select('report_id,full_name,welfare_occupation,photo_url,sort_order,is_deleted').in('report_id', liveIds),
    supabase.from('ir_suspects').select('report_id,full_name,welfare_occupation,mugshot_url,sort_order,is_deleted').in('report_id', liveIds),
    supabase.from('ir_witnesses').select('report_id,full_name,occupation,expertise,is_expert,sort_order,is_deleted').in('report_id', liveIds)
  ])
  const rows = (res, rid) => ((res && res.data) || []).filter((x) => String(x.report_id) === String(rid) && !x.is_deleted).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
  for (const r of live) {
    out.set(String(r.id), {
      report_id: r.id, case_number: r.case_number || '', title: r.case_title || '',
      date: r.date_of_offense || null, time: r.time_of_offense || '', offense: r.offense_type || '', status: r.case_status || '',
      lead: Array.isArray(r.lead_investigators) ? r.lead_investigators.join(', ') : (r.lead_investigators || ''),
      report: r.incident_report_optional || '',
      victims: rows(v, r.id).map((x) => ({ name: x.full_name || '', occupation: x.welfare_occupation || '', photo: cleanPic(x.photo_url) })),
      suspects: rows(su, r.id).map((x) => ({ name: x.full_name || '', occupation: x.welfare_occupation || '', photo: cleanPic(x.mugshot_url) })),
      experts: rows(w, r.id).filter((x) => x.is_expert).map((x) => ({ name: x.full_name || '', expertise: x.expertise || '', occupation: x.occupation || '' }))
    })
  }
  return out
}
function incidentOut (p, detail, canSeeReports) {
  return { ...p, name: detail.title || 'Homicide', incident: { ...detail, link: canSeeReports ? REPORT_LINK + encodeURIComponent(detail.report_id) : '' } }
}

function areaOut (a) {
  return {
    id: a.id, name: a.name, kind: a.kind || 'other', color: a.color || '#C9A84C', gang_id: a.gang_id || null, notes: a.notes || '',
    points: Array.isArray(a.points) ? a.points : [], closed: a.closed !== false, visibility: a.visibility || 'public',
    created_by: a.created_by || null, updated_by_name: a.updated_by_name || null, updated_at: a.updated_at
  }
}
function cleanPoints (arr) {
  if (!Array.isArray(arr) || arr.length < 2 || arr.length > 400) fail('A zone needs at least 2 points (and at most 400).')
  return arr.map((q) => { if (!Array.isArray(q) || q.length !== 3) fail('Invalid zone point.'); return q.map(num) })
}
async function homicideReports (supabase) {
  const { data, error } = await supabase.from(T_REPORTS).select('id,case_number,case_title,offense_type,date_of_offense,case_status,is_deleted').eq('is_deleted', false).limit(2000)
  if (error) throw error
  return (data || []).filter((r) => HOMICIDE_RE.test(r.offense_type || ''))
}
function gangOut (g) {
  return {
    id: g.id, name: g.name, threat: g.threat || 'medium', sector: g.sector || '', location: g.location || '',
    bio: g.bio || '', accent_color: g.accent_color || '', known_og: g.known_og || [], known_members: g.known_members || [],
    logo_url: g.logo_url || ''
  }
}

// Old databases may be missing some gang columns — drop them and retry
async function writeResilient (run, payload) {
  let body = { ...payload }
  for (let i = 0; i < 6; i++) {
    const { data, error } = await run(body)
    if (!error) return data
    const m = /could not find the '(\w+)' column/i.exec(error.message || '')
    if (m && Object.prototype.hasOwnProperty.call(body, m[1])) { const { [m[1]]: _o, ...rest } = body; body = rest; continue }
    throw error
  }
  throw new Error('Saving failed')
}

async function saveGang (supabase, gangId, name, g, session) {
  const fields = {
    name,
    threat: THREATS.includes(g.threat) ? g.threat : 'medium',
    sector: line(g.sector, 80) || null,
    location: line(g.location, 160) || null,
    bio: para(g.bio, 20000) || null,
    accent_color: g.accent_color ? cleanColor(g.accent_color) : null,
    known_og: cleanList(g.known_og),
    known_members: cleanList(g.known_members),
    logo_url: cleanLogo(g.logo_url)
  }
  const now = new Date().toISOString()
  if (gangId) {
    await writeResilient((b) => supabase.from(T_GANGS).update(b).eq('id', gangId), { ...fields, updated_at: now })
    return gangId
  }
  const { data: last } = await supabase.from(T_GANGS).select('org_seq').order('org_seq', { ascending: false }).limit(1)
  const orgSeq = ((last && last[0] && last[0].org_seq) || 0) + 1
  const row = await writeResilient((b) => supabase.from(T_GANGS).insert([b]).select('id').single(),
    { ...fields, org_seq: orgSeq, created_by: session.badge, created_at: now, updated_at: now })
  return row && row.id
}

function describeChanges (before, after, catName) {
  if (!before) return ['Added "' + after.name + '"' + (catName ? ' (' + catName + ')' : '')]
  const out = []
  const label = { name: 'name', area: 'area', description: 'description', category_id: 'category', visibility: 'who can see it', verified_at: 'last verified date' }
  for (const k of Object.keys(label)) if (String(before[k] || '') !== String(after[k] || '')) out.push('Changed ' + label[k])
  if (JSON.stringify(before.details || []) !== JSON.stringify(after.details || [])) out.push('Changed details')
  if (JSON.stringify(before.tags || []) !== JSON.stringify(after.tags || [])) out.push('Changed tags')
  if (JSON.stringify(before.photos || []) !== JSON.stringify(after.photos || [])) out.push('Changed photos')
  if (JSON.stringify(before.pos || null) !== JSON.stringify(after.pos || null)) out.push('Moved the pin')
  if (String(before.pin_icon || '') !== String(after.pin_icon || '')) out.push('Changed pin picture')
  return out.length ? out : ['Saved without changes']
}

// ── Photo storage ─────────────────────────────────────────────
function isOurPhoto (url) { return /\/storage\/v1\/object\/public\/osint-photos\//.test(url) }
async function storePhoto (supabase, res, buf, kind) {
  const now = new Date()
  const ext = kind === 'jpeg' ? 'jpg' : kind
  const path = now.getUTCFullYear() + '/' + String(now.getUTCMonth() + 1).padStart(2, '0') + '/' + randomBytes(12).toString('hex') + '.' + ext
  const store = supabase.storage.from(PHOTO_BUCKET)
  const { error } = await store.upload(path, buf, { contentType: 'image/' + kind, upsert: false, cacheControl: '31536000' })
  if (error) {
    const missing = /bucket|not found/i.test(error.message || '')
    return res.status(missing ? 503 : 500).json({ error: missing ? 'Photo uploads are not switched on yet (run docs/sql/osint.sql in Supabase).' : 'Could not save the picture.' })
  }
  const { data } = store.getPublicUrl(path)
  return res.status(200).json({ url: data.publicUrl })
}
const VIEW_ICONS = ['all', 'gang', 'police', 'skull', 'store', 'hospital', 'pin', 'star', 'zone', 'car', 'bar', 'house']
function cleanViews (arr) {
  if (!Array.isArray(arr)) fail('Invalid views.')
  return arr.slice(0, 12).map((v) => {
    const name = line(v && v.name, 30); if (!name) fail('Every view needs a name.')
    return {
      id: line(v.id, 30) || ('v' + randomBytes(4).toString('hex')), name,
      icon: VIEW_ICONS.includes(v.icon) ? v.icon : 'pin',
      cats: Array.isArray(v.cats) ? v.cats.slice(0, 60).map((x) => line(x, 40)).filter(Boolean) : [],
      zones: Array.isArray(v.zones) ? v.zones.filter((k) => AREA_KINDS.includes(k)) : []
    }
  })
}

// ── Handler ───────────────────────────────────────────────────
export async function handleOsint (req, res, deps = {}) {
  const supabase = deps.supabase || realGetSupabase()
  const action = String(req.query.osint || '').trim() || 'list'
  try {
    const session = await whoIs(req, deps)
    const level = levelOf(session)
    if (action.startsWith('brief-')) return await handleBriefing(action, req, res, { supabase, session })
    const pub = await isPublic(supabase)

    // ── Anyone ─────────────────────────────────────────────
    if (req.method === 'GET' && action === 'config') {
      return res.status(200).json({
        public: pub, loggedIn: !!session, name: session ? session.name : null,
        level, canEdit: level >= 2, canManage: level >= 3, seesRestricted: seesRestricted(session),
        superAdmin: !!(session && session.superAdmin),
        briefLevel: (session && session.access && session.access.sections && session.access.sections.briefing) || 0,
        view: (await readSetting(supabase, 'osint_view')) || null,
        water: (await readSetting(supabase, 'osint_water')) || null,
        zones: (await readSetting(supabase, 'osint_zones')) || [],
        views: (await readSetting(supabase, 'osint_views')) || null,
        flat: (await readSetting(supabase, 'osint_flat')) || null
      })
    }

    if (req.method === 'GET' && action === 'list') {
      if (!session && !pub) return res.status(401).json({ error: 'Please log in to see the State of San Andreas map.', code: 'LOGIN_REQUIRED' })
      if (session && level < 1 && !pub) return res.status(403).json({ error: 'You do not have access to the State of San Andreas map.' })
      const restricted = seesRestricted(session)
      const { data: cats, error: e1 } = await supabase.from(T_CAT).select('*').order('sort', { ascending: true })
      if (e1) throw e1
      let q = supabase.from(T_PLACE).select('*').eq('is_deleted', false).order('name', { ascending: true })
      if (!restricted) q = q.eq('visibility', 'public')
      const { data: places, error: e2 } = await q
      if (e2) throw e2
      let out = (places || []).map((p) => placeOut(p, cats || []))
      // homicide incidents: add the report summary (or hide it)
      const incIds = out.filter((p) => p.is_incident && p.report_id).map((p) => p.report_id)
      if (out.some((p) => p.is_incident)) {
        const det = await reportDetails(supabase, incIds)
        const seeRep = reportsLevel(session) >= 1
        out = out.filter((p) => !p.is_incident || det.has(String(p.report_id)))   // report deleted → pin hidden
          .map((p) => p.is_incident ? incidentOut(p, det.get(String(p.report_id)), seeRep) : p)
      }
      // drawn zones (gang territory, jurisdiction…)
      let areas = []
      try {
        let qa = supabase.from(T_AREA).select('*').eq('is_deleted', false).order('name', { ascending: true })
        if (!restricted) qa = qa.eq('visibility', 'public')
        const { data: ar, error: ea } = await qa
        if (!ea) areas = (ar || []).map(areaOut)
      } catch (_) {}
      // Gang profiles for gang places (and gangs not pinned yet, for editors)
      let gangs = []
      const needIds = out.filter((p) => p.gang_id).map((p) => p.gang_id)
      if (needIds.length || level >= 2) {
        const { data: g } = await supabase.from(T_GANGS).select('*').order('org_seq', { ascending: true })
        gangs = (g || []).filter((x) => level >= 2 || needIds.some((id) => String(id) === String(x.id))).map(gangOut)
      }
      const pinned = new Set(out.map((p) => String(p.gang_id || '')))
      return res.status(200).json({
        categories: (cats || []).map((c) => ({ id: c.id, name: c.name, icon: c.icon, color: c.color, is_gang: !!c.is_gang, is_incident: !!c.is_incident, is_lore: !!c.is_lore, restricted: !!c.restricted, template: c.template || [], sort: c.sort })),
        places: out,
        areas,
        seesReports: reportsLevel(session) >= 1,
        gangs,
        unpinned: level >= 2 ? gangs.filter((g) => !pinned.has(String(g.id))).map((g) => g.id) : []
      })
    }

    // ── Logged-in editors from here on ─────────────────────
    if (!session) return res.status(401).json({ error: 'Please log in first.' })

    if (req.method === 'POST' && action === 'setting') {
      if (!session.superAdmin) return res.status(403).json({ error: 'Only the Super Admin can change this.' })
      const b = req.body || {}
      const out = {}
      if (Object.prototype.hasOwnProperty.call(b, 'public')) { out.public = b.public === true; await saveSetting(supabase, 'osint_public', out.public, session.badge) }
      if (Object.prototype.hasOwnProperty.call(b, 'view')) { out.view = cleanView(b.view); await saveSetting(supabase, 'osint_view', out.view, session.badge) }
      if (Object.prototype.hasOwnProperty.call(b, 'flat')) { out.flat = cleanFlat(b.flat); await saveSetting(supabase, 'osint_flat', out.flat, session.badge) }
      if (Object.prototype.hasOwnProperty.call(b, 'zones')) { out.zones = cleanZones(b.zones); await saveSetting(supabase, 'osint_zones', out.zones, session.badge) }
      if (Object.prototype.hasOwnProperty.call(b, 'water')) { out.water = b.water ? cleanColor(b.water) : null; await saveSetting(supabase, 'osint_water', out.water, session.badge) }
      return res.status(200).json(out)
    }

    const briefMaker = ((session && session.access && session.access.sections && session.access.sections.briefing) || 0) >= 2
    if (level < 2 && !(briefMaker && req.method === 'POST' && (action === 'upload' || action === 'upload-link'))) return res.status(403).json({ error: levelMessage(SECTION, 2) })

    // ── Homicide reports that can get a pin (Investigation Reports access needed) ──
    if (req.method === 'GET' && action === 'homicides') {
      if (reportsLevel(session) < 1) return res.status(403).json({ error: 'You need access to Investigation Reports.' })
      const reps = await homicideReports(supabase)
      const { data: pins } = await supabase.from(T_PLACE).select('id,report_id').eq('is_deleted', false)
      return res.status(200).json({ reports: reps.map((r) => ({ id: r.id, case_number: r.case_number || '', title: r.case_title || '', date: r.date_of_offense || null, pinned: (pins || []).find((x) => String(x.report_id) === String(r.id))?.id || null })) })
    }
    if (req.method === 'GET' && action === 'incident-preview') {
      if (reportsLevel(session) < 1) return res.status(403).json({ error: 'You need access to Investigation Reports.' })
      const det = await reportDetails(supabase, [line(req.query.report, 40)])
      const d = [...det.values()][0]
      if (!d) fail('That investigation report was not found.')
      return res.status(200).json({ detail: d })
    }
    if (req.method === 'GET' && action === 'incident-for') {
      if (reportsLevel(session) < 1) return res.status(403).json({ error: 'You need access to Investigation Reports.' })
      const rid = line(req.query.report, 40)
      const { data } = await supabase.from(T_PLACE).select('*').eq('report_id', rid).eq('is_deleted', false).maybeSingle()
      return res.status(200).json({ place: data ? { id: data.id, pos: data.pos, eye: data.eye, visibility: data.visibility } : null })
    }
    // used by the Investigation Report form: one pin per homicide report
    if (req.method === 'POST' && (action === 'incident-save' || action === 'incident-delete')) {
      if (reportsLevel(session) < 1) return res.status(403).json({ error: 'You need access to Investigation Reports.' })
      const b = req.body || {}
      const rid = line(b.report_id, 40)
      const { data: rep } = await supabase.from(T_REPORTS).select('id,case_title,offense_type,is_deleted').eq('id', rid).maybeSingle()
      if (!rep || rep.is_deleted) fail('That investigation report was not found.')
      const { data: existing } = await supabase.from(T_PLACE).select('*').eq('report_id', rid).eq('is_deleted', false).maybeSingle()
      const now = new Date().toISOString()
      if (action === 'incident-delete') {
        if (existing) {
          if (!canModify(session, SECTION, existing.created_by)) return res.status(403).json({ error: OWN_ONLY_MSG })
          await supabase.from(T_PLACE).update({ is_deleted: true, updated_by: session.badge, updated_by_name: session.name || null, updated_at: now }).eq('id', existing.id)
          await recordHistory(supabase, String(existing.id), session, 'delete', ['Removed the homicide pin from the report'], T_HISTORY)
        }
        return res.status(200).json({ ok: true })
      }
      if (!HOMICIDE_RE.test(rep.offense_type || '')) fail('Only homicide reports can have a location pin for now.')
      const pos = point(b.pos); if (!pos) fail('Pick the location on the map first.')
      const { data: cats } = await supabase.from(T_CAT).select('*')
      const cat = (cats || []).find((c) => c.is_incident)
      if (!cat) fail('The Homicide category is missing. Run docs/sql/osint.sql in Supabase.')
      const row = { category_id: cat.id, report_id: rep.id, name: rep.case_title || 'Homicide incident', pos, eye: point(b.eye), visibility: b.visibility === 'public' ? 'public' : 'restricted', gang_id: null }
      let saved
      if (existing) {
        if (!canModify(session, SECTION, existing.created_by) && level < 2) return res.status(403).json({ error: OWN_ONLY_MSG })
        saved = await writeResilient((x) => supabase.from(T_PLACE).update(x).eq('id', existing.id).select('*').single(), { ...row, updated_by: session.badge, updated_by_name: session.name || null, updated_at: now })
        await recordHistory(supabase, String(saved.id), session, 'edit', ['Changed the homicide pin from the report'], T_HISTORY)
      } else {
        saved = await writeResilient((x) => supabase.from(T_PLACE).insert([x]).select('*').single(), { ...row, details: [], tags: [], photos: [], is_deleted: false, created_by: session.badge, created_by_name: session.name || null, created_at: now, updated_by: session.badge, updated_by_name: session.name || null, updated_at: now })
        await recordHistory(supabase, String(saved.id), session, 'create', ['Added the homicide pin from the report'], T_HISTORY)
      }
      return res.status(200).json({ place: { id: saved.id, pos: saved.pos, visibility: saved.visibility } })
    }

    if (req.method === 'GET' && action === 'history') {
      const id = line(req.query.id, 40)
      const { data, error } = await supabase.from(T_HISTORY).select('*').eq('report_id', id).order('id', { ascending: false }).limit(100)
      if (error) throw error
      return res.status(200).json({ history: data || [] })
    }

    // ── Drawn zones ──
    if (req.method === 'POST' && action === 'area-save') {
      const b = req.body || {}
      const name = line(b.name, 120); if (!name) fail('The zone needs a name.')
      const row = {
        name, kind: AREA_KINDS.includes(b.kind) ? b.kind : 'other', color: cleanColor(b.color), notes: para(b.notes, 8000) || null,
        gang_id: b.kind === 'gang' && b.gang_id ? b.gang_id : null, points: cleanPoints(b.points), closed: b.closed !== false,
        visibility: b.visibility === 'restricted' ? 'restricted' : 'public'
      }
      if (row.closed && row.points.length < 3) fail('A shaded zone needs at least 3 points.')
      const now = new Date().toISOString()
      let saved
      if (b.id) {
        const { data: before } = await supabase.from(T_AREA).select('*').eq('id', b.id).eq('is_deleted', false).maybeSingle()
        if (!before) fail('This zone no longer exists.')
        if (!canModify(session, SECTION, before.created_by)) return res.status(403).json({ error: OWN_ONLY_MSG })
        const { data, error } = await supabase.from(T_AREA).update({ ...row, updated_by: session.badge, updated_by_name: session.name || null, updated_at: now }).eq('id', b.id).select('*').single()
        if (error) throw error
        saved = data
        await recordHistory(supabase, 'area-' + saved.id, session, 'edit', ['Changed zone "' + name + '"'], T_HISTORY)
      } else {
        const { data, error } = await supabase.from(T_AREA).insert([{ ...row, is_deleted: false, created_by: session.badge, created_by_name: session.name || null, created_at: now, updated_by: session.badge, updated_by_name: session.name || null, updated_at: now }]).select('*').single()
        if (error) throw error
        saved = data
        await recordHistory(supabase, 'area-' + saved.id, session, 'create', ['Drew zone "' + name + '"'], T_HISTORY)
      }
      return res.status(200).json({ area: areaOut(saved) })
    }
    if (req.method === 'POST' && action === 'area-delete') {
      const id = line(req.query.id, 40)
      const { data } = await supabase.from(T_AREA).select('*').eq('id', id).eq('is_deleted', false).maybeSingle()
      if (!data) fail('This zone no longer exists.')
      if (!canModify(session, SECTION, data.created_by)) return res.status(403).json({ error: OWN_ONLY_MSG })
      const { error } = await supabase.from(T_AREA).update({ is_deleted: true, updated_by: session.badge, updated_at: new Date().toISOString() }).eq('id', id)
      if (error) throw error
      await recordHistory(supabase, 'area-' + id, session, 'delete', ['Removed zone "' + data.name + '"'], T_HISTORY)
      return res.status(200).json({ ok: true })
    }

    if (req.method === 'POST' && action === 'upload') {
      const b = req.body || {}
      const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+=*)$/.exec(String(b.data || ''))
      if (!m) fail('Only JPG, PNG or WEBP pictures can be uploaded.')
      const buf = Buffer.from(m[2], 'base64')
      if (buf.length > PHOTO_MAX_BYTES) fail('This picture is too large. Please use a smaller picture.')
      return storePhoto(supabase, res, buf, m[1])
    }

    // A pasted picture link (Discord links expire!) → the server keeps its own copy
    if (req.method === 'POST' && action === 'upload-link') {
      const b = req.body || {}
      const url = cleanUrl(b.url)
      if (!url || !/^https:\/\//i.test(url)) fail('Paste a full picture link starting with https://')
      if (isOurPhoto(url)) return res.status(200).json({ url, kept: true })
      let host
      try { host = new URL(url).hostname.toLowerCase() } catch (_) { fail('That link is not valid.') }
      if (/^(localhost|.*\.local|.*\.internal)$/.test(host) || /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|\[)/.test(host)) fail('That link is not allowed.')
      const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 9000)
      let r
      try { r = await (deps.fetch || fetch)(url, { signal: ctl.signal, redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (ARGUS map picture copy)', Accept: 'image/*' } }) }
      catch (_) { clearTimeout(timer); fail('Could not open that link. If it is a Discord link it may have expired — copy a fresh link or upload the picture.') }
      clearTimeout(timer)
      if (!r.ok) fail('That link did not give a picture (' + r.status + '). If it is a Discord link it may have expired — copy a fresh link or upload the picture.')
      const type = String(r.headers.get('content-type') || '').toLowerCase()
      const mt = /image\/(jpeg|jpg|png|webp|gif)/.exec(type)
      if (!mt) fail('That link is not a picture.')
      const buf = Buffer.from(await r.arrayBuffer())
      if (buf.length > PHOTO_MAX_BYTES * 2) fail('That picture is too large (over 5 MB).')
      return storePhoto(supabase, res, buf, mt[1] === 'jpg' ? 'jpeg' : mt[1])
    }

    // Views (the buttons at the bottom of the map) — Manage access
    if (req.method === 'POST' && action === 'views-save') {
      if (level < 3) return res.status(403).json({ error: levelMessage(SECTION, 3) })
      const views = cleanViews((req.body || {}).views)
      await saveSetting(supabase, 'osint_views', views, session.badge)
      return res.status(200).json({ views })
    }

    if (req.method === 'POST' && action === 'save') {
      const b = req.body || {}
      const { data: cats } = await supabase.from(T_CAT).select('*')
      const cat = (cats || []).find((c) => String(c.id) === String(b.category_id))
      if (!cat) fail('Choose a category.')
      const name = line(b.name, 120)
      if (!name) fail('The place needs a name.')
      const pos = point(b.pos)
      if (!pos) fail('Click the map to place the pin first.')
      const row = {
        category_id: cat.id, name, area: line(b.area, 120) || null, description: para(b.description, 8000) || null,
        details: cleanDetails(b.details), tags: cleanTags(b.tags), photos: cleanPhotos(b.photos),
        pos, eye: point(b.eye), pin_icon: b.pin_icon ? cleanPinIcon(b.pin_icon) : null, visibility: b.visibility === 'restricted' ? 'restricted' : 'public',
        verified_at: cleanDate(b.verified_at) || null
      }
      const now = new Date().toISOString()
      let before = null
      if (b.id) {
        const { data } = await supabase.from(T_PLACE).select('*').eq('id', b.id).eq('is_deleted', false).maybeSingle()
        if (!data) fail('This place no longer exists.')
        if (!canModify(session, SECTION, data.created_by)) return res.status(403).json({ error: OWN_ONLY_MSG })
        before = data
      }
      // Homicide incident: must point at a homicide report (one pin per report)
      if (cat.is_incident) {
        if (reportsLevel(session) < 1) return res.status(403).json({ error: 'You need access to Investigation Reports to pin a homicide.' })
        const rid = line(b.report_id, 40)
        const { data: rep } = await supabase.from(T_REPORTS).select('id,case_title,offense_type,is_deleted').eq('id', rid).maybeSingle()
        if (!rep || rep.is_deleted) fail('Choose the investigation report for this homicide.')
        if (!HOMICIDE_RE.test(rep.offense_type || '')) fail('Only homicide reports can be pinned for now.')
        const { data: other } = await supabase.from(T_PLACE).select('id').eq('report_id', rep.id).eq('is_deleted', false).maybeSingle()
        if (other && String(other.id) !== String(b.id || '')) fail('This report already has a pin on the map.')
        row.report_id = rep.id
        row.name = rep.case_title || 'Homicide incident'
      } else row.report_id = null
      // Lore & sightings: a type and when it was last seen
      if (cat.is_lore) {
        row.lore_type = LORE_TYPES.includes(b.lore_type) ? b.lore_type : 'other'
        const seen = b.lore_seen_at ? new Date(String(b.lore_seen_at)) : null
        row.lore_seen_at = seen && !isNaN(seen) ? seen.toISOString() : null
      } else { row.lore_type = null; row.lore_seen_at = null }
      // Gang places keep their gang profile in the "gangs" table
      if (cat.is_gang) {
        const gangId = b.gang_id || (before && before.gang_id) || null
        row.gang_id = await saveGang(supabase, gangId, name, b.gang || {}, session)
      } else row.gang_id = null
      let saved
      if (before) {
        saved = await writeResilient((x) => supabase.from(T_PLACE).update(x).eq('id', before.id).select('*').single(),
          { ...row, updated_by: session.badge, updated_by_name: session.name || null, updated_at: now })
        await recordHistory(supabase, String(saved.id), session, 'edit', describeChanges(before, row, cat.name), T_HISTORY)
      } else {
        saved = await writeResilient((x) => supabase.from(T_PLACE).insert([x]).select('*').single(),
          { ...row, is_deleted: false, created_by: session.badge, created_by_name: session.name || null, created_at: now, updated_by: session.badge, updated_by_name: session.name || null, updated_at: now })
        await recordHistory(supabase, String(saved.id), session, 'create', describeChanges(null, row, cat.name), T_HISTORY)
      }
      return res.status(200).json({ place: placeOut(saved, cats) })
    }

    if (req.method === 'POST' && action === 'delete') {
      const id = line(req.query.id, 40)
      const { data } = await supabase.from(T_PLACE).select('*').eq('id', id).eq('is_deleted', false).maybeSingle()
      if (!data) fail('This place no longer exists.')
      if (!canModify(session, SECTION, data.created_by)) return res.status(403).json({ error: OWN_ONLY_MSG })
      const { error } = await supabase.from(T_PLACE).update({ is_deleted: true, updated_by: session.badge, updated_by_name: session.name || null, updated_at: new Date().toISOString() }).eq('id', id)
      if (error) throw error
      await recordHistory(supabase, String(id), session, 'delete', ['Removed "' + data.name + '" from the map'], T_HISTORY)
      return res.status(200).json({ ok: true })
    }

    if (level < 3) return res.status(403).json({ error: levelMessage(SECTION, 3) })

    if (req.method === 'POST' && action === 'category') {
      const b = req.body || {}
      const name = line(b.name, 60)
      if (!name) fail('The category needs a name.')
      const row = {
        name, icon: ICONS.includes(b.icon) ? b.icon : 'pin', color: cleanColor(b.color),
        is_gang: b.is_gang === true, restricted: b.restricted === true,
        ...(b.id ? {} : { is_incident: false }),
        template: cleanList(b.template).slice(0, 20), sort: Number.isFinite(Number(b.sort)) ? Math.round(Number(b.sort)) : 100,
        updated_at: new Date().toISOString()
      }
      const q = b.id ? supabase.from(T_CAT).update(row).eq('id', b.id) : supabase.from(T_CAT).insert([row])
      const { data, error } = await q.select('*').single()
      if (error) throw error
      return res.status(200).json({ category: data })
    }

    if (req.method === 'POST' && action === 'category-delete') {
      const id = line(req.query.id, 40)
      const { data: cc } = await supabase.from(T_CAT).select('is_incident').eq('id', id).maybeSingle()
      if (cc && cc.is_incident) fail('The Homicide category is needed for report pins and can’t be deleted.')
      const { data: used } = await supabase.from(T_PLACE).select('id').eq('category_id', id).eq('is_deleted', false).limit(1)
      if (used && used.length) fail('This category still has places. Move or remove them first.')
      const { error } = await supabase.from(T_CAT).delete().eq('id', id)
      if (error) throw error
      return res.status(200).json({ ok: true })
    }

    return res.status(400).json({ error: 'Unknown action.' })
  } catch (err) {
    if (err instanceof OsintError || err instanceof InputError) return res.status(400).json({ error: err.message })
    const missing = /relation .*osint|osint_\w+.*does not exist|site_settings/i.test(String(err && err.message))
    if (missing) return res.status(503).json({ error: 'The State of San Andreas map is not set up yet. Run docs/sql/osint.sql in Supabase.' })
    return jsonApiError(res, 500, 'Something went wrong on the State of San Andreas map.', { supabase: err, context: 'osint ' + action })
  }
}
