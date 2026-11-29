// ============================================================
//  CIB — Access rules (one place for the whole portal)
//
//  Classifications, highest → lowest:
//    top_secret · secret · confidential · classified · unclassified
//
//  PORTAL (Main Directory, Weekly Report, Weapons Tracker, Gang Intel,
//          Informant Registry, High Value Criminals, Public Announcements,
//          Investigation Reports, Case Board):
//    CIB member (CIB = true)              → allowed, any classification
//    not CIB, Secret or Top Secret        → allowed
//    anyone else                          → denied
//
//  BUDGET LEDGER           → Secret or Top Secret only
//  GIU WEEKLY REPORT       → users tagged GIU (is_giu = true)
//  CIB GUIDEBOOK / PENAL   → everyone who is logged in
//  NEXUS MAIL / ONBOARDING → everyone who is logged in
//
//  Inside the pages:
//    Informant Registry  add / edit / delete → Secret or Top Secret
//    Press releases      write               → Secret or Top Secret
//    Case Board          delete a case       → its creator, Secret or Top Secret
//    Budget Ledger       set total budget    → Top Secret (unchanged)
// ============================================================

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

/** Everything a user may open, worked out from their users-table row. */
export function accessFor(user) {
  const high = isHighClearance(user?.classification)
  const cib = user?.CIB === true
  return {
    portal:     cib || high,
    budget:     high,
    giuWeekly:  user?.is_giu === true,
    superAdmin: user?.super_admin === true,
  }
}

/**
 * Google documents that are only sent to users who may open them.
 * (Guidebook and Penal Codes are open to everyone, so they stay in nexus.html.)
 */
const DOC_LINKS = {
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
  if (access.portal) {
    out.directory  = DOC_LINKS.directory
    out.weekly_cib = DOC_LINKS.weekly_cib
    out.weapons    = DOC_LINKS.weapons
  }
  if (access.giuWeekly) out.weekly_giu = DOC_LINKS.weekly_giu
  return out
}

export const ACCESS_DENIED_MSG =
  'Access denied. This section is for CIB members or Secret / Top Secret clearance.'
export const BUDGET_DENIED_MSG =
  'Access denied. Budget Ledger requires Secret or Top Secret clearance.'
