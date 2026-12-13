// ============================================================
//  ARGUS · Intelligence Briefings
//  Reached through /api/reports?osint=brief-<action> (handled from osint.js).
//
//    GET  brief-list              → briefings I can see in ARGUS          [Briefings View]
//    GET  brief-get&id=           → one briefing, everything, for editing [Create own · Manage any]
//    POST brief-save              → add / change a briefing               [Create own · Manage any]
//    POST brief-delete&id=        → remove a briefing                     [Create own · Manage any]
//    POST brief-open              → { code, password | pass } → the briefing to watch [anyone with the password]
//
//  Each briefing has its own password. Viewers do not log in: they open
//  /brief/<code>, type the password and get a pass that lasts 12 hours.
//  Too many wrong passwords from one place → wait 10 minutes.
//
//  DATABASE: docs/sql/osint.sql (tables osint_briefs, osint_brief_tries).
// ============================================================

import { randomBytes, scryptSync, timingSafeEqual, createHmac } from 'crypto'
import { canModify, levelMessage, OWN_ONLY_MSG } from './access.js'
import { line, para, InputError } from './autopsy.js'

const T_BRIEF = 'osint_briefs'
const T_TRIES = 'osint_brief_tries'
const T_SETTINGS = 'site_settings'
const SECTION = 'briefing'
const PASS_HOURS = 12
const MAX_TRIES = 8
const LOCK_MIN = 10

const CLASSES = ['unclassified', 'restricted', 'confidential', 'secret', 'top_secret']
const PIN_TYPES = ['target', 'lastseen', 'sighting', 'hideout', 'associate', 'vehicle', 'cctv', 'threat', 'hostage', 'poi', 'place']
const AREA_TYPES = ['interest', 'territory', 'hostile', 'search']
const ROUTE_TYPES = ['movement', 'escape']
const RING_TYPES = ['possible', 'danger']
const PERSON_ROLES = ['suspect', 'associate', 'hostage', 'witness', 'vip', 'other']
const THREATS = ['low', 'medium', 'high', 'extreme']
const CONF = ['confirmed', 'likely', 'unconfirmed']
const SOURCES = ['cctv', 'informant', 'witness', 'patrol', 'surveillance', 'records', 'other']
// Briefings made before v21 used planning words; they are read as the nearest intel word
const OLD_TYPES = {
  pin: { entry: 'poi', staging: 'poi', overwatch: 'poi', roadblock: 'poi', hostile: 'threat', medical: 'poi', exit: 'poi', intel: 'poi', rally: 'poi' },
  area: { operation: 'interest', nogo: 'hostile', cordon: 'interest', other: 'interest' },
  route: { approach: 'movement', patrol: 'movement', other: 'movement' },
  ring: { perimeter: 'possible', overwatch: 'possible', other: 'possible' }
}
const OLD_ROLES = { officer: 'other', informant: 'other' }
const PLACE_ICONS = ['pin', 'eye', 'skull', 'gang', 'restaurant', 'gas', 'store', 'clothing', 'bar', 'hospital', 'police', 'mechanic', 'bank', 'house', 'car', 'weapon', 'drug', 'star']

function fail (msg) { throw new InputError(msg) }
function levelOf (s) { return (s && s.access && s.access.sections && s.access.sections[SECTION]) || 0 }
function num (v) { const n = Number(v); if (!isFinite(n)) fail('Invalid map position.'); return Math.round(n * 1000) / 1000 }
function pt (p) { if (!Array.isArray(p) || p.length !== 3) fail('Invalid map position.'); return p.map(num) }
function color (c, d) { return /^#[0-9a-f]{6}$/i.test(String(c || '')) ? String(c) : d }
function pick (v, list, d) { return list.includes(v) ? v : d }
function photoUrl (u) {
  const t = line(u, 1500)
  if (!t) return ''
  if (!/^https:\/\/[^\s"'<>\\]+$/i.test(t)) fail('Picture links must start with https://')
  return t
}
function isoOrNull (v) {
  if (!v) return null
  const d = new Date(String(v))
  return isNaN(d) ? null : d.toISOString()
}
function makeId (p) { return p + randomBytes(4).toString('hex') }
function newCode () {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const b = randomBytes(10)
  let s = ''
  for (let i = 0; i < 10; i++) s += abc[b[i] % abc.length]
  return s
}

// ── Password ──────────────────────────────────────────────────
function hashPass (pw) {
  const salt = randomBytes(12).toString('hex')
  return salt + ':' + scryptSync(String(pw), salt, 32).toString('hex')
}
function passOk (pw, stored) {
  const [salt, h] = String(stored || '').split(':')
  if (!salt || !h) return false
  const a = scryptSync(String(pw), salt, 32)
  const b = Buffer.from(h, 'hex')
  return a.length === b.length && timingSafeEqual(a, b)
}
// A pass that lasts 12 hours. It is signed with the stored password, so
// changing the password cancels every pass handed out before.
function makePass (row) {
  const exp = Date.now() + PASS_HOURS * 3600e3
  return exp.toString(36) + '.' + createHmac('sha256', String(row.pass_hash)).update(row.code + '|' + exp).digest('hex').slice(0, 40)
}
function passValid (pass, row) {
  const [e, sig] = String(pass || '').split('.')
  const exp = parseInt(e, 36)
  if (!exp || !sig || exp < Date.now()) return false
  const want = createHmac('sha256', String(row.pass_hash)).update(row.code + '|' + exp).digest('hex').slice(0, 40)
  return want.length === sig.length && timingSafeEqual(Buffer.from(want), Buffer.from(sig))
}

// ── What a briefing may hold ─────────────────────────────────
function cleanMark (m, phaseIds) {
  if (!m || typeof m !== 'object') fail('Invalid map marking.')
  const kind = pick(m.kind, ['pin', 'area', 'route', 'ring'], null)
  if (!kind) fail('Invalid map marking.')
  const pts = Array.isArray(m.pts) ? m.pts.slice(0, 60).map(pt) : []
  const need = { pin: 1, area: 3, route: 2, ring: 2 }[kind]
  if (pts.length < need) fail('A map marking is missing its points on the map.')
  const types = { pin: PIN_TYPES, area: AREA_TYPES, route: ROUTE_TYPES, ring: RING_TYPES }[kind]
  const phase = line(m.phase, 20)
  const type = OLD_TYPES[kind][m.type] || m.type
  return {
    id: line(m.id, 20) || makeId('m'),
    kind,
    type: pick(type, types, types[0]),
    conf: pick(m.conf, CONF, ''),
    source: pick(m.source, SOURCES, ''),
    as_of: isoOrNull(m.as_of),
    label: line(m.label, 80),
    note: para(m.note, 400),
    color: color(m.color, ''),
    icon: kind === 'pin' && type === 'place' ? pick(m.icon, PLACE_ICONS, 'pin') : undefined,
    place_id: kind === 'pin' && type === 'place' && m.place_id != null ? line(m.place_id, 40) : undefined,
    pts: kind === 'pin' ? pts.slice(0, 1) : kind === 'ring' ? pts.slice(0, 2) : pts,
    phase: phase && phaseIds.includes(phase) ? phase : ''
  }
}
function cleanFocus (f) {
  if (!f || typeof f !== 'object' || !Array.isArray(f.t)) return null
  return {
    t: pt(f.t),
    e: Array.isArray(f.e) ? pt(f.e) : null,
    s: f.s != null && isFinite(Number(f.s)) ? Math.max(0.01, Math.min(5, Number(f.s))) : null
  }
}
export function cleanBrief (b) {
  b = b || {}
  const title = line(b.title, 80).toUpperCase()
  if (!title) fail('Give the operation a name.')
  const phases = (Array.isArray(b.phases) ? b.phases : []).slice(0, 20).map((p) => ({
    id: line(p && p.id, 20) || makeId('p'),
    title: line(p && p.title, 80),
    text: para(p && p.text, 1500),
    focus: cleanFocus(p && p.focus),
    photos: (Array.isArray(p && p.photos) ? p.photos : []).slice(0, 6).map((x) => ({ url: photoUrl(x && x.url), caption: line(x && x.caption, 120) })).filter((x) => x.url)
  }))
  const phaseIds = phases.map((p) => p.id)
  return {
    title,
    data: {
      classification: pick(b.classification, CLASSES, 'restricted'),
      caveat: line(b.caveat, 60).toUpperCase(),
      op_at: isoOrNull(b.op_at),
      location: line(b.location, 120),
      situation: para(b.situation, 4000),
      radio: line(b.radio, 60),
      objectives: (Array.isArray(b.objectives) ? b.objectives : []).slice(0, 20).map((o) => ({ text: line(o && o.text, 200), main: !!(o && o.main) })).filter((o) => o.text),
      threat: pick(b.threat, THREATS, 'medium'),
      units: (Array.isArray(b.units) ? b.units : Array.isArray(b.teams) ? b.teams.map((t) => t && t.name) : []).slice(0, 12).map((u) => line(u, 60)).filter(Boolean),
      risks: (Array.isArray(b.risks) ? b.risks : Array.isArray(b.rules) ? b.rules : []).slice(0, 20).map((r) => line(r, 200)).filter(Boolean),
      timeline: (Array.isArray(b.timeline) ? b.timeline : []).slice(0, 30).map((t) => ({ at: isoOrNull(t && t.at), text: line(t && t.text, 300), source: pick(t && t.source, SOURCES, '') })).filter((t) => t.text),
      vehicles: (Array.isArray(b.vehicles) ? b.vehicles : []).slice(0, 20).map((v) => ({
        model: line(v && v.model, 80), colour: line(v && v.colour, 40), plate: line(v && v.plate, 20).toUpperCase(), owner: line(v && v.owner, 80),
        last_seen: line(v && v.last_seen, 160), note: para(v && v.note, 400), photo: photoUrl(v && v.photo),
        conf: pick(v && v.conf, CONF, ''), source: pick(v && v.source, SOURCES, '')
      })).filter((v) => v.model || v.plate),
      photos: (Array.isArray(b.photos) ? b.photos : []).slice(0, 12).map((p) => ({ url: photoUrl(p && p.url), caption: line(p && p.caption, 120) })).filter((p) => p.url),
      people: (Array.isArray(b.people) ? b.people : []).slice(0, 20).map((p) => ({
        name: line(p && p.name, 80), alias: line(p && p.alias, 80), role: pick(OLD_ROLES[p && p.role] || (p && p.role), PERSON_ROLES, 'suspect'),
        photo: photoUrl(p && p.photo), note: para(p && p.note, 600), armed: !!(p && p.armed),
        weapons: line(p && p.weapons, 160), vehicle: line(p && p.vehicle, 120), last_seen: line(p && p.last_seen, 160),
        conf: pick(p && p.conf, CONF, ''), source: pick(p && p.source, SOURCES, '')
      })).filter((p) => p.name),
      phases,
      marks: (Array.isArray(b.marks) ? b.marks : []).slice(0, 150).map((m) => cleanMark(m, phaseIds))
    }
  }
}

function upgrade (row) {
  try { return cleanBrief({ title: row.title, ...(row.data || {}) }).data } catch (_) { return row.data || {} }
}
function status (row) {
  if (row.closed) return 'closed'
  if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) return 'expired'
  return 'open'
}
function metaOut (row, session) {
  return {
    id: row.id, code: row.code, title: row.title,
    classification: (row.data && row.data.classification) || 'restricted',
    op_at: (row.data && row.data.op_at) || null,
    status: status(row), closed: !!row.closed, expires_at: row.expires_at || null,
    created_by: row.created_by || null, updated_at: row.updated_at || null,
    open_count: row.open_count || 0,
    canChange: canModify(session, SECTION, row.created_by)
  }
}
async function mapSettings (supabase) {
  const get = async (key) => {
    try { const { data } = await supabase.from(T_SETTINGS).select('value').eq('key', key).maybeSingle(); return data ? data.value : null } catch (_) { return null }
  }
  return { view: await get('osint_view'), water: await get('osint_water'), flat: await get('osint_flat') }
}
async function findBrief (supabase, by, val) {
  const { data, error } = await supabase.from(T_BRIEF).select('*').eq(by, val).eq('is_deleted', false).maybeSingle()
  if (error) throw error
  return data || null
}
function clientKey (req, code) {
  const ip = String((req.headers && (req.headers['x-forwarded-for'] || req.headers['x-real-ip'])) || '').split(',')[0].trim() || 'unknown'
  return code + '|' + ip
}

// ── Handler ───────────────────────────────────────────────────
export async function handleBriefing (action, req, res, { supabase, session }) {
  const level = levelOf(session)

  // Watching a briefing: anyone with the password (or its maker / a manager)
  if (req.method === 'POST' && action === 'brief-open') {
    const b = req.body || {}
    const code = line(b.code, 20).toUpperCase()
    if (!/^[A-Z0-9]{6,20}$/.test(code)) return res.status(404).json({ error: 'This briefing does not exist.', code: 'NOT_FOUND' })
    const row = await findBrief(supabase, 'code', code)
    if (!row) return res.status(404).json({ error: 'This briefing does not exist.', code: 'NOT_FOUND' })
    const owner = !!session && canModify(session, SECTION, row.created_by)
    const st = status(row)
    if (st !== 'open' && !owner) return res.status(410).json({ error: st === 'closed' ? 'This briefing has been closed by its maker.' : 'This briefing has expired.', code: 'CLOSED' })
    let pass = null
    if (!owner) {
      if (b.pass && passValid(b.pass, row)) pass = b.pass
      else if (b.password == null || b.password === '') return res.status(401).json({ error: 'Enter the access code.', code: 'PASSWORD' })
      else {
        const key = clientKey(req, code)
        const { data: tr } = await supabase.from(T_TRIES).select('*').eq('key', key).maybeSingle()
        const now = Date.now()
        if (tr && tr.until && new Date(tr.until).getTime() > now) {
          const mins = Math.ceil((new Date(tr.until).getTime() - now) / 60000)
          return res.status(429).json({ error: 'Too many wrong access codes. Try again in ' + mins + ' minute' + (mins === 1 ? '' : 's') + '.', code: 'WAIT' })
        }
        if (!passOk(b.password, row.pass_hash)) {
          const count = (tr && (!tr.until || new Date(tr.until).getTime() <= now) ? (tr.count || 0) : 0) + 1
          const until = count >= MAX_TRIES ? new Date(now + LOCK_MIN * 60000).toISOString() : null
          await supabase.from(T_TRIES).upsert([{ key, count: until ? 0 : count, until, updated_at: new Date().toISOString() }], { onConflict: 'key' })
          return res.status(401).json({ error: until ? 'Too many wrong access codes. Try again in ' + LOCK_MIN + ' minutes.' : 'Wrong access code.', code: until ? 'WAIT' : 'PASSWORD' })
        }
        if (tr) await supabase.from(T_TRIES).upsert([{ key, count: 0, until: null, updated_at: new Date().toISOString() }], { onConflict: 'key' })
        pass = makePass(row)
      }
      await supabase.from(T_BRIEF).update({ open_count: (row.open_count || 0) + (b.password ? 1 : 0) }).eq('id', row.id)
    }
    return res.status(200).json({
      brief: { code: row.code, title: row.title, ...upgrade(row), updated_at: row.updated_at, created_by: row.created_by },
      pass, owner, status: st,
      map: await mapSettings(supabase)
    })
  }

  if (!session) return res.status(401).json({ error: 'Please log in.', code: 'LOGIN_REQUIRED' })
  if (level < 1) return res.status(403).json({ error: levelMessage(SECTION, 1) })

  if (req.method === 'GET' && action === 'brief-list') {
    const { data, error } = await supabase.from(T_BRIEF).select('*').eq('is_deleted', false).order('updated_at', { ascending: false })
    if (error) throw error
    return res.status(200).json({ briefs: (data || []).map((r) => metaOut(r, session)), level })
  }

  if (level < 2) return res.status(403).json({ error: levelMessage(SECTION, 2) })

  if (req.method === 'GET' && action === 'brief-get') {
    const row = await findBrief(supabase, 'id', req.query.id)
    if (!row) return res.status(404).json({ error: 'This briefing does not exist.' })
    if (!canModify(session, SECTION, row.created_by)) return res.status(403).json({ error: OWN_ONLY_MSG })
    return res.status(200).json({ brief: { ...metaOut(row, session), ...upgrade(row), has_password: !!row.pass_hash } })
  }

  if (req.method === 'POST' && action === 'brief-save') {
    const b = req.body || {}
    const clean = cleanBrief(b)
    const pw = b.password == null ? '' : String(b.password)
    if (pw && (pw.length < 4 || pw.length > 64)) fail('The access code must be 4 to 64 characters.')
    const now = new Date().toISOString()
    const patch = { title: clean.title, data: clean.data, expires_at: isoOrNull(b.expires_at), closed: !!b.closed, updated_at: now, updated_by: session.badge || null }
    if (pw) patch.pass_hash = hashPass(pw)
    if (b.id) {
      const row = await findBrief(supabase, 'id', b.id)
      if (!row) return res.status(404).json({ error: 'This briefing does not exist.' })
      if (!canModify(session, SECTION, row.created_by)) return res.status(403).json({ error: OWN_ONLY_MSG })
      const { data, error } = await supabase.from(T_BRIEF).update(patch).eq('id', row.id).select().single()
      if (error) throw error
      return res.status(200).json({ brief: { ...metaOut(data, session), ...data.data, has_password: !!data.pass_hash } })
    }
    if (!pw) fail('Set an access code so viewers can open the briefing.')
    const row = { ...patch, code: newCode(), created_by: session.badge || null, created_at: now, is_deleted: false, open_count: 0 }
    const { data, error } = await supabase.from(T_BRIEF).insert([row]).select().single()
    if (error) throw error
    return res.status(200).json({ brief: { ...metaOut(data, session), ...data.data, has_password: true } })
  }

  if (req.method === 'POST' && action === 'brief-delete') {
    const row = await findBrief(supabase, 'id', req.query.id)
    if (!row) return res.status(404).json({ error: 'This briefing does not exist.' })
    if (!canModify(session, SECTION, row.created_by)) return res.status(403).json({ error: OWN_ONLY_MSG })
    const { error } = await supabase.from(T_BRIEF).update({ is_deleted: true, updated_at: new Date().toISOString(), updated_by: session.badge || null }).eq('id', row.id)
    if (error) throw error
    return res.status(200).json({ ok: true })
  }

  return res.status(400).json({ error: 'Unknown action.' })
}

