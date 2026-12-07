/* ══════════════════════════════════════════════════════════════
   AUTOPSY REPORT — share link page  (/autopsy/<code>)
   No login. Always shows the latest saved version. Read-only.
   ══════════════════════════════════════════════════════════════ */
;(function () {
  'use strict'
  const main = document.getElementById('apMain')

  function code () {
    const m = location.pathname.match(/\/autopsy\/([A-Fa-f0-9]{32,96})\/?$/)
    if (m) return m[1]
    const q = new URLSearchParams(location.search).get('k')
    return q && /^[A-Fa-f0-9]{32,96}$/.test(q) ? q : ''
  }

  function message (title, text) {
    main.innerHTML = '<div class="ap-msg"><img src="/images/sahd-logo.png" alt=""/><h1></h1><p></p></div>'
    main.querySelector('h1').textContent = title
    main.querySelector('p').textContent = text
  }

  function toast (msg) {
    let box = document.querySelector('.ml-toasts')
    if (!box) { box = document.createElement('div'); box.className = 'ml-toasts'; document.body.appendChild(box) }
    const t = document.createElement('div')
    t.className = 'ml-toast'; t.textContent = msg; box.appendChild(t)
    requestAnimationFrame(function () { requestAnimationFrame(function () { t.classList.add('show') }) })
    setTimeout(function () { t.classList.remove('show'); setTimeout(function () { t.remove() }, 300) }, 2500)
  }

  document.getElementById('apPrint').addEventListener('click', function () { window.print() })
  document.getElementById('apCopy').addEventListener('click', async function () {
    try { await navigator.clipboard.writeText(location.href); toast('Link copied') }
    catch (_) { toast('Copy the address from the browser bar') }
  })

  async function load () {
    const k = code()
    if (!k) return message('Report not found', 'This link is not complete. Ask the Health Department for the full link.')
    try {
      const res = await fetch('/api/reports?autopsy=public&k=' + encodeURIComponent(k), { cache: 'no-store' })
      if (res.status === 404) return message('Report not found', 'This autopsy report does not exist, was deleted, or the link was replaced with a new one.')
      if (!res.ok) throw new Error('status ' + res.status)
      const data = await res.json()
      const r = data.report
      main.innerHTML = AutopsyDoc.render(r)
      AutopsyDoc.lightbox(main)
      const name = r.content && r.content.patient && r.content.patient.name
      document.title = 'Autopsy Report' + (name ? ' — ' + name : '') + (r.file_number ? ' · ' + r.file_number : '')
    } catch (_) {
      message('Could not load the report', 'Please check your connection and refresh the page.')
    }
  }
  load()
})()
