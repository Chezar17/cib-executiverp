// ============================================================
//  OSINT · State of San Andreas — intro, satellite look, sound
//  - Intro: the loading screen glitches out, the ARGUS mark glitches in,
//    a robot voice announces the system, then the map appears.
//  - Satellite look: a see-through "live feed" screen over the 3D map.
//  - (Ambient background sound is built in but switched off: AMBIENT = false.)
//  Sounds are built here in the page. To use real recordings instead,
//  put files in public/osint/sounds/: wind.mp3, birds.mp3, city.mp3,
//  forest.mp3, sea.mp3 and voice.mp3 (the intro voice). Each file found
//  replaces its built-in sound automatically.
// ============================================================
(function () {
  'use strict'
  var $ = function (id) { return document.getElementById(id) }
  var LS = { get: function (k) { try { return localStorage.getItem(k) } catch (e) { return null } }, set: function (k, v) { try { localStorage.setItem(k, v) } catch (e) {} } }
  var VOICE_LINE = 'ARGUS online.'
  // The built-in sounds keep only the soft, natural-sounding beds (wind, sea, traffic hum, leaves).
  // Made-up chirps, gulls, horns, sirens and crickets sounded fake, so they only come from real recordings.
  var FAKE_EXTRAS = false
  var SOUND_DIR = '/osint/sounds/'
  var FILES = ['wind', 'birds', 'city', 'forest', 'sea']

  var FX = { soundOn: LS.get('os_sound') !== '0', hudOn: LS.get('os_hud') !== '0' }
  var A = { ctx: null, master: null, layers: {}, files: {}, voiceFile: null, want: { sky: 0, city: 0, forest: 0, sea: 0 }, timers: [] }

  // ── Audio basics ───────────────────────────────────────────
  function ctx () {
    if (A.ctx) return A.ctx
    var C = window.AudioContext || window.webkitAudioContext
    if (!C) return null
    try { A.ctx = new C() } catch (e) { return null }
    A.master = A.ctx.createGain(); A.master.gain.value = 0; A.master.connect(A.ctx.destination)
    buildLayers()
    return A.ctx
  }
  function running () { return A.ctx && A.ctx.state === 'running' }
  function noiseBuffer (kind) {
    var c = A.ctx, n = c.sampleRate * 4, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0), last = 0
    var b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0
    for (var i = 0; i < n; i++) {
      var w = Math.random() * 2 - 1
      if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5 }
      else if (kind === 'pink') {
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.96900 * b2 + w * 0.1538520
        b3 = 0.86650 * b3 + w * 0.3104856; b4 = 0.55000 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.0168980
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926
      } else d[i] = w
    }
    return b
  }
  var BUF = {}
  function noise (kind) {
    BUF[kind] = BUF[kind] || noiseBuffer(kind)
    var s = A.ctx.createBufferSource(); s.buffer = BUF[kind]; s.loop = true; s.start(0, Math.random() * 3)
    return s
  }
  function filt (type, f, q) { var x = A.ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; if (q) x.Q.value = q; return x }
  function gain (v) { var g = A.ctx.createGain(); g.gain.value = v; return g }
  function lfo (freq, depth, target) { var o = A.ctx.createOscillator(), g = gain(depth); o.frequency.value = freq; o.connect(g); g.connect(target); o.start(); return o }
  function chain () { for (var i = 0; i < arguments.length - 1; i++) arguments[i].connect(arguments[i + 1]); return arguments[arguments.length - 1] }
  function pan (v) { if (A.ctx.createStereoPanner) { var p = A.ctx.createStereoPanner(); p.pan.value = v; return p } return gain(1) }
  function every (minS, maxS, fn) {
    var t = { stop: false }
    ;(function next () { if (t.stop) return; setTimeout(function () { if (!t.stop) { try { fn() } catch (e) {} next() } }, (minS + Math.random() * (maxS - minS)) * 1000) })()
    A.timers.push(t)
  }
  function env (g, peak, attack, hold, release) {
    var t = A.ctx.currentTime
    g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.setValueAtTime(peak, t + attack + hold)
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release)
    return t + attack + hold + release
  }
  function active (name) { return running() && A.layers[name] && A.layers[name].level > 0.04 && !A.files[name] }

  // ── The five sound layers ──────────────────────────────────
  var AMBIENT = false        // background (ambient) sound switched off: only the intro voice and beeps play
  function buildLayers () {
    fetch(SOUND_DIR + 'voice.mp3', { method: 'HEAD' }).then(function (r) { if (r.ok) A.voiceFile = SOUND_DIR + 'voice.mp3' }).catch(function () {})
    if (!AMBIENT) return
    var L = A.layers
    function layer (name) { var g = gain(0); g.connect(A.master); L[name] = { out: g, level: 0, synth: gain(1) }; L[name].synth.connect(g); return L[name].synth }

    // Wind: deep noise through a slowly moving filter
    var w = layer('wind')
    var wf = filt('bandpass', 420, 0.7); lfo(0.07, 260, wf.frequency)
    var wg = gain(0.55); lfo(0.13, 0.25, wg.gain)
    chain(noise('brown'), wf, wg, w)
    var wh = filt('highpass', 1800); var whg = gain(0.05); lfo(0.05, 0.04, whg.gain); chain(noise('pink'), wh, whg, w)

    // Sea: low rumble that swells like waves, gulls now and then
    var s = layer('sea')
    var sf = filt('lowpass', 520); var sg = gain(0.5); lfo(0.085, 0.38, sg.gain)
    chain(noise('brown'), sf, sg, s)
    var sh = filt('bandpass', 2400, 0.5); var shg = gain(0.06); lfo(0.085, 0.05, shg.gain); chain(noise('white'), sh, shg, s)
    if (FAKE_EXTRAS) every(6, 15, function () {
      if (!active('sea')) return
      var n = 1 + Math.floor(Math.random() * 3), p = pan(Math.random() * 1.6 - 0.8); p.connect(s)
      for (var i = 0; i < n; i++) setTimeout(function () {
        var o = A.ctx.createOscillator(), g = gain(0), f = filt('bandpass', 1500, 3); o.type = 'sawtooth'
        var t = A.ctx.currentTime; o.frequency.setValueAtTime(1500, t); o.frequency.exponentialRampToValueAtTime(820, t + 0.35)
        chain(o, f, g, p); o.start(); o.stop(env(g, 0.05, 0.03, 0.12, 0.25) + 0.05)
      }, i * 380)
    })

    // City: traffic rumble, cars passing, the odd horn and siren
    var c = layer('city')
    chain(noise('brown'), filt('lowpass', 190), gain(0.55), c)
    chain(noise('pink'), filt('bandpass', 850, 0.6), gain(0.05), c)
    every(1.8, 4.5, function () {
      if (!active('city')) return
      var p = pan(-1), f = filt('bandpass', 300, 1.4), g = gain(0), src = noise('pink'), t = A.ctx.currentTime, dur = 2 + Math.random() * 1.5, dir = Math.random() < 0.5 ? 1 : -1
      if (p.pan) { p.pan.setValueAtTime(-0.9 * dir, t); p.pan.linearRampToValueAtTime(0.9 * dir, t + dur) }
      f.frequency.setValueAtTime(260, t); f.frequency.linearRampToValueAtTime(950, t + dur * 0.5); f.frequency.linearRampToValueAtTime(380, t + dur)
      chain(src, f, g, p, c)
      var end = env(g, 0.1 + Math.random() * 0.08, dur * 0.45, 0.05, dur * 0.5); setTimeout(function () { try { src.stop() } catch (e) {} }, (end - t + 0.2) * 1000)
    })
    if (FAKE_EXTRAS) every(14, 32, function () {
      if (!active('city')) return
      var p = pan(Math.random() * 1.4 - 0.7), g = gain(0), lp = filt('lowpass', 1600); chain(lp, g, p, c)
      ;[392, 494].forEach(function (fr) { var o = A.ctx.createOscillator(); o.type = 'square'; o.frequency.value = fr; o.connect(lp); o.start(); o.stop(A.ctx.currentTime + 0.5) })
      env(g, 0.035, 0.01, 0.25 + Math.random() * 0.2, 0.08)
    })
    if (FAKE_EXTRAS) every(40, 90, function () {
      if (!active('city')) return
      var o = A.ctx.createOscillator(), g = gain(0), p = pan(Math.random() * 1.2 - 0.6), lp = filt('lowpass', 2200); o.type = 'triangle'; o.frequency.value = 900
      lfo(0.45, 300, o.frequency); chain(o, lp, g, p, c); o.start(); o.stop(env(g, 0.03, 2.2, 2.5, 2.5) + 0.1)
    })

    // Hills & forest: rustling leaves and crickets
    var f2 = layer('forest')
    var rg = gain(0.12); chain(noise('white'), filt('highpass', 2600), filt('lowpass', 7000), rg, f2)
    setInterval(function () { if (A.ctx && running()) rg.gain.setTargetAtTime(0.03 + Math.random() * 0.07, A.ctx.currentTime, 0.6) }, 900)
    var cr = A.ctx.createOscillator(); cr.frequency.value = 4600
    var crg = gain(0); var chirpL = A.ctx.createOscillator(); chirpL.type = 'square'; chirpL.frequency.value = 26
    var chirpDepth = gain(0.012); chain(chirpL, chirpDepth, crg.gain); chirpL.start()
    var crOn = gain(0); chain(cr, crg, crOn, f2); if (FAKE_EXTRAS) cr.start()
    setInterval(function () { if (A.ctx && running()) crOn.gain.setTargetAtTime(Math.random() < 0.55 ? 1 : 0, A.ctx.currentTime, 0.08) }, 700)
    chain(noise('brown'), filt('bandpass', 380, 0.7), gain(0.18), f2)

    // Birds: little chirp phrases from left and right
    var b = layer('birds')
    if (FAKE_EXTRAS) every(1.5, 5, function () {
      if (!active('birds')) return
      var p = pan(Math.random() * 1.8 - 0.9), n = 2 + Math.floor(Math.random() * 5), base = 2200 + Math.random() * 1800
      p.connect(b)
      for (var i = 0; i < n; i++) setTimeout(function () {
        var o = A.ctx.createOscillator(), g = gain(0), t = A.ctx.currentTime, up = base * (1.1 + Math.random() * 0.5)
        o.frequency.setValueAtTime(base, t); o.frequency.exponentialRampToValueAtTime(up, t + 0.05); o.frequency.exponentialRampToValueAtTime(base * 0.9, t + 0.1)
        chain(o, g, p); o.start(); o.stop(env(g, 0.035, 0.008, 0.04, 0.06) + 0.02)
      }, i * (90 + Math.random() * 90))
    })

    // Real recordings, when present, take the place of the built-in sound
    FILES.forEach(function (name) {
      fetch(SOUND_DIR + name + '.mp3', { method: 'HEAD' }).then(function (r) {
        if (!r.ok || !/audio|mpeg|octet/i.test(r.headers.get('content-type') || 'audio')) return
        var el = new Audio(SOUND_DIR + name + '.mp3'); el.loop = true; el.crossOrigin = 'anonymous'
        var src = A.ctx.createMediaElementSource(el); src.connect(A.layers[name].out)
        A.layers[name].synth.disconnect(); A.files[name] = el
        if (running()) el.play().catch(function () {})
      }).catch(function () {})
    })
  }

  function applyMix () {
    if (!A.ctx) return
    var m = A.want, t = A.ctx.currentTime
    var lv = {
      wind: Math.min(1, 0.85 * m.sky + 0.28 * m.forest + 0.3 * m.sea + 0.06),
      birds: Math.min(1, 0.7 * m.sky + 0.45 * m.forest),
      city: m.city, forest: m.forest, sea: m.sea
    }
    Object.keys(lv).forEach(function (k) {
      var L = A.layers[k]; if (!L) return
      L.level = lv[k]
      L.out.gain.setTargetAtTime(lv[k] * (k === 'wind' ? 0.8 : 1), t, 0.6)
    })
    A.master.gain.setTargetAtTime(FX.soundOn ? 0.4 : 0, t, 0.4)
  }

  // ── Turning sound on (browsers need one click on the page first) ──
  function unlock () {
    var c = ctx(); if (!c) return
    if (c.state !== 'running') c.resume().then(afterUnlock, function () {})
    else afterUnlock()
  }
  function afterUnlock () {
    paintPrompt(); applyMix()
    Object.keys(A.files).forEach(function (k) { A.files[k].play().catch(function () {}) })
    if (FX.pendingVoice) { FX.pendingVoice = false; speak() }
  }
  function paintPrompt () {
    var p = $('os-sound-prompt'); if (!p) return
    p.classList.toggle('os-hidden', !FX.soundOn || running())
  }
  ;['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) { window.addEventListener(ev, function () { if (FX.soundOn) unlock() }, { passive: true }) })

  FX.toggleSound = function () {
    FX.soundOn = !FX.soundOn; LS.set('os_sound', FX.soundOn ? '1' : '0')
    if (FX.soundOn) unlock(); else if (window.speechSynthesis) try { speechSynthesis.cancel() } catch (e) {}
    applyMix(); paintPrompt(); paintMute()
  }
  function paintMute () {
    var b = $('os-mute'); if (!b) return
    b.classList.toggle('off', !FX.soundOn)
    b.title = FX.soundOn ? 'Sound on (click to mute)' : 'Sound off (click to turn on)'
    b.setAttribute('aria-label', b.title)
  }

  // Called by the map a few times a second: how much sky / city / hills / sea
  FX.mix = function (m) { A.want = m; if (A.ctx) applyMix() }

  // ── The robot voice ────────────────────────────────────────
  function beep (freq, at, dur, vol, type) {
    var c = A.ctx; if (!c || !running()) return
    var o = c.createOscillator(), g = gain(0); o.type = type || 'square'; o.frequency.value = freq
    o.connect(g); g.connect(c.destination)
    var t = c.currentTime + at; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol || 0.04, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.start(t); o.stop(t + dur + 0.05)
  }
  function staticBurst (dur, vol) {
    var c = A.ctx; if (!c || !running()) return
    var s = noise('white'), g = gain(0), f = filt('bandpass', 2500, 0.6); chain(s, f, g, c.destination)
    var t = c.currentTime; g.gain.setValueAtTime(vol || 0.08, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    setTimeout(function () { try { s.stop() } catch (e) {} }, dur * 1000 + 100)
  }
  function pickVoice () {
    var vs = (window.speechSynthesis && speechSynthesis.getVoices()) || []
    // clearest voices first: the "Natural" online voices in Edge, then Google's, then system ones
    var pref = [/Microsoft (Guy|Andrew|Brian|Christopher|Eric|Ryan|Roger|Steffan).*Natural/i, /Microsoft.*Online.*Natural/i, /Google UK English Male/i, /Google US English/i, /Daniel/i, /Alex|Aaron|Arthur/i, /Microsoft (David|Mark|George)/i, /English.*Male/i, /^en[-_](GB|US)/i, /^en/i]
    for (var i = 0; i < pref.length; i++) { var v = vs.find(function (x) { return pref[i].test(x.name) || pref[i].test(x.lang) }); if (v) return v }
    return vs[0] || null
  }
  function speak () {
    if (!FX.soundOn) return
    if (!running()) { FX.pendingVoice = true; return }
    staticBurst(0.35, 0.07)
    ;[0, 0.12, 0.24].forEach(function (t, i) { beep(880 + i * 220, 0.35 + t, 0.08, 0.035) })
    if (A.voiceFile) { var el = new Audio(A.voiceFile); setTimeout(function () { el.play().catch(function () {}) }, 700); return }
    if (!window.speechSynthesis) return
    try {
      speechSynthesis.cancel()
      var u = new SpeechSynthesisUtterance(VOICE_LINE)
      var v = pickVoice(); if (v) { u.voice = v; u.lang = v.lang }
      u.pitch = 0.6; u.rate = 1.08; u.volume = 1        // a little low and machine-like, but clear and quick
      setTimeout(function () { speechSynthesis.speak(u) }, 600)
    } catch (e) {}
  }
  if (window.speechSynthesis) try { speechSynthesis.onvoiceschanged = function () {} } catch (e) {}

  // ── Intro ──────────────────────────────────────────────────
  // reveal(): called when the page underneath should become visible
  FX.intro = function (reveal, done) {
    var loader = $('os-loader'), box = $('os-idus')
    var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches
    var finished = false
    function finish () {
      if (finished) return; finished = true
      box.classList.add('out')
      FX.hudBoot()
      setTimeout(function () { box.classList.add('os-hidden'); box.classList.remove('out', 'in'); if (done) done() }, 420)
    }
    if (FX.soundOn) ctx()
    paintPrompt()
    // 1. the loading screen glitches out
    loader.classList.add('glitch')
    if (running()) staticBurst(0.5, 0.09)
    setTimeout(function () {
      // 2. the ARGUS mark glitches in
      box.classList.remove('os-hidden'); void box.offsetWidth; box.classList.add('in')
      reveal()
      loader.classList.remove('glitch')
      speak()
      box.onclick = function () { finish() }          // click to skip
      setTimeout(finish, window.__osSkipIntro ? 0 : reduced ? 1200 : 3400)
    }, reduced ? 50 : 520)
  }

  // ── Satellite look ─────────────────────────────────────────
  function grainUrl () {
    var c = document.createElement('canvas'); c.width = c.height = 160
    var x = c.getContext('2d'), d = x.createImageData(160, 160)
    for (var i = 0; i < d.data.length; i += 4) { var v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 22 }
    x.putImageData(d, 0, 0); return c.toDataURL()
  }
  FX.hudBoot = function () {
    var h = $('os-hud'); if (!h) return
    var g = h.querySelector('.os-hud-grain'); if (g && !g.style.backgroundImage) g.style.backgroundImage = 'url(' + grainUrl() + ')'
    document.body.classList.toggle('os-hud-on', FX.hudOn)
    h.classList.remove('boot'); void h.offsetWidth; h.classList.add('boot')
  }
  FX.setHud = function (on) { FX.hudOn = on; LS.set('os_hud', on ? '1' : '0'); document.body.classList.toggle('os-hud-on', on) }
  function pad (n, w) { var s = String(Math.abs(Math.round(n))); while (s.length < w) s = '0' + s; return (n < 0 ? '-' : '') + s }
  // live readouts: { x, y, alt, heading, zone }
  FX.hud = function (r) {
    if (!FX.hudOn || !r) return
    var set = function (id, v) { var e = $(id); if (e && e.textContent !== v) e.textContent = v }
    set('hud-grid', pad(r.x, 5) + ' / ' + pad(r.y, 5))
    set('hud-alt', pad(r.alt, 4) + ' M')
    set('hud-hdg', pad(((r.heading % 360) + 360) % 360, 3) + '°')
  }
  setInterval(function () {
    var e = $('hud-time'); if (!e) return
    var d = new Date(); e.textContent = d.toISOString().slice(0, 10) + '  ' + d.toISOString().slice(11, 19) + ' UTC'
  }, 1000)

  document.addEventListener('DOMContentLoaded', function () {
    // a different satellite number every time the page opens (01–99)
    var sat = $('hud-sat'); if (sat) sat.textContent = String(1 + Math.floor(Math.random() * 99)).padStart(2, '0')
    paintMute()
    var m = $('os-mute'); if (m) m.addEventListener('click', function (ev) { ev.stopPropagation(); FX.toggleSound() })
    var p = $('os-sound-prompt'); if (p) p.addEventListener('click', function () { unlock() })
    document.body.classList.toggle('os-hud-on', FX.hudOn)
  })

  window.OsintFX = FX
})()
