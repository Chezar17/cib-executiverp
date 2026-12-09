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

const T_CAT = 'osint_categories'
const T_PLACE = 'osint_places'
const T_HISTORY = 'osint_history'
const T_SETTINGS = 'site_settings'
const T_GANGS = 'gangs'
const SECTION = 'osint'
const SECTION_RESTRICTED = 'osint_restricted'
const PHOTO_BUCKET = 'osint-photos'
const PHOTO_MAX_BYTES = 2500000
const ICONS = ['pin', 'gang', 'restaurant', 'gas', 'store', 'clothing', 'bar', 'hospital', 'police', 'mechanic', 'bank', 'house', 'car', 'weapon', 'drug', 'star']
const THREATS = ['critical', 'high', 'medium', 'low']

export class OsintError extends Error {}
function fail (msg) { throw new OsintError(msg) }

// ── Who is asking ─────────────────────────────────────────────
async function whoIs (req, deps) {
  const get = deps.getSession || (async (r) => getSessionFromToken(getSessionToken(r)))
  try { return await get(req) } catch (_) { return null }
}
function levelOf (s) { return (s && s.access && s.access.sections && s.access.sections[SECTION]) || 0 }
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
    pos: p.pos || null, eye: p.eye || null, pin_icon: p.pin_icon || '', visibility: p.visibility || 'public', verified_at: p.verified_at || null,
    created_by: p.created_by || null, created_by_name: p.created_by_name || null, created_at: p.created_at,
    updated_by_name: p.updated_by_name || null, updated_at: p.updated_at, is_gang: !!(c && c.is_gang)
  }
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

// ── Handler ───────────────────────────────────────────────────
export async function handleOsint (req, res, deps = {}) {
  const supabase = deps.supabase || realGetSupabase()
  const action = String(req.query.osint || '').trim() || 'list'
  try {
    const session = await whoIs(req, deps)
    const level = levelOf(session)
    const pub = await isPublic(supabase)

    // ── Anyone ─────────────────────────────────────────────
    if (req.method === 'GET' && action === 'config') {
      return res.status(200).json({
        public: pub, loggedIn: !!session, name: session ? session.name : null,
        level, canEdit: level >= 2, canManage: level >= 3, seesRestricted: seesRestricted(session),
        superAdmin: !!(session && session.superAdmin),
        view: (await readSetting(supabase, 'osint_view')) || null,
        water: (await readSetting(supabase, 'osint_water')) || null,
        zones: (await readSetting(supabase, 'osint_zones')) || []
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
      const out = (places || []).map((p) => placeOut(p, cats || []))
      // Gang profiles for gang places (and gangs not pinned yet, for editors)
      let gangs = []
      const needIds = out.filter((p) => p.gang_id).map((p) => p.gang_id)
      if (needIds.length || level >= 2) {
        const { data: g } = await supabase.from(T_GANGS).select('*').order('org_seq', { ascending: true })
        gangs = (g || []).filter((x) => level >= 2 || needIds.some((id) => String(id) === String(x.id))).map(gangOut)
      }
      const pinned = new Set(out.map((p) => String(p.gang_id || '')))
      return res.status(200).json({
        categories: (cats || []).map((c) => ({ id: c.id, name: c.name, icon: c.icon, color: c.color, is_gang: !!c.is_gang, restricted: !!c.restricted, template: c.template || [], sort: c.sort })),
        places: out,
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
      if (Object.prototype.hasOwnProperty.call(b, 'zones')) { out.zones = cleanZones(b.zones); await saveSetting(supabase, 'osint_zones', out.zones, session.badge) }
      if (Object.prototype.hasOwnProperty.call(b, 'water')) { out.water = b.water ? cleanColor(b.water) : null; await saveSetting(supabase, 'osint_water', out.water, session.badge) }
      return res.status(200).json(out)
    }

    if (level < 2) return res.status(403).json({ error: levelMessage(SECTION, 2) })

    if (req.method === 'GET' && action === 'history') {
      const id = line(req.query.id, 40)
      const { data, error } = await supabase.from(T_HISTORY).select('*').eq('report_id', id).order('id', { ascending: false }).limit(100)
      if (error) throw error
      return res.status(200).json({ history: data || [] })
    }

    if (req.method === 'POST' && action === 'upload') {
      const b = req.body || {}
      const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+=*)$/.exec(String(b.data || ''))
      if (!m) fail('Only JPG, PNG or WEBP pictures can be uploaded.')
      const buf = Buffer.from(m[2], 'base64')
      if (buf.length > PHOTO_MAX_BYTES) fail('This picture is too large. Please use a smaller picture.')
      const now = new Date()
      const ext = m[1] === 'jpeg' ? 'jpg' : m[1]
      const path = now.getUTCFullYear() + '/' + String(now.getUTCMonth() + 1).padStart(2, '0') + '/' + randomBytes(12).toString('hex') + '.' + ext
      const store = supabase.storage.from(PHOTO_BUCKET)
      const { error } = await store.upload(path, buf, { contentType: 'image/' + m[1], upsert: false, cacheControl: '31536000' })
      if (error) {
        const missing = /bucket|not found/i.test(error.message || '')
        return res.status(missing ? 503 : 500).json({ error: missing ? 'Photo uploads are not switched on yet (run docs/sql/osint.sql in Supabase). You can paste a picture link instead.' : 'Could not upload the picture. You can paste a picture link instead.' })
      }
      const { data } = store.getPublicUrl(path)
      return res.status(200).json({ url: data.publicUrl })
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
