/* ══════════════════════════════════════════════════════════════
   IMPORT AN EXISTING LAB ANALYSIS REPORT (Word .docx · PDF · Google Docs)
   LabImport.fromFile(file) · LabImport.fromGoogleDoc(url)
   → { content, file_seq, images:[{dataUrl, path}], found:[…], warnings:[…], source }

   Reads the document with the same reader as the autopsy import
   (autopsy-import.js), then places each part by its heading — English
   or Indonesian: Tanggal Forensik Lab, Lokasi Laboratorium, Nama
   Pemeriksa, Waktu Pengujian, Identifikasi, Evidence Information,
   Metode Pemeriksaan, Hasil Pemeriksaan / Findings, Kesimpulan Forensik,
   Keterangan Tambahan / Remarks, Fakta dari Pemeriksaan Penunjang
   (sample photo tables), Kesimpulan, Yang bertandatangan, Lampiran.
   A heading like "HASIL PEMERIKSAAN … – BARANG BUKTI SMG" starts a new
   examination. Pictures in sample tables go into the side-by-side
   sample comparison. The doctor always checks the result before saving.
   ══════════════════════════════════════════════════════════════ */
;(function (global) {
  'use strict'
  const U = AutopsyImport.util
  const esc = U.esc

  const KNOWN = {
    'identifikasi': 'evidence', 'identification': 'evidence', 'identification evidence': 'evidence', 'evidence identified': 'evidence',
    'identifikasi barang bukti': 'evidence', 'barang bukti': 'evidence', 'evidence': 'evidence', 'evidence list': 'evidence', 'daftar barang bukti': 'evidence',
    'fakta dari pemeriksaan penunjang': 'facts', 'facts from supporting examination': 'facts', 'supporting examination': 'facts', 'pemeriksaan penunjang': 'facts', 'sample comparison': 'facts',
    'evidence information': 'info', 'informasi barang bukti': 'info', 'keterangan barang bukti': 'info',
    'examination method': 'methods', 'examination methods': 'methods', 'metode pemeriksaan': 'methods', 'methods': 'methods', 'method': 'methods', 'metode': 'methods',
    'findings': 'findings', 'hasil pemeriksaan': 'findings', 'results': 'findings', 'hasil': 'findings', 'temuan': 'findings',
    'forensic conclusion': 'xconcl', 'kesimpulan forensik': 'xconcl',
    'remarks': 'remarks', 'keterangan tambahan': 'remarks', 'catatan': 'remarks', 'additional remarks': 'remarks', 'notes': 'remarks',
    'kesimpulan': 'concl', 'conclusion': 'concl', 'overall conclusion': 'concl', 'kesimpulan akhir': 'concl', 'final conclusion': 'concl',
    'lampiran': 'attach', 'attachments': 'attach', 'attachment': 'attach',
    'yang bertandatangan di bawah ini': 'sign', 'the undersigned': 'sign', 'signed': 'sign', 'signed by': 'sign',
    'addendum': 'addendum',
  }
  const TITLE_RE = /\b(analysis report|forensic report|laboratory report|lab report|laporan (analisis|analisa|pemeriksaan|laboratorium|forensik))\b/i
  const EXAM_RE = /(barang bukti|evidence\s*[:–—-]|^\s*examination\s*(of|[:–—-]))/i
  const KV = {
    'tanggal forensik lab': 'ldate', 'tanggal forensik': 'ldate', 'lab date': 'ldate', 'laboratory date': 'ldate', 'tanggal pemeriksaan': 'ldate', 'date of examination': 'ldate', 'date of analysis': 'ldate',
    'lokasi laboratorium': 'lloc', 'laboratory location': 'lloc', 'lab location': 'lloc', 'lokasi lab': 'lloc', 'location': 'lloc',
    'nama pemeriksa': 'exam', 'examiner': 'exam', 'examiners': 'exam', 'examined by': 'exam', 'pemeriksa': 'exam',
    'waktu pengujian': 'ltime', 'time of testing': 'ltime', 'test time': 'ltime', 'waktu pemeriksaan': 'ltime', 'time of analysis': 'ltime',
    'type': 'type', 'jenis': 'type', 'tipe': 'type', 'jenis barang bukti': 'type', 'evidence type': 'type',
    'condition': 'cond', 'kondisi': 'cond',
    'purpose of examination': 'purpose', 'tujuan pemeriksaan': 'purpose', 'purpose': 'purpose', 'tujuan': 'purpose',
  }
  const KV_RE = new RegExp('(' + Object.keys(KV).sort((a, b) => b.length - a.length).map((k) => k.replace(/ /g, '\\s+')).join('|') + ')\\s*[:：]', 'gi')
  const TYPE_WORDS = {
    dna: /\bDNA\b/g, fingerprint: /fingerprint|sidik jari/gi, blood: /\bblood\b|\bdarah\b/gi, hair: /\bhair\b|\brambut\b|\bfib(re|er)\b/gi,
    saliva: /\bsaliva\b|air liur/gi, weapon: /ballistic|balistik|firearm|senjata api/gi, toxicology: /toxicolog|toksikolog|narkotika|drug test/gi,
  }

  function uid () { return Math.random().toString(36).slice(2, 10) }
  function kvs (text) {
    const t = String(text || '').replace(/[\t ]+/g, ' ')
    KV_RE.lastIndex = 0
    const hits = []
    let m
    while ((m = KV_RE.exec(t))) hits.push({ key: KV[m[1].toLowerCase().replace(/\s+/g, ' ')], at: m.index, end: m.index + m[0].length })
    if (!hits.length || hits[0].at > 3) return []
    return hits.map((h, i) => ({ key: h.key, value: t.slice(h.end, i + 1 < hits.length ? hits[i + 1].at : t.length).trim() }))
  }
  function headingOf (n, raw) {
    const k = U.norm(raw)
    if (n.list) return KNOWN[k] && raw.length < 45 ? { key: KNOWN[k], k: k } : null
    if (KNOWN[k]) return { key: KNOWN[k], k: k }
    if (raw.length < 160 && EXAM_RE.test(raw) && (n.bold || n.level)) return { key: 'exam', k: k }
    if (raw.length < 90 && TITLE_RE.test(raw)) return { key: 'title', k: k }
    const sentence = /[.!?]$/.test(raw.trim()) && raw.length > 40
    if (n.level > 0 && raw.length < 120 && !sentence) return { key: 'other', k: k }
    if (n.bold && raw.length <= 70 && raw.split(/\s+/).length <= 9 && !/[.!?]$/.test(raw.trim())) return { key: 'other', k: k }
    return null
  }
  function titleCase (s) {
    s = String(s || '').trim()
    if (s !== s.toUpperCase()) return s
    return s.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\b(Dna|Smg|Ak|Ar)\b/g, (m) => m.toUpperCase())
  }
  /** "HASIL PEMERIKSAAN SIDIK JARI FORENSIK – BARANG BUKTI SMG" → "SMG" */
  function examName (raw) {
    let m = /barang bukti\s*[:–—-]?\s*(.+)$/i.exec(raw)
    if (!m) m = /evidence\s*[:–—-]\s*(.+)$/i.exec(raw)
    if (!m) m = /examination\s*(?:of|[:–—-])\s*(.+)$/i.exec(raw)
    if (!m) m = /[–—-]\s*([^–—-]+)$/.exec(raw)
    return titleCase((m ? m[1] : raw).replace(/[:.]+$/, '').trim())
  }
  function splitNames (raw) {
    return String(raw || '').split(/\t+|\s{3,}/).map((x) => x.replace(/^\s*(\d{1,2}[.)]|[•\-–*])\s*/, '').replace(/[:：]$/, '').trim()).filter(Boolean)
  }

  const SIGN_RE = /^(yang bertanda ?tangan( di bawah ini)?|the undersigned)\b/i
  /** A list item that also holds "Yang bertandatangan…" + names → item + separate lines */
  function splitSignature (nodes) {
    const out = []
    nodes.forEach(function (n) {
      if (n.t !== 'p' || n.text.indexOf('\n') < 0) { out.push(n); return }
      const lines = n.text.split('\n')
      const at = lines.findIndex((l) => SIGN_RE.test(l.trim()))
      if (at <= 0) { out.push(n); return }
      const keep = U.node('p', [{ text: lines.slice(0, at).join('\n'), b: n.bold }], { list: n.list, level: n.level })
      out.push(keep)
      lines.slice(at).forEach((l) => { if (l.trim()) out.push(U.node('p', [{ text: l, b: false }])) })
    })
    return out
  }

  function map (nodes) {
    nodes = splitSignature(nodes)
    const c = {
      title: '', types: [], place: '', report_date: '',
      lab: { date: '', time: '', location: '', examiners: [] },
      evidence: [], exams: [], results: [],
      conclusion: { examiner: '', date: '', time: '', text: '' },
      attachments: { intro: '', photos: [] },
      certificate: { forensic: { name: '', title: '', signature: '' }, director: { name: '', title: '', signature: '' } },
      addendum: '',
    }
    const R = { content: c, file_seq: null, images: [], found: [], warnings: [] }
    let docTitle = ''
    let mode = null          // where content goes now
    let x = null             // current examination
    let method = null        // current method
    const col = { concl: [], attach: [], addendum: [], misc: [] }
    const signLines = []
    const factTables = []    // [{exam, tables:[…]}]
    let bodyText = ''

    function addEvidence (name, desc) {
      name = String(name || '').replace(/[:：]\s*$/, '').trim()
      if (!name || /^(evidence|barang bukti)$/i.test(name)) return null
      const ex = c.evidence.find((e) => e.name.toLowerCase() === name.toLowerCase())
      if (ex) return ex
      const e = { id: uid(), code: '', name: name, description: desc || '', photo: '' }
      c.evidence.push(e)
      return e
    }
    function newExam (title) {
      const e = { id: uid(), title: title || '', evidence_ids: [], info: { type: '', condition: '', purpose: '' }, methods: [], findings: [], conclusion: [], remarks: [], comparison: { person: '', rows: [] } }
      c.exams.push(e)
      x = e; method = null
      return e
    }
    function tidyEvidence () {
      const names = c.evidence.map((e) => e.name.toLowerCase())
      c.evidence = c.evidence.filter(function (e) {
        const n = e.name.toLowerCase()
        return !names.some((a) => a !== n && n.startsWith(a + ' ') && names.indexOf(n.slice(a.length + 1)) >= 0)
      })
      c.exams.forEach((q) => { q.evidence_ids = q.evidence_ids.filter((id) => c.evidence.some((v) => v.id === id)) })
    }
    function ensureExam () {
      if (x) return x
      tidyEvidence()
      const names = c.evidence.map((e) => e.name)
      const e = newExam(names.filter((n) => !/fragment|sample|sampel|reference|referensi/i.test(n)).join(', ') || names.join(', '))
      e.evidence_ids = c.evidence.map((v) => v.id)
      return e
    }

    nodes.forEach(function (n) {
      if (n.t === 'table') {
        if (mode === 'facts' || mode === 'attach' || (mode === null && x)) { factTables.push({ exam: x || ensureExam(), table: n }); return }
        if (mode === 'concl') { col.concl.push(n); return }
        if (mode === 'evidence') { n.rows.forEach((r) => r.forEach((cell) => splitNames(cell.text).forEach((nm) => addEvidence(nm)))); return }
        if (x && (mode === 'findings' || mode === 'xconcl' || mode === 'remarks')) { x[mode === 'xconcl' ? 'conclusion' : mode].push(n); return }
        factTables.push({ exam: x || ensureExam(), table: n })
        return
      }
      const raw = n.text.replace(/[\t ]+/g, ' ').trim()
      if (n.images && n.images.length) {
        n.images.forEach((u) => {
          if (mode === 'attach' || !x) { c.attachments.photos.push({ url: '', caption: raw.slice(0, 120) }); R.images.push({ dataUrl: u, path: 'attachments.photos.' + (c.attachments.photos.length - 1) + '.url' }) }
          else { const e = x.evidence_ids[0] && c.evidence.find((v) => v.id === x.evidence_ids[0]); if (e && !e.photo) { e.photo = ''; R.images.push({ dataUrl: u, path: 'evidence.' + c.evidence.indexOf(e) + '.photo' }) } else { c.attachments.photos.push({ url: '', caption: x.title }); R.images.push({ dataUrl: u, path: 'attachments.photos.' + (c.attachments.photos.length - 1) + '.url' }) } }
        })
      }
      if (!raw || /^[-–—_*=]{3,}$/.test(raw)) return
      const isTitle = raw.length < 90 && TITLE_RE.test(raw)
      if (!isTitle) bodyText += ' ' + raw

      // "[Local file No.7/VI.SAHD-LAB/2026]"
      if (/local\s*file|\.SAHD(-LAB)?\s*\//i.test(raw) && raw.length < 80) { const m = /No\.?\s*(\d{1,6})/i.exec(raw); if (m && R.file_seq == null) R.file_seq = +m[1]; return }
      // "Los Santos, 06 Juni 2026"
      const pm = /^([A-Z][A-Za-z .'-]{2,30}),\s*(.{6,30}\d{4})\s*$/.exec(raw)
      if (pm && U.parseDate(pm[2]) && !c.report_date) { c.place = pm[1].trim(); c.report_date = U.parseDate(pm[2]); return }

      // key : value lines
      const kv = kvs(raw)
      if (kv.length) {
        let used = false
        kv.forEach(function (p) {
          const v = p.value.replace(/^[\s:]+/, '').trim()
          if (p.key === 'ldate') { c.lab.date = U.parseDate(v) || c.lab.date; used = true }
          else if (p.key === 'ltime') { c.lab.time = U.parseTime(v) || c.lab.time; used = true }
          else if (p.key === 'lloc' && (mode === null || !x)) { c.lab.location = v; used = true }
          else if (p.key === 'exam' && mode !== 'concl') { splitNames(v).forEach((nm) => { if (!c.lab.examiners.some((e) => e.name.toLowerCase() === nm.toLowerCase())) c.lab.examiners.push({ name: titleCaseName(nm), role: '' }) }); used = true }
          else if (p.key === 'type' || p.key === 'cond' || p.key === 'purpose') {
            const e = ensureExam()
            e.info[p.key === 'type' ? 'type' : p.key === 'cond' ? 'condition' : 'purpose'] = v
            if (p.key === 'type') { const ev = c.evidence.find((q) => q.name.toLowerCase() === v.toLowerCase()); if (ev && e.evidence_ids.indexOf(ev.id) < 0 && e.evidence_ids.length === c.evidence.length) e.evidence_ids = [ev.id] }
            used = true
          }
        })
        if (used) return
      }

      const h = headingOf(n, raw)
      if (h) {
        if (h.key === 'title') { if (!docTitle) docTitle = raw; return }
        if (h.key === 'exam') {
          const nm = examName(raw)
          const e = newExam(nm)
          const ev = addEvidence(nm)
          if (ev) e.evidence_ids = [ev.id]
          e.info.type = nm
          mode = null
          return
        }
        if (h.key === 'evidence') { mode = 'evidence'; return }
        if (h.key === 'facts') { mode = 'facts'; return }
        if (h.key === 'info') { ensureExam(); mode = 'info'; return }
        if (h.key === 'methods') { ensureExam(); mode = 'methods'; method = null; return }
        if (h.key === 'findings' || h.key === 'xconcl' || h.key === 'remarks') { ensureExam(); mode = h.key; return }
        if (h.key === 'concl' || h.key === 'attach' || h.key === 'addendum') { mode = h.key; return }
        if (h.key === 'sign') { mode = 'sign'; return }
        // a heading the reader does not know
        if (mode === 'evidence') { splitNames(n.text).forEach((nm) => addEvidence(nm)); return }
        if (mode === 'methods' || (mode === 'info' && x)) { mode = 'methods'; method = { title: U.cleanTitle(raw), nodes: [] }; x.methods.push(method); return }
        if (mode === 'facts' || mode === 'sign') return
        if (mode === 'concl') { col.concl.push(n); return }
        if (mode === 'attach') { col.attach.push(n); return }
        if (x && (mode === 'findings' || mode === 'xconcl' || mode === 'remarks') && /^[a-z(]/.test(raw)) { x[mode === 'xconcl' ? 'conclusion' : mode].push(n); return }
        col.misc.push(n)
        return
      }

      switch (mode) {
        case 'evidence': splitNames(n.text).forEach((nm) => addEvidence(nm)); break
        case 'info': ensureExam(); if (!x.info.purpose) x.info.purpose = raw; break
        case 'methods':
          if (!method) { method = { title: '', nodes: [] }; x.methods.push(method) }
          method.nodes.push(n); break
        case 'findings': x.findings.push(n); break
        case 'xconcl': x.conclusion.push(n); break
        case 'remarks':
          if (/^(yang bertanda ?tangan|the undersigned)/i.test(raw)) { mode = 'sign'; break }
          x.remarks.push(n); break
        case 'concl': col.concl.push(n); break
        case 'attach': col.attach.push(n); break
        case 'sign': signLines.push(n); break
        case 'addendum': col.addendum.push(n); break
        case 'facts': break
        default:
          if (/^(yang bertanda ?tangan|the undersigned)/i.test(raw)) { mode = 'sign'; break }
          col.misc.push(n)
      }
    })

    // ── finishing ──────────────────────────────────────────────
    tidyEvidence()
    c.exams.forEach(function (e) {
      e.methods = e.methods.map((m) => ({ title: m.title, text: U.toHtml(m.nodes) })).filter((m) => m.title || m.text)
      e.findings = U.toHtml(e.findings); e.conclusion = U.toHtml(e.conclusion); e.remarks = U.toHtml(e.remarks)
    })
    // sample tables → side-by-side comparison
    const byExam = new Map()
    factTables.forEach((f) => { if (!byExam.has(f.exam)) byExam.set(f.exam, []); byExam.get(f.exam).push(f.table) })
    byExam.forEach(function (tables, e) {
      const sampleTables = tables.filter((t) => t.rows.length > 1)
      let i = 0
      while (i < sampleTables.length) {
        const a = sampleTables[i], b = sampleTables[i + 1]
        const head = (t) => t.rows[0].map((cell) => cell.text).join(' ')
        const personOf = (t) => { const m = /\(([^)]+)\)\s*$/.exec(head(t)) || /sample\s*\(([^)]+)\)/i.exec(head(t)); return m ? m[1].replace(/[.]$/, '').trim() : '' }
        const isRef = (t) => !!personOf(t)
        let evT = null, refT = null
        if (b && !isRef(a) && isRef(b)) { evT = a; refT = b; i += 2 } else if (isRef(a)) { refT = a; i += 1 } else { evT = a; i += 1 }
        const startIdx = e.comparison.rows.length
        const ev = evT ? evT.rows.slice(1) : [], rf = refT ? refT.rows.slice(1) : []
        const count = Math.max(ev.length, rf.length)
        if (refT && !e.comparison.person) e.comparison.person = personOf(refT)
        else if (refT && e.comparison.person !== personOf(refT)) {
          // a second person → a new examination block holding that comparison
          const extra = newExam(e.title + ' — ' + personOf(refT)); extra.evidence_ids = e.evidence_ids.slice(); extra.comparison.person = personOf(refT)
          e = extra
        }
        for (let r = 0; r < count; r++) {
          const er = ev[r] || [], rr = rf[r] || []
          const labelCell = (rr[1] && rr[1].text) || (er[1] && er[1].text) || ''
          const row = { label: titleCase(labelCell.replace(/\s+/g, ' ').trim()), evidence_photo: '', reference_photo: '' }
          e.comparison.rows.push(row)
          const k = e.comparison.rows.length - 1, xi = c.exams.indexOf(e)
          const img = (cells) => { for (let q = cells.length - 1; q >= 0; q--) if (cells[q] && cells[q].images && cells[q].images[0]) return cells[q].images[0]; return '' }
          if (img(er)) R.images.push({ dataUrl: img(er), path: 'exams.' + xi + '.comparison.rows.' + k + '.evidence_photo' })
          if (img(rr)) R.images.push({ dataUrl: img(rr), path: 'exams.' + xi + '.comparison.rows.' + k + '.reference_photo' })
        }
        if (count && !e.comparison.rows.slice(startIdx).some((r) => r.label)) e.comparison.rows.slice(startIdx).forEach((r, j) => { r.label = 'Sample ' + (j + 1) })
      }
    })

    // Overall conclusion (often a small table: examiner | [date; time] | text)
    const concl = []
    col.concl.forEach(function (n) {
      const prev = concl[concl.length - 1]
      if (n.t !== 'table' && prev && prev.t !== 'table' && !prev.list && !n.list && !/[.:!?]\s*$/.test(prev.text.trim()) && prev.text.trim().length < 60) {
        concl[concl.length - 1] = U.node('p', prev.segs.concat([{ text: ' ' }], n.segs))
      } else concl.push(n)
    })
    const cells = []
    concl.forEach((n) => { if (n.t === 'table') n.rows.forEach((r) => r.forEach((cell) => cells.push(cell))); else cells.push({ text: n.text, html: n.html }) })
    if (cells.length) {
      const long = cells.filter((cl) => cl.text.trim().length > 40)
      const dated = cells.find((cl) => U.parseDate(cl.text) && cl.text.length < 40)
      const nameCell = cells.find((cl) => cl.text.trim() && cl.text.trim().split(/\s+/).length <= 5 && !/\d/.test(cl.text) && cl.text.trim() !== ':' && cl.text.length < 40)
      if (nameCell && concl.some((n) => n.t === 'table')) c.conclusion.examiner = titleCaseName(nameCell.text.trim())
      if (dated) { c.conclusion.date = U.parseDate(dated.text); c.conclusion.time = U.parseTime(dated.text.replace(/\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}/, '')) }
      c.conclusion.text = U.tidyHtml(long.map((cl) => '<p>' + (cl.html || esc(cl.text)) + '</p>').join(''))
      // "Ryu Ji Kenedy [21-11-2026; 20:39] : text…" written as one line
      const m = /^<p>(?:<strong>)?\s*([A-Za-z][A-Za-z .'-]{2,40}?)?\s*\[(\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})\s*[;,]\s*(\d{1,2}[:.]\d{2})\]\s*:?\s*/.exec(c.conclusion.text)
      if (m) {
        c.conclusion.date = c.conclusion.date || U.parseDate(m[2]); c.conclusion.time = c.conclusion.time || U.parseTime(m[3])
        if (m[1] && !c.conclusion.examiner) c.conclusion.examiner = titleCaseName(m[1].trim())
        c.conclusion.text = '<p>' + c.conclusion.text.slice(m[0].length)
      }
    }
    c.attachments.intro = U.toHtml(col.attach)
    c.addendum = U.toHtml(col.addendum)
    if (col.misc.length) {
      const misc = U.toHtml(col.misc)
      if (misc) { c.addendum = (c.addendum ? c.addendum : '') + misc; R.warnings.push('Some text did not fit a section and was put in the Addendum — please move it where it belongs.') }
    }

    // Signatures: names line, then "[Lab and Forensic]  [Director …]"
    const lines = [].concat.apply([], signLines.map((n) => n.text.replace(/\\/g, '').split('\n'))).map((l) => l.trim()).filter((l) => l && !SIGN_RE.test(l))
    const firstBracket = lines.findIndex((l) => /\[/.test(l))
    const titleLine = firstBracket >= 0 ? lines.slice(firstBracket).join(' ') : ''
    const nameLines = firstBracket >= 0 ? lines.slice(0, firstBracket) : lines.slice(0, 2)
    let nameLine = nameLines.length === 1 || nameLines.some((l) => l.split(/\s+/).length >= 4) ? nameLines.join(' ') : ''
    if (!nameLine && nameLines.length >= 2) nameLine = nameLines[0] + '\t' + nameLines[1]
    if (titleLine) {
      const t = (titleLine.match(/\[([^\]]+)\]/g) || []).map((s) => s.slice(1, -1).trim())
      c.certificate.forensic.title = t[0] || ''
      c.certificate.director.title = /^director of sahd$/i.test(t[1] || '') ? 'Director of San Andreas Health Department' : (t[1] || '')
    }
    if (nameLine) {
      let names = splitNames(nameLine)
      if (names.length === 1) {
        const w = names[0].split(/\s+/)
        if (w.length >= 4) { names = [w.slice(0, w.length - 2).join(' '), w.slice(-2).join(' ')]; R.warnings.push('The two signer names were on one line — please check they were split correctly (' + names.join(' / ') + ').') }
      }
      c.certificate.forensic.name = titleCaseName(names[0] || '')
      c.certificate.director.name = titleCaseName(names[1] || '')
    }

    // Analysis type (from the words used in the report)
    const counts = {}
    Object.keys(TYPE_WORDS).forEach((t) => { counts[t] = (bodyText.match(TYPE_WORDS[t]) || []).length })
    const fromTitle = Object.keys(TYPE_WORDS).filter((t) => TYPE_WORDS[t].test(docTitle) && (TYPE_WORDS[t].lastIndex = 0, counts[t] >= 3))
    Object.keys(TYPE_WORDS).forEach((t) => { TYPE_WORDS[t].lastIndex = 0 })
    let types = fromTitle
    if (!types.length) {
      const ranked = Object.keys(counts).filter((t) => counts[t] >= 3).sort((a, b) => counts[b] - counts[a])
      types = ranked.filter((t, i) => i === 0 || (i === 1 && counts[t] >= counts[ranked[0]] * 0.6))
    }
    if (counts.fingerprint >= 5 && types.indexOf('fingerprint') < 0) types.push('fingerprint')
    c.types = types
    if (docTitle && !fromTitle.length && types.length) R.warnings.push('The document was titled “' + docTitle + '” but reads like ' + types.join(' & ') + ' analysis — the title now follows the analysis type. Please check.')

    // Results (guessed from the text — always shown as "please check")
    const persons = {}
    const pct = (/(\d{2,3}(?:[.,]\d+)?)\s*%/.exec(bodyText + ' ' + c.conclusion.text.replace(/<[^>]+>/g, ' ')) || [])[1]
    const NAME = "([A-Z][a-zA-Z'-]+(?: (?:[A-Z]\\.|[A-Z][a-zA-Z'-]+)){1,3})"
    const PAT = [
      new RegExp('(?:belonging to|identified as(?: belonging to)?|originate[sd]? from the victim identified as|reference (?:DNA )?sample (?:of|from) )\\s*' + NAME, 'g'),
      new RegExp('(?:milik|identik dengan|sebagai milik)\\s+' + NAME, 'g'),
    ]
    const STOP = /^(The|This|SwitchBlade|SMG|Evidence|Barang|Data|Sidik|Hasil|Pisau|Peluru|Jerry|DNA|Victim|Korban)\b/
    const texts = c.exams.map((e) => [e.findings, e.conclusion, e.remarks].join(' ').replace(/<[^>]+>/g, ' ')).join(' ') + ' ' + c.conclusion.text.replace(/<[^>]+>/g, ' ')
    PAT.forEach((re) => { let m; while ((m = re.exec(texts))) { const nm = m[1].replace(/[.,]$/, '').trim(); if (!STOP.test(nm)) persons[nm.toLowerCase()] = persons[nm.toLowerCase()] || nm } })
    c.exams.forEach((e) => { if (e.comparison.person) persons[e.comparison.person.toLowerCase()] = persons[e.comparison.person.toLowerCase()] || e.comparison.person })
    Object.keys(persons).forEach((k) => c.results.push({ person: persons[k], result: 'match', certainty: pct ? pct.replace(',', '.') + '%' : '', note: '' }))
    if (c.results.length) R.warnings.push('The results summary (' + c.results.map((r) => r.person).join(', ') + ' — match) was worked out from the text. Please check each line.')

    if (!c.lab.date && c.report_date) c.lab.date = c.report_date
    if (!c.report_date) c.report_date = c.lab.date
    if (!c.place) c.place = 'Los Santos'
    if (!c.conclusion.examiner && c.lab.examiners[0]) c.conclusion.examiner = c.lab.examiners[0].name
    if (c.lab.examiners[0] && !c.lab.examiners[0].role && c.certificate.forensic.title) c.lab.examiners[0].role = c.certificate.forensic.title

    // What was found
    const f = R.found
    if (R.file_seq) f.push('File number ' + R.file_seq)
    if (c.lab.date) f.push('Laboratory date')
    if (c.lab.time) f.push('Time of testing')
    if (c.lab.location) f.push('Location: ' + c.lab.location)
    if (c.lab.examiners.length) f.push('Examiner: ' + c.lab.examiners.map((e) => e.name).join(', '))
    if (c.types.length) f.push('Analysis: ' + c.types.join(' & '))
    if (c.evidence.length) f.push(c.evidence.length + ' evidence item' + (c.evidence.length > 1 ? 's' : '') + ': ' + c.evidence.map((e) => e.name).join(', '))
    c.exams.forEach((e) => f.push('Examination: ' + (e.title || 'untitled') + ' (' + [e.methods.length ? e.methods.length + ' methods' : '', e.findings ? 'findings' : '', e.conclusion ? 'conclusion' : '', e.remarks ? 'remarks' : '', e.comparison.rows.length ? e.comparison.rows.length + ' samples' : ''].filter(Boolean).join(', ') + ')'))
    if (c.conclusion.text) f.push('Overall conclusion')
    if (c.certificate.forensic.name || c.certificate.director.name) f.push('Signers: ' + [c.certificate.forensic.name, c.certificate.director.name].filter(Boolean).join(' & '))
    if (R.images.length) f.push(R.images.length + ' picture' + (R.images.length > 1 ? 's' : ''))
    if (!c.evidence.length) R.warnings.push('No evidence list was found.')
    if (!c.exams.length) R.warnings.push('No examinations were found.')
    return R
  }
  function titleCaseName (s) {
    return String(s || '').trim().split(/\s+/).map((w) => /^[a-z]/.test(w) && w.length >= 2 ? w[0].toUpperCase() + w.slice(1) : w).join(' ')
  }

  async function fromBuffer (buf, kind) {
    const r = map(await AutopsyImport.readNodes(buf, kind))
    r.source = kind
    return r
  }
  async function fromFile (file) { const s = await AutopsyImport.sniff(file); return fromBuffer(s.buf, s.kind) }
  async function fromGoogleDoc (url) { return fromBuffer(await AutopsyImport.googleDocBuffer(url), 'docx') }

  global.LabImport = { fromFile: fromFile, fromGoogleDoc: fromGoogleDoc, fromBuffer: fromBuffer, _map: map }
})(window)
