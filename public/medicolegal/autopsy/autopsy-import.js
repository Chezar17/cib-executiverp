/* ══════════════════════════════════════════════════════════════
   IMPORT AN EXISTING AUTOPSY REPORT  (Word .docx · PDF · Google Docs link)
   AutopsyImport.fromFile(file)        → result
   AutopsyImport.fromGoogleDoc(url)    → result   (doc must be shared "Anyone with the link")
   result = { content, file_seq, images:[{dataUrl, caption}], found:[…], warnings:[…] }

   How it works (free, no AI): the document is read into a list of lines,
   headings, lists and tables, then each part is placed by its heading —
   "Doctors Involved", "Patient Information", "Cause of Death",
   "Gunshot Entry Wounds" (table), "Detail Description", "Certificate of
   Death" and so on. Any heading it does not know becomes its own findings
   section with the same title, so nothing is lost. The doctor always
   checks the result before saving.
   ══════════════════════════════════════════════════════════════ */
;(function (global) {
  'use strict'

  const PDFJS = '/medicolegal/vendor/pdfjs/pdf.min.js'
  const PDFJS_WORKER = '/medicolegal/vendor/pdfjs/pdf.worker.min.js'

  function esc (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') }

  // ════════════════════════════════════════════════════════════
  //  1. READING A WORD (.docx) FILE
  // ════════════════════════════════════════════════════════════
  async function unzip (buf) {
    const u8 = new Uint8Array(buf)
    const dv = new DataView(buf)
    let eocd = -1
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break }
    }
    if (eocd < 0) throw new Error('This file is not a Word (.docx) document.')
    const count = dv.getUint16(eocd + 10, true)
    let p = dv.getUint32(eocd + 16, true)
    const entries = {}
    for (let n = 0; n < count; n++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break
      const method = dv.getUint16(p + 10, true)
      const csize = dv.getUint32(p + 20, true)
      const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true)
      const lho = dv.getUint32(p + 42, true)
      const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nlen))
      const start = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true)
      entries[name] = { method: method, data: u8.subarray(start, start + csize) }
      p += 46 + nlen + xlen + clen
    }
    async function bytes (name) {
      const e = entries[name]
      if (!e) return null
      if (e.method === 0) return e.data
      if (e.method !== 8 || typeof DecompressionStream === 'undefined') throw new Error('This browser cannot open Word files. Please use a recent Chrome, Edge or Firefox.')
      const stream = new Blob([e.data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
      return new Uint8Array(await new Response(stream).arrayBuffer())
    }
    return {
      bytes: bytes,
      text: async function (name) { const b = await bytes(name); return b ? new TextDecoder().decode(b) : null },
      has: function (name) { return !!entries[name] },
    }
  }

  const xml = (s) => new DOMParser().parseFromString(s, 'application/xml')
  const kids = (el, local) => Array.prototype.filter.call(el ? el.childNodes : [], (n) => n.nodeType === 1 && (!local || n.localName === local))
  const kid = (el, local) => kids(el, local)[0] || null
  const attr = (el, name) => el ? (el.getAttribute('w:' + name) || el.getAttribute(name)) : null
  const isOn = (el) => !!el && !/^(0|false|none)$/i.test(attr(el, 'val') || '')
  function descend (el, local) {
    const out = []
    ;(function walk (n) { kids(n).forEach(function (c) { if (c.localName === local) out.push(c); else walk(c) }) })(el)
    return out
  }

  async function readDocx (buf) {
    const zip = await unzip(buf)
    const docXml = await zip.text('word/document.xml')
    if (!docXml) throw new Error('This Word file has no text in it.')
    const doc = xml(docXml)

    // Styles: which style is a heading, which is bold
    const styles = {}
    const stXml = await zip.text('word/styles.xml')
    if (stXml) {
      descend(xml(stXml).documentElement, 'style').forEach(function (s) {
        const id = attr(s, 'styleId')
        const name = attr(kid(s, 'name'), 'val') || ''
        const m = /heading\s*(\d)/i.exec(name) || /^heading(\d)$/i.exec(id || '')
        const rPr = kid(s, 'rPr')
        const sNum = kid(kid(s, 'pPr'), 'numPr')
        styles[id] = {
          level: m ? +m[1] : (/^title$/i.test(name) ? 1 : 0),
          bold: !!(rPr && isOn(kid(rPr, 'b'))),
          numId: sNum ? attr(kid(sNum, 'numId'), 'val') : null,
          ilvl: sNum ? (attr(kid(sNum, 'ilvl'), 'val') || '0') : '0',
          listName: /list (number|bullet|paragraph)/i.test(name) ? name : '',
        }
      })
    }
    // Numbering: bullet or numbered list
    const lists = {}
    const numXml = await zip.text('word/numbering.xml')
    if (numXml) {
      const nd = xml(numXml).documentElement
      const abs = {}
      descend(nd, 'abstractNum').forEach(function (a) {
        const lv = {}
        kids(a, 'lvl').forEach(function (l) { lv[attr(l, 'ilvl')] = attr(kid(l, 'numFmt'), 'val') || 'bullet' })
        abs[attr(a, 'abstractNumId')] = lv
      })
      descend(nd, 'num').forEach(function (n) { lists[attr(n, 'numId')] = abs[attr(kid(n, 'abstractNumId'), 'val')] || {} })
    }
    // Pictures
    const rels = {}
    const relXml = await zip.text('word/_rels/document.xml.rels')
    if (relXml) descend(xml(relXml).documentElement, 'Relationship').forEach(function (r) { rels[r.getAttribute('Id')] = r.getAttribute('Target') })
    async function picture (rid) {
      let t = rels[rid]
      if (!t || /^https?:/i.test(t)) return null
      t = t.replace(/^\//, '')
      const path = t.startsWith('word/') ? t : 'word/' + t.replace(/^\.\.\//, '')
      const ext = (path.split('.').pop() || '').toLowerCase()
      const mime = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp' }[ext]
      if (!mime) return null
      const b = await zip.bytes(path)
      if (!b) return null
      return await new Promise(function (ok) {
        const fr = new FileReader()
        fr.onload = function () { ok(fr.result) }
        fr.readAsDataURL(new Blob([b], { type: mime }))
      })
    }

    async function para (p) {
      const pPr = kid(p, 'pPr')
      const sid = attr(kid(pPr, 'pStyle'), 'val')
      const st = styles[sid] || {}
      const numPr = kid(pPr, 'numPr')
      let list = null
      const numId = numPr ? attr(kid(numPr, 'numId'), 'val') : st.numId
      const ilvl = numPr ? (attr(kid(numPr, 'ilvl'), 'val') || st.ilvl || '0') : (st.ilvl || '0')
      if (numId && numId !== '0') {
        const fmt = (lists[numId] || {})[ilvl] || (/number/i.test(st.listName || '') ? 'decimal' : 'bullet')
        list = { ordered: !/bullet|none/i.test(fmt), depth: +ilvl }
      } else if (st.listName) {
        list = { ordered: /number/i.test(st.listName), depth: 0 }
      }
      const segs = []
      const images = []
      async function run (r) {
        const rPr = kid(r, 'rPr')
        const f = {
          b: rPr ? (kid(rPr, 'b') ? isOn(kid(rPr, 'b')) : !!st.bold) : !!st.bold,
          i: !!(rPr && isOn(kid(rPr, 'i'))),
          u: !!(rPr && kid(rPr, 'u') && isOn(kid(rPr, 'u'))),
        }
        for (const c of kids(r)) {
          if (c.localName === 't') segs.push(Object.assign({ text: c.textContent }, f))
          else if (c.localName === 'tab') segs.push(Object.assign({ text: '\t' }, f))
          else if (c.localName === 'br' || c.localName === 'cr') segs.push(Object.assign({ text: '\n' }, f))
          else if (c.localName === 'drawing' || c.localName === 'pict' || c.localName === 'object') {
            for (const blip of descend(c, 'blip').concat(descend(c, 'imagedata'))) {
              const rid = blip.getAttribute('r:embed') || blip.getAttribute('r:id')
              const url = rid && await picture(rid)
              if (url) images.push(url)
            }
          }
        }
      }
      async function walk (el) {
        for (const c of kids(el)) {
          if (c.localName === 'r') await run(c)
          else if (c.localName !== 'pPr' && c.localName !== 'del') await walk(c)
        }
      }
      await walk(p)
      return node('p', segs, { level: st.level || 0, list: list, images: images })
    }

    const nodes = []
    async function body (el) {
      for (const c of kids(el)) {
        if (c.localName === 'p') nodes.push(await para(c))
        else if (c.localName === 'tbl') {
          const rows = []
          for (const tr of kids(c, 'tr')) {
            const cells = []
            for (const tc of kids(tr, 'tc')) {
              const ps = []
              for (const p of kids(tc, 'p')) ps.push(await para(p))
              cells.push({ text: ps.map((x) => x.text).join('\n').trim(), html: ps.map((x) => x.html).filter(Boolean).join('<br>'), images: [].concat.apply([], ps.map((x) => x.images)) })
            }
            rows.push(cells)
          }
          nodes.push({ t: 'table', rows: rows })
        } else if (c.localName === 'sdt' || c.localName === 'sdtContent' || c.localName === 'customXml') await body(c)
      }
    }
    await body(kid(doc.documentElement, 'body'))
    return nodes
  }

  /** One line/paragraph: plain text (tabs kept), formatted html, "all bold?" */
  function node (t, segs, extra) {
    let text = '', html = '', boldChars = 0, chars = 0
    segs.forEach(function (s) {
      text += s.text
      const vis = s.text.replace(/\s/g, '').length
      chars += vis; if (s.b) boldChars += vis
      let h = esc(s.text).replace(/\n/g, '<br>').replace(/\t+/g, ' ')
      if (!s.text.trim()) { html += h; return }
      if (s.u) h = '<u>' + h + '</u>'
      if (s.i) h = '<em>' + h + '</em>'
      if (s.b) h = '<strong>' + h + '</strong>'
      html += h
    })
    html = html.replace(/<\/strong>(\s*)<strong>/g, '$1').replace(/<\/em>(\s*)<em>/g, '$1').replace(/<\/u>(\s*)<u>/g, '$1')
      .replace(/^(\s|<br>)+|(\s|<br>)+$/g, '').replace(/(<\/?(strong|em|u)>)(\s|<br>)+$/, '$1')
      .replace(/(<br>\s*)+(<\/(strong|em|u)>)+\s*$/, '$2')
    return Object.assign({ t: t, text: text, html: html.trim(), segs: segs, bold: chars > 0 && boldChars === chars, level: 0, list: null, images: [] }, extra || {})
  }

  // ════════════════════════════════════════════════════════════
  //  2. READING A PDF
  // ════════════════════════════════════════════════════════════
  async function readPdf (buf) {
    let pdfjs
    try { pdfjs = await import(PDFJS) } catch (e) { console.error(e); throw new Error('Could not load the PDF reader. Check your connection and try again.') }
    pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER
    const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise
    const lines = []
    let anyText = false
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n)
      const tc = await page.getTextContent()
      try { await page.getOperatorList() } catch (_) {}
      const fontBold = {}
      function isBold (fontName) {
        if (fontName in fontBold) return fontBold[fontName]
        let b = false
        try {
          const f = page.commonObjs.has(fontName) ? page.commonObjs.get(fontName) : null
          b = !!(f && (f.bold || f.black || /bold|black|heavy|semibold|demi/i.test(f.name || '')))
        } catch (_) {}
        const st = tc.styles && tc.styles[fontName]
        if (!b && st && /bold/i.test(st.fontFamily || '')) b = true
        return (fontBold[fontName] = b)
      }
      // group text pieces into lines by their height on the page
      const rows = []
      tc.items.forEach(function (it) {
        if (!it.str) return
        anyText = anyText || !!it.str.trim()
        const y = it.transform[5], x = it.transform[4], h = Math.abs(it.transform[3]) || it.height || 10
        let row = rows.find((r) => Math.abs(r.y - y) < Math.max(2, h * 0.35))
        if (!row) { row = { y: y, h: h, items: [] }; rows.push(row) }
        row.items.push({ x: x, w: it.width, str: it.str, b: isBold(it.fontName), h: h })
      })
      rows.sort((a, b) => b.y - a.y)
      rows.forEach(function (r) {
        r.items.sort((a, b) => a.x - b.x)
        const segs = []
        let lastEnd = null
        r.items.forEach(function (it) {
          if (lastEnd !== null) {
            const gap = it.x - lastEnd
            if (gap > it.h * 2.2) segs.push({ text: '\t', b: it.b })
            else if (gap > it.h * 0.15 && !/\s$/.test(segs.length ? segs[segs.length - 1].text : '') && !/^\s/.test(it.str)) segs.push({ text: ' ', b: it.b })
          }
          segs.push({ text: it.str, b: it.b })
          lastEnd = it.x + it.w
        })
        lines.push({ page: n, y: r.y, h: r.h, segs: segs, x: r.items[0].x, top: r === rows[0] })
      })
    }
    if (!anyText) throw new Error('This PDF has no readable text (it is probably a scan or photo). Please use the Word or Google Docs version instead.')

    // lines → paragraphs (join lines that were wrapped by the page width)
    const nodes = []
    let prev = null
    lines.forEach(function (ln) {
      const nd = node('p', ln.segs)
      const t = nd.text.trim()
      if (!t) { prev = null; return }
      let m
      if ((m = /^\s*([•●▪◦‣∙·\-–*])\s*/.exec(nd.text))) { nd.list = { ordered: false, depth: ln.x > 90 ? 1 : 0 }; stripLead(nd, m[0].length) }
      else if ((m = /^\s*(\d{1,2}|[a-z])[.)]\s+/.exec(nd.text)) && !/^\s*\d{1,2}[.)]\s+\d/.test(nd.text)) { nd.list = { ordered: true, depth: 0 }; stripLead(nd, m[0].length) }
      const gap = prev ? prev.y - ln.y : 999
      const samePage = prev && prev.page === ln.page && gap < ln.h * 1.75
      const nextPage = prev && ln.top && ln.page === prev.page + 1     // carried over to the next page
      const near = (samePage || nextPage) && !nd.list && !/\t/.test(nd.text)
      const pt = prev ? prev.node.text.trim() : ''
      // a list item that wraps onto the next, indented line
      const listCont = near && prev.node.list && ln.x > prev.x + 4
      // a sentence wrapped by the page width
      const wrapCont = near && !prev.node.list && pt.length > 45 && (!/[.!?:：]$/.test(pt) || /^[a-z(,;]/.test(nd.text.trim()))
      if (listCont || wrapCont) {
        const br = listCont && /[.:!?]$/.test(pt)
        prev.node.text += (br ? '\n' : ' ') + nd.text.trim()
        prev.node.html += (br ? '<br>' : ' ') + nd.html
        prev.node.segs = prev.node.segs.concat([{ text: br ? '\n' : ' ' }], nd.segs)
        prev.y = ln.y; prev.page = ln.page
        return
      }
      nodes.push(nd)
      prev = { node: nd, y: ln.y, page: ln.page, x: ln.x }
    })
    return nodes
  }
  function stripLead (nd, n) {
    let left = n
    while (left > 0 && nd.segs.length) {
      const s = nd.segs[0]
      if (s.text.length <= left) { left -= s.text.length; nd.segs.shift() } else { s.text = s.text.slice(left); left = 0 }
    }
    const fresh = node('p', nd.segs)
    nd.text = fresh.text; nd.html = fresh.html; nd.bold = fresh.bold
  }

  // ════════════════════════════════════════════════════════════
  //  3. PLACING EVERYTHING INTO THE REPORT
  // ════════════════════════════════════════════════════════════
  const KNOWN = {
    'autopsy report': 'title', 'laporan autopsi': 'title', 'post mortem report': 'title', 'post-mortem report': 'title',
    'health department': 'title', 'state of san andreas': 'title', 'san andreas health department': 'title',
    'doctors involved': 'doctors', 'doctor involved': 'doctors', 'doctors': 'doctors', 'examining doctors': 'doctors', 'medical team': 'doctors',
    'officers involved': 'officers', 'officer involved': 'officers', 'officers': 'officers',
    'patient information': 'patient', 'patient info': 'patient', 'patient details': 'patient', 'patient data': 'patient', 'patient identity': 'patient', 'identity': 'patient',
    'cause of death': 'cod',
    'detail description': 'detail', 'details': 'detail', 'detail': 'detail', 'death details': 'detail',
    'emergency contacts': 'contact', 'emergency contact': 'contact',
    'certificate of death': 'cert', 'death certificate': 'cert',
    'addendum': 'addendum', 'addenda': 'addendum',
    'debrief': 'container', 'debriefing': 'container', 'autopsy findings': 'container', 'findings': 'container',
    'internal examination': 'container', 'external examination': 'container',
  }
  const PREFIX_CONTAINERS = { 'internal examination': 1, 'external examination': 1 }
  const TEXT_RE = /debrief|mechanism of death|opinion|analysis|conclusion|summary of investigation|narrative|incident|chronolog|history|investigation log/i
  const KV_KEYS = {
    'patient name': 'pname', 'name of patient': 'pname', 'nama pasien': 'pname', 'name': 'name',
    'date of birth': 'dob', 'birth date': 'dob', 'dob': 'dob', 'tanggal lahir': 'dob',
    'sex': 'sex', 'gender': 'sex', 'jenis kelamin': 'sex', 'age': 'age', 'umur': 'age',
    'manner of death': 'manner', 'time of death': 'tod', 'date of death': 'dod', 'waktu kematian': 'tod',
    'blood type': 'blood', 'blood group': 'blood', 'golongan darah': 'blood', 'organ donor': 'donor',
    'date of examination': 'exam', 'examination date': 'exam', 'date of exam': 'exam',
    'date of report': 'report', 'report date': 'report',
    'cause of death': 'cod',
  }
  const KV_RE = new RegExp('(' + Object.keys(KV_KEYS).sort((a, b) => b.length - a.length).map((k) => k.replace(/ /g, '\\s+')).join('|') + ')\\s*[:：]', 'gi')

  const MONTHS = {
    jan: 1, january: 1, januari: 1, feb: 2, february: 2, februari: 2, pebruari: 2, mar: 3, march: 3, maret: 3,
    apr: 4, april: 4, may: 5, mei: 5, jun: 6, june: 6, juni: 6, jul: 7, july: 7, juli: 7,
    aug: 8, august: 8, agu: 8, agt: 8, agustus: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10, okt: 10, oktober: 10,
    nov: 11, november: 11, nopember: 11, dec: 12, december: 12, des: 12, desember: 12,
  }
  const pad = (n) => String(n).padStart(2, '0')
  function ymd (y, m, d) {
    y = +y; m = +m; d = +d
    if (y < 100) y += 2000
    if (!(y > 1900 && y < 2200 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return ''
    return y + '-' + pad(m) + '-' + pad(d)
  }
  /** "Agustus 12, 2026" · "12 Agustus 2026" · "25/04/2026" · "2026-04-25" · "April 25 2026" */
  function parseDate (s) {
    s = String(s || '')
    let m
    if ((m = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s))) return ymd(m[1], m[2], m[3])
    if ((m = /\b(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})\b/.exec(s))) {
      let d = +m[1], mo = +m[2]
      if (mo > 12 && d <= 12) { const x = d; d = mo; mo = x }   // 04/25/2026 written month-first
      return ymd(m[3], mo, d)
    }
    const mon = '(' + Object.keys(MONTHS).sort((a, b) => b.length - a.length).join('|') + ')\\.?'
    if ((m = new RegExp('\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+' + mon + ',?\\s+(\\d{4})', 'i').exec(s))) return ymd(m[3], MONTHS[m[2].toLowerCase()], m[1])
    if ((m = new RegExp('\\b' + mon + '\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})', 'i').exec(s))) return ymd(m[3], MONTHS[m[1].toLowerCase()], m[2])
    return ''
  }
  function parseTime (s) {
    const t = String(s || '').replace(/\b\d{4}\b/g, ' ').replace(/\b\d{1,2}[/.\-]\d{1,2}[/.\-]\d{2,4}\b/g, ' ')
    const m = /\b(\d{1,2})[.:](\d{2})\s*(am|pm|a\.m\.|p\.m\.)?/i.exec(t)
    if (!m) return ''
    let h = +m[1]
    const ap = (m[3] || '').toLowerCase()
    if (ap.startsWith('p') && h < 12) h += 12
    if (ap.startsWith('a') && h === 12) h = 0
    return h < 24 && +m[2] < 60 ? pad(h) + ':' + m[2] : ''
  }
  function parseZone (s) {
    const m = /\b(?:UTC|GMT)\s*([+-])\s*(\d{1,2})(?::?(\d{2}))?/i.exec(String(s || ''))
    return m ? 'UTC' + m[1] + (+m[2]) + (m[3] && m[3] !== '00' ? ':' + m[3] : '') : ''
  }
  function sexOf (v) {
    const t = String(v || '').toLowerCase()
    if (/^(m|male|man|laki|laki-laki|pria)\b/.test(t)) return 'Male'
    if (/^(f|female|woman|perempuan|wanita)\b/.test(t)) return 'Female'
    return t ? 'Unknown' : ''
  }

  function norm (t) {
    return String(t || '').toLowerCase()
      .replace(/[\t ]+/g, ' ')
      .replace(/^\s*(?:[a-h]|[ivx]{1,4}|\d{1,2})[.)]\s+/i, '')
      .replace(/[\s:：.\-–—*_]+$/, '')
      .replace(/^[\s*_#]+/, '')
      .trim()
  }
  /** "A. Gunshot Entry Wounds:" → "Gunshot Entry Wounds" */
  function cleanTitle (t) {
    return String(t || '').replace(/[\t ]+/g, ' ').trim()
      .replace(/^(?:[A-H]|[IVX]{1,4}|\d{1,2})[.)]\s+/, '')
      .replace(/[\s:：]+$/, '').trim()
  }

  function headingOf (n, raw) {
    if (n.list || !raw) return null
    const k = norm(raw)
    if (KNOWN[k]) return { key: KNOWN[k], norm: k }
    if (k.length < 40 && /^(officer|doctor|medical|prosecutor)?\s*debrief/i.test(k)) return { key: 'block', norm: k }
    if (n.level > 0 && raw.length < 140) return { key: 'block', norm: k }
    const words = raw.split(/\s+/).length
    if (n.bold && raw.length <= 80 && words <= 10 && !/[.!?]$/.test(raw.trim())) return { key: 'block', norm: k }
    return null
  }

  function extractKVs (text) {
    const t = String(text || '').replace(/[\t ]+/g, ' ')
    KV_RE.lastIndex = 0
    const hits = []
    let m
    while ((m = KV_RE.exec(t))) hits.push({ key: KV_KEYS[m[1].toLowerCase().replace(/\s+/g, ' ')], at: m.index, end: m.index + m[0].length })
    if (!hits.length || hits[0].at > 3) return []
    return hits.map(function (h, i) {
      return { key: h.key, value: t.slice(h.end, i + 1 < hits.length ? hits[i + 1].at : t.length).trim() }
    })
  }

  /** Paragraph + list nodes → formatted html */
  function toHtml (nodes) {
    let out = '', listTag = null
    nodes.forEach(function (n) {
      if (n.t === 'table') {
        if (listTag) { out += '</' + listTag + '>'; listTag = null }
        n.rows.forEach(function (r) { const cells = r.map((c) => c.html || esc(c.text)).filter(Boolean); if (cells.length) out += '<p>' + cells.join(' — ') + '</p>' })
        return
      }
      if (!n.html && !n.text.trim()) return
      if (n.list) {
        const tag = n.list.ordered ? 'ol' : 'ul'
        if (listTag !== tag) { if (listTag) out += '</' + listTag + '>'; out += '<' + tag + '>'; listTag = tag }
        out += '<li>' + n.html + '</li>'
      } else {
        if (listTag) { out += '</' + listTag + '>'; listTag = null }
        out += '<p>' + n.html + '</p>'
      }
    })
    if (listTag) out += '</' + listTag + '>'
    return tidyHtml(out)
  }
  function tidyHtml (h) {
    return String(h || '').replace(/<\/strong>(\s+)<strong>/g, '$1').replace(/<\/em>(\s+)<em>/g, '$1').replace(/<\/u>(\s+)<u>/g, '$1')
  }

  /** "**Label:** text" or "**Label**, text" → { label, text } */
  function splitItem (n) {
    const segs = n.segs || []
    let i = 0, label = ''
    while (i < segs.length && (segs[i].b || !segs[i].text.trim()) && (label || segs[i].text.trim())) { label += segs[i].text; i++ }
    const rest = segs.slice(i)
    const restText = rest.map((s) => s.text).join('').trim()
    if (label.trim() && restText && label.trim().length < 160) {
      const r = node('p', rest)
      return {
        label: label.replace(/[\t ]+/g, ' ').trim().replace(/[:：,]\s*$/, '').trim(),
        text: tidyHtml(r.html.replace(/^(\s|<br>)*[:：,.\-–]?\s*(<br>)*/, '').trim()),
      }
    }
    return { label: '', text: tidyHtml(n.html) }
  }

  function woundRowsFromTable (tbl, title) {
    const rows = tbl.rows.filter((r) => r.some((c) => c.text))
    if (!rows.length) return null
    const head = rows[0].map((c) => c.text.toLowerCase())
    const looksHead = head.some((h) => /wound|size|location|code|site|region/.test(h))
    const isWound = looksHead || rows.every((r) => /^[A-Z]{1,2}\d{1,3}$/.test((r[0] || {}).text || ''))
    if (!isWound) return null
    let iCode = 0, iLoc = -1, iSize = -1, iNotes = -1
    if (looksHead) {
      head.forEach(function (h, i) {
        if (/wound|code|no\b|#/.test(h)) iCode = i
        else if (/location|site|region|area/.test(h)) iLoc = i
        else if (/size|dimension|measure/.test(h)) iSize = i
        else if (/note|desc|remark|character|range|detail/.test(h)) iNotes = i
      })
    } else {
      iSize = rows[0].length - 1
      if (rows[0].length >= 3) iLoc = 1
    }
    const data = (looksHead ? rows.slice(1) : rows).map(function (r) {
      const v = (i) => (i >= 0 && r[i] ? r[i].text.replace(/\s+/g, ' ').trim() : '')
      return { code: v(iCode), location: v(iLoc), size: v(iSize), notes: v(iNotes), photo: '' }
    }).filter((x) => x.code || x.location || x.size)
    const exit = /exit|keluar/i.test(title || '') || (iLoc < 0 && data.every((x) => /^P/i.test(x.code)))
    return { rows: data, exit: exit }
  }
  /** PDF lines like "G1  Thoracic region  1 × 0.8 cm" */
  const WOUND_LINE = /^\s*([GP]\d{1,3})\b\s*(.*)$/i
  function woundRowFromLine (text) {
    const m = WOUND_LINE.exec(text)
    if (!m) return null
    let rest = m[2].trim()
    const parts = rest.split(/\t+/).map((x) => x.trim()).filter(Boolean)
    let size = ''
    const sm = /(\d+(?:[.,]\d+)?\s*[×xX]\s*\d+(?:[.,]\d+)?\s*(?:cm|mm)?)\s*$/.exec(rest)
    if (sm) { size = sm[1]; rest = rest.slice(0, sm.index).trim() }
    else if (parts.length > 1) { size = parts.pop(); rest = parts.join(' ') }
    return { code: m[1].toUpperCase(), location: rest.replace(/\t+/g, ' ').trim(), size: size, notes: '', photo: '' }
  }

  function uid () { return Math.random().toString(36).slice(2, 10) }

  /** A paragraph with line breaks inside → one node per line (lists stay whole) */
  function splitLines (nodes) {
    const out = []
    nodes.forEach(function (n) {
      if (n.t !== 'p' || n.list || n.text.indexOf('\n') < 0) { out.push(n); return }
      let cur = []
      const lines = []
      n.segs.forEach(function (s) {
        const parts = s.text.split('\n')
        parts.forEach(function (part, i) {
          if (i > 0) { lines.push(cur); cur = [] }
          if (part) cur.push(Object.assign({}, s, { text: part }))
        })
      })
      lines.push(cur)
      lines.forEach(function (segs, i) {
        const x = node('p', segs, { level: n.level, list: null, images: i === 0 ? n.images : [] })
        if (x.text.trim() || x.images.length) out.push(x)
      })
    })
    return out
  }

  function map (nodes) {
    nodes = splitLines(nodes)
    const content = {
      exam_date: '', report_date: '', doctors: [], officers: [],
      patient: { name: '', dob: '', sex: '', age: '' }, cause_of_death: '', blocks: [],
      detail: { manner: '', death_date: '', death_time: '', death_zone: '', blood_type: '', organ_donor: '' },
      emergency_contact: '',
      certificate: { statement: '', forensic: { name: '', title: '', signature: '' }, director: { name: '', title: '', signature: '' } },
      addendum: '',
    }
    const R = { content: content, file_seq: null, images: [], found: [], warnings: [] }
    const bucket = { cod: [], contact: [], addendum: [], patient: [], pre: [] }
    const certLines = []
    let sec = null, blk = null, container = null

    function closeBlock () {
      if (!blk) return
      emitBlock(blk, content.blocks)
      blk = null
    }
    function startBlock (title, level) {
      closeBlock()
      blk = { title: title, level: level, nodes: [], forceText: TEXT_RE.test(title) }
    }
    function kvApply (kvs) {
      let used = false
      kvs.forEach(function (kv) {
        const v = kv.value.replace(/^[\s:]+/, '').trim()
        switch (kv.key) {
          case 'pname': content.patient.name = content.patient.name || v; used = true; break
          case 'name': if (sec === 'patient') { content.patient.name = content.patient.name || v; used = true } break
          case 'dob': content.patient.dob = parseDate(v) || content.patient.dob; used = true; break
          case 'sex': content.patient.sex = sexOf(v); used = true; break
          case 'age': content.patient.age = v.replace(/\s*(years?|tahun|yrs?)\.?$/i, ''); used = true; break
          case 'manner': content.detail.manner = v; used = true; break
          case 'tod':
            content.detail.death_date = parseDate(v) || content.detail.death_date
            content.detail.death_time = parseTime(v) || content.detail.death_time
            content.detail.death_zone = parseZone(v) || content.detail.death_zone
            used = true; break
          case 'dod': content.detail.death_date = parseDate(v) || content.detail.death_date; used = true; break
          case 'blood': content.detail.blood_type = v; used = true; break
          case 'donor': content.detail.organ_donor = v; used = true; break
          case 'exam': content.exam_date = parseDate(v) || content.exam_date; used = true; break
          case 'report': content.report_date = parseDate(v) || content.report_date; used = true; break
          case 'cod':
            closeBlock(); container = null; sec = 'cod'
            if (v && norm(v) !== 'cause of death') bucket.cod.push(node('p', [{ text: v }]))
            used = true; break
        }
      })
      return used
    }

    nodes.forEach(function (n) {
      if (n.t === 'table') {
        n.rows.forEach(function (r) { r.forEach(function (cell) { (cell.images || []).forEach(function (u) { R.images.push({ dataUrl: u, caption: blk && blk.title ? blk.title : '' }) }) }) })
        if (sec === 'patient' || sec === 'detail') {
          n.rows.forEach(function (r) { if (r.length >= 2) kvApply(extractKVs(r[0].text.replace(/[:：]?\s*$/, ':') + ' ' + r.slice(1).map((c) => c.text).join(' '))) })
          return
        }
        if (sec !== 'block') { sec = 'block'; startBlock('', 0) }
        blk.nodes.push(n)
        return
      }
      ;(n.images || []).forEach(function (u) { R.images.push({ dataUrl: u, caption: blk && blk.title ? blk.title : '' }) })
      const raw = n.text.replace(/[\t ]+/g, ' ').trim()
      if (!raw) return

      // "[Local file No.19/XII.SAHD/2026]"
      if (/local\s*file|\.SAHD\s*\//i.test(raw) && raw.length < 80) {
        const m = /No\.?\s*(\d{1,6})/i.exec(raw)
        if (m && R.file_seq == null) R.file_seq = +m[1]
        return
      }
      if (/^signed[,.:]?$/i.test(raw)) { if (sec === 'cert') certLines.push({ signed: true }); return }

      // "Patient Name : …", "Time of Death: …" (several can be on one line)
      if (sec !== 'officers' || /^(patient name|date of birth)/i.test(raw)) {
        const kvs = extractKVs(raw)
        if (kvs.length && kvApply(kvs)) return
      }

      // Headings
      const h = headingOf(n, raw)
      if (h) {
        if (container && n.level > 0 && container.level > 0 && n.level <= container.level) container = null
        if (h.key === 'title') return
        if (['doctors', 'officers', 'patient', 'cod', 'detail', 'contact', 'cert', 'addendum'].indexOf(h.key) >= 0) {
          closeBlock(); container = null; sec = h.key; return
        }
        sec = 'block'
        const title = cleanTitle(raw)
        if (h.key === 'container') {
          container = { title: title, level: n.level || 0, prefix: !!PREFIX_CONTAINERS[h.norm] }
          startBlock(title, n.level)
          return
        }
        if (container && container.prefix) {
          const sub = n.level > 0 ? n.level > container.level : /^\s*(?:[A-H]|\d{1,2}|[ivx]{1,4})[.)]\s+/i.test(raw)
          if (sub) { startBlock(container.title + ' — ' + title, n.level); return }
          container = null
        }
        startBlock(title, n.level)
        return
      }

      // Content
      switch (sec) {
        case 'doctors': {
          const m = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(raw)
          content.doctors.push(m ? { name: m[1].replace(/^dr\.?\s+/i, 'dr. ').trim(), role: m[2].trim() } : { name: raw, role: '' })
          break
        }
        case 'officers': {
          const m = /^([^:：]{2,40})[:：]\s*(.+)$/.exec(raw)
          content.officers.push(m ? { role: m[1].trim(), name: m[2].trim() } : { role: '', name: raw })
          break
        }
        case 'patient': bucket.patient.push(n); break
        case 'cod': bucket.cod.push(n); break
        case 'detail': R.warnings.push('Not placed (Detail Description): “' + raw.slice(0, 80) + '”'); break
        case 'contact': bucket.contact.push(n); break
        case 'cert': certLines.push(n); break
        case 'addendum': bucket.addendum.push(n); break
        case 'block': blk.nodes.push(n); break
        default: bucket.pre.push(n)
      }
    })
    closeBlock()

    // ── finishing touches ───────────────────────────────────────
    content.cause_of_death = toHtml(bucket.cod)
    content.emergency_contact = toHtml(bucket.contact)
    content.addendum = toHtml(bucket.addendum)
    if (bucket.patient.length) content.patient.identity_note = toHtml(bucket.patient)
    if (bucket.pre.length) content.blocks.unshift({ id: uid(), kind: 'text', title: 'Imported Notes', intro: '', text: toHtml(bucket.pre) })
    parseCert(certLines, content, R)

    if (!content.exam_date && content.detail.death_date) {
      content.exam_date = content.detail.death_date
      R.warnings.push('No “Date of Examination” was found — the date of death was used. Please check it.')
    }
    if (!content.report_date) content.report_date = content.exam_date
    if (R.images.length) {
      content.blocks.push({ id: uid(), kind: 'photos', title: 'Photographs', intro: '', photos: [] })
    }

    // What was found (shown to the doctor)
    const f = R.found
    if (R.file_seq) f.push('File number ' + R.file_seq)
    if (content.exam_date) f.push('Examination date')
    if (content.doctors.length) f.push(content.doctors.length + ' doctor' + (content.doctors.length > 1 ? 's' : ''))
    if (content.officers.length) f.push(content.officers.length + ' officer' + (content.officers.length > 1 ? 's' : ''))
    if (content.patient.name) f.push('Patient: ' + content.patient.name)
    if (content.cause_of_death) f.push('Cause of death')
    content.blocks.forEach(function (b) {
      if (b.kind === 'wounds') f.push((b.title || 'Wound table') + ' (' + b.rows.length + ' wounds)')
      else if (b.kind === 'items') f.push((b.title || 'List') + ' (' + b.items.length + ' items)')
      else if (b.kind === 'text' && b.title) f.push(b.title)
    })
    if (content.detail.manner) f.push('Manner of death: ' + content.detail.manner)
    if (content.detail.death_date || content.detail.death_time) f.push('Time of death')
    if (content.certificate.forensic.name || content.certificate.director.name) f.push('Certificate signers')
    if (R.images.length) f.push(R.images.length + ' picture' + (R.images.length > 1 ? 's' : ''))
    if (!content.patient.name) R.warnings.push('No patient name was found.')
    if (!content.doctors.length) R.warnings.push('No doctors were found.')
    return R
  }

  function emitBlock (blk, out) {
    const title = blk.title
    const nodes = blk.nodes
    if (!nodes.length) return
    if (blk.forceText) {
      const h = toHtml(nodes)
      if (h) out.push({ id: uid(), kind: 'text', title: title, intro: '', text: h })
      return
    }
    const segs = []
    let cur = null
    const flush = function () { if (cur) segs.push(cur); cur = null }
    nodes.forEach(function (n) {
      if (n.t === 'table') {
        const w = woundRowsFromTable(n, title)
        if (w) { flush(); cur = { kind: 'wounds', rows: w.rows, exit: w.exit, after: [] }; return }
        if (!cur || cur.kind !== 'text') { flush(); cur = { kind: 'text', paras: [] } }
        cur.paras.push(n)
        return
      }
      // PDF table header ("Wound  Location  Size") → skip
      if (!n.list && /^\s*(wound|code|no\.?)\b[\s\S]{0,40}\b(size|location)\b/i.test(n.text) && n.text.length < 60) return
      // PDF table cell that wrapped onto its own line ("region") → add to the row above
      if (cur && cur.kind === 'wounds' && !cur.after.length && cur.rows.length && !n.list &&
          n.text.trim().length < 30 && n.text.trim().split(/\s+/).length <= 3 && !/[.:]$/.test(n.text.trim()) && !WOUND_LINE.test(n.text)) {
        const last = cur.rows[cur.rows.length - 1]
        if (last.location) last.location += ' ' + n.text.trim(); else last.size += ' ' + n.text.trim()
        return
      }
      if (!n.list && WOUND_LINE.test(n.text) && woundRowFromLine(n.text).size) {
        if (!cur || cur.kind !== 'wounds' || cur.after.length) { flush(); cur = { kind: 'wounds', rows: [], exit: /exit/i.test(title), after: [] } }
        cur.rows.push(woundRowFromLine(n.text))
        return
      }
      if (n.list) {
        if (cur && cur.kind === 'items') {
          if (n.list.depth > 0 && cur.items.length) {
            const last = cur.items[cur.items.length - 1]
            last.text += (last.text ? '<br>' : '') + '– ' + n.html
          } else cur.items.push(splitItem(n))
          return
        }
        let intro = []
        if (cur && cur.kind === 'text') { intro = cur.paras; cur = null }
        else if (cur && cur.kind === 'wounds' && cur.after.length && /[:：]\s*$/.test(cur.after[cur.after.length - 1].text)) { intro = [cur.after.pop()]; flush() }
        else flush()
        cur = { kind: 'items', intro: intro, items: [splitItem(n)], ordered: n.list.ordered }
        return
      }
      if (cur && cur.kind === 'wounds') { if (/^\s*(wound|code)\b.*\b(size|location)\b/i.test(n.text)) return; cur.after.push(n); return }
      if (cur && cur.kind === 'items') flush()
      if (!cur) cur = { kind: 'text', paras: [] }
      cur.paras.push(n)
    })
    flush()
    segs.forEach(function (s, i) {
      const t = i === 0 ? title : ''
      if (s.kind === 'wounds') {
        out.push({ id: uid(), kind: 'wounds', variant: s.exit ? 'exit' : 'entry', title: t || (i === 0 ? (s.exit ? 'Gunshot Exit Wounds' : 'Gunshot Entry Wounds') : ''), intro: toHtml(s.after), rows: s.rows })
      } else if (s.kind === 'items') {
        out.push({ id: uid(), kind: 'items', title: t, numbered: !!s.ordered, intro: toHtml(s.intro), items: s.items })
      } else {
        const h = toHtml(s.paras)
        if (h) out.push({ id: uid(), kind: 'text', title: t, intro: '', text: h })
      }
    })
  }

  function parseCert (lines, content, R) {
    const cert = content.certificate
    const stmt = []
    const after = []
    let signed = false
    lines.forEach(function (l) {
      if (l.signed) { signed = true; return }
      ;(signed ? after : stmt).push(l)
    })
    if (!signed && stmt.length > 1) { after.push.apply(after, stmt.splice(1)) }
    if (stmt.length) cert.statement = stmt.map((n) => n.text.replace(/[\t ]+/g, ' ').trim()).join(' ')
    // Signer lines: "Name 1 <tab> Name 2" then "Title 1 <tab> Title 2"
    const rows = after.map(function (n) {
      const raw = n.text.trim()
      let parts = raw.split(/\t+|\s{3,}/).map((x) => x.trim()).filter(Boolean)
      if (parts.length === 1) {
        const m = /^(.*?)\s+(director\b.*)$/i.exec(raw)
        if (m && m[1]) parts = [m[1], m[2]]
      }
      return parts
    }).filter((p) => p.length)
    if (!rows.length) return
    let names = rows[0], titles = rows[1] || []
    if (names.length === 1 && titles.length === 2) {
      const w = names[0].split(/\s+/)
      if (w.length >= 4) {
        names = [w.slice(0, w.length - 2).join(' '), w.slice(-2).join(' ')]
        R.warnings.push('The two signer names were on one line — please check they were split correctly (' + names.join(' / ') + ').')
      }
    }
    cert.forensic.name = names[0] || ''
    cert.director.name = names[1] || ''
    if (titles[0]) cert.forensic.title = titles[0]
    if (titles[1]) cert.director.title = titles[1]
  }

  // ════════════════════════════════════════════════════════════
  //  4. ENTRY POINTS
  // ════════════════════════════════════════════════════════════
  async function fromBuffer (buf, kind) {
    const nodes = kind === 'pdf' ? await readPdf(buf) : await readDocx(buf)
    const r = map(nodes)
    r.source = kind
    return r
  }
  async function fromFile (file) {
    const name = String(file.name || '').toLowerCase()
    if (file.size > 25 * 1024 * 1024) throw new Error('This file is too large (max 25 MB).')
    if (/\.doc$/.test(name)) throw new Error('Old Word files (.doc) cannot be read. In Word choose File → Save As → Word Document (.docx), then import that.')
    const buf = await file.arrayBuffer()
    const head = new Uint8Array(buf.slice(0, 5))
    const isPdf = head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46
    const isZip = head[0] === 0x50 && head[1] === 0x4b
    if (isPdf) return fromBuffer(buf, 'pdf')
    if (isZip) return fromBuffer(buf, 'docx')
    throw new Error('Please choose a Word (.docx) or PDF file.')
  }
  async function fromGoogleDoc (url) {
    const r = await ML.api('POST', 'gdoc', { url: url })
    const bin = atob(r.data)
    const u8 = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i)
    return fromBuffer(u8.buffer, 'docx')
  }

  /** Read a file into lines/headings/lists/tables (also used by the lab register) */
  async function readNodes (buf, kind) { return splitLines(kind === 'pdf' ? await readPdf(buf) : await readDocx(buf)) }
  /** Which kind of file? 'pdf' | 'docx' (throws a clear message otherwise) */
  async function sniff (file) {
    const name = String(file.name || '').toLowerCase()
    if (file.size > 25 * 1024 * 1024) throw new Error('This file is too large (max 25 MB).')
    if (/\.doc$/.test(name)) throw new Error('Old Word files (.doc) cannot be read. In Word choose File → Save As → Word Document (.docx), then import that.')
    const buf = await file.arrayBuffer()
    const h = new Uint8Array(buf.slice(0, 5))
    if (h[0] === 0x25 && h[1] === 0x50 && h[2] === 0x44 && h[3] === 0x46) return { buf: buf, kind: 'pdf' }
    if (h[0] === 0x50 && h[1] === 0x4b) return { buf: buf, kind: 'docx' }
    throw new Error('Please choose a Word (.docx) or PDF file.')
  }
  async function googleDocBuffer (url) {
    const r = await ML.api('POST', 'gdoc', { url: url })
    const bin = atob(r.data)
    const u8 = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i)
    return u8.buffer
  }

  global.AutopsyImport = {
    fromFile: fromFile, fromGoogleDoc: fromGoogleDoc, fromBuffer: fromBuffer, _map: map, _parseDate: parseDate, _parseTime: parseTime,
    readNodes: readNodes, sniff: sniff, googleDocBuffer: googleDocBuffer,
    util: { node: node, toHtml: toHtml, tidyHtml: tidyHtml, parseDate: parseDate, parseTime: parseTime, norm: norm, cleanTitle: cleanTitle, esc: esc },
  }
})(window)
