// ============================================================
//  CIB — Gang Intel (served through api/informants.js, ?type=gang)
//
//  Before this, gang.html talked to Supabase directly with the
//  public key, so anyone could read or change the "gangs" table.
//  Now everything goes through the server with the normal login.
//
//  ACCESS (section "gang" in api/_lib/access.js — editable on
//  User Management → Access Control):
//    View        → see gangs
//    Contribute  → add gangs; edit / delete gangs they added
//    Manage      → edit / delete any gang
//
//  ROUTES:
//    GET    /api/informants?type=gang           → all gangs (ordered by org_seq)
//    POST   /api/informants?type=gang           → create   { ...fields }
//    PUT    /api/informants?type=gang&id=<id>   → update   { ...fields }
//    DELETE /api/informants?type=gang&id=<id>   → delete
//  Every write is recorded in gang_audit_log by the server.
// ============================================================

import { canModify, deniedMessage, levelMessage, OWN_ONLY_MSG } from './access.js'

const TABLE = 'gangs'
const AUDIT = 'gang_audit_log'

/** Fields the page may send. Everything else is ignored. */
const FIELDS = {
  name:          { type: 'text', max: 120, required: true },
  threat:        { type: 'enum', values: ['critical', 'high', 'medium', 'low'] },
  location:      { type: 'text', max: 160 },
  sector:        { type: 'text', max: 80 },
  bio:           { type: 'text', max: 20000 },
  accent_color:  { type: 'color' },
  known_og:      { type: 'list' },
  known_members: { type: 'list' },
  logo_url:      { type: 'logo' },
  pin_x:         { type: 'num' },
  pin_y:         { type: 'num' },
}

const MAX_LOGO_CHARS = 3_500_000 // ~2.5 MB image as text

class InputError extends Error {}

function clean(field, rule, v) {
  if (v === undefined) return undefined
  switch (rule.type) {
    case 'text': {
      if (v === null) return rule.required ? fail(`${field} is required.`) : null
      if (typeof v !== 'string') fail(`${field} must be text.`)
      const t = v.trim()
      if (rule.required && !t) fail(`${field} is required.`)
      if (t.length > rule.max) fail(`${field} is too long.`)
      return t
    }
    case 'enum':
      if (!rule.values.includes(v)) fail(`Invalid ${field}.`)
      return v
    case 'color':
      if (v === null || v === '') return null
      if (typeof v !== 'string' || !/^#[0-9a-fA-F]{3,8}$/.test(v.trim())) fail('Invalid colour.')
      return v.trim()
    case 'list':
      if (v === null) return []
      if (!Array.isArray(v) || v.length > 300) fail(`${field} must be a list.`)
      return v.map((x) => String(x).trim().slice(0, 120)).filter(Boolean)
    case 'logo':
      if (v === null || v === '') return null
      if (typeof v !== 'string') fail('Invalid logo.')
      if (v.length > MAX_LOGO_CHARS) fail('Logo image is too large. Use an image under 2 MB or paste an image link.')
      if (!/^(https?:\/\/|data:image\/(png|jpe?g|gif|webp|svg\+xml);base64,)/i.test(v)) fail('Logo must be an image file or an image link.')
      return v
    case 'num': {
      if (v === null || v === '') return null
      const n = Number(v)
      if (!Number.isFinite(n) || n < -10 || n > 110) fail(`Invalid ${field}.`)
      return n
    }
  }
  return undefined
}
function fail(msg) { throw new InputError(msg) }

function pickFields(body, { creating }) {
  const out = {}
  for (const [f, rule] of Object.entries(FIELDS)) {
    const v = clean(f, rule, body[f])
    if (v !== undefined) out[f] = v
  }
  if (creating && !out.name) fail('Gang name is required.')
  return out
}

/** Old databases may be missing newer columns — drop them and retry (same as the old page did). */
async function writeResilient(run, payload) {
  const stripped = []
  let body = { ...payload }
  for (let i = 0; i < 5; i++) {
    const { data, error } = await run(body)
    if (!error) return { data, stripped }
    const m = /could not find the '(\w+)' column/i.exec(error.message || '')
    if (m && Object.prototype.hasOwnProperty.call(body, m[1])) {
      stripped.push(m[1])
      const { [m[1]]: _omit, ...rest } = body
      body = rest
      continue
    }
    throw error
  }
  throw new Error('Save failed after removing unknown columns')
}

const orgLabel = (seq) => 'GRD-ORG-' + String(seq || 0).padStart(3, '0')

async function audit(supabase, action, gang, badge) {
  const { error } = await supabase.from(AUDIT).insert([{
    action,
    gang_name:    gang?.name || 'unknown',
    org_id:       gang ? orgLabel(gang.org_seq) : '—',
    performed_by: badge,
    performed_at: new Date().toISOString(),
  }])
  if (error) console.warn('gang_audit_log insert failed:', error.message)
}

export async function handleGang(req, res, supabase, session) {
  try {
    const level = session.access?.sections?.gang || 0
    if (level < 1) return res.status(403).json({ error: deniedMessage('gang') })

    // ── GET: anyone with View ──────────────────────────────
    if (req.method === 'GET') {
      const { data, error } = await supabase.from(TABLE).select('*').order('org_seq', { ascending: true })
      if (error) throw error
      return res.status(200).json({ success: true, data: data || [] })
    }

    // ── Writes: at least Contribute ────────────────────────
    if (level < 2) return res.status(403).json({ error: levelMessage('gang', 2) })

    const body = req.body && typeof req.body === 'object' ? req.body : {}
    const now = new Date().toISOString()

    if (req.method === 'POST') {
      const fields = pickFields(body, { creating: true })
      const { data: last } = await supabase.from(TABLE).select('org_seq').order('org_seq', { ascending: false }).limit(1)
      const orgSeq = ((last && last[0] && last[0].org_seq) || 0) + 1
      const payload = {
        ...fields,
        threat: fields.threat || 'medium',
        org_seq: orgSeq,
        created_at: now, created_by: session.badge,
        updated_at: now, updated_by: session.badge,
      }
      const { data, stripped } = await writeResilient(
        (b) => supabase.from(TABLE).insert([b]).select().single(), payload)
      await audit(supabase, 'CREATE', data, session.badge)
      return res.status(201).json({ success: true, data, stripped })
    }

    const id = String(req.query?.id || '').trim()
    if (!id || id.length > 64) return res.status(400).json({ error: 'Gang id is required.' })

    const { data: current, error: findErr } = await supabase.from(TABLE).select('*').eq('id', id).maybeSingle()
    if (findErr) throw findErr
    if (!current) return res.status(404).json({ error: 'Gang record not found.' })
    if (!canModify(session, 'gang', current.created_by)) return res.status(403).json({ error: OWN_ONLY_MSG })

    if (req.method === 'PUT') {
      const fields = pickFields(body, { creating: false })
      const payload = { ...fields, updated_at: now, updated_by: session.badge }
      const { data, stripped } = await writeResilient(
        (b) => supabase.from(TABLE).update(b).eq('id', id).select().single(), payload)
      await audit(supabase, 'EDIT', data || current, session.badge)
      return res.status(200).json({ success: true, data, stripped })
    }

    if (req.method === 'DELETE') {
      const { error } = await supabase.from(TABLE).delete().eq('id', id)
      if (error) throw error
      await audit(supabase, 'DELETE', current, session.badge)
      return res.status(200).json({ success: true })
    }

    return res.status(405).json({ error: 'Method not allowed' })
  } catch (err) {
    if (err instanceof InputError) return res.status(400).json({ error: err.message })
    console.error('Gang API error:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
