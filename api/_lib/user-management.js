// ============================================================
//  CIB — User Management (super admin only)
//  Served through api/login.js (no new serverless function —
//  Vercel Hobby plan is capped at 12).
//
//  ROUTES (all need header x-session-token of a super admin):
//    GET  /api/login?action=um-list                 → all users (no passwords)
//    GET  /api/login?action=um-activity&before=<id> → activity history (50 per page)
//    POST /api/login?action=um-create               → register a new user
//    POST /api/login?action=um-update               → edit a user  { id, changes }
//         (turning must_change_password on also resets the password to 12345678)
//    POST /api/login?action=um-set-active           → deactivate / reactivate { id, active }
//    GET  /api/login?action=um-rules                → access rules (Access Control tab)
//    POST /api/login?action=um-rules-save           → save rules { rules }
//    POST /api/login?action=um-rules-reset          → back to the default rules
//
//  DATABASE: run docs/sql/user-management.sql first.
// ============================================================

import crypto from 'crypto'
import { ALL_CLASSIFICATIONS } from './config.js'
import { touchSession } from './session.js'
import {
  SECTIONS, GROUPS, SIDES, SIDE_LABELS, CLASSIFICATIONS, CLASS_LABELS, LEVEL_NAMES,
  defaultRules, sanitizeRules, loadRules, saveRules, resetRules, clearRulesCache,
} from './access.js'

const LOG_TABLE = 'user_activity_log'
const ACTIVITY_PAGE = 50

/** Columns the page is allowed to see. The password column is never sent out. */
const PUBLIC_COLS =
  'id, badge, name, rank, division, classification, must_change_password, is_giu, callsign, has_onboarded, CIB, is_mi, super_admin, is_active, created_at'

/** Fields a super admin may change on an existing user. Badge is locked on purpose. */
const EDITABLE = {
  name:                 { type: 'text', required: true, min: 2, max: 80 },
  rank:                 { type: 'text', max: 60 },
  division:             { type: 'text', max: 40 },
  classification:       { type: 'classification' },
  must_change_password: { type: 'bool' },
  is_giu:               { type: 'bool' },
  callsign:             { type: 'text', max: 40 },
  has_onboarded:        { type: 'bool' },
  CIB:                  { type: 'bool' },
  is_mi:                { type: 'bool' },
}

/** A change to any of these logs the user out, so the new access applies right away. */
const ACCESS_FIELDS = ['classification', 'is_giu', 'is_mi', 'must_change_password']

const BADGE_RE = /^[a-z0-9._@+-]{3,100}$/

/** When a super admin turns "Must change password" on, the password is reset to this,
 *  so the user can log in with it and is then asked to choose a new one. */
const RESET_PASSWORD = '12345678'

function sha256(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex')
}

class InputError extends Error {}

function cleanText(value, field, rule) {
  if (value === null || value === undefined) value = ''
  if (typeof value !== 'string') throw new InputError(`${field} must be text.`)
  const v = value.replace(/[\u0000-\u001f\u007f]/g, '').trim()
  if (rule.required && !v) throw new InputError(`${field} is required.`)
  if (v && rule.min && v.length < rule.min) throw new InputError(`${field} must be at least ${rule.min} characters.`)
  if (rule.max && v.length > rule.max) throw new InputError(`${field} must be at most ${rule.max} characters.`)
  return v || null
}

function cleanValue(field, rule, value) {
  if (rule.type === 'bool') {
    if (typeof value !== 'boolean') throw new InputError(`${field} must be yes or no.`)
    return value
  }
  if (rule.type === 'classification') {
    if (!ALL_CLASSIFICATIONS.includes(value)) throw new InputError('Unknown classification.')
    return value
  }
  return cleanText(value, field, rule)
}

function cleanId(id) {
  const n = Number(id)
  if (!Number.isInteger(n) || n <= 0) throw new InputError('Invalid user id.')
  return n
}

// ── Who is calling? Must be an active super admin. ───────────
async function requireSuperAdmin(supabase, req, res) {
  const token = req.headers['x-session-token']
  if (!token || typeof token !== 'string') {
    res.status(401).json({ error: 'Unauthorized' })
    return null
  }

  const { data: session } = await supabase
    .from('sessions')
    .select('badge, expires_at')
    .eq('token', token)
    .maybeSingle()

  if (!session || new Date(session.expires_at) < new Date()) {
    res.status(401).json({ error: 'Session expired. Please log in again.' })
    return null
  }

  const { data: me } = await supabase
    .from('users')
    .select('*')
    .eq('badge', session.badge)
    .maybeSingle()

  if (!me || me.is_active === false) {
    res.status(401).json({ error: 'Unauthorized' })
    return null
  }
  if (me.super_admin !== true) {
    res.status(403).json({ error: 'Super admin access required.' })
    return null
  }

  await touchSession(supabase, token, session.expires_at)
  return { badge: me.badge, name: me.name, id: me.id }
}

async function writeLog(supabase, actor, action, target, details) {
  const { error } = await supabase.from(LOG_TABLE).insert([{
    actor_badge:  actor.badge,
    actor_name:   actor.name || null,
    action,
    target_badge: target?.badge || null,
    target_name:  target?.name || null,
    details:      details || {},
  }])
  if (error) console.error('user_activity_log insert error:', error)
}

async function endSessions(supabase, badge) {
  if (!badge) return
  await supabase.from('sessions').delete().eq('badge', badge)
}

async function loadUser(supabase, id) {
  const { data, error } = await supabase.from('users').select(PUBLIC_COLS).eq('id', id).maybeSingle()
  if (error) throw error
  return data
}

// ── LIST ─────────────────────────────────────────────────────
async function listUsers(supabase, actor, res) {
  const { data, error } = await supabase.from('users').select(PUBLIC_COLS).order('id', { ascending: true })
  if (error) {
    console.error('um-list error:', error)
    return res.status(500).json({ error: 'Could not load users. Has docs/sql/user-management.sql been run?' })
  }
  return res.status(200).json({ users: data || [], me: { id: actor.id, badge: actor.badge } })
}

// ── ACTIVITY ─────────────────────────────────────────────────
async function listActivity(supabase, req, res) {
  let q = supabase
    .from(LOG_TABLE)
    .select('id, created_at, actor_badge, actor_name, action, target_badge, target_name, details')
    .order('id', { ascending: false })
    .limit(ACTIVITY_PAGE + 1)

  if (req.query?.before) {
    const before = Number(req.query.before)
    if (Number.isInteger(before) && before > 0) q = q.lt('id', before)
  }

  const { data, error } = await q
  if (error) {
    console.error('um-activity error:', error)
    return res.status(500).json({ error: 'Could not load activity history.' })
  }
  const rows = data || []
  return res.status(200).json({ items: rows.slice(0, ACTIVITY_PAGE), hasMore: rows.length > ACTIVITY_PAGE })
}

// ── CREATE ───────────────────────────────────────────────────
async function createUser(supabase, actor, body, res) {
  const badgeRaw = typeof body.badge === 'string' ? body.badge.trim().toLowerCase() : ''
  if (!BADGE_RE.test(badgeRaw)) {
    throw new InputError('Badge must be 3–100 characters: letters, numbers, and . _ @ + - only (no spaces).')
  }

  if (typeof body.password !== 'string' || body.password.length < 6 || body.password.length > 128) {
    throw new InputError('Password must be 6–128 characters.')
  }

  const isGiu = cleanValue('Is GIU', EDITABLE.is_giu, body.is_giu)
  const row = {
    badge:                badgeRaw,
    password:             sha256(body.password),   // same SHA-256 hex as the login page
    name:                 cleanValue('Name', EDITABLE.name, body.name),
    rank:                 cleanValue('Rank', EDITABLE.rank, body.rank),
    division:             cleanValue('Division', EDITABLE.division, body.division),
    classification:       cleanValue('Classification', EDITABLE.classification, body.classification),
    must_change_password: true,    // always: new user must pick their own password
    is_giu:               isGiu,
    callsign:             isGiu ? cleanValue('Callsign', EDITABLE.callsign, body.callsign) : null,
    has_onboarded:        false,   // always: new user sees the welcome tour
    CIB:                  cleanValue('CIB', EDITABLE.CIB, body.CIB),
    is_mi:                cleanValue('MI', EDITABLE.is_mi, body.is_mi === true),
    super_admin:          false,
    is_active:            true,
  }

  const { data: existing } = await supabase.from('users').select('id').eq('badge', badgeRaw).maybeSingle()
  if (existing) return res.status(409).json({ error: 'A user with this badge already exists.' })

  const { data, error } = await supabase.from('users').insert([row]).select(PUBLIC_COLS).single()
  if (error) {
    if (error.code === '23505') {
      const why = `${error.message || ''} ${error.details || ''}`.toLowerCase()
      if (why.includes('badge')) return res.status(409).json({ error: 'A user with this badge already exists.' })
      // Usually the id counter is behind the highest existing id (users added with fixed ids)
      console.error('um-create duplicate key (not badge):', error)
      return res.status(500).json({
        error: 'Could not create the user: the database id counter is out of date. Run docs/sql/fix-user-id-counter.sql in Supabase, then try again.'
      })
    }
    console.error('um-create error:', error)
    return res.status(500).json({ error: 'Could not create the user.' })
  }

  const { password, ...logged } = row
  await writeLog(supabase, actor, 'create_user', data, { values: logged })
  return res.status(201).json({ user: data })
}

// ── UPDATE ───────────────────────────────────────────────────
async function updateUser(supabase, actor, body, res) {
  const id = cleanId(body.id)
  const changesIn = body.changes
  if (!changesIn || typeof changesIn !== 'object' || Array.isArray(changesIn)) {
    throw new InputError('Nothing to update.')
  }
  if ('badge' in changesIn) throw new InputError('Badge cannot be changed.')

  const current = await loadUser(supabase, id)
  if (!current) return res.status(404).json({ error: 'User not found.' })

  const patch = {}
  const diff = {}
  for (const [field, value] of Object.entries(changesIn)) {
    const rule = EDITABLE[field]
    if (!rule) throw new InputError(`Field "${field}" cannot be changed here.`)
    const clean = cleanValue(field, rule, value)
    const before = current[field] === undefined ? null : current[field]
    if (clean !== before) {
      patch[field] = clean
      diff[field] = { from: before, to: clean }
    }
  }

  if (!Object.keys(patch).length) return res.status(200).json({ user: current, unchanged: true })

  // "Must change password" switched on → temporary password 12345678 (stored the same way the login page sends it)
  const passwordReset = patch.must_change_password === true
  const write = passwordReset ? { ...patch, password: sha256(RESET_PASSWORD) } : patch
  if (passwordReset) diff.password = { from: '(hidden)', to: 'reset to the temporary password' }

  const { data, error } = await supabase.from('users').update(write).eq('id', id).select(PUBLIC_COLS).single()
  if (error) {
    console.error('um-update error:', error)
    return res.status(500).json({ error: 'Could not save the changes.' })
  }

  const loggedOut = ACCESS_FIELDS.some((f) => f in patch) && current.badge !== actor.badge
  if (loggedOut) await endSessions(supabase, current.badge)

  await writeLog(supabase, actor, 'update_user', current, { changes: diff, logged_out: loggedOut, password_reset: passwordReset })
  return res.status(200).json({ user: data, loggedOut, passwordReset, tempPassword: passwordReset ? RESET_PASSWORD : undefined })
}

// ── DEACTIVATE / REACTIVATE ──────────────────────────────────
async function setActive(supabase, actor, body, res) {
  const id = cleanId(body.id)
  if (typeof body.active !== 'boolean') throw new InputError('active must be yes or no.')

  const current = await loadUser(supabase, id)
  if (!current) return res.status(404).json({ error: 'User not found.' })

  if (!body.active) {
    if (current.id === actor.id || current.badge === actor.badge) {
      return res.status(400).json({ error: 'You cannot deactivate your own account.' })
    }
    if (current.super_admin === true) {
      return res.status(400).json({ error: 'Super admin accounts cannot be deactivated here.' })
    }
  }

  if ((current.is_active !== false) === body.active) {
    return res.status(200).json({ user: current, unchanged: true })
  }

  const { data, error } = await supabase
    .from('users')
    .update({ is_active: body.active })
    .eq('id', id)
    .select(PUBLIC_COLS)
    .single()
  if (error) {
    console.error('um-set-active error:', error)
    return res.status(500).json({ error: 'Could not change the account status.' })
  }

  if (!body.active) await endSessions(supabase, current.badge)
  await writeLog(supabase, actor, body.active ? 'reactivate_user' : 'deactivate_user', current, {})
  return res.status(200).json({ user: data })
}

// ── ACCESS CONTROL (rules per section × classification × CIB / MI / Non-CIB) ──
function diffRules(before, after) {
  const changes = []
  for (const sec of SECTIONS) {
    for (const g of GROUPS) {
      const a = before[sec.key][g], b = after[sec.key][g]
      if (a !== b) changes.push({ section: sec.key, group: g, from: a, to: b })
    }
  }
  return changes
}

async function getRules(supabase, res) {
  clearRulesCache()
  const { rules, meta } = await loadRules(supabase, { withMeta: true })
  return res.status(200).json({
    sections: SECTIONS, groups: GROUPS, sides: SIDES, sideLabels: SIDE_LABELS, classifications: CLASSIFICATIONS,
    classLabels: CLASS_LABELS, levels: LEVEL_NAMES,
    rules, defaults: defaultRules(), meta,
  })
}

async function saveRulesRoute(supabase, actor, body, res) {
  if (!body.rules || typeof body.rules !== 'object') throw new InputError('Rules are missing.')
  for (const sec of SECTIONS) {
    const row = body.rules[sec.key]
    if (!row || typeof row !== 'object') throw new InputError(`Rules for ${sec.label} are missing.`)
    for (const g of GROUPS) {
      const v = row[g]
      if (!Number.isInteger(v) || v < 0 || v > 3) throw new InputError(`Invalid level for ${sec.label}.`)
      if (sec.kind === 'doc' && v > 1) throw new InputError(`${sec.label} can only be "No access" or "View".`)
    }
  }
  clearRulesCache()
  const { rules: before, meta } = await loadRules(supabase, { withMeta: true })
  const next = sanitizeRules(body.rules)
  const changes = diffRules(before, next)
  if (!changes.length) return res.status(200).json({ rules: before, unchanged: true, meta })
  try {
    await saveRules(supabase, next, actor.badge)
  } catch (err) {
    console.error('um-rules-save error:', err)
    return res.status(500).json({ error: 'Could not save the rules. Has docs/sql/access-rules.sql been run in Supabase?' })
  }
  await writeLog(supabase, actor, 'update_access_rules', { badge: null, name: 'Access Control' }, { rule_changes: changes })
  const fresh = await loadRules(supabase, { withMeta: true })
  return res.status(200).json({ rules: fresh.rules, meta: fresh.meta, changed: changes.length })
}

async function resetRulesRoute(supabase, actor, res) {
  clearRulesCache()
  const { rules: before } = await loadRules(supabase, { withMeta: true })
  const def = defaultRules()
  const changes = diffRules(before, def)
  try {
    await resetRules(supabase)
  } catch (err) {
    console.error('um-rules-reset error:', err)
    return res.status(500).json({ error: 'Could not reset the rules. Has docs/sql/access-rules.sql been run in Supabase?' })
  }
  if (changes.length) await writeLog(supabase, actor, 'reset_access_rules', { badge: null, name: 'Access Control' }, { rule_changes: changes })
  const fresh = await loadRules(supabase, { withMeta: true })
  return res.status(200).json({ rules: fresh.rules, meta: fresh.meta, changed: changes.length })
}

// ── ENTRY POINT (called from api/login.js) ───────────────────
export async function handleUserManagement(req, res, supabase, action) {
  res.setHeader('Cache-Control', 'no-store')

  const READ = { 'um-list': true, 'um-activity': true, 'um-rules': true }
  const WRITE = { 'um-create': true, 'um-update': true, 'um-set-active': true, 'um-rules-save': true, 'um-rules-reset': true }
  if (!READ[action] && !WRITE[action]) return res.status(404).json({ error: 'Not found' })
  if (READ[action] && req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' })
  if (WRITE[action] && req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  try {
    const actor = await requireSuperAdmin(supabase, req, res)
    if (!actor) return

    const body = req.body && typeof req.body === 'object' ? req.body : {}
    if (action === 'um-list')       return await listUsers(supabase, actor, res)
    if (action === 'um-activity')   return await listActivity(supabase, req, res)
    if (action === 'um-create')     return await createUser(supabase, actor, body, res)
    if (action === 'um-update')     return await updateUser(supabase, actor, body, res)
    if (action === 'um-set-active') return await setActive(supabase, actor, body, res)
    if (action === 'um-rules')       return await getRules(supabase, res)
    if (action === 'um-rules-save')  return await saveRulesRoute(supabase, actor, body, res)
    if (action === 'um-rules-reset') return await resetRulesRoute(supabase, actor, res)
  } catch (err) {
    if (err instanceof InputError) return res.status(400).json({ error: err.message })
    console.error('User management error:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
