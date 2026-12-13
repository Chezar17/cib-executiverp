// ============================================================
//  CIB — Access rules (one place for the whole portal)
//
//  Super admins edit these rules on the User Management page
//  (tab "Access Control"). They are stored in the database table
//  "access_rules" (docs/sql/access-rules.sql). If that table is missing
//  or broken, the DEFAULT rules below are used — they are exactly the
//  rules the portal had before, so nobody gets locked out.
//
//  Groups:  5 classifications × CIB / MI / Non-CIB = 15 groups
//    CIB     → users with CIB = yes
//    MI      → users with MI (Medicolegal Investigation) = yes
//    Non-CIB → users who are neither CIB nor MI
//    Someone who is both CIB and MI gets the HIGHER level of the two.
//  Levels:  0 No access · 1 View · 2 Contribute · 3 Manage
//    View        → can open and read
//    Contribute  → can also add, and edit / delete their OWN items
//    Manage      → can edit / delete ANYONE's items
//  (Case Board: Contribute may also move / update any case.)
//
//  FIXED (not editable):
//    User Management       → super admins only
//    GIU Weekly Report     → users tagged GIU
//    Set total budget      → Top Secret (and Budget access)
//    CIB Guidebook         → CIB members only (CIB = yes)
//    Penal Codes, Nexus Mail, LEO Roster → everyone logged in
//    GIU directives / map  → CIB member, or Secret / Top Secret (+ own checks)
// ============================================================

export const CLASSIFICATIONS = ['top_secret', 'secret', 'confidential', 'classified', 'unclassified']
export const CLASS_LABELS = {
  top_secret: 'Top Secret', secret: 'Secret', confidential: 'Confidential',
  classified: 'Classified', unclassified: 'Unclassified',
}
export const LEVEL = { NONE: 0, VIEW: 1, CONTRIBUTE: 2, MANAGE: 3 }
export const LEVEL_NAMES = ['No access', 'View', 'Contribute', 'Manage']

/** Every editable section. kind 'doc' = Google document (No access / View only). */
export const SECTIONS = [
  { key: 'directory',     label: 'Main Directory',         kind: 'doc' },
  { key: 'weekly_cib',    label: 'Weekly Report (CIB)',    kind: 'doc' },
  { key: 'weapons',       label: 'Weapons Tracker',        kind: 'doc' },
  { key: 'gang',          label: 'Gang Intel',             kind: 'data',
    contribute: 'Add gangs; edit / delete gangs they added', manage: 'Edit / delete any gang' },
  { key: 'informant',     label: 'Informant Registry',     kind: 'data',
    contribute: 'Add informants; edit / delete informants they added', manage: 'Edit / delete any informant' },
  { key: 'hvc',           label: 'High Value Criminals',   kind: 'data',
    contribute: 'Add targets; edit / delete targets they added', manage: 'Edit / delete any target' },
  { key: 'budget',        label: 'Budget Ledger',          kind: 'data',
    contribute: 'Own budget card: add / delete it, record its expenses & income', manage: 'Edit / delete anyone\'s cards, expenses & income' },
  { key: 'announcements', label: 'Public Announcements',   kind: 'data',
    contribute: 'Publish press releases, wanted notices & banners; edit / delete their own', manage: 'Edit / delete anyone\'s' },
  { key: 'reports',       label: 'Investigation Reports',  kind: 'data',
    contribute: 'Write reports; edit / delete reports they wrote', manage: 'Edit / delete any report' },
  { key: 'caseboard',     label: 'Case Board',             kind: 'data',
    contribute: 'Create cases, move / update any case, comment; delete cases they created. (Patrol members are further limited to Patrol cases — see Case Board rules.)', manage: 'Delete any case' },
  { key: 'autopsy',       label: 'Medicolegal · Autopsy Reports', kind: 'data',
    contribute: 'Write autopsy reports; edit / delete reports they wrote', manage: 'Edit / delete any autopsy report' },
  { key: 'lab',           label: 'Medicolegal · Lab Analysis Reports', kind: 'data',
    contribute: 'Write lab analysis reports; edit / delete reports they wrote', manage: 'Edit / delete any lab analysis report' },
  { key: 'osint',         label: 'ARGUS · State of San Andreas map', kind: 'data',
    contribute: 'Add places to the map; edit / delete places they added', manage: 'Edit / delete any place; manage categories' },
  { key: 'osint_restricted', label: 'ARGUS · Restricted places (who can see them)', kind: 'doc' },
  { key: 'briefing',      label: 'ARGUS · Intelligence Briefings', kind: 'data',
    contribute: 'Create briefings; edit / delete / close briefings they made', manage: 'Edit / delete / close any briefing' },
]
const SECTION_KEYS = SECTIONS.map((s) => s.key)

/** The three sides of the Access Control table, in display order. */
export const SIDES = ['cib', 'mi', 'noncib']
export const SIDE_LABELS = { cib: 'CIB', mi: 'MI (Medicolegal)', noncib: 'Non-CIB' }

/** "top_secret.cib", "top_secret.mi", "confidential.noncib", … */
export const GROUPS = []
for (const c of CLASSIFICATIONS) for (const side of SIDES) GROUPS.push(c + '.' + side)

/** top_secret, "TOP SECRET", "Top-Secret", "ts" → top_secret */
export function normalizeClassification(raw) {
  const x = String(raw || '').toLowerCase().trim().replace(/[\s-]+/g, '_')
  if (x === 'ts' || x === 'topsecret') return 'top_secret'
  return x
}

/** Secret or Top Secret */
export function isHighClearance(raw) {
  const c = normalizeClassification(raw)
  return c === 'top_secret' || c === 'secret'
}

export function isTopSecret(raw) {
  return normalizeClassification(raw) === 'top_secret'
}

/** Every group a user belongs to (CIB and/or MI; Non-CIB only when neither). */
export function groupsOf(user) {
  const c = normalizeClassification(user?.classification)
  if (!CLASSIFICATIONS.includes(c)) return []
  const out = []
  if (user?.CIB === true) out.push(c + '.cib')
  if (user?.is_mi === true) out.push(c + '.mi')
  if (!out.length) out.push(c + '.noncib')
  return out
}

/** First group (kept for older code). */
export function groupOf(user) {
  return groupsOf(user)[0] || null
}

// ── Default rules (= how the portal worked before this page existed) ──
export function defaultRules() {
  const r = {}
  for (const s of SECTION_KEYS) r[s] = {}
  for (const g of GROUPS) {
    const [cls, side] = g.split('.')
    const set = (sec, lvl) => { r[sec][g] = lvl }
    // MI (Medicolegal) members: only the Medicolegal Archive by default
    if (side === 'mi') {
      for (const s of SECTION_KEYS) set(s, 0)
      set('autopsy', 3)
      set('lab', 3)
      set('osint', 1)            // everyone may look at the State of San Andreas map
      set('briefing', 0)
      continue
    }
    const cib = side === 'cib'
    const high = cls === 'top_secret' || cls === 'secret'
    const portal = cib || high
    // Autopsy reports: CIB may read them, Non-CIB cannot see them
    set('autopsy', cib ? 1 : 0)
    set('lab', cib ? 1 : 0)
    set('directory',  portal ? 1 : 0)
    set('weekly_cib', portal ? 1 : 0)
    set('weapons',    portal ? 1 : 0)
    set('gang',          high ? 3 : portal ? 1 : 0)
    set('informant',     high ? 3 : portal ? 1 : 0)
    set('hvc',           portal ? 3 : 0)
    set('budget',        cls === 'top_secret' ? 3 : cls === 'secret' ? 2 : 0)
    set('announcements', high ? 3 : portal ? 1 : 0)
    set('reports',       portal ? 3 : 0)
    // Patrol (non-CIB) Classified + Confidential use the Case Board for Patrol
    // cases; what they may open inside it is limited in api/_lib/case-board.js
    const patrolCases = !cib && (cls === 'confidential' || cls === 'classified')
    set('caseboard',     high ? 3 : (portal || patrolCases) ? 2 : 0)
    // OSINT State of San Andreas map: CIB add / edit everything and see restricted places; everyone else views
    set('osint',            cib ? 3 : 1)
    set('osint_restricted', cib ? 1 : 0)
    // Intelligence Briefings: CIB make them (Secret / Top Secret CIB manage all); viewers only need the access code
    set('briefing',         cib ? (high ? 3 : 2) : 0)
  }
  return r
}

/** Clean any rules object: unknown keys dropped, missing ones from defaults, docs capped at View. */
export function sanitizeRules(input) {
  const def = defaultRules()
  const out = {}
  for (const sec of SECTIONS) {
    out[sec.key] = {}
    for (const g of GROUPS) {
      let v = input && input[sec.key] ? input[sec.key][g] : undefined
      v = Number.isInteger(v) && v >= 0 && v <= 3 ? v : def[sec.key][g]
      if (sec.kind === 'doc' && v > 1) v = 1
      out[sec.key][g] = v
    }
  }
  return out
}

// ── Load rules from the database (cached for a minute) ──────────
const RULES_TABLE = 'access_rules'
const RULES_CACHE_MS = 60 * 1000
let rulesCache = null   // { rules, meta, at }

export function clearRulesCache() { rulesCache = null }

export async function loadRules(supabase, { withMeta = false } = {}) {
  if (rulesCache && Date.now() - rulesCache.at < RULES_CACHE_MS) {
    return withMeta ? rulesCache : rulesCache.rules
  }
  let rules = defaultRules()
  let meta = { source: 'default', updated_at: null, updated_by: null }
  try {
    const { data, error } = await supabase
      .from(RULES_TABLE)
      .select('rules, updated_at, updated_by')
      .eq('id', 1)
      .maybeSingle()
    if (error) meta.source = 'default-table-missing'
    else if (data && data.rules) {
      rules = sanitizeRules(data.rules)
      meta = { source: 'database', updated_at: data.updated_at, updated_by: data.updated_by }
    }
  } catch (_) {
    meta.source = 'default-table-missing'
  }
  rulesCache = { rules, meta, at: Date.now() }
  return withMeta ? rulesCache : rules
}

export async function saveRules(supabase, rules, badge) {
  const clean = sanitizeRules(rules)
  const { error } = await supabase
    .from(RULES_TABLE)
    .upsert([{ id: 1, rules: clean, updated_at: new Date().toISOString(), updated_by: badge }], { onConflict: 'id' })
  clearRulesCache()
  if (error) throw error
  return clean
}

export async function resetRules(supabase) {
  const { error } = await supabase.from(RULES_TABLE).delete().eq('id', 1)
  clearRulesCache()
  if (error) throw error
  return defaultRules()
}

/** Level (0–3) for one user in one section — the highest of all their groups. */
export function levelFor(user, section, rules) {
  const r = rules || defaultRules()
  let best = 0
  for (const g of groupsOf(user)) {
    const v = r[section] && Number.isInteger(r[section][g]) ? r[section][g] : 0
    if (v > best) best = v
  }
  return best
}

/** Everything a user may open, worked out from their users-table row + rules. */
export function accessFor(user, rules) {
  const sections = {}
  for (const k of SECTION_KEYS) sections[k] = levelFor(user, k, rules)
  return {
    sections,
    // Fixed: GIU directives / map pages
    giuArea:    user?.CIB === true || isHighClearance(user?.classification),
    giuWeekly:  user?.is_giu === true,
    superAdmin: user?.super_admin === true,
    // Fixed: CIB Guidebook is only for CIB members
    cib:        user?.CIB === true,
    mi:         user?.is_mi === true,
    budgetTotal: isTopSecret(user?.classification) && sections.budget >= 1,
    // Kept for older pages: true if the user can open at least one portal section
    portal:     Object.values(sections).some((v) => v >= 1),
    budget:     sections.budget >= 1,
  }
}

/** May this session change an item owned by ownerBadge in this section? */
export function canModify(session, section, ownerBadge) {
  const lvl = session?.access?.sections?.[section] || 0
  if (lvl >= LEVEL.MANAGE) return true
  return lvl >= LEVEL.CONTRIBUTE && !!ownerBadge && ownerBadge === session.badge
}

/**
 * Google documents that are only sent to users who may open them.
 * (Penal Codes is open to everyone, so it stays in nexus.html.)
 */
const DOC_LINKS = {
  guidebook: {
    preview: 'https://docs.google.com/document/d/1AqyEHm18HAws6M6kuhnnZkzt_lNFBJFM1PvcHn5tsnw/preview',
    open:    'https://docs.google.com/document/d/1AqyEHm18HAws6M6kuhnnZkzt_lNFBJFM1PvcHn5tsnw/edit?tab=t.e55r4u2wvp0u',
  },
  directory: {
    preview: 'https://drive.google.com/embeddedfolderview?id=1Aq1wuqoL7xIWeykTtMWuWfHOltEPtMyN#list',
    open:    'https://drive.google.com/drive/folders/1Aq1wuqoL7xIWeykTtMWuWfHOltEPtMyN?usp=sharing',
  },
  weekly_cib: {
    preview: 'https://docs.google.com/document/d/1Sk945flgQ_o7mYFslHGRhmUAhNb1KuL-oEq4SRdbUXY/preview',
    open:    'https://docs.google.com/document/d/1Sk945flgQ_o7mYFslHGRhmUAhNb1KuL-oEq4SRdbUXY/edit?tab=t.a5pl6qt90u7p',
  },
  weekly_giu: {
    preview: 'https://docs.google.com/document/d/1eL6YB93JeQJRVq2nnorEJESB288WGPNkrREjkaz8iD4/preview',
    open:    'https://docs.google.com/document/d/1eL6YB93JeQJRVq2nnorEJESB288WGPNkrREjkaz8iD4/edit?tab=t.5xzq1rmkdlev',
  },
  weapons: {
    preview: 'https://docs.google.com/spreadsheets/d/12tEM4VjMCWdFgj3dcdxbz5_ARBmO2zjW3ulHGvyLjsE/edit?usp=sharing',
    open:    'https://docs.google.com/spreadsheets/d/12tEM4VjMCWdFgj3dcdxbz5_ARBmO2zjW3ulHGvyLjsE/edit?usp=sharing',
  },
}

/** Only the links this user is allowed to see. */
export function linksFor(access) {
  const out = {}
  const s = access.sections || {}
  if (access.cib === true) out.guidebook = DOC_LINKS.guidebook
  if (s.directory >= 1)  out.directory  = DOC_LINKS.directory
  if (s.weekly_cib >= 1) out.weekly_cib = DOC_LINKS.weekly_cib
  if (s.weapons >= 1)    out.weapons    = DOC_LINKS.weapons
  if (access.giuWeekly)  out.weekly_giu = DOC_LINKS.weekly_giu
  return out
}

export function deniedMessage(section) {
  const sec = SECTIONS.find((x) => x.key === section)
  return 'Access denied. You do not have access to ' + (sec ? sec.label : 'this section') + '.'
}
export function levelMessage(section, need) {
  const sec = SECTIONS.find((x) => x.key === section)
  return 'Not allowed. ' + (sec ? sec.label : 'This section') + ' requires "' + LEVEL_NAMES[need] + '" access or higher.'
}
export const OWN_ONLY_MSG = 'Not allowed. You can only change items you added yourself.'

