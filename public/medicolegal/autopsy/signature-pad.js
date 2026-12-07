/* ══════════════════════════════════════════════════════════════
   Signature box — draw with mouse / finger, or upload a picture.
   SigPad.mount(element, { value, onChange(dataUrl|''), disabled })
   The picture is cropped to the ink so it sits nicely on the line.
   ══════════════════════════════════════════════════════════════ */
;(function (global) {
  'use strict'
  const W = 900, H = 260
  const MAX_CHARS = 420000

  function trimCanvas (src) {
    const ctx = src.getContext('2d')
    const { data } = ctx.getImageData(0, 0, src.width, src.height)
    let x0 = src.width, y0 = src.height, x1 = -1, y1 = -1
    for (let y = 0; y < src.height; y++) {
      for (let x = 0; x < src.width; x++) {
        if (data[(y * src.width + x) * 4 + 3] > 10) {
          if (x < x0) x0 = x; if (x > x1) x1 = x
          if (y < y0) y0 = y; if (y > y1) y1 = y
        }
      }
    }
    if (x1 < 0) return ''
    const pad = 12
    x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad)
    x1 = Math.min(src.width - 1, x1 + pad); y1 = Math.min(src.height - 1, y1 + pad)
    const out = document.createElement('canvas')
    out.width = x1 - x0 + 1; out.height = y1 - y0 + 1
    out.getContext('2d').drawImage(src, x0, y0, out.width, out.height, 0, 0, out.width, out.height)
    return out.toDataURL('image/png')
  }

  function fileToDataUrl (file) {
    return new Promise(function (resolve, reject) {
      if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return reject(new Error('Please choose a PNG, JPG or WEBP picture.'))
      if (file.size > 8 * 1024 * 1024) return reject(new Error('That picture is too big (max 8 MB).'))
      const url = URL.createObjectURL(file)
      const img = new Image()
      img.onload = function () {
        const scale = Math.min(1, W / img.width, H / img.height)
        const c = document.createElement('canvas')
        c.width = Math.max(1, Math.round(img.width * scale)); c.height = Math.max(1, Math.round(img.height * scale))
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
        URL.revokeObjectURL(url)
        let out = c.toDataURL('image/png')
        if (out.length > MAX_CHARS) {
          // photo of a signature on paper → smaller as JPEG on white
          const j = document.createElement('canvas'); j.width = c.width; j.height = c.height
          const jc = j.getContext('2d'); jc.fillStyle = '#fff'; jc.fillRect(0, 0, j.width, j.height); jc.drawImage(c, 0, 0)
          out = j.toDataURL('image/jpeg', 0.82)
        }
        if (out.length > MAX_CHARS) return reject(new Error('That picture is still too large. Try cropping it closer to the signature.'))
        resolve(out)
      }
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('Could not read that picture.')) }
      img.src = url
    })
  }

  function mount (el, opts) {
    opts = opts || {}
    let value = opts.value || ''
    let before = value
    let mode = value ? 'show' : 'draw'
    let ctx = null, drawing = false, last = null, inked = false

    function set (v) { value = v || ''; if (typeof opts.onChange === 'function') opts.onChange(value) }

    function render () {
      if (opts.disabled) {
        el.innerHTML = value ? '<div class="sp-box sp-show"><img alt="Signature" src="' + value + '"/></div>' : '<div class="sp-box sp-empty">Not signed</div>'
        return
      }
      if (mode === 'show') {
        el.innerHTML =
          '<div class="sp-box sp-show"><img alt="Signature"/><div class="sp-line"></div></div>' +
          '<div class="sp-actions"><span class="sp-state ok">&#10003; Signed</span>' +
          '<button type="button" class="ml-btn ml-btn-sm" data-sp="redraw">Draw again</button>' +
          '<label class="ml-btn ml-btn-sm sp-upload">Upload picture<input type="file" accept="image/png,image/jpeg,image/webp" hidden/></label>' +
          '<button type="button" class="ml-btn ml-btn-sm ml-btn-ghost" data-sp="remove">Remove</button></div>'
        el.querySelector('img').src = value
      } else {
        el.innerHTML =
          '<div class="sp-box sp-draw"><canvas width="' + W + '" height="' + H + '" aria-label="Signature box — draw your signature here"></canvas>' +
          '<div class="sp-line"></div><div class="sp-hint">Sign here with your mouse or finger</div></div>' +
          '<div class="sp-actions"><span class="sp-state">' + (before ? 'Drawing a new signature' : 'Not signed yet') + '</span>' +
          '<button type="button" class="ml-btn ml-btn-sm" data-sp="clear">Clear</button>' +
          '<label class="ml-btn ml-btn-sm sp-upload">Upload picture<input type="file" accept="image/png,image/jpeg,image/webp" hidden/></label>' +
          (before ? '<button type="button" class="ml-btn ml-btn-sm ml-btn-ghost" data-sp="cancel">Keep old signature</button>' : '') + '</div>'
        setupCanvas(el.querySelector('canvas'))
      }
    }

    function setupCanvas (c) {
      ctx = c.getContext('2d')
      ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#13233A'; ctx.lineWidth = 3.6
      inked = false
      const pos = function (e) {
        const r = c.getBoundingClientRect()
        return { x: (e.clientX - r.left) * (c.width / r.width), y: (e.clientY - r.top) * (c.height / r.height) }
      }
      c.addEventListener('pointerdown', function (e) {
        e.preventDefault(); c.setPointerCapture(e.pointerId)
        drawing = true; last = pos(e)
        ctx.beginPath(); ctx.arc(last.x, last.y, 1.8, 0, Math.PI * 2); ctx.fillStyle = '#13233A'; ctx.fill()
        if (!inked) { inked = true; el.querySelector('.sp-hint').hidden = true }
      })
      c.addEventListener('pointermove', function (e) {
        if (!drawing) return
        const p = pos(e)
        ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke()
        last = p
      })
      const stop = function () {
        if (!drawing) return
        drawing = false
        set(trimCanvas(c))          // every finished stroke is kept straight away
        const st = el.querySelector('.sp-state'); if (st) { st.textContent = '✓ Signed — will be saved with the report'; st.classList.add('ok') }
      }
      c.addEventListener('pointerup', stop)
      c.addEventListener('pointercancel', stop)
      c.addEventListener('pointerleave', stop)
    }

    el.addEventListener('click', function (e) {
      const b = e.target.closest('[data-sp]'); if (!b) return
      const a = b.dataset.sp
      if (a === 'redraw') { before = value; mode = 'draw'; render() }
      if (a === 'remove') { before = ''; set(''); mode = 'draw'; render() }
      if (a === 'clear') { set(''); render() }
      if (a === 'cancel') { set(before); mode = 'show'; render() }
    })
    el.addEventListener('change', async function (e) {
      const input = e.target.closest('input[type=file]'); if (!input || !input.files[0]) return
      try {
        const url = await fileToDataUrl(input.files[0])
        set(url); before = url; mode = 'show'; render()
      } catch (err) {
        if (global.ML) ML.toast(err.message, 'error')
      }
      input.value = ''
    })

    render()
    return {
      setValue: function (v) { value = v || ''; before = value; mode = value ? 'show' : 'draw'; render() },
      setDisabled: function (d) { opts.disabled = d; render() },
    }
  }

  global.SigPad = { mount: mount }
})(window)
