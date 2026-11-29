// ══════════════════════════════════════════════════════════════
//  NEXUS — PATROL INVESTIGATOR CERTIFICATION PROGRAMME (PICP)
//  Server: /api/onboarding?action=picp-*  (api/_lib/picp.js)
//  Everyone logged in can open this page. CIB members can read but not register.
//  Super admins also get the "Registrations" tab (approve / reject / delete).
//  English / Bahasa Indonesia toggle (this page only, remembered per browser).
// ══════════════════════════════════════════════════════════════
;(function () {
  'use strict'

  const API = '/api/onboarding?action='
  const LANG_KEY = 'picp_lang'

  // ════════════════════ TEXT (EN / ID) ════════════════════
  const T = {
    en: {
      back: '‹ Back to Nexus', loggedIn: 'Logged in as:', logout: 'Logout',
      banner: 'PATROL INVESTIGATOR CERTIFICATION PROGRAMME // OPEN TO ALL OFFICERS &amp; DEPUTIES',
      heroEyebrow: 'Central Investigation Bureau · Patrol Partnership',
      heroSub: 'PICP — the path to the <b>Patrol Investigator Certification (PIC)</b>',
      tabProgramme: 'Programme', tabRegs: 'Registrations',

      chipOpen: 'Registration open', chipPending: 'Registration under review', chipRejected: 'Registration not approved',
      chipApproved: 'Approved · {n}', chipCib: 'CIB member · information only',
      notKicker: 'Not registered yet', notTitle: 'Join the Patrol Investigator Certification Programme',
      notText: 'Try the case simulation and read about the programme below, then register. CIB reviews every registration within <b>1×24 hours</b>.',
      btnRegister: 'Register for PICP', btnAgain: 'Register Again',
      penKicker: 'Registration complete · submitted {d}', penTitle: 'CIB is reviewing your registration',
      penText: 'CIB is checking whether your registration is approved. The result will appear <b>on this page within 1×24 hours</b>, and you\'ll also get a notification in the NEXUS bell 🔔.',
      rejKicker: 'Reviewed {d}', rejTitleSt: 'Your registration was not approved', rejReasonLbl: 'Reason from CIB',
      rejAgain: 'You can register again at any time.',
      apKicker: 'Registration approved', apTitle: 'Welcome to PICP, {name}',
      apText: 'Your registration has been <b>accepted</b>. Your Temporary Certification Number is <b>{n}</b> — keep it safe.<br/>Please <b>contact CIB as soon as possible</b> for information about training and examinations:',
      certTop: 'Temporary Certification', certSub: 'Patrol Investigator Certification · Issued {d}',
      cibKicker: 'CIB member', cibTitle: 'No registration needed',
      cibText: 'PICP is for <b>patrol Officers and Deputies</b>. As a CIB member you can read about the programme and try the case simulation, but you don\'t need to register.',
      loadErr: 'Could not load your status', retry: '↻ Try again',
      roleCapt: 'CIB Captain', roleLt: 'CIB Lieutenant',

      simEyebrow: '01 · Interactive simulation', simTitle: 'Life of a PIC case',
      simLead: 'You\'re the Officer on duty. Take the call, make the decisions and watch where the case goes on the map. There are <b>five possible endings</b> — can you find them all?',
      lgCurrent: 'Current step', lgPath: 'Your path', lgOff: 'Not visited yet', lgEnd: 'Possible ending', lgTip: 'Pick an answer when a question appears',
      simLive: 'LIVE SIMULATION', simRestart: 'Restart', simLogTitle: 'Radio / MDW log',
      simOutcomes: 'Endings found: {a} / 5', step: 'Step {n}', outcome: 'Ending', cont: 'Continue ›',
      days: 'DAYS', decision: 'DECISION', yes: 'YES', no: 'NO',
      zoneUrgent: 'URGENT', zoneCalm: 'NOT URGENT', zoneEnd: 'ENDINGS',
      clockTxt: 'Deadline: <b>14 days</b><br/>Not solved by then →<br/>report to Captain / LT',
      newEnd: 'New ending discovered!', allEnds: 'All five endings found — you know the PIC duty flow.', tryAnother: '↻ Try another path',
      sceneUrgent: 'Urgent', sceneEnd: 'Ending', sceneLive: 'On scene',

      aboutEyebrow: '02 · About', aboutTitle: 'What is PICP?',
      aboutLead: 'The Patrol Investigator Certification Programme (PICP) is the programme Officers and Deputies complete to earn the <b>Patrol Investigator Certification (PIC)</b>. A PIC holder has both the <b>right and the duty</b> to handle cases in the <b>non-court-verdict</b> category, including but not limited to:',
      catA: 'Theft of LEO / Medical Center property', catAd: 'Badges, vehicles, weapons and other equipment.',
      catB: 'Criminal threats against LEO / Medical Center', catBd: 'Vandalism, threatening phone calls, doxing and similar.',
      catC: 'Fraud', catCd: 'Fraud against civilians, LEO or the Medical Center for personal gain.',
      catD: 'CIB-assessed cases', catDd: 'Any other case that CIB assesses as one a PIC holder can resolve.',
      rightsTitle: 'Rights &amp; duties of a PIC holder',
      rights: [
        'Full authority to solve an assigned case, <b>under Patrol Command</b>.',
        'Follow <b>patrol rules</b> at all times.',
        'Ask CIB for <b>any information or help</b> the case needs.',
        'Take <b>full command</b> of an urgent case when no CIB Detective is available.',
        'Report to your Patrol Captain / Lieutenant if a case isn\'t solved within <b>2 weeks</b>.',
        'Keep case information <b>confidential</b> and handle evidence responsibly.',
      ],
      stagesEyebrow: '03 · Programme', stagesTitle: 'Four stages',
      st1: 'Registration', st1d: 'Register on this page. CIB reviews every registration.',
      st2: 'Training', st2d: 'Theory training and practical training.',
      st3: 'Examination', st3d: 'A theory exam and a practical exam after training.',
      st4: 'Assessment', st4d: 'A final assessment of each candidate.',
      ctaTitle: 'Ready to become a Patrol Investigator?', ctaText: 'Registration takes less than a minute. CIB reviews it within 1×24 hours.',

      regTitle: 'PICP Registration', yourDetails: 'Your details', terms: 'Terms &amp; conditions',
      fName: 'Name', fBadge: 'NEXUS badge', fDept: 'Department', fRank: 'Rank', fBadgeNo: 'Badge no. (roster)',
      fCallsign: 'Callsign', fPos: 'Position', fBatch: 'Batch', fDiv: 'Office / Division', fAssign: 'Assignment',
      fRosterSt: 'Roster status', fClass: 'Classification', fSubmitted: 'Submitted', fStatus: 'Status',
      fCert: 'Certificate', fReviewed: 'Reviewed', by: 'by {x}',
      noteFound: 'Details from your NEXUS account and the LEO Public Personnel Roster (Office of Administration).',
      noteMissing: 'Details from your NEXUS account. Your name wasn\'t found on the LEO Public Personnel Roster.',
      termsList: [
        'I am an <b>active Officer or Deputy</b> of LSPD, LSCS or SASP in good standing.',
        'I am <b>physically and mentally fit</b> to carry out investigative duties.',
        'I am <b>not currently under disciplinary action</b> or internal investigation.',
        'I am willing to <b>attend all theory and practical training sessions</b> scheduled by CIB.',
        'I am willing to <b>take the theory and practical examinations</b> and accept the final assessment result.',
        'I understand that in the future <b>only PIC holders who have completed PICP may carry out interrogations and investigations</b> on the patrol side.',
        'As a PIC holder I will <b>work under Patrol Command</b>, follow patrol rules, and <b>coordinate with CIB</b> when information or assistance is needed.',
        'I will <b>report to my Patrol Captain / Lieutenant</b> if a case I lead is not solved within <b>2 weeks</b>.',
        'I will <b>keep all case information confidential</b> and handle evidence and personal data responsibly.',
        'I understand CIB may <b>reject this registration</b>, and may <b>suspend or revoke</b> the certification for misconduct or abuse of authority.',
      ],
      agree: 'I have read and agree to all the terms and conditions above, and confirm that my details are correct.',
      cancel: 'Cancel', confirmReg: 'Confirm Registration', submitting: 'Submitting…',
      doneTitle: 'Registration complete',
      doneText: 'Thank you. <b>CIB is now reviewing</b> whether your registration is approved.<br/>The result will appear <b>on this page within 1×24 hours</b>, and you\'ll get a notification in the NEXUS bell 🔔.',
      done: 'Done',

      fPending: 'Pending', fApproved: 'Approved', fRejected: 'Rejected', fAll: 'All',
      searchPh: 'Search name, badge, department…', refresh: 'Refresh', loading: 'Loading…',
      thApplicant: 'Applicant', thDept: 'Department / Rank', thSubmitted: 'Submitted', thStatus: 'Status', thInfo: 'Certificate / Reason', thActions: 'Actions',
      view: 'View', approve: 'Approve', reject: 'Reject', delete: 'Delete', empty: 'No registrations here.',
      pill_pending: 'pending', pill_approved: 'approved', pill_rejected: 'rejected',
      appTitle: 'Approve registration', appWho: 'Approve <b>{name}</b> ({badge}) for PICP? A temporary certificate number (TPIC-xxxx) will be issued and they\'ll get a notification.',
      approving: 'Approving…',
      rejTitle: 'Reject registration', rejWho: 'Reject <b>{name}</b> ({badge})? The reason below will be shown to them.',
      rejLabel: 'Reason (required)', rejPh: 'e.g. Please finish your probation period first.', rejMin: 'Please write a reason (at least 5 characters).', rejecting: 'Rejecting…',
      delTitle: 'Delete registration', delWho: 'Delete the registration of <b>{name}</b> ({badge})? This can\'t be undone.',
      delPending: 'Their registration is removed and they can register again.',
      delRejected: 'The rejection and its reason are removed from the list.',
      delApproved: 'This also <b>deletes certificate {n}</b> permanently. The number won\'t be given to anyone else, and they\'ll have to register again.',
      delAck: 'I understand that {n} will be deleted.', deleting: 'Deleting…',
      detTitle: 'Registration details', rejReasonAdm: 'Reject reason',
      detFound: 'Roster details were taken from the LEO Public Personnel Roster when they registered.',
      detMissing: 'They weren\'t found on the LEO Public Personnel Roster when registering.',
      tApproved: 'Approved — {n}', tRejected: 'Registration rejected.', tDeleted: 'Registration deleted.', tRefreshed: 'Registrations refreshed.',
      tSession: 'Session expired. Please log in again.', tConn: 'Connection error. Please try again.',
    },

    id: {
      back: '‹ Kembali ke Nexus', loggedIn: 'Masuk sebagai:', logout: 'Keluar',
      banner: 'PROGRAM SERTIFIKASI PATROL INVESTIGATOR // TERBUKA UNTUK SEMUA OFFICER &amp; DEPUTY',
      heroEyebrow: 'Central Investigation Bureau · Kerja Sama Patroli',
      heroSub: 'PICP — jalan menuju <b>Patrol Investigator Certification (PIC)</b>',
      tabProgramme: 'Program', tabRegs: 'Pendaftar',

      chipOpen: 'Pendaftaran dibuka', chipPending: 'Pendaftaran sedang ditinjau', chipRejected: 'Pendaftaran tidak disetujui',
      chipApproved: 'Disetujui · {n}', chipCib: 'Anggota CIB · hanya info',
      notKicker: 'Belum terdaftar', notTitle: 'Ikuti Program Sertifikasi Patrol Investigator',
      notText: 'Coba simulasi kasus dan baca info programnya di bawah, lalu daftar. CIB akan meninjau setiap pendaftaran dalam <b>1×24 jam</b>.',
      btnRegister: 'Daftar PICP', btnAgain: 'Daftar Ulang',
      penKicker: 'Pendaftaran selesai · dikirim {d}', penTitle: 'CIB sedang meninjau pendaftaranmu',
      penText: 'CIB sedang mengecek apakah pendaftaranmu disetujui. Hasilnya akan muncul <b>di halaman ini dalam 1×24 jam</b>, dan kamu juga akan dapat notifikasi di lonceng NEXUS 🔔.',
      rejKicker: 'Ditinjau {d}', rejTitleSt: 'Pendaftaranmu belum disetujui', rejReasonLbl: 'Alasan dari CIB',
      rejAgain: 'Kamu bisa daftar lagi kapan saja.',
      apKicker: 'Pendaftaran disetujui', apTitle: 'Selamat bergabung di PICP, {name}',
      apText: 'Pendaftaranmu <b>diterima</b>. Nomor Sertifikasi Sementara kamu adalah <b>{n}</b> — simpan baik-baik.<br/>Segera <b>hubungi CIB</b> untuk info lebih lanjut soal pelatihan dan ujian:',
      certTop: 'Sertifikasi Sementara', certSub: 'Patrol Investigator Certification · Terbit {d}',
      cibKicker: 'Anggota CIB', cibTitle: 'Kamu tidak perlu daftar',
      cibText: 'PICP ditujukan untuk <b>Officer dan Deputy patroli</b>. Sebagai anggota CIB, kamu tetap bisa baca info program dan coba simulasinya, tapi tidak perlu mendaftar.',
      loadErr: 'Status kamu gagal dimuat', retry: '↻ Coba lagi',
      roleCapt: 'Captain CIB', roleLt: 'Lieutenant CIB',

      simEyebrow: '01 · Simulasi interaktif', simTitle: 'Perjalanan sebuah kasus PIC',
      simLead: 'Kamu jadi Officer yang sedang bertugas. Terima panggilan, ambil keputusan, dan lihat ke mana kasusnya berjalan di peta. Ada <b>lima kemungkinan akhir</b> — bisa temukan semuanya?',
      lgCurrent: 'Langkah sekarang', lgPath: 'Jalur yang kamu lewati', lgOff: 'Belum dilewati', lgEnd: 'Kemungkinan akhir', lgTip: 'Pilih jawaban saat muncul pertanyaan',
      simLive: 'SIMULASI LANGSUNG', simRestart: 'Ulangi', simLogTitle: 'Log radio / MDW',
      simOutcomes: 'Akhir ditemukan: {a} / 5', step: 'Langkah {n}', outcome: 'Akhir cerita', cont: 'Lanjut ›',
      days: 'HARI', decision: 'KEPUTUSAN', yes: 'YA', no: 'TIDAK',
      zoneUrgent: 'MENDESAK', zoneCalm: 'TIDAK MENDESAK', zoneEnd: 'AKHIR',
      clockTxt: 'Batas waktu: <b>14 hari</b><br/>Kalau belum selesai →<br/>lapor ke Captain / LT',
      newEnd: 'Akhir baru ditemukan!', allEnds: 'Kelima akhir sudah ditemukan — kamu sudah paham alur tugas PIC.', tryAnother: '↻ Coba jalur lain',
      sceneUrgent: 'Mendesak', sceneEnd: 'Akhir', sceneLive: 'Di lokasi',

      aboutEyebrow: '02 · Tentang', aboutTitle: 'Apa itu PICP?',
      aboutLead: 'Patrol Investigator Certification Programme (PICP) adalah program yang diikuti Officer dan Deputy untuk mendapatkan <b>Patrol Investigator Certification (PIC)</b>. Pemegang PIC punya <b>hak sekaligus kewajiban</b> untuk menangani kasus kategori <b>non-court-verdict</b> (tidak sampai putusan pengadilan), termasuk tapi tidak terbatas pada:',
      catA: 'Pencurian properti LEO / Medical Center', catAd: 'Badge, kendaraan, senjata, dan perlengkapan lainnya.',
      catB: 'Ancaman kriminal terhadap LEO / Medical Center', catBd: 'Vandalisme, telepon ancaman, doxing, dan sejenisnya.',
      catC: 'Penipuan', catCd: 'Penipuan terhadap warga, LEO, atau Medical Center demi keuntungan pribadi.',
      catD: 'Kasus hasil penilaian CIB', catDd: 'Kasus lain yang menurut penilaian CIB bisa diselesaikan oleh pemegang PIC.',
      rightsTitle: 'Hak &amp; kewajiban pemegang PIC',
      rights: [
        'Punya wewenang penuh untuk menyelesaikan kasus yang ditugaskan, <b>di bawah Patrol Command</b>.',
        'Tetap mengikuti <b>aturan patroli</b>.',
        'Boleh minta <b>info atau bantuan apa pun</b> ke CIB untuk kasusnya.',
        'Mengambil <b>komando penuh</b> atas kasus mendesak kalau tidak ada Detective CIB yang tersedia.',
        'Lapor ke Captain / Lieutenant Patroli kalau kasus belum selesai dalam <b>2 minggu</b>.',
        'Menjaga <b>kerahasiaan</b> info kasus dan menangani barang bukti dengan bertanggung jawab.',
      ],
      stagesEyebrow: '03 · Alur program', stagesTitle: 'Empat tahap',
      st1: 'Pendaftaran', st1d: 'Daftar di halaman ini. CIB meninjau setiap pendaftaran.',
      st2: 'Pelatihan', st2d: 'Pelatihan teori dan praktik.',
      st3: 'Ujian', st3d: 'Ujian teori dan ujian praktik setelah pelatihan.',
      st4: 'Penilaian', st4d: 'Penilaian akhir untuk setiap peserta.',
      ctaTitle: 'Siap jadi Patrol Investigator?', ctaText: 'Daftarnya kurang dari semenit. CIB akan meninjau dalam 1×24 jam.',

      regTitle: 'Pendaftaran PICP', yourDetails: 'Data kamu', terms: 'Syarat &amp; ketentuan',
      fName: 'Nama', fBadge: 'Badge NEXUS', fDept: 'Departemen', fRank: 'Pangkat', fBadgeNo: 'No. badge (roster)',
      fCallsign: 'Callsign', fPos: 'Posisi', fBatch: 'Angkatan', fDiv: 'Kantor / Divisi', fAssign: 'Penugasan',
      fRosterSt: 'Status di roster', fClass: 'Klasifikasi', fSubmitted: 'Dikirim', fStatus: 'Status',
      fCert: 'Sertifikat', fReviewed: 'Ditinjau', by: 'oleh {x}',
      noteFound: 'Data diambil dari akun NEXUS kamu dan LEO Public Personnel Roster (Office of Administration).',
      noteMissing: 'Data diambil dari akun NEXUS kamu. Namamu tidak ditemukan di LEO Public Personnel Roster.',
      termsList: [
        'Saya adalah <b>Officer atau Deputy aktif</b> di LSPD, LSCS, atau SASP dengan catatan yang baik.',
        'Saya <b>sehat secara fisik dan mental</b> untuk menjalankan tugas investigasi.',
        'Saya <b>tidak sedang menjalani sanksi disiplin</b> atau pemeriksaan internal.',
        'Saya bersedia <b>mengikuti semua sesi pelatihan teori dan praktik</b> yang dijadwalkan CIB.',
        'Saya bersedia <b>mengikuti ujian teori dan praktik</b> serta menerima hasil penilaian akhirnya.',
        'Saya paham bahwa ke depannya <b>hanya pemegang PIC yang sudah menyelesaikan PICP yang boleh melakukan interogasi dan investigasi</b> di sisi patroli.',
        'Sebagai pemegang PIC, saya akan <b>bekerja di bawah Patrol Command</b>, mengikuti aturan patroli, dan <b>berkoordinasi dengan CIB</b> kalau butuh info atau bantuan.',
        'Saya akan <b>lapor ke Captain / Lieutenant Patroli</b> saya kalau kasus yang saya pegang belum selesai dalam <b>2 minggu</b>.',
        'Saya akan <b>menjaga kerahasiaan semua info kasus</b> serta menangani barang bukti dan data pribadi dengan bertanggung jawab.',
        'Saya paham CIB bisa <b>menolak pendaftaran ini</b>, dan bisa <b>menangguhkan atau mencabut</b> sertifikasi kalau ada pelanggaran atau penyalahgunaan wewenang.',
      ],
      agree: 'Saya sudah membaca dan setuju dengan semua syarat &amp; ketentuan di atas, dan data saya sudah benar.',
      cancel: 'Batal', confirmReg: 'Konfirmasi Pendaftaran', submitting: 'Mengirim…',
      doneTitle: 'Pendaftaran selesai',
      doneText: 'Terima kasih. <b>CIB sekarang sedang meninjau</b> pendaftaranmu.<br/>Hasilnya akan muncul <b>di halaman ini dalam 1×24 jam</b>, dan kamu akan dapat notifikasi di lonceng NEXUS 🔔.',
      done: 'Selesai',

      fPending: 'Menunggu', fApproved: 'Disetujui', fRejected: 'Ditolak', fAll: 'Semua',
      searchPh: 'Cari nama, badge, departemen…', refresh: 'Muat ulang', loading: 'Memuat…',
      thApplicant: 'Pendaftar', thDept: 'Departemen / Pangkat', thSubmitted: 'Dikirim', thStatus: 'Status', thInfo: 'Sertifikat / Alasan', thActions: 'Aksi',
      view: 'Lihat', approve: 'Setujui', reject: 'Tolak', delete: 'Hapus', empty: 'Belum ada pendaftar di sini.',
      pill_pending: 'menunggu', pill_approved: 'disetujui', pill_rejected: 'ditolak',
      appTitle: 'Setujui pendaftaran', appWho: 'Setujui <b>{name}</b> ({badge}) untuk PICP? Nomor sertifikat sementara (TPIC-xxxx) akan dibuat dan dia akan dapat notifikasi.',
      approving: 'Menyetujui…',
      rejTitle: 'Tolak pendaftaran', rejWho: 'Tolak <b>{name}</b> ({badge})? Alasan di bawah akan ditampilkan ke dia.',
      rejLabel: 'Alasan (wajib)', rejPh: 'Contoh: Selesaikan masa percobaan dulu ya.', rejMin: 'Tulis alasannya dulu (minimal 5 karakter).', rejecting: 'Menolak…',
      delTitle: 'Hapus pendaftaran', delWho: 'Hapus pendaftaran <b>{name}</b> ({badge})? Ini tidak bisa dibatalkan.',
      delPending: 'Pendaftarannya hilang dan dia bisa daftar lagi.',
      delRejected: 'Penolakan beserta alasannya akan hilang dari daftar.',
      delApproved: 'Ini juga <b>menghapus sertifikat {n}</b> secara permanen. Nomor itu tidak akan dipakai orang lain, dan dia harus daftar ulang.',
      delAck: 'Saya paham {n} akan dihapus.', deleting: 'Menghapus…',
      detTitle: 'Detail pendaftaran', rejReasonAdm: 'Alasan penolakan',
      detFound: 'Data roster diambil dari LEO Public Personnel Roster saat dia mendaftar.',
      detMissing: 'Saat mendaftar, dia tidak ditemukan di LEO Public Personnel Roster.',
      tApproved: 'Disetujui — {n}', tRejected: 'Pendaftaran ditolak.', tDeleted: 'Pendaftaran dihapus.', tRefreshed: 'Daftar pendaftar diperbarui.',
      tSession: 'Sesi kamu habis. Silakan login lagi.', tConn: 'Koneksi bermasalah. Coba lagi ya.',
    },
  }

  let LANG = 'en'
  try { const s = localStorage.getItem(LANG_KEY); if (s === 'en' || s === 'id') LANG = s } catch (_) {}

  const t = (key, vars) => {
    let s = T[LANG][key]
    if (s == null) s = T.en[key]
    if (s == null) return key
    if (vars && typeof s === 'string') s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m))
    return s
  }

  /** People to contact after approval */
  const CONTACTS = [
    { name: 'Jadda Quetzalli', role: 'roleCapt' },
    { name: 'Aiden Parker', role: 'roleCapt' },
    { name: 'Noel Frank', role: 'roleLt' },
    { name: 'Tarsha Kim', role: 'roleLt' },
  ]

  const state = {
    me: null,
    admin: { rows: [], counts: {}, filter: 'pending', search: '', loaded: false },
    busy: false,
    target: null,
    detRow: null,
    regDone: false,
  }

  const $ = (id) => document.getElementById(id)
  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;')
  const toast = (m, ty) => PortalAuth.showToast(m, ty || 'success', 'pc-toast')
  const fmtDate = (iso, dateOnly) => {
    const d = new Date(iso)
    if (isNaN(d)) return '—'
    const o = dateOnly ? { day: '2-digit', month: 'short', year: 'numeric' }
      : { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }
    return d.toLocaleString(LANG === 'id' ? 'id-ID' : 'en-GB', o)
  }
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches

  // ════════════════════ LANGUAGE ════════════════════
  function applyStatic () {
    document.documentElement.lang = LANG
    document.querySelectorAll('[data-i18n]').forEach((el) => { el.innerHTML = t(el.dataset.i18n) })
    document.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.dataset.i18nPh).replace(/&amp;/g, '&') })
    $('pcRights').innerHTML = t('rights').map((r) => '<li>' + r + '</li>').join('')
    document.querySelectorAll('#pcLang button').forEach((b) => b.classList.toggle('active', b.dataset.lang === LANG))
  }

  function setLang (l) {
    if (l === LANG || !T[l]) return
    LANG = l
    try { localStorage.setItem(LANG_KEY, l) } catch (_) {}
    applyStatic()
    if (state.me) renderStatus()
    if (state.admin.loaded) renderAdmin()
    if ($('regModal').classList.contains('open') && !state.regDone && !state.busy) {
      const ticked = $('regAgree') && $('regAgree').checked
      fillRegister()
      if (ticked) { $('regAgree').checked = true; $('regConfirm').disabled = false }
    }
    if ($('detModal').classList.contains('open') && state.detRow) fillDetails(state.detRow)
    if (state.target) {
      if ($('appModal').classList.contains('open')) fillApprove(state.target)
      if ($('rejModal').classList.contains('open')) fillRejectWho(state.target)
      if ($('delModal').classList.contains('open')) fillDelete(state.target, true)
    }
    simRedraw()
  }

  // ════════════════════ SERVER ════════════════════
  async function api (method, action, body) {
    const opt = { method, headers: { 'x-session-token': sessionStorage.getItem('cib_token') || '' }, cache: 'no-store' }
    if (body) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body) }
    let res
    try { res = await fetch(API + action, opt) } catch (_) { throw new Error(t('tConn')) }
    const data = await res.json().catch(() => ({}))
    if (res.status === 401) {
      toast(t('tSession'), 'error')
      setTimeout(() => PortalAuth.logout(undefined, true), 1200)
    }
    if (!res.ok) { const e = new Error(data.error || 'Something went wrong.'); e.status = res.status; throw e }
    return data
  }

  /** Button busy + locked; a second click while busy does nothing */
  async function withLoading (btn, text, fn) {
    if (!btn || btn.disabled || state.busy) return
    const html = btn.innerHTML
    state.busy = true
    btn.disabled = true; btn.classList.add('is-loading'); btn.textContent = text
    document.querySelectorAll('.pc-modal [data-close]').forEach((b) => { b.disabled = true })
    try { return await fn() } finally {
      state.busy = false
      btn.classList.remove('is-loading')
      btn.innerHTML = btn.dataset.i18n ? t(btn.dataset.i18n) : html
      btn.disabled = false
      document.querySelectorAll('.pc-modal [data-close]').forEach((b) => { b.disabled = false })
    }
  }

  function openModal (id) { $(id).classList.add('open'); $(id).setAttribute('aria-hidden', 'false') }
  function closeModal (id) {
    if (state.busy) return
    $(id).classList.remove('open'); $(id).setAttribute('aria-hidden', 'true')
    if (id === 'detModal') state.detRow = null
    if (id === 'appModal' || id === 'rejModal' || id === 'delModal') state.target = null
  }

  // ════════════════════ MY STATUS ════════════════════
  async function loadMe () {
    try {
      state.me = await api('GET', 'picp-me')
      renderStatus()
      if (state.me.superAdmin) {
        $('pcTabs').hidden = false
        loadAdmin(true).catch(() => {})
      }
    } catch (e) {
      $('pcStatus').innerHTML = '<div class="pc-st"><div class="pc-st-icon">!</div><div class="pc-st-main">' +
        '<div class="pc-st-title">' + t('loadErr') + '</div><div class="pc-st-text">' + esc(e.message) + '</div></div>' +
        '<div class="pc-st-actions"><button class="pc-btn pc-btn-ghost" type="button" id="pcRetry">' + t('retry') + '</button></div></div>'
      $('pcRetry').onclick = () => location.reload()
    }
  }

  function heroChip (cls, text) {
    const c = $('pcHeroChip')
    c.className = 'pc-hero-chip ' + (cls || '')
    c.innerHTML = '<i></i>' + esc(text)
    c.hidden = false
  }

  function renderStatus () {
    const m = state.me
    const box = $('pcStatus')
    const reg = m.registration
    const cert = m.certificate
    const name = (m.profile && m.profile.name) || 'Officer'
    $('pcCta').hidden = !m.canRegister
    box.className = 'pc-status'

    if (cert) {
      box.classList.add('st-approved')
      heroChip('ok', t('chipApproved', { n: cert.cert_number }))
      box.innerHTML =
        '<div class="pc-cert">' +
          '<div class="pc-cert-card" id="pcCertCard">' +
            '<div class="pc-cert-top"><span>' + t('certTop') + '</span><img src="/images/cib-logo.png" alt="" onerror="this.style.display=\'none\'"/></div>' +
            '<div class="pc-cert-num">' + esc(cert.cert_number) + '</div>' +
            '<div class="pc-cert-name">' + esc(name) + '</div>' +
            '<div class="pc-cert-sub">' + t('certSub', { d: esc(fmtDate(cert.issued_at, true)) }) + '</div>' +
          '</div>' +
          '<div>' +
            '<div class="pc-st-kicker">' + t('apKicker') + '</div>' +
            '<div class="pc-st-title">' + t('apTitle', { name: esc(name) }) + '</div>' +
            '<div class="pc-st-text">' + t('apText', { n: esc(cert.cert_number) }) + '</div>' +
            '<div class="pc-contacts">' + CONTACTS.map((c) => '<div class="pc-contact"><b>' + esc(c.name) + '</b><span>' + t(c.role) + '</span></div>').join('') + '</div>' +
          '</div>' +
        '</div>'
      tiltCard($('pcCertCard'))
      return
    }

    if (m.whyNot === 'cib') {
      heroChip('', t('chipCib'))
      box.innerHTML = '<div class="pc-st"><div class="pc-st-icon">i</div><div class="pc-st-main">' +
        '<div class="pc-st-kicker">' + t('cibKicker') + '</div><div class="pc-st-title">' + t('cibTitle') + '</div>' +
        '<div class="pc-st-text">' + t('cibText') + '</div></div></div>'
      return
    }

    if (reg && reg.status === 'pending') {
      box.classList.add('st-pending')
      heroChip('wait', t('chipPending'))
      box.innerHTML = '<div class="pc-st"><div class="pc-st-icon">⧗</div><div class="pc-st-main">' +
        '<div class="pc-st-kicker">' + t('penKicker', { d: esc(fmtDate(reg.created_at)) }) + '</div>' +
        '<div class="pc-st-title">' + t('penTitle') + '</div>' +
        '<div class="pc-st-text">' + t('penText') + '</div></div></div>'
      return
    }

    if (reg && reg.status === 'rejected') {
      box.classList.add('st-rejected')
      heroChip('bad', t('chipRejected'))
      box.innerHTML = '<div class="pc-st"><div class="pc-st-icon">✕</div><div class="pc-st-main">' +
        '<div class="pc-st-kicker">' + t('rejKicker', { d: esc(fmtDate(reg.reviewed_at)) }) + '</div>' +
        '<div class="pc-st-title">' + t('rejTitleSt') + '</div>' +
        '<div class="pc-st-reason"><small>' + t('rejReasonLbl') + '</small>' + esc(reg.reject_reason || '—') + '</div>' +
        '<div class="pc-st-text" style="margin-top:10px;">' + t('rejAgain') + '</div></div>' +
        '<div class="pc-st-actions"><button class="pc-btn pc-btn-primary" type="button" data-register>' + t('btnAgain') + '</button></div></div>'
      return
    }

    heroChip('', t('chipOpen'))
    box.innerHTML = '<div class="pc-st"><div class="pc-st-icon">+</div><div class="pc-st-main">' +
      '<div class="pc-st-kicker">' + t('notKicker') + '</div><div class="pc-st-title">' + t('notTitle') + '</div>' +
      '<div class="pc-st-text">' + t('notText') + '</div></div>' +
      '<div class="pc-st-actions"><button class="pc-btn pc-btn-primary" type="button" data-register>' + t('btnRegister') + '</button></div></div>'
  }

  function tiltCard (card) {
    if (!card || reduceMotion) return
    card.addEventListener('mousemove', (e) => {
      const r = card.getBoundingClientRect()
      const x = (e.clientX - r.left) / r.width - 0.5
      const y = (e.clientY - r.top) / r.height - 0.5
      card.style.transform = 'perspective(700px) rotateY(' + (x * 14) + 'deg) rotateX(' + (-y * 14) + 'deg)'
    })
    card.addEventListener('mouseleave', () => { card.style.transform = '' })
  }

  // ════════════════════ REGISTRATION ════════════════════
  const cell = (label, v) => '<div><span>' + t(label) + '</span><b>' + esc(v || '—') + '</b></div>'

  function openRegister () {
    const m = state.me
    if (!m || !m.canRegister) return
    state.regDone = false
    fillRegister()
    openModal('regModal')
  }

  function fillRegister () {
    const p = state.me.profile || {}
    const r = p.roster || {}
    $('regBody').innerHTML =
      '<div class="pc-sub-h">' + t('yourDetails') + '</div>' +
      '<div class="pc-prof">' +
        cell('fName', p.name) + cell('fBadge', p.badge) +
        cell('fDept', r.department || p.division) + cell('fRank', r.rank || p.rank) +
        cell('fBadgeNo', r.badge_no) + cell('fCallsign', r.callsign || p.callsign) +
        cell('fPos', r.position) + cell('fBatch', r.batch) +
        cell('fDiv', r.division || p.division) + cell('fAssign', r.assignment) +
      '</div>' +
      '<div class="pc-prof-note">' + t(p.roster ? 'noteFound' : 'noteMissing') + '</div>' +
      '<div class="pc-sub-h" style="margin-top:18px;">' + t('terms') + '</div>' +
      '<ol class="pc-terms">' + t('termsList').map((x) => '<li>' + x + '</li>').join('') + '</ol>' +
      '<label class="pc-agree"><input type="checkbox" id="regAgree"/> <span>' + t('agree') + '</span></label>' +
      '<div class="pc-form-error" id="regErr" hidden></div>' +
      '<div class="pc-modal-foot">' +
        '<button class="pc-btn pc-btn-ghost" type="button" data-close>' + t('cancel') + '</button>' +
        '<button class="pc-btn pc-btn-primary pc-btn-wide" type="button" id="regConfirm" disabled>' + t('confirmReg') + '</button>' +
      '</div>'
    $('regAgree').addEventListener('change', function () { $('regConfirm').disabled = !this.checked })
    $('regConfirm').addEventListener('click', submitRegister)
  }

  async function submitRegister () {
    const btn = $('regConfirm')
    if (!$('regAgree').checked) return
    $('regErr').hidden = true
    await withLoading(btn, t('submitting'), async () => {
      try {
        const data = await api('POST', 'picp-register', { agree: true })
        state.me.registration = data.registration
        state.me.canRegister = false
        state.me.whyNot = 'pending'
        state.regDone = true
        $('regBody').innerHTML =
          '<div class="pc-done">' +
            '<svg class="pc-done-check" viewBox="0 0 80 80"><circle cx="40" cy="40" r="36"/><path d="M24 41l11 11 21-23"/></svg>' +
            '<div class="pc-done-title">' + t('doneTitle') + '</div>' +
            '<p>' + t('doneText') + '</p>' +
            '<div class="pc-modal-foot" style="justify-content:center;"><button class="pc-btn pc-btn-primary" type="button" data-close>' + t('done') + '</button></div>' +
          '</div>'
        renderStatus()
        window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' })
      } catch (e) {
        const err = $('regErr')
        if (err) { err.textContent = e.message; err.hidden = false }
        if (e.status === 409) loadMe()
      }
    })
  }

  // ════════════════════ ADMIN ════════════════════
  async function loadAdmin (quiet) {
    const data = await api('GET', 'picp-list')
    state.admin.rows = data.registrations || []
    state.admin.counts = data.counts || {}
    state.admin.loaded = true
    renderAdmin()
    if (!quiet) toast(t('tRefreshed'))
  }

  function renderAdmin () {
    const a = state.admin
    const c = a.counts
    $('cntPending').textContent = c.pending || 0
    $('cntApproved').textContent = c.approved || 0
    $('cntRejected').textContent = c.rejected || 0
    $('pcPendingCount').textContent = c.pending || 0
    document.querySelectorAll('.pc-chip').forEach((b) => b.classList.toggle('active', b.dataset.filter === a.filter))
    const q = a.search.trim().toLowerCase()
    const list = a.rows.filter((r) => {
      if (a.filter !== 'all' && r.status !== a.filter) return false
      if (!q) return true
      const p = r.profile || {}, ro = p.roster || {}
      return [p.name, r.badge, p.rank, p.division, ro.department, ro.rank, ro.badge_no, ro.callsign, r.cert_number]
        .some((v) => String(v || '').toLowerCase().includes(q))
    })
    $('pcEmpty').hidden = list.length > 0
    $('pcRows').innerHTML = list.map((r) => {
      const p = r.profile || {}, ro = p.roster || {}
      const dept = [ro.department, ro.rank || p.rank].filter(Boolean).join(' · ') || p.division || '—'
      const info = r.status === 'approved'
        ? '<span class="pc-certno">' + esc(r.cert_number || '—') + '</span>'
        : r.status === 'rejected' ? '<div class="pc-reason" title="' + esc(r.reject_reason) + '">' + esc(r.reject_reason || '—') + '</div>'
        : '<span class="pc-muted">—</span>'
      const review = r.status === 'pending'
        ? '<button class="pc-btn pc-btn-sm pc-btn-green" type="button" data-act="approve" data-id="' + r.id + '">' + t('approve') + '</button>' +
          '<button class="pc-btn pc-btn-sm pc-btn-red" type="button" data-act="reject" data-id="' + r.id + '">' + t('reject') + '</button>'
        : ''
      return '<tr data-row="' + r.id + '">' +
        '<td><div class="pc-name">' + esc(p.name || r.badge) + '</div><div class="pc-sub">' + esc(r.badge) + (ro.badge_no ? ' · #' + esc(ro.badge_no) : '') + '</div></td>' +
        '<td>' + esc(dept) + (ro.callsign ? '<div class="pc-sub">' + esc(ro.callsign) + '</div>' : '') + '</td>' +
        '<td class="pc-sub">' + esc(fmtDate(r.created_at)) + '</td>' +
        '<td><span class="pc-pill ' + esc(r.status) + '">' + t('pill_' + r.status) + '</span>' +
          (r.status !== 'pending' && r.reviewed_by ? '<div class="pc-sub" style="margin-top:4px;">' + t('by', { x: esc(r.reviewed_by) }) + '</div>' : '') + '</td>' +
        '<td>' + info + '</td>' +
        '<td class="pc-td-actions">' +
          '<button class="pc-btn pc-btn-sm pc-btn-ghost" type="button" data-act="view" data-id="' + r.id + '">' + t('view') + '</button>' + review +
          '<button class="pc-btn pc-btn-sm pc-btn-red" type="button" data-act="delete" data-id="' + r.id + '" title="' + t('delete') + '">🗑 ' + t('delete') + '</button>' +
        '</td></tr>'
    }).join('')
    if (state.busy) document.querySelectorAll('#pcRows [data-act]').forEach((b) => { b.disabled = true })
  }

  function rowById (id) { return state.admin.rows.find((r) => String(r.id) === String(id)) }
  const nameOf = (r) => esc((r.profile && r.profile.name) || r.badge)

  function fillDetails (r) {
    const p = r.profile || {}, ro = p.roster || {}
    $('detBody').innerHTML =
      '<div class="pc-prof">' +
        cell('fName', p.name) + cell('fBadge', r.badge) +
        cell('fDept', ro.department || p.division) + cell('fRank', ro.rank || p.rank) +
        cell('fBadgeNo', ro.badge_no) + cell('fCallsign', ro.callsign || p.callsign) +
        cell('fPos', ro.position) + cell('fBatch', ro.batch) +
        cell('fDiv', ro.division || p.division) + cell('fAssign', ro.assignment) +
        cell('fRosterSt', ro.status) + cell('fClass', p.classification) +
        cell('fSubmitted', fmtDate(r.created_at)) + '<div><span>' + t('fStatus') + '</span><b>' + t('pill_' + r.status) + '</b></div>' +
        (r.cert_number ? cell('fCert', r.cert_number) : '') +
        (r.reviewed_at ? cell('fReviewed', fmtDate(r.reviewed_at) + ' · ' + (r.reviewed_by || '—')) : '') +
      '</div>' +
      (r.reject_reason ? '<div class="pc-st-reason" style="margin-top:12px;"><small>' + t('rejReasonAdm') + '</small>' + esc(r.reject_reason) + '</div>' : '') +
      '<div class="pc-prof-note">' + t(p.roster ? 'detFound' : 'detMissing') + '</div>'
  }
  function openDetails (r) { state.detRow = r; fillDetails(r); openModal('detModal') }

  function fillApprove (r) { $('appWho').innerHTML = t('appWho', { name: nameOf(r), badge: esc(r.badge) }) }
  function fillRejectWho (r) { $('rejWho').innerHTML = t('rejWho', { name: nameOf(r), badge: esc(r.badge) }) }

  function openApprove (r) {
    state.target = r
    fillApprove(r)
    $('appErr').hidden = true
    openModal('appModal')
  }
  function openReject (r) {
    state.target = r
    fillRejectWho(r)
    $('rejReason').value = ''
    $('rejCount').textContent = '0'
    $('rejErr').hidden = true
    openModal('rejModal')
    setTimeout(() => $('rejReason').focus(), 50)
  }

  function fillDelete (r, keepAck) {
    $('delWho').innerHTML = t('delWho', { name: nameOf(r), badge: esc(r.badge) })
    const warn = $('delWarn')
    const approved = r.status === 'approved'
    warn.innerHTML = approved ? t('delApproved', { n: esc(r.cert_number || 'TPIC') })
      : r.status === 'pending' ? t('delPending') : t('delRejected')
    warn.hidden = false
    warn.style.borderColor = approved ? '' : 'var(--navy-border)'
    warn.style.background = approved ? '' : 'rgba(255,255,255,.02)'
    warn.style.color = approved ? '' : '#c4cad6'
    $('delAckWrap').hidden = !approved
    $('delAckText').textContent = t('delAck', { n: r.cert_number || 'TPIC' })
    if (!keepAck) $('delAck').checked = false
    $('delConfirm').disabled = approved && !$('delAck').checked
  }
  function openDelete (r) {
    state.target = r
    fillDelete(r)
    $('delErr').hidden = true
    openModal('delModal')
  }

  function lockRows () { document.querySelectorAll('#pcRows [data-act]').forEach((b) => { b.disabled = true }) }

  async function decide (decision) {
    const r = state.target
    if (!r) return
    const btn = decision === 'approve' ? $('appConfirm') : $('rejConfirm')
    const errBox = decision === 'approve' ? $('appErr') : $('rejErr')
    const reason = $('rejReason').value.trim()
    if (decision === 'reject' && reason.length < 5) {
      errBox.textContent = t('rejMin')
      errBox.hidden = false
      return
    }
    errBox.hidden = true
    await withLoading(btn, decision === 'approve' ? t('approving') : t('rejecting'), async () => {
      lockRows()
      try {
        const data = await api('POST', 'picp-review', { id: r.id, decision, reason: decision === 'reject' ? reason : undefined })
        const i = state.admin.rows.findIndex((x) => x.id === r.id)
        if (i !== -1 && data.registration) state.admin.rows[i] = data.registration
        const c = state.admin.counts
        c.pending = Math.max(0, (c.pending || 0) - 1)
        const k = decision === 'approve' ? 'approved' : 'rejected'
        c[k] = (c[k] || 0) + 1
        toast(decision === 'approve' ? t('tApproved', { n: (data.registration && data.registration.cert_number) || 'TPIC' }) : t('tRejected'))
        state.busy = false
        closeModal(decision === 'approve' ? 'appModal' : 'rejModal')
      } catch (e) {
        errBox.textContent = e.message
        errBox.hidden = false
        if (e.status === 409) loadAdmin(true).catch(() => {})
      }
    })
    renderAdmin()
  }

  async function doDelete () {
    const r = state.target
    if (!r) return
    if (r.status === 'approved' && !$('delAck').checked) return
    const errBox = $('delErr')
    errBox.hidden = true
    await withLoading($('delConfirm'), t('deleting'), async () => {
      lockRows()
      try {
        await api('POST', 'picp-delete', { id: r.id })
        removeRow(r)
        toast(t('tDeleted'))
        state.busy = false
        closeModal('delModal')
      } catch (e) {
        if (e.status === 404) { removeRow(r); state.busy = false; closeModal('delModal'); toast(e.message, 'error'); return }
        errBox.textContent = e.message
        errBox.hidden = false
      }
    })
    renderAdmin()
  }

  function removeRow (r) {
    const i = state.admin.rows.findIndex((x) => x.id === r.id)
    if (i === -1) return
    state.admin.rows.splice(i, 1)
    state.admin.counts[r.status] = Math.max(0, (state.admin.counts[r.status] || 0) - 1)
    // If the super admin deleted their own registration, refresh their status card too
    if (state.me && r.badge === (state.me.profile && state.me.profile.badge)) loadMe()
  }

  // ════════════════════ CASE SIMULATION ════════════════════
  const ICON = {
    phone: 'M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z',
    car: 'M18.9 6c-.2-.6-.8-1-1.4-1h-11c-.7 0-1.2.4-1.4 1L3 12v8c0 .6.4 1 1 1h1c.6 0 1-.4 1-1v-1h12v1c0 .6.4 1 1 1h1c.6 0 1-.4 1-1v-8zM6.5 16a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm11 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zM5 11l1.5-4.5h11L19 11z',
    clip: 'M19 3h-4.2A3 3 0 0 0 12 1a3 3 0 0 0-2.8 2H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm-7 0a1 1 0 1 1 0 2 1 1 0 0 1 0-2zm2 14H7v-2h7zm3-4H7v-2h10zm0-4H7V7h10z',
    siren: 'M12 6a6 6 0 0 0-6 6v5h12v-5a6 6 0 0 0-6-6zM4 19h16v2H4zM11 1h2v3h-2zM3.5 4.9l1.4-1.4 2.1 2.1-1.4 1.4zM17 5.6l2.1-2.1 1.4 1.4-2.1 2.1z',
    eye: 'M15.5 14h-.8l-.3-.3A6.5 6.5 0 1 0 9.5 16a6.5 6.5 0 0 0 4.2-1.6l.3.3v.8l5 5 1.5-1.5zm-6 0a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9z',
    shield: 'M12 1 3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-1.2 15.2-3.6-3.6 1.4-1.4 2.2 2.2 5.2-5.2 1.4 1.4-6.6 6.6z',
    board: 'M3 3h18v14H3zm2 2v10h14V5zm2 2h4v2H7zm0 4h6v2H7zM8 19h8v2H8z',
    clock: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 10.4 3.5 2.1-.8 1.3L11 13V7h2z',
    gavel: 'M1 21h12v2H1zM5.2 8.2l2.8-2.8 14.1 14.1-2.8 2.8zM12.3 1.1l5.6 5.6-2.8 2.8-5.6-5.6zM3.8 9.6l5.6 5.6-2.8 2.8L1 12.4z',
    up: 'M12 4 4 12h5v8h6v-8h5z',
  }

  /** The PIC duty flow. Positions are for the map. END nodes are the 5 endings. */
  const NODES = {
    call: { x: 60, y: 150, icon: 'phone', urgent: true, next: 'respond',
      en: { title: '911 call / crime report', short: '911 Call', text: 'Dispatch receives a 911 call or a report of a criminal act.',
        log: [['DISPATCH', 'All units — 10-31 reported. LEO property theft at the Mission Row vehicle lot. Third report this week.', 'alert']] },
      id: { title: 'Panggilan 911 / laporan kejahatan', short: 'Panggilan 911', text: 'Dispatch menerima panggilan 911 atau laporan tindak kriminal.',
        log: [['DISPATCH', 'Semua unit — ada laporan 10-31. Pencurian properti LEO di parkiran kendaraan Mission Row. Ini laporan ketiga minggu ini.', 'alert']] } },
    respond: { x: 175, y: 150, icon: 'car', next: 'assess',
      en: { title: 'Officer / Deputy responds', short: 'Respond', text: 'The nearest Officer or Deputy heads to the scene.',
        log: [['2-ADAM-14', 'Copy dispatch, 2-Adam-14 responding. ETA two minutes.']] },
      id: { title: 'Officer / Deputy merespons', short: 'Respons', text: 'Officer atau Deputy terdekat langsung menuju lokasi.',
        log: [['2-ADAM-14', 'Copy dispatch, 2-Adam-14 meluncur. Perkiraan tiba dua menit.']] } },
    assess: { x: 290, y: 150, icon: 'clip', go: ['callcib', 'captain'],
      en: { title: 'Assess the incident & write an MDW report', short: 'Assess + MDW', text: 'The Officer / Deputy assesses what happened and writes a report in the MDW.',
        log: [['2-ADAM-14', 'On scene. Pattern matches the previous thefts. Writing the MDW report now.'], ['MDW', 'Report #MDW-4471 created.', 'sys']],
        q: 'Does the incident need fast action or immediate attention?', c: [['Yes — urgent', 'Needs action right now'], ['No — it can wait', 'No instant attention needed']] },
      id: { title: 'Nilai kejadian & buat laporan MDW', short: 'Nilai + MDW', text: 'Officer / Deputy menilai apa yang terjadi lalu menulis laporan di MDW.',
        log: [['2-ADAM-14', 'Sudah di lokasi. Polanya sama dengan pencurian sebelumnya. Sedang tulis laporan MDW.'], ['MDW', 'Laporan #MDW-4471 dibuat.', 'sys']],
        q: 'Apakah kejadian ini butuh tindakan cepat atau perhatian segera?', c: [['Ya — mendesak', 'Harus ditangani sekarang'], ['Tidak — bisa menunggu', 'Tidak perlu ditangani saat itu juga']] } },
    callcib: { x: 440, y: 78, icon: 'siren', urgent: true, go: ['end_cib', 'piccommand'],
      en: { title: 'Call a CIB Detective', short: 'Call CIB', text: 'An urgent case goes to an available CIB Detective first.',
        log: [['2-ADAM-14', 'Dispatch, requesting a CIB Detective to my location — urgent.']],
        q: 'Is a CIB Detective available?', c: [['Yes — a Detective is available'], ['No one is available']] },
      id: { title: 'Panggil Detective CIB', short: 'Panggil CIB', text: 'Kasus mendesak diserahkan dulu ke Detective CIB yang tersedia.',
        log: [['2-ADAM-14', 'Dispatch, minta Detective CIB ke lokasi saya — mendesak.']],
        q: 'Ada Detective CIB yang tersedia?', c: [['Ada — Detective tersedia'], ['Tidak ada yang tersedia']] } },
    piccommand: { x: 650, y: 78, icon: 'shield', urgent: true, next: 'end_resolved',
      en: { title: 'PIC takes full command', short: 'PIC Command', text: 'With no Detective available, the Officer / Deputy holding the PIC takes full command of the case until the action is resolved.',
        log: [['DISPATCH', 'No Detectives available. 2-Adam-14, you have command of the scene.', 'sys'], ['2-ADAM-14', 'Copy. PIC taking command.']] },
      id: { title: 'PIC ambil alih komando penuh', short: 'Komando PIC', text: 'Karena tidak ada Detective, Officer / Deputy pemegang PIC mengambil komando penuh atas kasus ini sampai tindakannya selesai.',
        log: [['DISPATCH', 'Tidak ada Detective yang tersedia. 2-Adam-14, komando lokasi ada di kamu.', 'sys'], ['2-ADAM-14', 'Copy. PIC ambil alih komando.']] } },
    captain: { x: 440, y: 222, icon: 'board', go: ['assigned', 'end_escalate'],
      en: { title: 'Report to Patrol Captain / Lieutenant', short: 'Report to LT', text: 'The Officer / Deputy tells their Patrol Captain / Lieutenant they have a case, and adds it to the CIB Case Board.',
        log: [['2-ADAM-14', 'Lieutenant, I have a case — pattern of LEO property theft. Added to the CIB Case Board.'], ['CASE BOARD', 'Case CB-0219 created · status TO DO.', 'sys']],
        q: 'The Patrol Captain / Lieutenant decides: can the patrol PIC handle this case?', c: [['Yes — assign the PIC'], ['No — too complex']] },
      id: { title: 'Lapor ke Captain / Lieutenant Patroli', short: 'Lapor ke LT', text: 'Officer / Deputy memberi tahu Captain / Lieutenant Patroli bahwa ada kasus, lalu memasukkannya ke CIB Case Board.',
        log: [['2-ADAM-14', 'Lieutenant, saya pegang kasus — pola pencurian properti LEO. Sudah saya masukkan ke CIB Case Board.'], ['CASE BOARD', 'Kasus CB-0219 dibuat · status TO DO.', 'sys']],
        q: 'Captain / Lieutenant Patroli menilai: apakah PIC patroli bisa menangani kasus ini?', c: [['Bisa — tugaskan PIC'], ['Tidak — terlalu rumit']] } },
    assigned: { x: 630, y: 222, icon: 'shield', next: 'investigate',
      en: { title: 'PIC assigned — full authority', short: 'PIC Assigned', text: 'The PIC has full authority to solve the case under Patrol Command, follows patrol rules, and can ask CIB for any information or help needed.',
        log: [['LIEUTENANT', '2-Adam-14, the case is yours. Patrol Command, patrol rules.'], ['CIB', 'Standing by for intel requests on CB-0219.', 'sys']] },
      id: { title: 'PIC ditugaskan — wewenang penuh', short: 'PIC Ditugaskan', text: 'PIC punya wewenang penuh untuk menyelesaikan kasus di bawah Patrol Command, tetap mengikuti aturan patroli, dan boleh minta info atau bantuan apa pun ke CIB.',
        log: [['LIEUTENANT', '2-Adam-14, kasus ini kamu yang pegang. Di bawah Patrol Command, ikuti aturan patroli.'], ['CIB', 'Siap bantu kalau butuh info untuk CB-0219.', 'sys']] } },
    investigate: { x: 820, y: 222, icon: 'clock', clock: true, go: ['end_complete', 'end_takeover'],
      en: { title: 'Investigation — the 2-week clock', short: 'Investigate', text: 'The PIC works the case. It\'s complete when justice is served — the suspect is arrested or the crime is solved.',
        log: [['2-ADAM-14', 'Interviewing witnesses, pulling camera footage, requesting plate history from CIB.']],
        q: 'Was the case solved within 2 weeks?', c: [['Yes — suspect arrested', 'Justice served / crime solved'], ['No — 2 weeks have passed', 'Must report upward']] },
      id: { title: 'Investigasi — batas waktu 2 minggu', short: 'Investigasi', text: 'PIC mengerjakan kasusnya. Kasus dianggap selesai kalau keadilan sudah ditegakkan — tersangka ditangkap atau kejahatannya terungkap.',
        log: [['2-ADAM-14', 'Sedang wawancara saksi, cek rekaman kamera, dan minta riwayat plat nomor ke CIB.']],
        q: 'Apakah kasusnya selesai dalam 2 minggu?', c: [['Ya — tersangka ditangkap', 'Keadilan ditegakkan'], ['Tidak — sudah lewat 2 minggu', 'Wajib lapor ke atasan']] } },

    end_cib: { x: 1080, y: 30, end: true, icon: 'eye', stampCls: 'cib',
      en: { title: 'A CIB Detective takes the case', short: 'CIB Takes It', stamp: 'Handed to CIB', text: 'An available CIB Detective takes over the urgent case. The Officer / Deputy supports as needed.',
        log: [['CIB DET.', 'Detective on scene. Taking over from 2-Adam-14.', 'sys']] },
      id: { title: 'Detective CIB ambil alih kasus', short: 'Diambil CIB', stamp: 'Diserahkan ke CIB', text: 'Detective CIB yang tersedia mengambil alih kasus mendesak ini. Officer / Deputy membantu kalau dibutuhkan.',
        log: [['CIB DET.', 'Detective sudah di lokasi. Ambil alih dari 2-Adam-14.', 'sys']] } },
    end_resolved: { x: 1080, y: 86, end: true, icon: 'gavel',
      en: { title: 'Action resolved by the PIC', short: 'Resolved', stamp: 'Resolved', text: 'The PIC held full command until the action was resolved.',
        log: [['2-ADAM-14', 'Scene secure. Suspects detained. Action resolved — Code 4.']] },
      id: { title: 'Tindakan diselesaikan oleh PIC', short: 'Selesai', stamp: 'Selesai', text: 'PIC memegang komando penuh sampai tindakannya selesai.',
        log: [['2-ADAM-14', 'Lokasi aman. Tersangka diamankan. Tindakan selesai — Code 4.']] } },
    end_escalate: { x: 1080, y: 150, end: true, icon: 'up', stampCls: 'esc',
      en: { title: 'Passed up to CIB Captain / Lieutenant', short: 'To CIB Command', stamp: 'Escalated to CIB', text: 'The Patrol Captain / Lieutenant passes the case to the CIB Captain / Lieutenant, and CIB works the case.',
        log: [['LIEUTENANT', 'CIB Command, forwarding CB-0219 — beyond patrol scope.'], ['CIB', 'Received. CIB will work the case.', 'sys']] },
      id: { title: 'Diteruskan ke Captain / Lieutenant CIB', short: 'Ke Komando CIB', stamp: 'Diteruskan ke CIB', text: 'Captain / Lieutenant Patroli meneruskan kasus ke Captain / Lieutenant CIB, lalu CIB yang menangani kasusnya.',
        log: [['LIEUTENANT', 'Komando CIB, saya teruskan CB-0219 — di luar kemampuan patroli.'], ['CIB', 'Diterima. CIB akan tangani kasusnya.', 'sys']] } },
    end_complete: { x: 1080, y: 222, end: true, icon: 'gavel',
      en: { title: 'Case complete — justice served', short: 'Case Closed', stamp: 'Case Closed', text: 'The PIC is satisfied that justice has been served: the suspect is arrested and the crime is solved. The case is marked complete.',
        log: [['2-ADAM-14', 'Suspect in custody. Recovered two badges and a patrol rifle. Marking CB-0219 complete.'], ['CASE BOARD', 'CB-0219 → COMPLETED.', 'sys']] },
      id: { title: 'Kasus selesai — keadilan ditegakkan', short: 'Kasus Ditutup', stamp: 'Kasus Ditutup', text: 'PIC yakin keadilan sudah ditegakkan: tersangka ditangkap dan kejahatannya terungkap. Kasus ditandai selesai.',
        log: [['2-ADAM-14', 'Tersangka sudah ditahan. Dua badge dan satu senapan patroli berhasil ditemukan. CB-0219 saya tandai selesai.'], ['CASE BOARD', 'CB-0219 → COMPLETED.', 'sys']] } },
    end_takeover: { x: 1080, y: 272, end: true, icon: 'up', stampCls: 'esc',
      en: { title: 'Reported upward — CIB takes over', short: 'CIB Takeover', stamp: 'CIB Takeover', text: 'After 2 weeks without a solution, the PIC must report to their Captain / Lieutenant, who talks to CIB to take over or assess the case.',
        log: [['2-ADAM-14', 'Lieutenant, 14 days — case not solved. Reporting as required.'], ['LIEUTENANT', 'CIB, requesting takeover / assessment of CB-0219.'], ['CIB', 'Acknowledged. Assessing now.', 'sys']] },
      id: { title: 'Lapor ke atasan — CIB ambil alih', short: 'Diambil Alih CIB', stamp: 'Diambil Alih CIB', text: 'Setelah 2 minggu belum terpecahkan, PIC wajib lapor ke Captain / Lieutenant-nya, yang lalu menghubungi CIB untuk mengambil alih atau menilai kasusnya.',
        log: [['2-ADAM-14', 'Lieutenant, sudah 14 hari — kasus belum terpecahkan. Saya lapor sesuai aturan.'], ['LIEUTENANT', 'CIB, mohon ambil alih / nilai kasus CB-0219.'], ['CIB', 'Diterima. Sedang kami nilai.', 'sys']] } },
  }
  const ENDINGS = ['end_cib', 'end_resolved', 'end_escalate', 'end_complete', 'end_takeover']
  const L = (id) => NODES[id][LANG] || NODES[id].en

  /** Lines on the map: [from, to, svg path, label key, label x, label y] */
  const EDGES = [
    ['call', 'respond', 'M82 150H153'],
    ['respond', 'assess', 'M197 150H268'],
    ['assess', 'callcib', 'M312 150C372 150 362 78 418 78', 'yes', 352, 104],
    ['assess', 'captain', 'M312 150C372 150 362 222 418 222', 'no', 352, 204],
    ['callcib', 'end_cib', 'M440 56V38Q440 30 448 30H1062', 'yes', 452, 24],
    ['callcib', 'piccommand', 'M462 78H628', 'no', 530, 70],
    ['piccommand', 'end_resolved', 'M672 78Q700 86 730 86H1062'],
    ['captain', 'assigned', 'M462 222H608', 'yes', 520, 214],
    ['captain', 'end_escalate', 'M440 200V158Q440 150 448 150H1062', 'no', 452, 144],
    ['assigned', 'investigate', 'M652 222H798'],
    ['investigate', 'end_complete', 'M842 222H1062', 'yes', 930, 214],
    ['investigate', 'end_takeover', 'M836 238Q852 272 876 272H1062', 'no', 900, 266],
  ]

  function buildMap () {
    const edges = EDGES.map((e) =>
      '<path class="edge" id="me-' + e[0] + '-' + e[1] + '" d="' + e[2] + '"/>' +
      (e[3] ? '<text class="elabel" id="ml-' + e[0] + '-' + e[1] + '" x="' + e[4] + '" y="' + e[5] + '">' + t(e[3]) + '</text>' : '')).join('')
    const nodes = Object.keys(NODES).map((id) => {
      const n = NODES[id]
      const ico = '<g transform="translate(' + (n.x - 9) + ',' + (n.y - 9) + ') scale(.75)"><path class="ico" d="' + ICON[n.icon] + '"/></g>'
      if (n.end) {
        return '<g class="node end" id="mn-' + id + '">' +
          '<rect class="halo" x="' + (n.x - 17) + '" y="' + (n.y - 17) + '" width="34" height="34" transform="rotate(45 ' + n.x + ' ' + n.y + ')"/>' +
          '<rect class="ring" x="' + (n.x - 16) + '" y="' + (n.y - 16) + '" width="32" height="32" transform="rotate(45 ' + n.x + ' ' + n.y + ')"/>' + ico +
          '<text x="' + (n.x + 28) + '" y="' + (n.y + 4) + '" style="text-anchor:start">' + esc(L(id).short) + '</text></g>'
      }
      return '<g class="node' + (n.urgent ? ' urgent' : '') + '" id="mn-' + id + '">' +
        '<circle class="halo" cx="' + n.x + '" cy="' + n.y + '" r="22"/>' +
        '<circle class="ring" cx="' + n.x + '" cy="' + n.y + '" r="22"/>' + ico +
        '<text x="' + n.x + '" y="' + (n.y + 38) + '">' + esc(L(id).short) + '</text></g>'
    }).join('')
    const zones = '<text class="zone red" x="500" y="120">▲ ' + t('zoneUrgent') + '</text>' +
      '<text class="zone blue" x="500" y="190">▼ ' + t('zoneCalm') + '</text>' +
      '<text class="zone gold" x="1112" y="12">◆ ' + t('zoneEnd') + '</text>'
    $('simMap').setAttribute('viewBox', '0 0 1250 300')
    $('simMap').innerHTML = zones + edges + nodes
  }

  function updateMap (newEdge) {
    const path = sim.path
    Object.keys(NODES).forEach((id) => {
      const g = $('mn-' + id)
      if (!g) return
      g.classList.toggle('visited', path.includes(id))
      g.classList.toggle('current', path[path.length - 1] === id)
      g.classList.toggle('found', sim.found.has(id))
    })
    for (let i = 1; i < path.length; i++) {
      const key = path[i - 1] + '-' + path[i]
      const e = $('me-' + key), l = $('ml-' + key)
      if (e && !e.classList.contains('lit')) {
        if (!newEdge || key !== newEdge) e.style.animation = 'none'
        e.classList.add('lit')
      }
      if (l) l.classList.add('lit')
    }
    const wrap = document.querySelector('.sim-map-wrap')
    const cur = NODES[path[path.length - 1]]
    if (wrap && cur && wrap.scrollWidth > wrap.clientWidth) {
      const x = (cur.x / 1250) * wrap.scrollWidth - wrap.clientWidth / 2
      wrap.scrollTo({ left: Math.max(0, x), behavior: reduceMotion ? 'auto' : 'smooth' })
    }
  }

  // ── Illustrations (one scene per step) ──
  const SCN = (inner) => '<svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid meet"><g class="scn">' + inner + '</g></svg>'
  const GROUND = '<line class="ground" x1="20" y1="252" x2="380" y2="252"/>'
  const OFFICER = (x, y, s) => '<g transform="translate(' + x + ',' + y + ') scale(' + (s || 1) + ')">' +
    '<path class="fill" d="M-14 -62h28l-3 -8h-22z"/><circle class="fill" cx="0" cy="-48" r="13"/>' +
    '<path class="fill" d="M-24 0v-26c0-8 6-12 14-12h20c8 0 14 4 14 12V0z"/>' +
    '<path class="goldf" d="M-11 -30l3 -3 3 3 -3 4z"/><rect class="goldf" x="6" y="-31" width="7" height="2"/></g>'
  const SCENES = {
    call: () => SCN(GROUND +
      '<rect class="dark" x="60" y="196" width="280" height="56"/><rect class="fill" x="50" y="190" width="300" height="12" rx="2"/>' +
      '<rect class="fill" x="90" y="80" width="170" height="104" rx="5"/><rect class="fill" x="160" y="184" width="30" height="8"/>' +
      '<text class="txt-r a-glow" x="106" y="108">911 · INCOMING</text>' +
      '<polyline class="ln a-type" points="104,148 124,148 132,128 142,166 152,118 162,158 172,140 184,148 244,148"/>' +
      '<line class="ln2" x1="104" y1="168" x2="210" y2="168"/><line class="ln2" x1="104" y1="176" x2="180" y2="176"/>' +
      '<g class="a-ring"><path class="fill" d="M286 168c-10 0-14-10-10-16l8-10c3-4 9-4 12 0l5 6c3 4 1 9-3 11l-3 1c2 6 6 11 12 14l1-3c2-4 7-6 11-3l6 5c4 3 4 9 0 12l-10 8c-6 4-16 0-16-10"/></g>' +
      '<path class="red a-wave" d="M330 120a30 30 0 0 1 10 26"/><path class="red a-wave d2" d="M342 108a46 46 0 0 1 14 40"/><path class="red a-wave d3" d="M354 96a62 62 0 0 1 18 54"/>' +
      '<circle class="redf a-glow" cx="250" cy="76" r="9"/><text x="246.5" y="80.5" style="font:700 12px var(--mono);fill:#fff">!</text>'),
    respond: () => SCN(
      '<line class="ln2 a-road" x1="0" y1="250" x2="400" y2="250" stroke-dasharray="24 16"/>' +
      '<line class="ln2" x1="0" y1="268" x2="400" y2="268" style="opacity:.3"/>' +
      '<line class="ln2" x1="20" y1="180" x2="70" y2="180" style="opacity:.6"/><line class="ln2" x1="10" y1="200" x2="60" y2="200" style="opacity:.4"/><line class="ln2" x1="30" y1="220" x2="80" y2="220" style="opacity:.5"/>' +
      '<g class="a-bob"><path class="fill" d="M92 226v-30c0-6 4-10 10-10h40l26-28c4-4 9-6 15-6h66c6 0 11 2 15 6l26 28h18c8 0 14 6 14 14v26z"/>' +
      '<path class="fill2" d="M178 186l18-20c2-2 4-3 7-3h24v23zM240 163h22c3 0 5 1 7 3l18 20h-47z"/>' +
      '<rect x="92" y="200" width="230" height="7" style="fill:#e8eef5;opacity:.85"/><text x="190" y="221" style="font:700 10px var(--disp);letter-spacing:3px;fill:var(--pc)">POLICE</text>' +
      '<rect class="redf a-flash-r" x="196" y="146" width="22" height="9" rx="2"/><rect class="bluef a-flash-b" x="220" y="146" width="22" height="9" rx="2"/>' +
      '<circle class="dark" cx="140" cy="228" r="22"/><circle class="fill" cx="140" cy="228" r="12"/><circle class="dark" cx="290" cy="228" r="22"/><circle class="fill" cx="290" cy="228" r="12"/></g>' +
      '<path class="red a-wave" d="M196 130l-10-14M207 128v-16M218 130l10-14"/>' +
      '<text class="txt" x="290" y="60">ETA 02:00</text><text class="txt-g" x="290" y="78">2-ADAM-14</text>'),
    assess: () => SCN(GROUND + OFFICER(110, 252, 1.6) +
      '<rect class="fill" x="190" y="66" width="160" height="186" rx="8"/><rect class="dark" x="202" y="88" width="136" height="150" rx="3"/>' +
      '<text class="txt" x="206" y="82">MDW · REPORT</text>' +
      '<line class="ln a-type" x1="214" y1="110" x2="320" y2="110"/><line class="ln2 a-type d2" x1="214" y1="138" x2="300" y2="138"/>' +
      '<line class="ln2 a-type d3" x1="214" y1="166" x2="312" y2="166"/><line class="ln2 a-type d4" x1="214" y1="194" x2="290" y2="194"/>' +
      '<path class="ok a-pop d2" d="M308 134l6 6 10-12"/><path class="ok a-pop d3" d="M318 162l6 6 10-12"/>' +
      '<text class="txt-g" x="214" y="226">#MDW-4471</text>' +
      '<path class="ln2" d="M150 196q20 -20 40 -40" stroke-dasharray="4 4"/>'),
    callcib: () => SCN(GROUND +
      '<rect class="fill" x="168" y="96" width="64" height="150" rx="10"/><rect class="fill" x="210" y="44" width="10" height="56" rx="3"/>' +
      '<rect class="dark" x="180" y="112" width="40" height="28" rx="2"/><text class="txt-r a-glow" x="183" y="131" style="font-size:9px">CH-2</text>' +
      '<g class="ln2"><line x1="182" y1="160" x2="218" y2="160"/><line x1="182" y1="170" x2="218" y2="170"/><line x1="182" y1="180" x2="218" y2="180"/><line x1="182" y1="190" x2="218" y2="190"/><line x1="182" y1="200" x2="218" y2="200"/></g>' +
      '<path class="red a-wave" d="M244 70a30 30 0 0 1 0 40"/><path class="red a-wave d2" d="M258 58a50 50 0 0 1 0 64"/><path class="red a-wave d3" d="M272 46a70 70 0 0 1 0 88"/>' +
      '<path class="red a-wave" d="M156 70a30 30 0 0 0 0 40"/><path class="red a-wave d2" d="M142 58a50 50 0 0 0 0 64"/><path class="red a-wave d3" d="M128 46a70 70 0 0 0 0 88"/>' +
      '<rect class="dark" x="268" y="170" width="110" height="34" style="stroke:var(--red);stroke-width:1.5"/><text class="txt-r a-glow" x="278" y="192">URGENT</text>' +
      '<g class="a-pop d3"><circle class="fill" cx="76" cy="190" r="30"/><path class="gold" d="M62 196l14-24 14 24zM70 200h12"/><text class="txt-g" x="54" y="242">CIB DET?</text></g>'),
    piccommand: () => SCN(GROUND +
      '<g class="a-bob"><path class="fill" d="M200 40l70 26v52c0 52-32 90-70 104-38-14-70-52-70-104V66z"/>' +
      '<path class="fill2" d="M200 58l52 19v40c0 40-24 70-52 82-28-12-52-42-52-82V77z"/>' +
      '<path class="goldf" d="M200 96l9 19 21 2-16 14 5 20-19-11-19 11 5-20-16-14 21-2z"/>' +
      '<text x="183" y="186" style="font:700 16px var(--disp);letter-spacing:4px;fill:var(--pc)">PIC</text></g>' +
      '<g><rect x="0" y="236" width="400" height="14" style="fill:var(--gold);opacity:.85" transform="rotate(-4 200 243)"/>' +
      '<text x="40" y="250" transform="rotate(-4 200 243)" style="font:700 9px var(--mono);letter-spacing:3px;fill:#1a1405">POLICE LINE · DO NOT CROSS · POLICE LINE · DO NOT CROSS</text></g>' +
      OFFICER(70, 232, 1.1) + OFFICER(330, 232, 1.1)),
    captain: () => SCN(GROUND +
      '<rect class="fill" x="56" y="44" width="288" height="190" rx="4"/><rect x="66" y="54" width="268" height="170" style="fill:#2a2213;opacity:.55"/>' +
      '<text class="txt-g" x="76" y="74">CIB CASE BOARD</text>' +
      '<g class="a-pop"><rect class="fill" x="84" y="92" width="62" height="74"/><circle class="fill2" cx="115" cy="118" r="13"/><path class="fill2" d="M95 160c0-12 9-18 20-18s20 6 20 18z"/><circle class="redf" cx="115" cy="92" r="4"/></g>' +
      '<g class="a-pop d2"><rect class="fill" x="176" y="86" width="70" height="44"/><line class="ln2" x1="184" y1="100" x2="236" y2="100"/><line class="ln2" x1="184" y1="112" x2="222" y2="112"/><circle class="redf" cx="211" cy="86" r="4"/></g>' +
      '<g class="a-pop d3"><rect class="fill" x="266" y="96" width="54" height="64"/><path class="gold" d="M276 140l10-16 10 10 14-20"/><circle class="redf" cx="293" cy="96" r="4"/></g>' +
      '<g class="a-pop d4"><rect class="fill" x="182" y="152" width="96" height="52" style="stroke:var(--gold)"/><text class="txt-g" x="192" y="174">CB-0219</text><text class="txt" x="192" y="192" style="font-size:9px">TO DO</text><circle class="redf" cx="230" cy="152" r="4"/></g>' +
      '<path class="red a-type d3" d="M115 92L211 86L293 96M115 92L230 152M293 96L230 152"/>'),
    assigned: () => SCN(GROUND +
      '<rect class="fill" x="110" y="40" width="180" height="210" rx="3"/><text class="txt-g" x="128" y="68">ASSIGNMENT ORDER</text>' +
      '<line class="ln2 a-type" x1="128" y1="90" x2="272" y2="90"/><line class="ln2 a-type d2" x1="128" y1="106" x2="250" y2="106"/><line class="ln2 a-type d3" x1="128" y1="122" x2="262" y2="122"/>' +
      '<text class="txt" x="128" y="150" style="font-size:9px">CASE CB-0219 → 2-ADAM-14</text>' +
      '<g class="a-pop d4"><circle cx="232" cy="200" r="34" style="fill:none;stroke:var(--gold);stroke-width:3"/><circle cx="232" cy="200" r="27" style="fill:none;stroke:var(--gold);stroke-width:1"/>' +
      '<text x="210" y="197" style="font:700 8px var(--mono);letter-spacing:1px;fill:var(--gold)">PATROL</text><text x="207" y="208" style="font:700 8px var(--mono);letter-spacing:1px;fill:var(--gold)">COMMAND</text></g>' +
      '<g class="a-bob"><circle class="fill" cx="56" cy="110" r="24"/><text x="42" y="114" style="font:700 10px var(--mono);fill:var(--pc)">CIB</text></g>' +
      '<path class="ln2" d="M80 110H110" stroke-dasharray="4 4"/><text class="txt" x="22" y="152" style="font-size:9px">SUPPORT</text>'),
    investigate: () => SCN(GROUND +
      '<g class="a-pop"><rect class="fill" x="60" y="70" width="96" height="66" rx="3"/><rect class="dark" x="68" y="78" width="80" height="44"/><circle class="redf a-glow" cx="140" cy="86" r="3"/><text class="txt" x="72" y="132" style="font-size:8px">CAM-07</text></g>' +
      '<g class="a-pop d2"><rect class="fill" x="250" y="74" width="100" height="36" rx="4" style="stroke:var(--gold)"/><text class="txt-g" x="262" y="98" style="font-size:13px">LS·4471</text></g>' +
      '<g class="a-pop d3"><path class="ln2" d="M90 200a20 24 0 1 1 40 0M96 202a14 18 0 1 1 28 0M102 204a8 12 0 1 1 16 0"/><text class="txt" x="82" y="236" style="font-size:8px">PRINT #2</text></g>' +
      '<g class="a-pop d4"><path class="fill2" d="M290 170h76l-10 60h-56z"/><text class="txt-g" x="300" y="206" style="font-size:9px">EVIDENCE</text></g>' +
      '<g class="a-scan"><circle cx="200" cy="150" r="40" style="fill:rgba(79,195,247,.08);stroke:var(--pc);stroke-width:4"/><line x1="228" y1="178" x2="262" y2="212" style="stroke:var(--pc);stroke-width:9;stroke-linecap:round"/></g>'),
    end_cib: () => SCN(GROUND +
      '<g transform="translate(200,252) scale(2)"><path class="fill" d="M-30 -66h60l-6 -6h-48z"/><path class="fill" d="M-18 -72c0-14 36-14 36 0z"/>' +
      '<circle class="fill" cx="0" cy="-54" r="12"/><path class="fill" d="M-30 0l4-34c1-8 7-12 14-12h24c7 0 13 4 14 12l4 34z"/><path class="ln" d="M-6 -46l6 18 6-18"/></g>' +
      '<g class="a-pop d2"><rect x="250" y="120" width="70" height="40" rx="4" style="fill:rgba(180,140,255,.15);stroke:var(--violet);stroke-width:2"/><text x="266" y="146" style="font:700 14px var(--disp);letter-spacing:3px;fill:var(--violet)">CIB</text></g>' +
      OFFICER(70, 252, 1.2) + '<path class="ln2 a-type" d="M100 200C130 170 150 170 170 186" stroke-dasharray="4 4"/>'),
    end_resolved: () => SCN(GROUND +
      '<g><rect x="0" y="238" width="400" height="14" style="fill:var(--gold);opacity:.85" transform="rotate(3 200 245)"/>' +
      '<text x="30" y="249" transform="rotate(3 200 245)" style="font:700 9px var(--mono);letter-spacing:3px;fill:#1a1405">POLICE LINE · DO NOT CROSS · POLICE LINE · DO NOT CROSS</text></g>' +
      '<circle cx="200" cy="120" r="64" style="fill:rgba(63,185,80,.08);stroke:var(--ok);stroke-width:3"/><path class="ok a-type" d="M168 122l22 22 44-48" style="stroke-width:7"/>' +
      '<text class="a-pop d3" x="160" y="214" style="font:700 22px var(--disp);letter-spacing:6px;fill:var(--ok)">CODE 4</text>'),
    end_escalate: () => SCN(GROUND +
      '<path class="fill" d="M110 120l90-50 90 50z"/><rect class="fill" x="116" y="120" width="168" height="10"/>' +
      '<g class="fill"><rect x="128" y="134" width="16" height="96"/><rect x="164" y="134" width="16" height="96"/><rect x="220" y="134" width="16" height="96"/><rect x="256" y="134" width="16" height="96"/></g>' +
      '<rect class="fill" x="108" y="230" width="184" height="16"/><text class="txt-g" x="162" y="112" style="font-size:10px">CIB HQ</text>' +
      '<g class="a-up"><path d="M200 70l-18 22h12v26h12V92h12z" style="fill:var(--amber)"/></g>' +
      '<g class="a-up" style="animation-delay:.5s"><path d="M200 70l-18 22h12v26h12V92h12z" style="fill:var(--amber);opacity:.6"/></g>' +
      '<text class="txt" x="30" y="60" style="fill:var(--amber)">PATROL → CIB</text>'),
    end_complete: () => SCN(GROUND +
      '<g class="a-pop"><circle cx="140" cy="170" r="34" style="fill:none;stroke:#cfd6e2;stroke-width:8"/><circle cx="230" cy="170" r="34" style="fill:none;stroke:#cfd6e2;stroke-width:8"/>' +
      '<path d="M174 168h22" style="stroke:#cfd6e2;stroke-width:6;stroke-dasharray:5 3"/><rect x="128" y="126" width="24" height="16" style="fill:#cfd6e2"/><rect x="218" y="126" width="24" height="16" style="fill:#cfd6e2"/></g>' +
      '<g class="a-pop d2" transform="translate(300,90) rotate(35)"><rect class="fill" x="-34" y="-14" width="68" height="28" rx="4" style="stroke:var(--gold)"/><rect class="fill" x="-5" y="14" width="10" height="66" style="stroke:var(--gold)"/></g>' +
      '<text class="a-pop d3" x="88" y="80" style="font:700 20px var(--disp);letter-spacing:5px;fill:var(--ok)">CASE CLOSED</text>'),
    end_takeover: () => SCN(GROUND +
      '<rect class="fill" x="80" y="80" width="130" height="150" rx="6"/><rect x="80" y="80" width="130" height="34" rx="6" style="fill:var(--red);opacity:.85"/>' +
      '<text x="102" y="103" style="font:700 12px var(--mono);letter-spacing:2px;fill:#fff">DEADLINE</text>' +
      '<text x="108" y="184" style="font:700 56px var(--disp);fill:var(--red)">14</text><text class="txt-r" x="108" y="214" style="font-size:10px">DAYS · OVERDUE</text>' +
      '<g class="a-up"><path d="M268 140l-16 20h10v24h12v-24h10z" style="fill:var(--amber)"/></g>' +
      '<path class="fill" d="M240 104l28-16 28 16z"/><rect class="fill" x="242" y="104" width="52" height="30"/><text class="txt-g" x="252" y="124" style="font-size:9px">CIB</text>' +
      '<text class="txt" x="232" y="226" style="fill:var(--amber)">REPORT UP</text>'),
  }

  const sim = { path: [], hist: [], found: new Set(), timers: [], run: 0, lastNew: false, started: false }

  function simClearTimers () { sim.timers.forEach(clearTimeout); sim.timers = [] }
  function later (fn, ms) { const r = sim.run; sim.timers.push(setTimeout(() => { if (r === sim.run) fn() }, reduceMotion ? 0 : ms)) }
  const simClock = (step) => new Date(Date.UTC(2026, 10, 29, 14, 2 + step * 3)).toISOString().slice(11, 16)

  function logLineEl (step, who, text, kind) {
    const div = document.createElement('div')
    div.className = 'sim-line' + (kind ? ' ' + kind : '')
    div.innerHTML = '<span class="t">' + simClock(step) + '</span><span class="who">' + esc(who) + ':</span> <span class="msg">' + esc(text) + '</span>'
    return div
  }

  /** Rebuild the whole log at once (used after a language switch) */
  function renderLog () {
    const host = $('simLog')
    host.innerHTML = ''
    sim.hist.forEach((h) => {
      if (h.kind === 'node') (L(h.id).log || []).forEach((ln) => host.appendChild(logLineEl(h.step, ln[0], ln[1], ln[2])))
      else host.appendChild(logLineEl(h.step, t('decision'), L(h.id).c[h.i][0], 'dec'))
    })
    host.scrollTop = host.scrollHeight
  }

  function typeLog (step, lines, done) {
    const host = $('simLog')
    let i = 0
    const r = sim.run
    const nextLine = () => {
      if (r !== sim.run) return
      if (i >= lines.length) { done && done(); return }
      const [who, text, kind] = lines[i++]
      const div = logLineEl(step, who, '', kind)
      const msg = div.querySelector('.msg')
      const caret = document.createElement('span'); caret.className = 'sim-caret'; div.appendChild(caret)
      host.appendChild(div)
      host.scrollTop = host.scrollHeight
      if (reduceMotion) { msg.textContent = text; caret.remove(); nextLine(); return }
      let k = 0
      const tick = () => {
        if (r !== sim.run) return
        k += 2
        msg.textContent = text.slice(0, k)
        host.scrollTop = host.scrollHeight
        if (k < text.length) sim.timers.push(setTimeout(tick, 14))
        else { caret.remove(); sim.timers.push(setTimeout(nextLine, 240)) }
      }
      tick()
    }
    nextLine()
  }

  function renderScene (id) {
    const n = NODES[id]
    const tagCls = n.end ? 'end' : n.urgent ? 'urgent' : ''
    const tag = n.end ? t('sceneEnd') : n.urgent ? t('sceneUrgent') : t('sceneLive')
    $('simScene').innerHTML = '<div class="sim-scene-tag ' + tagCls + '">◉ ' + esc(tag) + ' · ' + esc(L(id).short) + '</div>' + SCENES[id]()
  }

  function goTo (id, fromId) {
    sim.path.push(id)
    const step = sim.path.length - 1
    sim.hist.push({ kind: 'node', id, step })
    updateMap(fromId ? fromId + '-' + id : null)
    drawNode(id, false)
  }

  function drawNode (id, instant) {
    const n = NODES[id], tx = L(id)
    const step = sim.path.length
    renderScene(id)
    $('simStamp').hidden = true
    let html = '<div class="sim-step-no' + (n.end ? ' end' : n.urgent ? ' urgent' : '') + '">' + (n.end ? t('outcome') : t('step', { n: String(step).padStart(2, '0') })) + '</div>' +
      '<div class="sim-node-title">' + esc(tx.title) + '</div>' +
      '<div class="sim-node-text">' + esc(tx.text) + '</div>'
    if (n.clock) {
      html += '<div class="sim-clock"><div class="sim-ring"><svg viewBox="0 0 90 90"><circle class="bg" cx="45" cy="45" r="38"/>' +
        '<circle class="fg" id="simRingFg" cx="45" cy="45" r="38" stroke-dasharray="238.8" stroke-dashoffset="238.8"/></svg>' +
        '<div class="sim-ring-num"><span id="simDay">0</span><small>' + t('days') + '</small></div></div>' +
        '<div class="sim-clock-txt">' + t('clockTxt') + '</div></div>'
    }
    html += '<div id="simAction"></div>'
    const card = $('simCard')
    card.innerHTML = html
    card.classList.remove('enter'); void card.offsetWidth; card.classList.add('enter')

    const after = () => {
      if (n.clock) runClock(instant, () => showChoices(id))
      else if (n.go) showChoices(id)
      else if (n.end) showEnd(id, instant)
      else autoNext(id)
    }
    if (instant) { renderLog(); after() } else typeLog(sim.path.length - 1, tx.log || [], after)
  }

  function runClock (instant, done) {
    const fg = $('simRingFg'), day = $('simDay')
    const set = (d) => {
      if (day) day.textContent = d
      if (fg) { fg.style.strokeDashoffset = String(238.8 * (1 - d / 14)); fg.classList.toggle('late', d >= 12) }
    }
    if (instant) { set(14); done(); return }
    let d = 0
    const step = () => { d++; set(d); if (d < 14) later(step, 140); else later(done, 300) }
    later(step, 250)
  }

  function showChoices (id) {
    const n = NODES[id], tx = L(id)
    const box = $('simAction')
    box.innerHTML = '<div class="sim-q">' + esc(tx.q) + '</div><div class="sim-choices">' +
      tx.c.map((c, i) => '<button class="sim-choice" type="button" data-i="' + i + '"><span class="k">' + 'AB'[i] + '</span><span>' + esc(c[0]) + (c[1] ? '<small>' + esc(c[1]) + '</small>' : '') + '</span></button>').join('') +
      '</div>'
    box.querySelectorAll('.sim-choice').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        if (btn.disabled) return
        const i = Number(btn.dataset.i)
        const r = btn.getBoundingClientRect()
        const rip = document.createElement('span')
        rip.className = 'rip'
        const size = Math.max(r.width, r.height)
        rip.style.width = rip.style.height = size + 'px'
        rip.style.left = (e.clientX - r.left - size / 2) + 'px'
        rip.style.top = (e.clientY - r.top - size / 2) + 'px'
        btn.appendChild(rip)
        box.querySelectorAll('.sim-choice').forEach((b) => { b.disabled = true; b.classList.add(b === btn ? 'picked' : 'dropped') })
        const step = sim.path.length - 1
        sim.hist.push({ kind: 'dec', id, i, step })
        const host = $('simLog')
        host.appendChild(logLineEl(step, t('decision'), tx.c[i][0], 'dec'))
        host.scrollTop = host.scrollHeight
        later(() => goTo(n.go[i], id), 380)
      })
    })
  }

  function autoNext (id) {
    const n = NODES[id]
    const box = $('simAction')
    box.innerHTML = '<div class="sim-auto"><i style="--dur:1.9s"></i></div>' +
      '<div class="sim-next"><button class="pc-btn pc-btn-ghost pc-btn-sm" type="button" id="simSkip">' + t('cont') + '</button></div>'
    let gone = false
    const r = sim.run
    const go = () => { if (gone || r !== sim.run) return; gone = true; goTo(n.next, id) }
    $('simSkip').addEventListener('click', go)
    later(go, 1900)
  }

  function showEnd (id, instant) {
    const n = NODES[id], tx = L(id)
    if (!instant) { sim.lastNew = !sim.found.has(id); sim.found.add(id) }
    updateMap()
    $('simOutcomes').textContent = t('simOutcomes', { a: sim.found.size })
    const st = $('simStamp')
    st.className = 'sim-stamp' + (n.stampCls ? ' ' + n.stampCls : '')
    st.textContent = tx.stamp
    st.hidden = false
    const all = sim.found.size === ENDINGS.length
    $('simAction').innerHTML =
      '<div class="sim-found">' + ENDINGS.map((e) => '<span class="' + (sim.found.has(e) ? 'got' : '') + '">' + esc(sim.found.has(e) ? L(e).short : '???') + '</span>').join('') + '</div>' +
      (all ? '<div class="sim-q" style="color:var(--ok);">' + t('allEnds') + '</div>' : sim.lastNew ? '<div class="sim-q">' + t('newEnd') + '</div>' : '') +
      '<div class="sim-end-actions"><button class="pc-btn pc-btn-primary pc-btn-sm" type="button" id="simAgain">' + t('tryAnother') + '</button></div>'
    $('simAgain').addEventListener('click', simStart)
  }

  function simStart () {
    simClearTimers()
    sim.run++
    sim.started = true
    sim.path = []
    sim.hist = []
    $('simLog').innerHTML = ''
    $('simStamp').hidden = true
    buildMap()
    $('simOutcomes').textContent = t('simOutcomes', { a: sim.found.size })
    goTo('call', null)
  }

  /** After a language switch: redraw everything in the new language, no re-typing */
  function simRedraw () {
    buildMap()
    $('simOutcomes').textContent = t('simOutcomes', { a: sim.found.size })
    if (!sim.started || !sim.path.length) return
    simClearTimers()
    sim.run++
    // a decision that was clicked but not yet followed: undo it so it can be picked again
    const cur = sim.path[sim.path.length - 1]
    while (sim.hist.length && sim.hist[sim.hist.length - 1].kind === 'dec' && sim.hist[sim.hist.length - 1].id === cur) sim.hist.pop()
    updateMap()
    drawNode(cur, true)
  }

  function simInit () {
    $('simRestart').addEventListener('click', simStart)
    buildMap()
    $('simOutcomes').textContent = t('simOutcomes', { a: 0 })
    renderScene('call')
    const el = $('sim')
    if (!('IntersectionObserver' in window)) { simStart(); return }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { io.disconnect(); simStart() }
    }, { threshold: 0.25 })
    io.observe(el)
  }

  // ════════════════════ EVENTS ════════════════════
  function bind () {
    $('logoutBtn').addEventListener('click', function () { this.disabled = true; PortalAuth.logout() })
    $('pcLang').addEventListener('click', (e) => { const b = e.target.closest('[data-lang]'); if (b) setLang(b.dataset.lang) })

    document.addEventListener('click', (e) => { if (e.target.closest('[data-register]')) openRegister() })

    document.querySelectorAll('.pc-modal').forEach((m) => {
      m.addEventListener('click', (e) => {
        if (e.target === m || e.target.closest('[data-close]')) closeModal(m.id)
      })
    })
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') document.querySelectorAll('.pc-modal.open').forEach((m) => closeModal(m.id))
    })

    $('pcTabs').addEventListener('click', (e) => {
      const b = e.target.closest('[data-view]')
      if (!b) return
      document.querySelectorAll('.pc-tab').forEach((tb) => {
        const on = tb === b
        tb.classList.toggle('active', on)
        tb.setAttribute('aria-selected', on ? 'true' : 'false')
      })
      $('viewProgramme').hidden = b.dataset.view !== 'programme'
      $('viewAdmin').hidden = b.dataset.view !== 'admin'
    })

    $('pcFilters').addEventListener('click', (e) => {
      const b = e.target.closest('[data-filter]')
      if (!b) return
      state.admin.filter = b.dataset.filter
      renderAdmin()
    })
    $('pcSearch').addEventListener('input', function () { state.admin.search = this.value; renderAdmin() })
    $('pcRefresh').addEventListener('click', function () {
      const btn = this
      withLoading(btn, t('loading'), () => loadAdmin(false).catch((e) => toast(e.message, 'error')))
        .then(() => { btn.innerHTML = '↻ <span data-i18n="refresh">' + t('refresh') + '</span>' })
    })

    $('pcRows').addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]')
      if (!b || b.disabled || state.busy) return
      const r = rowById(b.dataset.id)
      if (!r) return
      if (b.dataset.act === 'view') openDetails(r)
      else if (b.dataset.act === 'approve') openApprove(r)
      else if (b.dataset.act === 'reject') openReject(r)
      else if (b.dataset.act === 'delete') openDelete(r)
    })

    $('appConfirm').addEventListener('click', () => decide('approve'))
    $('rejConfirm').addEventListener('click', () => decide('reject'))
    $('delConfirm').addEventListener('click', doDelete)
    $('delAck').addEventListener('change', function () { $('delConfirm').disabled = !this.checked })
    $('rejReason').addEventListener('input', function () { $('rejCount').textContent = this.value.length })
  }

  applyStatic()
  bind()
  simInit()

  PortalAuth.init({
    badgeEls: [],
    nameEls: ['badgeDisplay'],
    clockEl: 'liveClock',
    onReady: function () { loadMe() },
  })
})()
