'use strict';

(function () {
  const appEl = document.getElementById('app');

  const store = {
    config: null,
    state: null,
    activePlanetId: null,
    tab: 'overview', // overview, system, buildings, defenses, shipyard, research, fleet, galaxy, reports, comms, factions, menu
    notice: null,    // { type: 'ok'|'error'|'info', text: '' }
    authStep: 'choose',   // 'choose' | 'form'
    authChoice: null,     // 'account' | 'free'
    authMode: 'register', // 'register' | 'login'
    menuSubTab: 'settings', // 'settings' | 'guide'
    showDeleteConfirm: false,
    // Data tab tambahan
    galaxySystems: [],
    viewedSystem: null,
    conquestData: null,
    selectedSectorId: 'S22',
    mapView: { cx: 650, cy: 430, zoom: 1.0 },
    reports: [],
    selectedReportId: null,
    commsChannel: 'global',
    commsMessages: [],
    factionsData: null,
    factionDraft: {
      colorR: 80, colorG: 180, colorB: 255,
      banner: { shape: 'shield', pattern: 'stripe', emblem: 'star', accentR: 255, accentG: 220, accentB: 110 }
    },
    // Pra-isi form armada
    fleetDraft: {
      targetPlanetId: null,
      targetLabel: '',
      missionType: 'attack',
      ships: {},
      cargo: { metal: 0, crystal: 0, deut: 0 },
    },
    lastSyncAt: Date.now(),
    syncingTimer: false,
  };

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmt(n) {
    const num = Math.floor(Number(n) || 0);
    return num.toLocaleString('id-ID');
  }

  function fmtSec(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    if (h > 0) return `${h}j ${String(m).padStart(2, '0')}m ${String(r).padStart(2, '0')}d`;
    if (m > 0) return `${m}m ${String(r).padStart(2, '0')}d`;
    return `${r}d`;
  }

  function fmtDate(ts) {
    const d = new Date(ts);
    return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) +
      ' ' + d.toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit' });
  }

  function getSavedToken() {
    try { return localStorage.getItem('af_token') || ''; } catch { return ''; }
  }

  function setSavedToken(tok) {
    try {
      if (tok) localStorage.setItem('af_token', tok);
      else localStorage.removeItem('af_token');
    } catch { /* abaikan */ }
  }

  async function api(path, opts = {}) {
    const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
    const tok = getSavedToken();
    if (tok) headers['x-session-token'] = tok;

    const res = await fetch(path, {
      method: opts.method || 'GET',
      headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      credentials: 'same-origin',
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401 && store.state) {
        store.state = null;
        setSavedToken('');
        render();
      }
      throw new Error(data.error || `Gagal (${res.status})`);
    }
    return data;
  }

  function setNotice(type, text) {
    store.notice = { type, text };
  }

  function clearNotice() {
    store.notice = null;
  }

  function applyState(stateData) {
    store.state = stateData;
    store.lastSyncAt = Date.now();
    if (stateData && stateData.activePlanet) {
      store.activePlanetId = stateData.activePlanet.id;
    }
  }

  async function refreshState(planetId = store.activePlanetId) {
    const q = planetId ? `?planetId=${planetId}` : '';
    const st = await api('/api/state' + q);
    applyState(st);
  }

  async function switchTab(tab) {
    clearNotice();
    store.tab = tab;
    try {
      await refreshState();
      if (tab === 'galaxy') {
        const g = await api('/api/galaxy');
        store.galaxySystems = g.systems || [];
        store.viewedSystem = null;
      } else if (tab === 'system' && store.state.mySystem) {
        const sys = await api(`/api/system/${store.state.mySystem.id}`);
        store.viewedSystem = sys;
      } else if (tab === 'reports') {
        const rep = await api('/api/reports');
        store.reports = rep.reports || [];
        if (store.state.unreadReports > 0) {
          await api('/api/reports/read', { method: 'POST' });
          store.state.unreadReports = 0;
        }
      } else if (tab === 'comms') {
        const c = await api(`/api/comms?channel=${store.commsChannel}`);
        store.commsMessages = c.messages || [];
      } else if (tab === 'conquest') {
        store.conquestData = await api('/api/conquest');
      } else if (tab === 'factions') {
        store.factionsData = await api('/api/factions');
        const myFac = store.state && store.state.user && store.state.user.faction;
        if (myFac) {
          store.factionDraft = {
            colorR: myFac.colorR,
            colorG: myFac.colorG,
            colorB: myFac.colorB,
            banner: { ...myFac.banner },
          };
        }
      }
    } catch (e) {
      setNotice('error', e.message);
    }
    render();
  }

  // Hitung sumber daya real-time secara lokal (tanpa mengganggu input)
  function getLiveResources() {
    const st = store.state;
    const p = st && st.activePlanet;
    if (!p) return { metal: 0, crystal: 0, deut: 0, credits: 0, antimatter: 0 };
    const elapsedSec = Math.max(0, (Date.now() - store.lastSyncAt) / 1000);
    let m = p.metalFloat;
    let c = p.crystalFloat;
    let d = p.deutFloat;
    if (m < p.storage.metal) m = Math.min(p.storage.metal, m + (p.ratesPerHour.metal / 3600) * elapsedSec);
    if (c < p.storage.crystal) c = Math.min(p.storage.crystal, c + (p.ratesPerHour.crystal / 3600) * elapsedSec);
    if (d < p.storage.deut) d = Math.min(p.storage.deut, d + (p.ratesPerHour.deut / 3600) * elapsedSec);

    const inc = (st.user && st.user.conquestIncome) || { creditsPerDay: 0, antimatterPerDay: 0 };
    const credits = Math.floor((st.user.creditsFloat || 0) + (inc.creditsPerDay / 86400) * elapsedSec);
    const antimatter = Math.floor((st.user.antimatterFloat || 0) + (inc.antimatterPerDay / 86400) * elapsedSec);
    return { metal: Math.floor(m), crystal: Math.floor(c), deut: Math.floor(d), credits, antimatter };
  }

  // Ticker 1 detik: hanya memperbarui angka teks & timer hitung mundur (tanpa animasi)
  setInterval(async () => {
    if (!store.state || !store.state.activePlanet) return;
    const live = getLiveResources();
    const mEl = document.getElementById('res-metal');
    const cEl = document.getElementById('res-crystal');
    const dEl = document.getElementById('res-deut');
    const crEl = document.getElementById('res-credits');
    const amEl = document.getElementById('res-antimatter');
    if (mEl) mEl.textContent = fmt(live.metal);
    if (cEl) cEl.textContent = fmt(live.crystal);
    if (dEl) dEl.textContent = fmt(live.deut);
    if (crEl) crEl.textContent = fmt(live.credits);
    if (amEl) amEl.textContent = fmt(live.antimatter);

    let needSync = false;
    const now = Date.now();
    document.querySelectorAll('[data-countdown]').forEach(el => {
      const targetTs = Number(el.getAttribute('data-countdown'));
      const leftSec = Math.ceil((targetTs - now) / 1000);
      if (leftSec <= 0) {
        el.textContent = 'Selesai...';
        needSync = true;
      } else {
        el.textContent = fmtSec(leftSec);
      }
    });

    if (needSync && !store.syncingTimer) {
      store.syncingTimer = true;
      try {
        await refreshState();
        if (store.tab === 'reports') {
          const rep = await api('/api/reports');
          store.reports = rep.reports || [];
        }
        render();
      } catch { /* abaikan */ }
      store.syncingTimer = false;
    }
  }, 1000);

  // ============================================================
  // RENDER HALAMAN MASUK / DAFTAR (2 PILIHAN -> BUAT NAMA & SANDI)
  // ============================================================
  function renderAuth() {
    const rulesHtml = `
      <div class="sec-title">ATURAN &amp; KONSEP PERMAINAN</div>
      <div class="tbl-wrap">
        <table>
          <tr><th>Prinsip</th><th>Keterangan</th></tr>
          <tr><td class="c-green"><b>100% Tanpa Pay-to-Win</b></td><td>Tidak ada mata uang premium, VIP, toko berbayar, atau percepatan bayar. Semua murni ekonomi &amp; strategi.</td></tr>
          <tr><td class="c-cyan"><b>Tanpa Sistem Rank</b></td><td>Tidak ada papan peringkat global. Fokus membangun sistem bintangmu, berdagang, atau menyerang sesuai gaya mainmu.</td></tr>
          <tr><td class="c-amber"><b>1 Sistem, 7 Planet</b></td><td>Setiap pemain mendapat 1 Sistem Bintang pribadi berisi 7 planet untuk dikolonisasi dan dibangun bergaya COC.</td></tr>
          <tr><td class="c-metal"><b>Level Tak Terbatas</b></td><td>Level Komandan, Bangunan, dan Riset dapat terus bertumbuh selamanya tanpa batas maksimum.</td></tr>
          <tr><td class="c-crystal"><b>Armada Tak Terbatas</b></td><td>18 versi kapal + 5 turret pertahanan (Stat Hull, Shield, Damage berskala 5–900 ala Astro Empires / Orbitarion).</td></tr>
        </table>
      </div>
    `;

    // LANGKAH 1: PILIH METODE LOG-IN
    if (store.authStep === 'choose' || !store.authChoice) {
      appEl.innerHTML = `
        <div class="auth-wrap">
          <div class="topbar">
            <div class="brand">ASTRAFRONT // SPACE TEXT MMO</div>
            <div class="sub-badge">Strategi Luar Angkasa Berbasis Teks · Desktop &amp; Mobile · Tanpa Animasi</div>
          </div>

          ${store.notice ? `<div class="notice ${store.notice.type}">${esc(store.notice.text)}</div>` : ''}

          <div class="sec-title">PILIH CARA MASUK KE GALAKSI</div>
          <div class="tbl-wrap">
            <table>
              <tr>
                <th style="width:50%">Pilihan 1 — Log-in Menggunakan Akun</th>
                <th style="width:50%">Pilihan 2 — Main Gratis (30 Hari)</th>
              </tr>
              <tr>
                <td style="vertical-align:top">
                  <div class="c-green"><b>Akun Permanen (Email + Sandi)</b></div>
                  <div class="small" style="margin:6px 0">
                    Mendaftar atau masuk menggunakan <b>Email</b>, <b>Nama Komandan</b>, dan <b>Kata Sandi</b>.<br><br>
                    • Progres tersimpan <b>permanen</b>.<br>
                    • Tidak akan terhapus walau lama tidak log-in.
                  </div>
                  <div class="center" style="margin-top:8px">
                    <button class="btn btn-ok" id="btn-choose-account" style="width:100%; padding:7px">
                      Pilih: Log-in Menggunakan Akun
                    </button>
                  </div>
                </td>
                <td style="vertical-align:top">
                  <div class="c-amber"><b>Main Gratis (Nama Komandan + Sandi)</b></div>
                  <div class="small" style="margin:6px 0">
                    Langsung main tanpa email — cukup buat <b>Nama Komandan</b> dan <b>Kata Sandi</b>.<br><br>
                    <span class="c-red"><b>PERINGATAN:</b> Jika tidak log-in selama <b>30 hari</b> berturut-turut, seluruh progres permainan akan <b>dihapus otomatis</b>.</span>
                  </div>
                  <div class="center" style="margin-top:8px">
                    <button class="btn" id="btn-choose-free" style="width:100%; padding:7px">
                      Pilih: Main Gratis (Tanpa Email)
                    </button>
                  </div>
                </td>
              </tr>
            </table>
          </div>

          ${rulesHtml}
        </div>
      `;

      document.getElementById('btn-choose-account').onclick = () => {
        store.authChoice = 'account';
        store.authStep = 'form';
        store.authMode = 'register';
        clearNotice();
        render();
      };
      document.getElementById('btn-choose-free').onclick = () => {
        store.authChoice = 'free';
        store.authStep = 'form';
        store.authMode = 'register';
        clearNotice();
        render();
      };
      return;
    }

    // LANGKAH 2: FORM BUAT NAMA KOMANDAN & SANDI (ATAU MASUK)
    const isAccount = store.authChoice === 'account';
    const isReg = store.authMode === 'register';

    const titleText = isAccount
      ? (isReg ? 'AKUN PERMANEN — BUAT AKUN, NAMA KOMANDAN & SANDI' : 'AKUN PERMANEN — MASUK KE AKUN')
      : (isReg ? 'MAIN GRATIS — BUAT NAMA KOMANDAN & SANDI' : 'MAIN GRATIS — MASUK KOMANDAN');

    const freeWarningHtml = !isAccount ? `
      <div class="warn-box">
        <b>Mode Main Gratis:</b> Cukup gunakan Nama Komandan dan Kata Sandi (tanpa email).
        <b>Peringatan:</b> Apabila tidak log-in selama <b>30 hari</b> berturut-turut, seluruh sistem bintang dan progres permainan akan dihapus otomatis.
      </div>
    ` : '';

    const emailRow = isAccount ? `
      <tr>
        <th style="width:38%">${isReg ? 'Email Akun' : 'Email / Nama Komandan'}</th>
        <td><input type="text" id="auth-email" placeholder="${isReg ? 'contoh@email.com' : 'Email atau Nama Komandan'}" style="width:100%" autocomplete="email"></td>
      </tr>
    ` : '';

    const userRow = (isReg || !isAccount) ? `
      <tr>
        <th style="width:38%">Nama Komandan</th>
        <td><input type="text" id="auth-user" placeholder="3-20 huruf/angka/_/-" style="width:100%" autocomplete="username"></td>
      </tr>
    ` : '';

    appEl.innerHTML = `
      <div class="auth-wrap">
        <div class="topbar">
          <div class="brand">ASTRAFRONT // SPACE TEXT MMO</div>
          <div class="sub-badge">Strategi Luar Angkasa Berbasis Teks · Desktop &amp; Mobile · Tanpa Animasi</div>
        </div>

        <div class="box">
          <button class="btn btn-sm" id="btn-auth-back">← Kembali ke Pilihan Log-in</button>
          <span class="small c-muted" style="margin-left:8px">
            Metode aktif: <b class="${isAccount ? 'c-green' : 'c-amber'}">${isAccount ? 'Pilihan 1 (Akun Permanen)' : 'Pilihan 2 (Main Gratis 30 Hari)'}</b>
          </span>
        </div>

        ${freeWarningHtml}
        ${store.notice ? `<div class="notice ${store.notice.type}">${esc(store.notice.text)}</div>` : ''}

        <div class="sec-title">${titleText}</div>
        <div class="tbl-wrap">
          <table>
            <tr>
              <td colspan="2" class="center">
                <button class="btn ${isReg ? 'btn-ok' : ''}" id="btn-mode-reg">Buat Baru (Daftar)</button>
                <button class="btn ${!isReg ? 'btn-ok' : ''}" id="btn-mode-login">Sudah Punya (Masuk)</button>
              </td>
            </tr>
            ${emailRow}
            ${userRow}
            <tr>
              <th>Kata Sandi</th>
              <td><input type="password" id="auth-pass" placeholder="Min. 4 karakter" style="width:100%" autocomplete="${isReg ? 'new-password' : 'current-password'}"></td>
            </tr>
            <tr>
              <td colspan="2" class="center">
                <button class="btn btn-ok" id="btn-auth-submit" style="padding:6px 18px">
                  ${isReg ? 'Buat Sistem Bintang &amp; Mulai' : 'Masuk ke Galaksi'}
                </button>
              </td>
            </tr>
          </table>
        </div>

        ${rulesHtml}
      </div>
    `;

    document.getElementById('btn-auth-back').onclick = () => {
      store.authStep = 'choose';
      store.authChoice = null;
      clearNotice();
      render();
    };
    document.getElementById('btn-mode-login').onclick = () => { store.authMode = 'login'; clearNotice(); render(); };
    document.getElementById('btn-mode-reg').onclick = () => { store.authMode = 'register'; clearNotice(); render(); };

    const submit = async () => {
      const emailEl = document.getElementById('auth-email');
      const userEl = document.getElementById('auth-user');
      const email = emailEl ? emailEl.value.trim() : '';
      const username = userEl ? userEl.value.trim() : '';
      const password = document.getElementById('auth-pass').value;
      clearNotice();
      try {
        let res;
        if (isReg) {
          res = await api('/api/register', {
            method: 'POST',
            body: { accountType: store.authChoice, email, username, password },
          });
        } else {
          res = await api('/api/login', {
            method: 'POST',
            body: { loginType: store.authChoice, identifier: isAccount ? email : username, password },
          });
        }
        if (res.token) setSavedToken(res.token);
        applyState(res.state);
        store.tab = 'overview';
        store.showDeleteConfirm = false;
        render();
      } catch (e) {
        setNotice('error', e.message);
        render();
      }
    };

    document.getElementById('btn-auth-submit').onclick = submit;
    document.getElementById('auth-pass').onkeydown = (ev) => { if (ev.key === 'Enter') submit(); };
  }

  // ============================================================
  // RENDER BANNER ALIANSI CUSTOM (STATIS SVG, TANPA ANIMASI)
  // ============================================================
  function renderFactionBannerSvg(colorCss, banner, size = 48) {
    const b = banner || { shape: 'shield', pattern: 'stripe', emblem: 'star', accentR: 255, accentG: 220, accentB: 110 };
    const acc = `rgb(${b.accentR ?? 255}, ${b.accentG ?? 220}, ${b.accentB ?? 110})`;
    const uid = 'bn_' + Math.random().toString(36).slice(2, 8);

    const shapeMap = {
      shield:  `<path d="M12,6 L52,6 L52,32 Q52,50 32,59 Q12,50 12,32 Z"/>`,
      hexagon: `<polygon points="32,4 56,18 56,46 32,60 8,46 8,18"/>`,
      diamond: `<polygon points="32,4 58,32 32,60 6,32"/>`,
      crest:   `<polygon points="10,6 54,6 54,48 32,60 10,48"/>`,
    };
    const shapeEl = shapeMap[b.shape] || shapeMap.shield;

    const patternMap = {
      solid:   '',
      stripe:  `<rect x="26" y="0" width="12" height="64" fill="${acc}" opacity="0.32"/>`,
      split:   `<rect x="32" y="0" width="32" height="64" fill="#000000" opacity="0.35"/>`,
      cross:   `<rect x="27" y="0" width="10" height="64" fill="${acc}" opacity="0.32"/><rect x="0" y="25" width="64" height="10" fill="${acc}" opacity="0.32"/>`,
      chevron: `<polygon points="0,38 32,20 64,38 64,48 32,30 0,48" fill="${acc}" opacity="0.35"/>`,
    };
    const patEl = patternMap[b.pattern] || '';

    const emblemMap = {
      star:   `<polygon points="32,16 36,26 47,26 38,33 41,44 32,37 23,44 26,33 17,26 28,26" fill="${acc}"/>`,
      sword:  `<polygon points="32,14 35,36 42,36 42,40 34,40 34,48 30,48 30,40 22,40 22,36 29,36" fill="${acc}"/>`,
      crown:  `<polygon points="18,42 16,24 25,31 32,20 39,31 48,24 46,42" fill="${acc}"/>`,
      planet: `<circle cx="32" cy="31" r="9" fill="${acc}"/><ellipse cx="32" cy="31" rx="16" ry="5" transform="rotate(-18 32 31)" fill="none" stroke="${acc}" stroke-width="2.5"/>`,
      skull:  `<circle cx="32" cy="27" r="10" fill="${acc}"/><rect x="26" y="34" width="12" height="7" rx="2" fill="${acc}"/><circle cx="28" cy="27" r="2.3" fill="#08101c"/><circle cx="36" cy="27" r="2.3" fill="#08101c"/>`,
      void:   `<circle cx="32" cy="31" r="11" fill="none" stroke="${acc}" stroke-width="3.5"/><circle cx="32" cy="31" r="4" fill="${acc}"/>`,
      wing:   `<path d="M32,42 L15,22 L27,26 L32,17 L37,26 L49,22 Z" fill="${acc}"/>`,
    };
    const embEl = emblemMap[b.emblem] || emblemMap.star;

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64" class="banner-wrap">
      <defs><clipPath id="${uid}">${shapeEl}</clipPath></defs>
      <g clip-path="url(#${uid})">
        <rect width="64" height="64" fill="${colorCss}"/>
        ${patEl}
        ${embEl}
      </g>
      <g fill="none" stroke="${acc}" stroke-width="2.4">${shapeEl}</g>
    </svg>`;
  }

  // ============================================================
  // TOPBAR & NAVIGASI UTAMA
  // ============================================================
  function renderShell(contentHtml) {
    const st = store.state;
    const p = st.activePlanet;
    const live = getLiveResources();
    const energyNet = p.energy.produced - p.energy.consumed;
    const inc = st.user.conquestIncome || { creditsPerDay: 0, antimatterPerDay: 0, controlledCount: 0 };

    const planetOptions = st.ownedPlanets.map(op =>
      `<option value="${op.id}" ${op.id === p.id ? 'selected' : ''}>${esc(op.name)} ${esc(op.coords)}${op.isHomeworld ? ' *' : ''}</option>`
    ).join('');

    const tabs = [
      ['overview', 'Ikhtisar'],
      ['system', 'Sistem'],
      ['buildings', 'Bangunan'],
      ['defenses', 'Pertahanan'],
      ['shipyard', 'Galangan Kapal'],
      ['research', 'Riset'],
      ['fleet', 'Armada'],
      ['conquest', 'Penaklukan'],
      ['shop', 'Toko Kredit'],
      ['voidlab', 'Lab The Void'],
      ['galaxy', 'Galaksi'],
      ['reports', `Laporan${st.unreadReports > 0 ? ` (${st.unreadReports})` : ''}`],
      ['comms', 'Komunikasi'],
      ['factions', 'Aliansi'],
      ['menu', 'Menu'],
    ];

    const facBadge = st.user.faction
      ? ` <span style="color:${esc(st.user.faction.colorCss)}; font-weight:bold">[${esc(st.user.faction.tag)}]</span>`
      : '';

    appEl.innerHTML = `
      <div class="topbar">
        <div class="topbar-row">
          <div>
            <span class="brand">ASTRAFRONT</span>
            <span class="sub-badge">
              | Komandan: <b>${esc(st.user.username)}</b>${facBadge}
              | Lv.<b class="c-amber">${st.user.level}</b> (${fmt(st.user.currentXp)}/${fmt(st.user.nextXp)} XP)
              | Online: ${st.statsSummary.onlinePlayers}/${st.statsSummary.totalPlayers}
            </span>
          </div>
          <div class="inline-form">
            <label class="small c-muted">Planet:</label>
            <select id="planet-select">${planetOptions}</select>
            <button class="btn btn-sm" id="btn-refresh">Segarkan</button>
            <button class="btn btn-sm" id="btn-open-menu">Menu</button>
          </div>
        </div>
        <div class="res-bar">
          <div class="res-item c-metal">Metal: <b id="res-metal">${fmt(live.metal)}</b> / ${fmt(p.storage.metal)} <span class="small c-muted">(+${fmt(p.ratesPerHour.metal)}/j)</span></div>
          <div class="res-item c-crystal">Kristal: <b id="res-crystal">${fmt(live.crystal)}</b> / ${fmt(p.storage.crystal)} <span class="small c-muted">(+${fmt(p.ratesPerHour.crystal)}/j)</span></div>
          <div class="res-item c-deut">Deuterium: <b id="res-deut">${fmt(live.deut)}</b> / ${fmt(p.storage.deut)} <span class="small c-muted">(+${fmt(p.ratesPerHour.deut)}/j)</span></div>
          <div class="res-item ${energyNet < 0 ? 'c-red' : 'c-energy'}">Energi: <b>${energyNet >= 0 ? '+' : ''}${fmt(energyNet)}</b> <span class="small">(${p.energy.efficiencyPct}%)</span></div>
          <div class="res-item c-amber">Kredit: <b id="res-credits">${fmt(live.credits)}</b> <span class="small c-muted">(+${fmt(inc.creditsPerDay)}/hari)</span></div>
          <div class="res-item c-void">Antimateri: <b id="res-antimatter">${fmt(live.antimatter)}</b> <span class="small c-muted">(+${fmt(inc.antimatterPerDay)}/hari)</span></div>
        </div>
      </div>

      <div class="nav">
        ${tabs.map(([id, label]) =>
          `<button data-tab="${id}" class="${store.tab === id ? 'active' : ''}">${label}</button>`
        ).join('')}
      </div>

      ${store.notice ? `<div class="notice ${store.notice.type}">${esc(store.notice.text)}</div>` : ''}

      <div id="view-content">${contentHtml}</div>

      <div class="footer">
        ASTRAFRONT · Tanpa Pay-to-Win · Tanpa Rank · Level &amp; Armada Tak Terbatas · Stat 5-900 · UI Tabel Ringan Tanpa Animasi
      </div>
    `;

    document.getElementById('planet-select').onchange = async (ev) => {
      store.activePlanetId = Number(ev.target.value);
      clearNotice();
      await refreshState(store.activePlanetId);
      render();
    };

    document.getElementById('btn-refresh').onclick = () => switchTab(store.tab);

    document.getElementById('btn-open-menu').onclick = () => {
      store.menuSubTab = 'settings';
      store.showDeleteConfirm = false;
      switchTab('menu');
    };

    document.querySelectorAll('.nav button[data-tab]').forEach(btn => {
      btn.onclick = () => {
        const t = btn.getAttribute('data-tab');
        if (t === 'menu') store.showDeleteConfirm = false;
        switchTab(t);
      };
    });
  }

  // ============================================================
  // TAB 1: IKHTISAR (OVERVIEW)
  // ============================================================
  function renderOverview() {
    const st = store.state;
    const p = st.activePlanet;
    const cfg = store.config;
    const now = Date.now();
    const shieldLeft = p.shieldUntil > now ? fmtSec((p.shieldUntil - now) / 1000) : null;

    // Antrean aktif
    const queueRows = [];
    if (p.buildQueue) {
      const bName = cfg.BUILDINGS[p.buildQueue.buildingId]?.name || p.buildQueue.buildingId;
      queueRows.push(`
        <tr>
          <td>Bangunan</td>
          <td>${esc(bName)} → Lv.${p.buildQueue.targetLevel}</td>
          <td class="num" data-countdown="${p.buildQueue.finishAt}">${fmtSec((p.buildQueue.finishAt - now) / 1000)}</td>
          <td class="center"><button class="btn btn-sm btn-danger" id="btn-cancel-build">Batal (80%)</button></td>
        </tr>
      `);
    }
    if (st.activeResearch) {
      const rName = cfg.RESEARCHES[st.activeResearch.researchId]?.name || st.activeResearch.researchId;
      queueRows.push(`
        <tr>
          <td>Riset Global</td>
          <td>${esc(rName)} → Lv.${st.activeResearch.targetLevel}</td>
          <td class="num" data-countdown="${st.activeResearch.finishAt}">${fmtSec((st.activeResearch.finishAt - now) / 1000)}</td>
          <td class="center c-muted">Berjalan</td>
        </tr>
      `);
    }
    if (p.shipQueue.length > 0) {
      const sq = p.shipQueue[0];
      const sName = cfg.SHIPS[sq.unitId]?.name || sq.unitId;
      const nextDone = sq.startedAt + sq.secPerUnit * 1000;
      const totalRemain = p.shipQueue.reduce((s, q) => s + q.remaining, 0);
      queueRows.push(`
        <tr>
          <td>Galangan Kapal</td>
          <td>${esc(sName)} (sisa ${fmt(sq.remaining)} unit, total antrean ${fmt(totalRemain)})</td>
          <td class="num" data-countdown="${nextDone}">${fmtSec((nextDone - now) / 1000)}</td>
          <td class="center c-muted">/unit</td>
        </tr>
      `);
    }
    if (p.defQueue.length > 0) {
      const dq = p.defQueue[0];
      const dName = cfg.DEFENSES[dq.unitId]?.name || dq.unitId;
      const nextDone = dq.startedAt + dq.secPerUnit * 1000;
      const totalRemain = p.defQueue.reduce((s, q) => s + q.remaining, 0);
      queueRows.push(`
        <tr>
          <td>Pertahanan</td>
          <td>${esc(dName)} (sisa ${fmt(dq.remaining)} unit, total antrean ${fmt(totalRemain)})</td>
          <td class="num" data-countdown="${nextDone}">${fmtSec((nextDone - now) / 1000)}</td>
          <td class="center c-muted">/unit</td>
        </tr>
      `);
    }

    // Misi aktif
    const missionRows = st.missions.map(m => {
      const totalShips = Object.values(m.ships || {}).reduce((a, b) => a + b, 0);
      const nextTs = m.status === 'outbound' ? m.arriveTime : m.returnTime;
      const typeMap = { attack: 'SERANG', spy: 'INTAI', colonize: 'KOLONISASI', transport: 'KIRIM SD', deploy: 'PINDAH' };
      const cls = !m.isMine && m.missionType === 'attack' ? 'c-red' : (m.status === 'returning' ? 'c-green' : 'c-cyan');
      return `
        <tr>
          <td class="${cls}"><b>${typeMap[m.missionType] || m.missionType}</b> (${m.status === 'outbound' ? 'Berangkat' : 'Kembali'})</td>
          <td>${esc(m.ownerName)}${!m.isMine ? ' <span class="c-red">[MUSUH]</span>' : ''}</td>
          <td>${esc(m.origin)} → ${esc(m.target)}</td>
          <td class="num">${fmt(totalShips)} kapal</td>
          <td class="num" data-countdown="${nextTs}">${fmtSec((nextTs - now) / 1000)}</td>
          <td class="center">
            ${m.isMine && m.status === 'outbound'
              ? `<button class="btn btn-sm btn-danger" data-recall="${m.id}">Tarik</button>`
              : '<span class="c-muted">-</span>'}
          </td>
        </tr>
      `;
    }).join('');

    // Ringkasan kapal di planet aktif
    const stationedRows = Object.entries(p.ships || {})
      .filter(([, q]) => q > 0)
      .map(([id, q]) => {
        const s = cfg.SHIPS[id];
        return `<tr><td><img class="thumb-unit-sm" src="/img/ships/${esc(id)}.jpg" alt="${esc(s ? s.name : id)}"><b>${esc(s ? s.name : id)}</b></td><td class="c-muted">${esc(s ? s.cls : '-')}</td><td class="num">${fmt(q)}</td></tr>`;
      }).join('');

    const defRows = Object.entries(p.defenses || {})
      .filter(([, q]) => q > 0)
      .map(([id, q]) => {
        const d = cfg.DEFENSES[id];
        return `<tr><td><img class="thumb-unit-sm" src="/img/defenses/${esc(id)}.svg" alt="${esc(d ? d.name : id)}"><b>${esc(d ? d.name : id)}</b></td><td class="num">${fmt(q)}</td></tr>`;
      }).join('');

    const html = `
      <div class="grid-2">
        <div>
          <div class="sec-title">INFO PLANET AKTIF</div>
          <div class="tbl-wrap">
            <table>
              <tr>
                <td colspan="2">
                  <div class="planet-header-flex">
                    <img class="thumb-planet" src="/img/planets/${esc(p.planetType)}.svg" alt="${esc(p.planetTypeInfo.name)}">
                    <div>
                      <div>
                        <b>${esc(p.name)}</b> ${p.isHomeworld ? '<span class="c-amber">[Ibu Kota]</span>' : '<span class="c-cyan">[Koloni]</span>'}
                      </div>
                      <div class="small mono c-muted">${esc(p.coords)} · ${esc(p.systemName)}</div>
                      <div class="inline-form" style="margin-top:4px">
                        <input type="text" id="rename-input" value="${esc(p.name)}" style="width:125px">
                        <button class="btn btn-sm" id="btn-rename">Ubah Nama</button>
                      </div>
                    </div>
                  </div>
                </td>
              </tr>
              <tr>
                <th style="width:36%">Tipe Planet</th>
                <td>
                  <b>${esc(p.planetTypeInfo.name)}</b>
                  <span class="small c-muted">
                    (M:${Math.round(p.planetTypeInfo.metalMod * 100)}% K:${Math.round(p.planetTypeInfo.crystalMod * 100)}% D:${Math.round(p.planetTypeInfo.deutMod * 100)}% E:${Math.round(p.planetTypeInfo.energyMod * 100)}%)
                  </span>
                </td>
              </tr>
              <tr><th>Perlindungan Bunker</th><td>${p.storage.bunkerPct}% sumber daya aman dari jarahan raid</td></tr>
              <tr>
                <th>Perisai Damai (COC)</th>
                <td>${shieldLeft ? `<span class="c-green">AKTIF (${shieldLeft})</span>` : '<span class="c-muted">Tidak Aktif (dapat diserang)</span>'}</td>
              </tr>
            </table>
          </div>
        </div>

        <div>
          <div class="sec-title">STATUS KOMANDAN &amp; KEKAISARAN</div>
          <div class="tbl-wrap">
            <table>
              <tr><th style="width:42%">Level Komandan</th><td><b class="c-amber">Lv.${st.user.level}</b> <span class="small c-muted">(Tak Terbatas · +${st.user.level}% Ekonomi, +${(st.user.level * 0.5).toFixed(1)}% Tempur)</span></td></tr>
              <tr><th>Pengalaman (XP)</th><td class="mono">${fmt(st.user.currentXp)} / ${fmt(st.user.nextXp)} XP (Total: ${fmt(st.user.xp)})</td></tr>
              <tr><th>Koloni Dimiliki</th><td>${st.statsSummary.colonizedCount} / 7 planet di sistemmu</td></tr>
              <tr><th>Total Armada Siaga</th><td class="mono">${fmt(st.statsSummary.totalShipCount)} kapal (tanpa batas)</td></tr>
              <tr><th>Faksi / Aliansi</th><td>${st.user.faction ? `[${esc(st.user.faction.tag)}] ${esc(st.user.faction.name)}` : '<span class="c-muted">Mandiri (Belum bergabung)</span>'}</td></tr>
            </table>
          </div>
        </div>
      </div>

      <div class="sec-title">ANTREAN AKTIF</div>
      <div class="tbl-wrap">
        <table>
          <tr><th>Jenis</th><th>Proses</th><th class="num">Sisa Waktu</th><th class="center">Aksi</th></tr>
          ${queueRows.length ? queueRows.join('') : '<tr><td colspan="4" class="center c-muted">Tidak ada antrean konstruksi/produksi aktif di planet ini.</td></tr>'}
        </table>
      </div>

      <div class="sec-title">PERGERAKAN ARMADA (MISI REAL-TIME)</div>
      <div class="tbl-wrap">
        <table>
          <tr><th>Misi</th><th>Komandan</th><th>Rute</th><th class="num">Armada</th><th class="num">Sisa Waktu</th><th class="center">Aksi</th></tr>
          ${missionRows || '<tr><td colspan="6" class="center c-muted">Tidak ada armada yang sedang terbang.</td></tr>'}
        </table>
      </div>

      <div class="grid-2">
        <div>
          <div class="sec-title">ARMADA SIAGA DI ${esc(p.name)}</div>
          <div class="tbl-wrap">
            <table>
              <tr><th>Kapal</th><th>Kelas</th><th class="num">Jumlah</th></tr>
              ${stationedRows || '<tr><td colspan="3" class="center c-muted">Belum ada kapal bersiaga di planet ini.</td></tr>'}
            </table>
          </div>
        </div>
        <div>
          <div class="sec-title">PERTAHANAN PLANET ${esc(p.name)}</div>
          <div class="tbl-wrap">
            <table>
              <tr><th>Turret Pertahanan</th><th class="num">Jumlah</th></tr>
              ${defRows || '<tr><td colspan="2" class="center c-muted">Belum ada turret pertahanan.</td></tr>'}
            </table>
          </div>
        </div>
      </div>
    `;

    renderShell(html);

    const btnRename = document.getElementById('btn-rename');
    if (btnRename) {
      btnRename.onclick = async () => {
        const name = document.getElementById('rename-input').value.trim();
        try {
          const res = await api('/api/planet/rename', { method: 'POST', body: { planetId: p.id, name } });
          applyState(res.state);
          setNotice('ok', 'Nama planet berhasil diubah.');
          render();
        } catch (e) { setNotice('error', e.message); render(); }
      };
    }

    const btnCancel = document.getElementById('btn-cancel-build');
    if (btnCancel) {
      btnCancel.onclick = async () => {
        try {
          const res = await api('/api/build/cancel', { method: 'POST', body: { planetId: p.id } });
          applyState(res.state);
          setNotice('ok', 'Konstruksi dibatalkan (80% biaya dikembalikan).');
          render();
        } catch (e) { setNotice('error', e.message); render(); }
      };
    }

    document.querySelectorAll('[data-recall]').forEach(btn => {
      btn.onclick = async () => {
        const missionId = Number(btn.getAttribute('data-recall'));
        try {
          const res = await api('/api/fleet/recall', { method: 'POST', body: { missionId } });
          applyState(res.state);
          setNotice('ok', 'Perintah tarik armada dikirim. Armada sedang berbalik arah.');
          render();
        } catch (e) { setNotice('error', e.message); render(); }
      };
    });
  }

  // ============================================================
  // TAB 2: SISTEM BINTANG PRIBADI (7 PLANET UNTUK KOLONISASI)
  // ============================================================
  function renderMySystem() {
    const sysData = store.viewedSystem;
    if (!sysData) {
      renderShell('<div class="box">Memuat data sistem bintang...</div>');
      return;
    }

    const rows = sysData.planets.map(pl => {
      const statusHtml = pl.isMine
        ? (pl.isHomeworld ? '<span class="c-amber">Ibu Kota</span>' : '<span class="c-green">Koloni Milikmu</span>')
        : '<span class="c-muted">Kosong (Bisa Dikolonisasi)</span>';

      const actionHtml = pl.isMine
        ? `<button class="btn btn-sm btn-ok" data-select-planet="${pl.id}">Kelola</button>
           <button class="btn btn-sm" data-quick-mission="transport" data-pid="${pl.id}" data-label="${esc(pl.name + ' ' + pl.coords)}">Kirim SD</button>
           <button class="btn btn-sm" data-quick-mission="deploy" data-pid="${pl.id}" data-label="${esc(pl.name + ' ' + pl.coords)}">Pindah Armada</button>`
        : `<button class="btn btn-sm btn-ok" data-quick-mission="colonize" data-pid="${pl.id}" data-label="${esc(pl.name + ' ' + pl.coords)}">Kolonisasi</button>`;

      return `
        <tr>
          <td class="center mono">${pl.slot}</td>
          <td class="thumb-planet-cell"><img class="thumb-planet-sm" src="/img/planets/${esc(pl.planetType)}.svg" alt="${esc(pl.planetTypeName)}"></td>
          <td><b>${esc(pl.name)}</b> <span class="small mono c-muted">${esc(pl.coords)}</span></td>
          <td><b>${esc(pl.planetTypeName)}</b><div class="small c-muted">${esc(pl.planetDesc)}</div></td>
          <td class="mono small">M:${pl.mods.metal}% | K:${pl.mods.crystal}% | D:${pl.mods.deut}% | E:${pl.mods.energy}%</td>
          <td>${statusHtml}</td>
          <td class="nowrap">${actionHtml}</td>
        </tr>
      `;
    }).join('');

    const html = `
      <div class="sec-title">SISTEM BINTANG MILIKMU: ${esc(sysData.system.name)} ${esc(sysData.system.coords)}</div>
      <div class="box small">
        Setiap pemain mendapat 1 Sistem Bintang berisi <b>7 planet</b>. Untuk mengolonisasi planet kosong:
        riset <b>Astro-Kolonisasi Lv.1</b> (tab Riset), tingkatkan <b>Galangan Kapal Lv.3</b>, buat <b>1 Kapal Koloni</b>, lalu klik tombol <b>Kolonisasi</b> di bawah.
      </div>
      <div class="tbl-wrap">
        <table>
          <tr>
            <th class="center">Orbit</th>
            <th class="center">Visual</th>
            <th>Nama Planet</th>
            <th>Tipe &amp; Karakteristik</th>
            <th>Bonus Produksi</th>
            <th>Status</th>
            <th>Aksi</th>
          </tr>
          ${rows}
        </table>
      </div>
    `;

    renderShell(html);
    bindQuickMissionButtons();
    document.querySelectorAll('[data-select-planet]').forEach(btn => {
      btn.onclick = async () => {
        store.activePlanetId = Number(btn.getAttribute('data-select-planet'));
        await switchTab('overview');
      };
    });
  }

  // ============================================================
  // TAB 3: BANGUNAN (LEVEL TAK TERBATAS)
  // ============================================================
  function renderBuildings() {
    const p = store.state.activePlanet;
    const cfg = store.config;
    const live = getLiveResources();
    const busy = !!p.buildQueue;

    const groups = [
      ['ekonomi', 'Ekonomi & Energi'],
      ['gudang', 'Gudang & Perlindungan (Gaya COC)'],
      ['infra', 'Infrastruktur & Riset'],
      ['militer', 'Militer & Pertahanan'],
    ];

    let tablesHtml = '';
    if (busy) {
      const bName = cfg.BUILDINGS[p.buildQueue.buildingId]?.name || p.buildQueue.buildingId;
      tablesHtml += `
        <div class="notice">
          Sedang membangun: <b>${esc(bName)} → Lv.${p.buildQueue.targetLevel}</b> | Sisa waktu:
          <b class="mono" data-countdown="${p.buildQueue.finishAt}">${fmtSec((p.buildQueue.finishAt - Date.now()) / 1000)}</b>
          <button class="btn btn-sm btn-danger" id="btn-cancel-build-tab" style="margin-left:8px">Batal (80%)</button>
        </div>
      `;
    }

    for (const [cat, label] of groups) {
      const items = Object.values(cfg.BUILDINGS).filter(b => b.category === cat);
      const rows = items.map(b => {
        const info = p.buildingInfo[b.id];
        const canAfford = live.metal >= info.nextCost.metal && live.crystal >= info.nextCost.crystal && live.deut >= info.nextCost.deut;
        const disabled = busy || !info.reqMet || !canAfford;

        let reqText = '';
        if (!info.reqMet && b.req) {
          reqText = '<div class="small c-red">Syarat: ' +
            Object.entries(b.req).map(([k, v]) => `${cfg.BUILDINGS[k].name} Lv.${v}`).join(', ') + '</div>';
        }

        return `
          <tr>
            <td class="thumb-cell"><img class="thumb-unit" src="/img/buildings/${esc(b.id)}.svg" alt="${esc(b.name)}"></td>
            <td>
              <b>${esc(b.name)}</b>
              <div class="small c-muted">${esc(b.desc)}</div>
              ${reqText}
            </td>
            <td class="num"><b class="c-amber">Lv.${info.level}</b></td>
            <td class="mono small nowrap">
              <span class="${live.metal < info.nextCost.metal ? 'c-red' : 'c-metal'}">M:${fmt(info.nextCost.metal)}</span><br>
              <span class="${live.crystal < info.nextCost.crystal ? 'c-red' : 'c-crystal'}">K:${fmt(info.nextCost.crystal)}</span>
              ${info.nextCost.deut > 0 ? `<br><span class="${live.deut < info.nextCost.deut ? 'c-red' : 'c-deut'}">D:${fmt(info.nextCost.deut)}</span>` : ''}
            </td>
            <td class="num">${fmtSec(info.buildTime)}</td>
            <td class="center">
              <button class="btn btn-sm ${!disabled ? 'btn-ok' : ''}" data-build="${b.id}" ${disabled ? 'disabled' : ''}>
                Naik Lv.${info.level + 1}
              </button>
            </td>
          </tr>
        `;
      }).join('');

      tablesHtml += `
        <div class="sec-title">${label} (Level Tak Terbatas)</div>
        <div class="tbl-wrap">
          <table>
            <tr><th class="center">Gambar</th><th>Bangunan</th><th class="num">Level</th><th>Biaya Upgrade</th><th class="num">Waktu</th><th class="center">Aksi</th></tr>
            ${rows}
          </table>
        </div>
      `;
    }

    renderShell(tablesHtml);

    const btnCancel = document.getElementById('btn-cancel-build-tab');
    if (btnCancel) {
      btnCancel.onclick = async () => {
        try {
          const res = await api('/api/build/cancel', { method: 'POST', body: { planetId: p.id } });
          applyState(res.state);
          setNotice('ok', 'Konstruksi dibatalkan.');
          render();
        } catch (e) { setNotice('error', e.message); render(); }
      };
    }

    document.querySelectorAll('[data-build]').forEach(btn => {
      btn.onclick = async () => {
        const buildingId = btn.getAttribute('data-build');
        try {
          const res = await api('/api/build/start', { method: 'POST', body: { planetId: p.id, buildingId } });
          applyState(res.state);
          setNotice('ok', `Upgrade ${cfg.BUILDINGS[buildingId].name} dimulai.`);
          render();
        } catch (e) { setNotice('error', e.message); render(); }
      };
    });
  }

  // ============================================================
  // TAB 4: PERTAHANAN PLANET (STAT 5-900, TANPA BATAS JUMLAH)
  // ============================================================
  function renderDefenses() {
    const st = store.state;
    const p = st.activePlanet;
    const cfg = store.config;
    const live = getLiveResources();
    const gridLv = p.buildings.defense_grid || 0;
    const res = st.research || {};
    const cmdMult = 1 + st.user.level * 0.005;
    const gridMult = 1 + gridLv * 0.04;

    const rows = Object.values(cfg.DEFENSES).map(d => {
      const owned = p.defenses[d.id] || 0;
      const reqLv = d.req?.defense_grid || 1;
      const unlocked = gridLv >= reqLv;

      const effHull = Math.round(d.hull * (1 + (res.hull_armor || 0) * 0.05) * cmdMult * gridMult);
      const effShd = Math.round(d.shield * (1 + (res.shields || 0) * 0.05) * cmdMult * gridMult);
      const effDmg = Math.round(d.damage * (1 + (res.weapons || 0) * 0.05) * cmdMult * gridMult);

      const maxM = d.cost.metal > 0 ? Math.floor(live.metal / d.cost.metal) : 99999999;
      const maxC = d.cost.crystal > 0 ? Math.floor(live.crystal / d.cost.crystal) : 99999999;
      const maxD = d.cost.deut > 0 ? Math.floor(live.deut / d.cost.deut) : 99999999;
      const maxBuy = Math.max(0, Math.min(maxM, maxC, maxD));

      const secUnit = Math.max(1, Math.floor(d.buildTime / (1 + Math.max(0, gridLv - 1) * 0.07)));

      return `
        <tr>
          <td class="thumb-cell"><img class="thumb-unit" src="/img/defenses/${esc(d.id)}.svg" alt="${esc(d.name)}"></td>
          <td>
            <b>${esc(d.name)}</b>
            <div class="small c-muted">${esc(d.desc)}</div>
            ${!unlocked ? `<div class="small c-red">Butuh Jaringan Pertahanan Lv.${reqLv}</div>` : ''}
          </td>
          <td class="num">${d.hull} <span class="small c-muted">(${effHull})</span></td>
          <td class="num c-crystal">${d.shield} <span class="small c-muted">(${effShd})</span></td>
          <td class="num c-red">${d.damage} <span class="small c-muted">(${effDmg})</span></td>
          <td class="mono small nowrap">
            M:${fmt(d.cost.metal)}<br>K:${fmt(d.cost.crystal)}${d.cost.deut > 0 ? `<br>D:${fmt(d.cost.deut)}` : ''}
          </td>
          <td class="num">${fmtSec(secUnit)}</td>
          <td class="num"><b>${fmt(owned)}</b></td>
          <td class="nowrap">
            ${unlocked ? `
              <div class="inline-form">
                <input type="number" min="1" value="1" id="def-qty-${d.id}">
                <button class="btn btn-sm" data-def-fill="${d.id}" data-val="10">+10</button>
                <button class="btn btn-sm" data-def-fill="${d.id}" data-val="${maxBuy}">Max(${fmt(maxBuy)})</button>
                <button class="btn btn-sm btn-ok" data-def-build="${d.id}" ${maxBuy <= 0 ? 'disabled' : ''}>Bangun</button>
              </div>
            ` : '<span class="small c-muted">Terkunci</span>'}
          </td>
        </tr>
      `;
    }).join('');

    const queueHtml = p.defQueue.length > 0 ? `
      <div class="sec-title">ANTREAN PERTAHANAN</div>
      <div class="tbl-wrap">
        <table>
          <tr><th>Turret</th><th class="num">Sisa</th><th class="num">Waktu/Unit</th></tr>
          ${p.defQueue.map(q => `
            <tr>
              <td>${esc(cfg.DEFENSES[q.unitId]?.name || q.unitId)}</td>
              <td class="num">${fmt(q.remaining)} / ${fmt(q.total)}</td>
              <td class="num">${fmtSec(q.secPerUnit)}</td>
            </tr>
          `).join('')}
        </table>
      </div>
    ` : '';

    const html = `
      <div class="sec-title">PERTAHANAN PLANET ${esc(p.name)} (Jaringan Pertahanan Lv.${gridLv} · Bonus +${gridLv * 4}%)</div>
      <div class="box small">
        Bangun turret sebanyak yang kamu mau tanpa batas. Turret otomatis bertempur melindungi sumber dayamu dari raid musuh, dan 35% turret yang hancur diperbaiki otomatis setelah pertempuran. Angka dalam kurung adalah stat efektif setelah riset &amp; bonus level.
      </div>
      <div class="tbl-wrap">
        <table>
          <tr>
            <th class="center">Gambar</th>
            <th>Nama Pertahanan</th>
            <th class="num">Hull</th>
            <th class="num">Shield</th>
            <th class="num">Damage</th>
            <th>Biaya / Unit</th>
            <th class="num">Waktu</th>
            <th class="num">Dimiliki</th>
            <th>Produksi (Tak Terbatas)</th>
          </tr>
          ${rows}
        </table>
      </div>
      ${queueHtml}
    `;

    renderShell(html);

    document.querySelectorAll('[data-def-fill]').forEach(btn => {
      btn.onclick = () => {
        const id = btn.getAttribute('data-def-fill');
        const v = Number(btn.getAttribute('data-val'));
        const inp = document.getElementById(`def-qty-${id}`);
        if (inp) inp.value = Math.max(1, v);
      };
    });

    document.querySelectorAll('[data-def-build]').forEach(btn => {
      btn.onclick = async () => {
        const defId = btn.getAttribute('data-def-build');
        const qty = Number(document.getElementById(`def-qty-${defId}`).value) || 0;
        try {
          const res = await api('/api/defense/build', { method: 'POST', body: { planetId: p.id, defId, qty } });
          applyState(res.state);
          setNotice('ok', `Memesan ${fmt(qty)}x ${cfg.DEFENSES[defId].name}.`);
          render();
        } catch (e) { setNotice('error', e.message); render(); }
      };
    });
  }

  // ============================================================
  // TAB 5: GALANGAN KAPAL (18 VERSI KAPAL, STAT 5-900, TAK TERBATAS)
  // ============================================================
  function renderShipyard() {
    const st = store.state;
    const p = st.activePlanet;
    const cfg = store.config;
    const live = getLiveResources();
    const syLv = p.buildings.shipyard || 0;
    const res = st.research || {};
    const cmdMult = 1 + st.user.level * 0.005;
    const voidUnlocked = st.user.voidUnlocked || [];

    const buildShipRows = (shipList) => shipList.map(s => {
      const owned = p.ships[s.id] || 0;
      let unlocked = true;
      const missingReqs = [];
      if (s.isVoid && !voidUnlocked.includes(s.id)) {
        unlocked = false;
        missingReqs.push(`Teliti Blueprint di Lab The Void (${(st.user.blueprints?.[s.id] || 0)}/${s.blueprintReq} BP)`);
      }
      for (const [rk, rv] of Object.entries(s.req || {})) {
        if (cfg.BUILDINGS[rk]) {
          if ((p.buildings[rk] || 0) < rv) { unlocked = false; missingReqs.push(`${cfg.BUILDINGS[rk].name} Lv.${rv}`); }
        } else if (cfg.RESEARCHES[rk]) {
          if ((res[rk] || 0) < rv) { unlocked = false; missingReqs.push(`Riset ${cfg.RESEARCHES[rk].name} Lv.${rv}`); }
        }
      }

      const effHull = Math.round(s.hull * (1 + (res.hull_armor || 0) * 0.05) * cmdMult);
      const effShd = Math.round(s.shield * (1 + (res.shields || 0) * 0.05) * cmdMult);
      const effDmg = Math.round(s.damage * (1 + (res.weapons || 0) * 0.05) * cmdMult);

      const maxM = s.cost.metal > 0 ? Math.floor(live.metal / s.cost.metal) : 99999999;
      const maxC = s.cost.crystal > 0 ? Math.floor(live.crystal / s.cost.crystal) : 99999999;
      const maxD = s.cost.deut > 0 ? Math.floor(live.deut / s.cost.deut) : 99999999;
      const maxAm = (s.cost.antimatter || 0) > 0 ? Math.floor(live.antimatter / s.cost.antimatter) : 99999999;
      const maxBuy = Math.max(0, Math.min(maxM, maxC, maxD, maxAm));

      const secUnit = Math.max(1, Math.floor(s.buildTime / (1 + Math.max(0, syLv - 1) * 0.07)));

      return `
        <tr>
          <td class="thumb-cell"><img class="thumb-unit" src="/img/ships/${esc(s.id)}.jpg" alt="${esc(s.name)}"></td>
          <td>
            <b class="${s.isVoid ? 'c-void' : ''}">${esc(s.name)}</b> <span class="small ${s.isVoid ? 'c-void' : 'c-cyan'}">[${esc(s.cls)}]</span>
            <div class="small c-muted">${esc(s.desc)}</div>
            ${!unlocked ? `<div class="small c-red">Syarat: ${esc(missingReqs.join(', '))}</div>` : ''}
          </td>
          <td class="num">${s.hull} <span class="small c-muted">(${effHull})</span></td>
          <td class="num c-crystal">${s.shield} <span class="small c-muted">(${effShd})</span></td>
          <td class="num c-red">${s.damage} <span class="small c-muted">(${effDmg})</span></td>
          <td class="num small">${s.speed} / ${fmt(s.cargo)}</td>
          <td class="mono small nowrap">
            M:${fmt(s.cost.metal)}<br>K:${fmt(s.cost.crystal)}<br>D:${fmt(s.cost.deut)}
            ${s.cost.antimatter ? `<br><span class="c-void">AM:${fmt(s.cost.antimatter)}</span>` : ''}
          </td>
          <td class="num">${fmtSec(secUnit)}</td>
          <td class="num"><b>${fmt(owned)}</b></td>
          <td class="nowrap">
            ${unlocked ? `
              <div class="inline-form">
                <input type="number" min="1" value="1" id="ship-qty-${s.id}">
                <button class="btn btn-sm" data-ship-fill="${s.id}" data-val="10">10</button>
                <button class="btn btn-sm" data-ship-fill="${s.id}" data-val="100">100</button>
                <button class="btn btn-sm" data-ship-fill="${s.id}" data-val="${maxBuy}">Max(${fmt(maxBuy)})</button>
                <button class="btn btn-sm btn-ok" data-ship-build="${s.id}" ${maxBuy <= 0 ? 'disabled' : ''}>Buat</button>
              </div>
            ` : (s.isVoid ? `<button class="btn btn-sm" data-goto-voidlab="1">Buka Lab Void</button>` : '<span class="small c-muted">Terkunci</span>')}
          </td>
        </tr>
      `;
    }).join('');

    const allShips = Object.values(cfg.SHIPS);
    const stdRows = buildShipRows(allShips.filter(s => !s.isVoid));
    const voidRows = buildShipRows(allShips.filter(s => s.isVoid));

    const queueHtml = p.shipQueue.length > 0 ? `
      <div class="sec-title">ANTREAN GALANGAN KAPAL</div>
      <div class="tbl-wrap">
        <table>
          <tr><th>Kapal</th><th class="num">Sisa</th><th class="num">Waktu / Unit</th></tr>
          ${p.shipQueue.map(q => `
            <tr>
              <td>${esc(cfg.SHIPS[q.unitId]?.name || q.unitId)}</td>
              <td class="num">${fmt(q.remaining)} / ${fmt(q.total)}</td>
              <td class="num">${fmtSec(q.secPerUnit)}</td>
            </tr>
          `).join('')}
        </table>
      </div>
    ` : '';

    const html = `
      <div class="sec-title">GALANGAN KAPAL ${esc(p.name)} (Lv.${syLv} · 18 Kapal Standar + 7 Kapal The Void · Tanpa Batas Armada)</div>
      <div class="box small">
        Stat dasar <b>Hull / Shield / Damage</b> berskala <b>5–900</b> (gaya Astro Empires &amp; Orbitarion). Kapal <b>The Void</b> membutuhkan riset Blueprint di <b>Lab The Void</b> dan dibuat menggunakan <b>Antimateri</b>.
      </div>
      <div class="tbl-wrap">
        <table>
          <tr>
            <th class="center">Gambar</th>
            <th>Versi Kapal Standar (18)</th>
            <th class="num">Hull</th>
            <th class="num">Shield</th>
            <th class="num">Damage</th>
            <th class="num">Spd / Kargo</th>
            <th>Biaya / Unit</th>
            <th class="num">Waktu</th>
            <th class="num">Siaga</th>
            <th>Buat Armada</th>
          </tr>
          ${stdRows}
        </table>
      </div>
      <div class="sec-title">ARMADA ALIEN THE VOID (7 KAPAL BARU — BAHAN ANTIMATERI)</div>
      <div class="tbl-wrap">
        <table>
          <tr>
            <th class="center">Gambar</th>
            <th>Versi Kapal The Void (7)</th>
            <th class="num">Hull</th>
            <th class="num">Shield</th>
            <th class="num">Damage</th>
            <th class="num">Spd / Kargo</th>
            <th>Biaya / Unit</th>
            <th class="num">Waktu</th>
            <th class="num">Siaga</th>
            <th>Buat Armada</th>
          </tr>
          ${voidRows}
        </table>
      </div>
      ${queueHtml}
    `;

    renderShell(html);

    document.querySelectorAll('[data-goto-voidlab]').forEach(btn => {
      btn.onclick = () => switchTab('voidlab');
    });

    document.querySelectorAll('[data-ship-fill]').forEach(btn => {
      btn.onclick = () => {
        const id = btn.getAttribute('data-ship-fill');
        const v = Number(btn.getAttribute('data-val'));
        const inp = document.getElementById(`ship-qty-${id}`);
        if (inp) inp.value = Math.max(1, v);
      };
    });

    document.querySelectorAll('[data-ship-build]').forEach(btn => {
      btn.onclick = async () => {
        const shipId = btn.getAttribute('data-ship-build');
        const qty = Number(document.getElementById(`ship-qty-${shipId}`).value) || 0;
        try {
          const res = await api('/api/shipyard/build', { method: 'POST', body: { planetId: p.id, shipId, qty } });
          applyState(res.state);
          setNotice('ok', `Memesan ${fmt(qty)}x ${cfg.SHIPS[shipId].name} di galangan.`);
          render();
        } catch (e) { setNotice('error', e.message); render(); }
      };
    });
  }

  // ============================================================
  // TAB 6: RISET TEKNOLOGI (GLOBAL, LEVEL TAK TERBATAS)
  // ============================================================
  function renderResearch() {
    const st = store.state;
    const p = st.activePlanet;
    const cfg = store.config;
    const live = getLiveResources();
    const busy = !!st.activeResearch;

    const activeBar = busy ? `
      <div class="notice">
        Sedang meneliti: <b>${esc(cfg.RESEARCHES[st.activeResearch.researchId]?.name)} → Lv.${st.activeResearch.targetLevel}</b> |
        Sisa waktu: <b class="mono" data-countdown="${st.activeResearch.finishAt}">${fmtSec((st.activeResearch.finishAt - Date.now()) / 1000)}</b>
      </div>
    ` : '';

    const rows = Object.values(cfg.RESEARCHES).map(r => {
      const info = st.researchInfo[r.id];
      const canAfford = live.metal >= info.nextCost.metal && live.crystal >= info.nextCost.crystal && live.deut >= info.nextCost.deut;
      const disabled = busy || !info.reqMet || !canAfford;

      return `
        <tr>
          <td>
            <b>${esc(r.name)}</b>
            <div class="small c-muted">${esc(r.desc)}</div>
            ${!info.reqMet ? `<div class="small c-red">Butuh Laboratorium Riset Lv.${r.reqLab}</div>` : ''}
          </td>
          <td class="num"><b class="c-cyan">Lv.${info.level}</b></td>
          <td class="mono small nowrap">
            <span class="${live.metal < info.nextCost.metal ? 'c-red' : 'c-metal'}">M:${fmt(info.nextCost.metal)}</span><br>
            <span class="${live.crystal < info.nextCost.crystal ? 'c-red' : 'c-crystal'}">K:${fmt(info.nextCost.crystal)}</span><br>
            <span class="${live.deut < info.nextCost.deut ? 'c-red' : 'c-deut'}">D:${fmt(info.nextCost.deut)}</span>
          </td>
          <td class="num">${fmtSec(info.timeSec)}</td>
          <td class="center">
            <button class="btn btn-sm ${!disabled ? 'btn-ok' : ''}" data-research="${r.id}" ${disabled ? 'disabled' : ''}>
              Riset Lv.${info.level + 1}
            </button>
          </td>
        </tr>
      `;
    }).join('');

    const html = `
      <div class="sec-title">LABORATORIUM RISET GLOBAL (Lab Tertinggi: Lv.${st.maxLab} · Level Tak Terbatas)</div>
      ${activeBar}
      <div class="box small">
        Biaya riset diambil dari planet aktif (<b>${esc(p.name)}</b>), namun efek teknologi berlaku untuk <b>seluruh koloni dan armada</b> milikmu.
      </div>
      <div class="tbl-wrap">
        <table>
          <tr><th>Teknologi</th><th class="num">Level</th><th>Biaya Riset</th><th class="num">Waktu</th><th class="center">Aksi</th></tr>
          ${rows}
        </table>
      </div>
    `;

    renderShell(html);

    document.querySelectorAll('[data-research]').forEach(btn => {
      btn.onclick = async () => {
        const researchId = btn.getAttribute('data-research');
        try {
          const res = await api('/api/research/start', { method: 'POST', body: { planetId: p.id, researchId } });
          applyState(res.state);
          setNotice('ok', `Riset ${cfg.RESEARCHES[researchId].name} dimulai.`);
          render();
        } catch (e) { setNotice('error', e.message); render(); }
      };
    });
  }

  // ============================================================
  // TAB 7: KIRIM ARMADA (FLEET DISPATCH)
  // ============================================================
  function renderFleet() {
    const st = store.state;
    const p = st.activePlanet;
    const cfg = store.config;
    const draft = store.fleetDraft;

    // Daftar planet sistem sendiri untuk pilihan cepat
    const sysOptions = (st.mySystem ? st.mySystem.planets : [])
      .filter(pl => pl.id !== p.id)
      .map(pl => {
        const tag = pl.isOwned ? 'Koloni Milikmu' : 'Planet Kosong';
        return `<option value="${pl.id}" ${draft.targetPlanetId === pl.id ? 'selected' : ''}>Slot ${pl.slot}: ${esc(pl.name)} (${tag})</option>`;
      }).join('');

    const targetDisplay = draft.targetPlanetId
      ? `<b>${esc(draft.targetLabel || `Planet #${draft.targetPlanetId}`)}</b> (ID #${draft.targetPlanetId})`
      : '<span class="c-muted">Pilih planet di sistemmu di bawah, atau pilih target dari tab Galaksi.</span>';

    const shipEntries = Object.entries(p.ships || {}).filter(([, q]) => q > 0);
    const shipRows = shipEntries.map(([id, avail]) => {
      const s = cfg.SHIPS[id];
      const curVal = Math.min(avail, Number(draft.ships[id]) || 0);
      return `
        <tr>
          <td><img class="thumb-unit-sm" src="/img/ships/${esc(id)}.jpg" alt="${esc(s.name)}"><b>${esc(s.name)}</b> <span class="small c-muted">[${esc(s.cls)}]</span></td>
          <td class="num small">${s.hull} / ${s.shield} / ${s.damage}</td>
          <td class="num small">${s.speed}</td>
          <td class="num small">${fmt(s.cargo)}</td>
          <td class="num"><b>${fmt(avail)}</b></td>
          <td class="nowrap">
            <input type="number" min="0" max="${avail}" value="${curVal}" data-fleet-ship="${id}">
            <button class="btn btn-sm" data-fleet-all="${id}" data-max="${avail}">Semua</button>
          </td>
        </tr>
      `;
    }).join('');

    const html = `
      <div class="sec-title">PENGIRIMAN ARMADA DARI ${esc(p.name)} ${esc(p.coords)}</div>
      <div class="tbl-wrap">
        <table>
          <tr>
            <th style="width:28%">Target Terpilih</th>
            <td>
              ${targetDisplay}
              <div style="margin-top:5px" class="inline-form">
                <label class="small c-muted">Atau pilih di Sistemmu:</label>
                <select id="fleet-sys-pick">
                  <option value="">-- Pilih Planet di Sistem Sendiri --</option>
                  ${sysOptions}
                </select>
                <button class="btn btn-sm" id="btn-goto-galaxy">Cari Target di Galaksi</button>
              </div>
            </td>
          </tr>
          <tr>
            <th>Jenis Misi</th>
            <td>
              <select id="fleet-mission">
                <option value="attack" ${draft.missionType === 'attack' ? 'selected' : ''}>Serang / Raid (Rampas Sumber Daya &amp; XP)</option>
                <option value="spy" ${draft.missionType === 'spy' ? 'selected' : ''}>Intai / Mata-mata (Butuh Probe Pengintai)</option>
                <option value="colonize" ${draft.missionType === 'colonize' ? 'selected' : ''}>Kolonisasi Planet Kosong (Butuh Kapal Koloni)</option>
                <option value="transport" ${draft.missionType === 'transport' ? 'selected' : ''}>Kirim Sumber Daya (Armada kembali)</option>
                <option value="deploy" ${draft.missionType === 'deploy' ? 'selected' : ''}>Pindah Armada Permanen (Ke koloni sendiri)</option>
              </select>
            </td>
          </tr>
          <tr>
            <th>Muatan Kargo (Opsional)</th>
            <td class="inline-form">
              <span class="c-metal">Metal:</span> <input type="number" min="0" id="cargo-m" value="${draft.cargo.metal || 0}">
              <span class="c-crystal">Kristal:</span> <input type="number" min="0" id="cargo-c" value="${draft.cargo.crystal || 0}">
              <span class="c-deut">Deut:</span> <input type="number" min="0" id="cargo-d" value="${draft.cargo.deut || 0}">
            </td>
          </tr>
        </table>
      </div>

      <div class="sec-title">PILIH KOMPOSISI ARMADA</div>
      <div class="tbl-wrap">
        <table>
          <tr>
            <th>Kapal</th>
            <th class="num">H / S / D</th>
            <th class="num">Speed</th>
            <th class="num">Kargo</th>
            <th class="num">Siaga</th>
            <th>Jumlah Dikirim</th>
          </tr>
          ${shipRows || '<tr><td colspan="6" class="center c-muted">Tidak ada kapal yang bersiaga di planet ini. Buat dulu di tab Galangan Kapal.</td></tr>'}
        </table>
      </div>

      <div class="box center">
        <button class="btn" id="btn-fleet-select-all">Pilih Semua Kapal</button>
        <button class="btn" id="btn-fleet-clear">Reset Pilihan</button>
        <button class="btn btn-ok" id="btn-fleet-launch" style="padding:6px 18px" ${!shipEntries.length ? 'disabled' : ''}>
          Luncurkan Armada Sekarang
        </button>
      </div>
    `;

    renderShell(html);

    document.getElementById('btn-goto-galaxy').onclick = () => switchTab('galaxy');

    document.getElementById('fleet-sys-pick').onchange = (ev) => {
      const val = Number(ev.target.value);
      if (val) {
        const pl = st.mySystem.planets.find(x => x.id === val);
        store.fleetDraft.targetPlanetId = val;
        store.fleetDraft.targetLabel = pl ? `${pl.name} [${st.mySystem.coordX}:${st.mySystem.coordY}:${pl.slot}]` : `Planet #${val}`;
        if (pl && !pl.isOwned) store.fleetDraft.missionType = 'colonize';
        render();
      }
    };

    document.getElementById('fleet-mission').onchange = (ev) => {
      store.fleetDraft.missionType = ev.target.value;
    };

    document.querySelectorAll('[data-fleet-all]').forEach(btn => {
      btn.onclick = () => {
        const id = btn.getAttribute('data-fleet-all');
        const max = Number(btn.getAttribute('data-max'));
        const inp = document.querySelector(`[data-fleet-ship="${id}"]`);
        if (inp) inp.value = max;
      };
    });

    document.getElementById('btn-fleet-select-all').onclick = () => {
      document.querySelectorAll('[data-fleet-all]').forEach(btn => btn.click());
    };

    document.getElementById('btn-fleet-clear').onclick = () => {
      document.querySelectorAll('[data-fleet-ship]').forEach(inp => { inp.value = 0; });
      store.fleetDraft.ships = {};
    };

    document.getElementById('btn-fleet-launch').onclick = async () => {
      const targetPlanetId = store.fleetDraft.targetPlanetId;
      if (!targetPlanetId) {
        setNotice('error', 'Pilih planet tujuan terlebih dahulu (dari Sistem sendiri atau Galaksi).');
        render();
        return;
      }
      const missionType = document.getElementById('fleet-mission').value;
      const ships = {};
      document.querySelectorAll('[data-fleet-ship]').forEach(inp => {
        const id = inp.getAttribute('data-fleet-ship');
        const qty = Math.floor(Number(inp.value) || 0);
        if (qty > 0) ships[id] = qty;
      });
      const cargo = {
        metal: Math.max(0, Math.floor(Number(document.getElementById('cargo-m').value) || 0)),
        crystal: Math.max(0, Math.floor(Number(document.getElementById('cargo-c').value) || 0)),
        deut: Math.max(0, Math.floor(Number(document.getElementById('cargo-d').value) || 0)),
      };

      try {
        const res = await api('/api/fleet/send', {
          method: 'POST',
          body: { originPlanetId: p.id, targetPlanetId, missionType, ships, cargo },
        });
        applyState(res.state);
        store.fleetDraft.ships = {};
        store.fleetDraft.cargo = { metal: 0, crystal: 0, deut: 0 };
        store.tab = 'overview';
        setNotice('ok', `Armada meluncur! Estimasi tiba dalam ${fmtSec(res.flightSec)} (Bahan bakar: ${fmt(res.fuelCost)} Deuterium).`);
        render();
      } catch (e) {
        setNotice('error', e.message);
        render();
      }
    };
  }

  // ============================================================
  // TAB 8: GALAKSI (PETA MULTIPLAYER & NPC, TANPA RANK!)
  // ============================================================
  function renderGalaxy() {
    if (store.viewedSystem) {
      const sd = store.viewedSystem;
      const rows = sd.planets.map(pl => {
        let status = '<span class="c-muted">Kosong</span>';
        if (pl.isOccupied) {
          status = pl.isMine
            ? '<span class="c-green">Milikmu</span>'
            : (pl.hasShield ? '<span class="c-cyan">Dilindungi Perisai COC</span>' : '<span class="c-amber">Berpenghuni</span>');
        }
        let actions = '<span class="c-muted">-</span>';
        if (pl.isMine) {
          actions = `<button class="btn btn-sm" data-quick-mission="transport" data-pid="${pl.id}" data-label="${esc(pl.name + ' ' + pl.coords)}">Kirim SD</button>`;
        } else if (pl.isOccupied) {
          actions = `
            <button class="btn btn-sm" data-quick-mission="spy" data-pid="${pl.id}" data-label="${esc(pl.name + ' ' + pl.coords)}">Intai</button>
            <button class="btn btn-sm btn-danger" data-quick-mission="attack" data-pid="${pl.id}" data-label="${esc(pl.name + ' ' + pl.coords)}" ${pl.hasShield ? 'disabled' : ''}>Serang</button>
            <button class="btn btn-sm" data-quick-mission="transport" data-pid="${pl.id}" data-label="${esc(pl.name + ' ' + pl.coords)}">Kirim SD</button>
          `;
        } else if (sd.system.isMine) {
          actions = `<button class="btn btn-sm btn-ok" data-quick-mission="colonize" data-pid="${pl.id}" data-label="${esc(pl.name + ' ' + pl.coords)}">Kolonisasi</button>`;
        }

        return `
          <tr>
            <td class="center mono">${pl.slot}</td>
            <td class="thumb-planet-cell"><img class="thumb-planet-sm" src="/img/planets/${esc(pl.planetType)}.svg" alt="${esc(pl.planetTypeName)}"></td>
            <td><b>${esc(pl.name)}</b> <span class="small mono c-muted">${esc(pl.coords)}</span>${pl.isHomeworld ? ' <span class="small c-amber">[Ibu Kota]</span>' : ''}</td>
            <td>${esc(pl.planetTypeName)}</td>
            <td>${status}</td>
            <td class="nowrap">${actions}</td>
          </tr>
        `;
      }).join('');

      const html = `
        <div class="box">
          <button class="btn btn-sm" id="btn-back-galaxy">← Kembali ke Peta Galaksi</button>
          <span style="margin-left:8px">
            <b>${esc(sd.system.name)} ${esc(sd.system.coords)}</b> · Pemilik: <b>${esc(sd.system.ownerName)}</b>
            ${sd.system.factionTag ? `<span class="c-cyan">[${esc(sd.system.factionTag)}]</span>` : ''}
            (Lv.${sd.system.ownerLevel}) ${sd.system.isNpc ? '<span class="c-amber">[Sektor Perompak NPC]</span>' : ''}
          </span>
        </div>
        <div class="sec-title">DAFTAR PLANET DI ${esc(sd.system.name)}</div>
        <div class="tbl-wrap">
          <table>
            <tr><th class="center">Slot</th><th class="center">Visual</th><th>Planet</th><th>Tipe</th><th>Status</th><th>Aksi Armada</th></tr>
            ${rows}
          </table>
        </div>
      `;
      renderShell(html);
      document.getElementById('btn-back-galaxy').onclick = () => { store.viewedSystem = null; render(); };
      bindQuickMissionButtons();
      return;
    }

    const rows = store.galaxySystems.map(s => {
      const badge = s.isMine
        ? '<span class="c-green">Sistem Milikmu</span>'
        : (s.isNpc ? '<span class="c-amber">Perompak NPC</span>' : (s.isOnline ? '<span class="c-green">Pemain (Online)</span>' : '<span class="c-muted">Pemain</span>'));

      return `
        <tr>
          <td class="mono">${esc(s.coords)}</td>
          <td><b>${esc(s.name)}</b></td>
          <td>${s.factionTag ? `<span class="c-cyan">[${esc(s.factionTag)}]</span> ` : ''}${esc(s.ownerName)}</td>
          <td class="num">Lv.${s.ownerLevel}</td>
          <td class="center">${s.colonizedPlanets} / 7</td>
          <td>${badge}</td>
          <td class="center"><button class="btn btn-sm" data-open-sys="${s.id}">Lihat Sistem</button></td>
        </tr>
      `;
    }).join('');

    const html = `
      <div class="sec-title">PETA GALAKSI (DIURUTKAN BERDASARKAN KOORDINAT — TANPA RANK)</div>
      <div class="box small">
        Jelajahi sektor bintang pemain lain atau serang Sektor Perompak NPC (T1–T6) untuk merampas sumber daya &amp; melatih XP Komandan.
      </div>
      <div class="tbl-wrap">
        <table>
          <tr>
            <th>Koordinat</th>
            <th>Nama Sistem</th>
            <th>Penguasa</th>
            <th class="num">Lv</th>
            <th class="center">Koloni</th>
            <th>Jenis</th>
            <th class="center">Aksi</th>
          </tr>
          ${rows}
        </table>
      </div>
    `;

    renderShell(html);
    document.querySelectorAll('[data-open-sys]').forEach(btn => {
      btn.onclick = async () => {
        const sid = Number(btn.getAttribute('data-open-sys'));
        try {
          store.viewedSystem = await api(`/api/system/${sid}`);
          render();
        } catch (e) { setNotice('error', e.message); render(); }
      };
    });
  }

  function bindQuickMissionButtons() {
    document.querySelectorAll('[data-quick-mission]').forEach(btn => {
      btn.onclick = () => {
        const mType = btn.getAttribute('data-quick-mission');
        const pid = Number(btn.getAttribute('data-pid'));
        const label = btn.getAttribute('data-label');
        store.fleetDraft.targetPlanetId = pid;
        store.fleetDraft.targetLabel = label;
        store.fleetDraft.missionType = mType;
        store.fleetDraft.ships = {};
        // Otomatis isi 1 probe untuk intai atau 1 kapal koloni untuk kolonisasi
        const pShips = store.state.activePlanet.ships || {};
        if (mType === 'spy' && pShips.recon_probe > 0) store.fleetDraft.ships.recon_probe = 1;
        if (mType === 'colonize' && pShips.colony_ship > 0) store.fleetDraft.ships.colony_ship = 1;
        store.tab = 'fleet';
        render();
      };
    });
  }

  // ============================================================
  // TAB 9: LAPORAN PERTEMPURAN, INTAI & KOLONISASI
  // ============================================================
  function renderReportDetail(rep) {
    const b = rep.body || {};
    const cfg = store.config;

    if (rep.type === 'combat') {
      const roundRows = (b.rounds || []).map(r => `
        <tr>
          <td class="center">Ronde ${r.round}</td>
          <td class="num c-cyan">${fmt(r.atkFire)}</td>
          <td class="num">${fmt(r.defShieldAbsorbed)}</td>
          <td class="num c-red">${fmt(r.defLost)}</td>
          <td class="num c-amber">${fmt(r.defFire)}</td>
          <td class="num">${fmt(r.atkShieldAbsorbed)}</td>
          <td class="num c-red">${fmt(r.atkLost)}</td>
        </tr>
      `).join('');

      const atkUnitRows = (b.atkSummary || []).map(u => `
        <tr><td>${esc(u.name)}</td><td class="num">${fmt(u.initial)}</td><td class="num c-red">-${fmt(u.lost)}</td><td class="num c-green">${fmt(u.alive)}</td></tr>
      `).join('');

      const defUnitRows = (b.defSummary || []).map(u => `
        <tr>
          <td>${esc(u.name)}${u.isDefense ? ' <span class="small c-muted">[Turret]</span>' : ''}</td>
          <td class="num">${fmt(u.initial)}</td>
          <td class="num c-red">-${fmt(u.lost)}${u.repaired ? ` <span class="c-green">(+${u.repaired} repair)</span>` : ''}</td>
          <td class="num c-green">${fmt(u.alive + (u.repaired || 0))}</td>
        </tr>
      `).join('');

      const sr = b.specialReward;
      const specialRow = sr && (sr.credits > 0 || sr.antimatter > 0 || (sr.blueprints && sr.blueprints.length > 0)) ? `
        <tr>
          <th>Hadiah Penaklukan / Void</th>
          <td colspan="3" class="mono">
            ${sr.credits > 0 ? `<span class="c-amber">+${fmt(sr.credits)} Kredit</span> ` : ''}
            ${sr.antimatter > 0 ? `<span class="c-void">+${fmt(sr.antimatter)} Antimateri</span> ` : ''}
            ${sr.blueprints && sr.blueprints.length > 0 ? `<span class="c-cyan">| Blueprint: ${sr.blueprints.map(x => esc(x.name)).join(', ')}</span>` : ''}
          </td>
        </tr>
      ` : '';

      return `
        <div class="sec-title">RINCIAN LAPORAN PERTEMPURAN — ${esc(b.target)}</div>
        <div class="tbl-wrap">
          <table>
            <tr><th>Penyerang</th><td><b>${esc(b.attacker)}</b> (+${fmt(b.atkXp)} XP)</td><th>Bertahan</th><td><b>${esc(b.defender)}</b> (+${fmt(b.defXp)} XP)</td></tr>
            <tr>
              <th>Hasil</th>
              <td><b>${b.outcome === 'attacker_win' ? '<span class="c-green">PENYERANG MENANG</span>' : (b.outcome === 'defender_win' ? '<span class="c-amber">BERTAHAN MENANG</span>' : 'SERI')}</b></td>
              <th>Rampasan (Loot)</th>
              <td class="mono">M:${fmt(b.loot?.metal)} | K:${fmt(b.loot?.crystal)} | D:${fmt(b.loot?.deut)}</td>
            </tr>
            ${specialRow}
          </table>
        </div>
        <div class="tbl-wrap">
          <table>
            <tr>
              <th class="center">Ronde</th>
              <th class="num">Daya Tembak Penyerang</th>
              <th class="num">Perisai Target</th>
              <th class="num">Target Hancur</th>
              <th class="num">Daya Tembak Target</th>
              <th class="num">Perisai Penyerang</th>
              <th class="num">Penyerang Hancur</th>
            </tr>
            ${roundRows || '<tr><td colspan="7" class="center c-muted">Pertahanan kosong, kemenangan langsung.</td></tr>'}
          </table>
        </div>
        <div class="grid-2">
          <div class="tbl-wrap">
            <table>
              <tr><th>Armada Penyerang</th><th class="num">Awal</th><th class="num">Hilang</th><th class="num">Selamat</th></tr>
              ${atkUnitRows}
            </table>
          </div>
          <div class="tbl-wrap">
            <table>
              <tr><th>Pertahanan &amp; Armada Target</th><th class="num">Awal</th><th class="num">Hilang</th><th class="num">Tersisa</th></tr>
              ${defUnitRows || '<tr><td colspan="4" class="center c-muted">Tidak ada pasukan bertahan.</td></tr>'}
            </table>
          </div>
        </div>
      `;
    }

    if (rep.type === 'spy') {
      const shipsText = b.ships === null
        ? '<span class="c-muted">Terenkripsi (Butuh Riset Intelijen / lebih banyak Probe)</span>'
        : (Object.entries(b.ships).filter(([, q]) => q > 0).map(([k, q]) => `${cfg.SHIPS[k]?.name || k}: ${fmt(q)}`).join(', ') || 'Tidak ada kapal');

      const defText = b.defenses === null
        ? '<span class="c-muted">Terenkripsi</span>'
        : (Object.entries(b.defenses).filter(([, q]) => q > 0).map(([k, q]) => `${cfg.DEFENSES[k]?.name || k}: ${fmt(q)}`).join(', ') || 'Tidak ada turret');

      const bldText = b.buildings === null
        ? '<span class="c-muted">Terenkripsi</span>'
        : (Object.entries(b.buildings).filter(([, v]) => v > 0).map(([k, v]) => `${cfg.BUILDINGS[k]?.name || k} Lv.${v}`).join(', ') || '-');

      return `
        <div class="sec-title">LAPORAN PENGINTAIAN — ${esc(b.target)}</div>
        <div class="tbl-wrap">
          <table>
            <tr><th style="width:24%">Pemilik</th><td><b>${esc(b.owner)}</b> (${esc(b.planetType)})</td></tr>
            <tr><th>Sumber Daya</th><td class="mono">Metal: ${fmt(b.resources?.metal)} | Kristal: ${fmt(b.resources?.crystal)} | Deuterium: ${fmt(b.resources?.deut)}</td></tr>
            <tr><th>Armada Siaga</th><td>${shipsText}</td></tr>
            <tr><th>Pertahanan</th><td>${defText}</td></tr>
            <tr><th>Bangunan</th><td>${bldText}</td></tr>
            <tr><th>Catatan Intel</th><td class="small c-muted">${esc(b.intelNote)}</td></tr>
          </table>
        </div>
      `;
    }

    return `
      <div class="sec-title">${esc(rep.title)}</div>
      <div class="box">${esc(b.message || JSON.stringify(b))}</div>
    `;
  }

  function renderReports() {
    const selected = store.reports.find(r => r.id === store.selectedReportId) || store.reports[0] || null;
    const listRows = store.reports.map(r => `
      <tr>
        <td class="mono small nowrap">${fmtDate(r.createdAt)}</td>
        <td class="small nowrap">${esc(r.type.toUpperCase())}</td>
        <td>
          <a href="#" data-rep-id="${r.id}"><b>${esc(r.title)}</b></a>
        </td>
      </tr>
    `).join('');

    const html = `
      ${selected ? renderReportDetail(selected) : ''}
      <div class="sec-title">ARSIP LAPORAN TERBARU (MAKS 50)</div>
      <div class="tbl-wrap">
        <table>
          <tr><th>Waktu</th><th>Jenis</th><th>Judul Laporan (Klik untuk rincian)</th></tr>
          ${listRows || '<tr><td colspan="3" class="center c-muted">Belum ada laporan.</td></tr>'}
        </table>
      </div>
    `;

    renderShell(html);
    document.querySelectorAll('[data-rep-id]').forEach(a => {
      a.onclick = (ev) => {
        ev.preventDefault();
        store.selectedReportId = Number(a.getAttribute('data-rep-id'));
        render();
      };
    });
  }

  // ============================================================
  // TAB 10: KOMUNIKASI GALAKSI (MULTIPLAYER TEXT COMMS)
  // ============================================================
  function renderComms() {
    const hasFaction = !!store.state.user.faction;
    const rows = store.commsMessages.map(m => `
      <tr>
        <td class="mono small nowrap" style="width:120px">${fmtDate(m.created_at)}</td>
        <td class="nowrap" style="width:160px">${m.faction_tag ? `<span class="c-cyan">[${esc(m.faction_tag)}]</span> ` : ''}<b>${esc(m.username)}</b></td>
        <td>${esc(m.content)}</td>
      </tr>
    `).join('');

    const html = `
      <div class="sec-title">KOMUNIKASI TEKS GALAKSI</div>
      <div class="box inline-form">
        <button class="btn btn-sm ${store.commsChannel === 'global' ? 'btn-ok' : ''}" id="btn-ch-global">Saluran Global</button>
        <button class="btn btn-sm ${store.commsChannel === 'faction' ? 'btn-ok' : ''}" id="btn-ch-faction" ${!hasFaction ? 'disabled' : ''}>Saluran Faksi</button>
        <button class="btn btn-sm" id="btn-comms-refresh">Muat Ulang Pesan</button>
      </div>
      <div class="tbl-wrap">
        <table>
          <tr><th>Waktu</th><th>Komandan</th><th>Pesan</th></tr>
          ${rows || '<tr><td colspan="3" class="center c-muted">Belum ada pesan di saluran ini. Sapa komandan lain!</td></tr>'}
        </table>
      </div>
      <div class="box inline-form" style="width:100%">
        <input type="text" id="comms-input" placeholder="Tulis pesan teks (maks 260 karakter)..." style="flex:1; min-width:200px">
        <button class="btn btn-ok" id="btn-comms-send">Kirim</button>
      </div>
    `;

    renderShell(html);

    document.getElementById('btn-ch-global').onclick = () => { store.commsChannel = 'global'; switchTab('comms'); };
    document.getElementById('btn-ch-faction').onclick = () => { store.commsChannel = 'faction'; switchTab('comms'); };
    document.getElementById('btn-comms-refresh').onclick = () => switchTab('comms');

    const send = async () => {
      const inp = document.getElementById('comms-input');
      const content = inp.value.trim();
      if (!content) return;
      try {
        const res = await api('/api/comms', { method: 'POST', body: { channel: store.commsChannel, content } });
        store.commsMessages = res.messages || [];
        render();
      } catch (e) { setNotice('error', e.message); render(); }
    };
    document.getElementById('btn-comms-send').onclick = send;
    document.getElementById('comms-input').onkeydown = (ev) => { if (ev.key === 'Enter') send(); };
  }

  // ============================================================
  // TAB 11: ALIANSI / FAKSI (CUSTOM BANNER + WARNA RGB, TANPA RANK)
  // ============================================================
  function renderFactions() {
    const fd = store.factionsData || { factions: [], myFactionId: null, members: [] };
    const myFac = store.state.user.faction;
    const opts = store.config.BANNER_OPTIONS;
    const d = store.factionDraft;
    const rgbCss = `rgb(${d.colorR}, ${d.colorG}, ${d.colorB})`;

    const bannerEditorHtml = (isEdit) => `
      <div class="sec-title">${isEdit ? 'UBAH WARNA RGB &amp; BANNER ALIANSI' : 'DESAIN WARNA RGB &amp; BANNER ALIANSI'}</div>
      <div class="tbl-wrap">
        <table>
          <tr>
            <th style="width:26%">Pratinjau Banner &amp; Peta</th>
            <td>
              <div class="inline-form" style="gap:12px">
                <div id="banner-live-preview">${renderFactionBannerSvg(rgbCss, d.banner, 68)}</div>
                <div>
                  <div>Warna di Peta Penaklukan: <span id="rgb-swatch-preview" class="color-swatch" style="background:${rgbCss}"></span><b class="mono" id="rgb-text-preview">${rgbCss}</b></div>
                  <div class="small c-muted">Warna RGB ini tampil pada wilayah kekuasaan &amp; nama aliansimu di Peta Penaklukan Galaksi!</div>
                </div>
              </div>
            </td>
          </tr>
          <tr>
            <th>Warna Aliansi (RGB)</th>
            <td>
              <div class="rgb-row"><span style="width:18px" class="c-red"><b>R</b></span><input type="range" min="0" max="255" id="rgb-r-range" value="${d.colorR}"><input type="number" min="0" max="255" id="rgb-r-num" value="${d.colorR}"></div>
              <div class="rgb-row"><span style="width:18px" class="c-green"><b>G</b></span><input type="range" min="0" max="255" id="rgb-g-range" value="${d.colorG}"><input type="number" min="0" max="255" id="rgb-g-num" value="${d.colorG}"></div>
              <div class="rgb-row"><span style="width:18px" class="c-cyan"><b>B</b></span><input type="range" min="0" max="255" id="rgb-b-range" value="${d.colorB}"><input type="number" min="0" max="255" id="rgb-b-num" value="${d.colorB}"></div>
            </td>
          </tr>
          <tr>
            <th>Bentuk, Pola &amp; Lambang</th>
            <td class="inline-form" style="gap:8px">
              <label class="small">Bentuk:</label>
              <select id="bn-shape">${opts.shapes.map(x => `<option value="${x.id}" ${d.banner.shape === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
              <label class="small">Pola:</label>
              <select id="bn-pattern">${opts.patterns.map(x => `<option value="${x.id}" ${d.banner.pattern === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
              <label class="small">Lambang:</label>
              <select id="bn-emblem">${opts.emblems.map(x => `<option value="${x.id}" ${d.banner.emblem === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
            </td>
          </tr>
          <tr>
            <th>Warna Aksen Banner (RGB)</th>
            <td class="inline-form">
              <span class="c-red small">R:</span><input type="number" min="0" max="255" id="acc-r" value="${d.banner.accentR}" style="width:58px">
              <span class="c-green small">G:</span><input type="number" min="0" max="255" id="acc-g" value="${d.banner.accentG}" style="width:58px">
              <span class="c-cyan small">B:</span><input type="number" min="0" max="255" id="acc-b" value="${d.banner.accentB}" style="width:58px">
            </td>
          </tr>
          ${isEdit ? `
            <tr>
              <th>Deskripsi Aliansi</th>
              <td><input type="text" id="edit-fac-desc" value="${esc(myFac.description || '')}" maxlength="140" style="width:100%"></td>
            </tr>
            <tr>
              <td colspan="2"><button class="btn btn-ok" id="btn-save-faction-custom">Simpan Warna RGB &amp; Banner Aliansi</button></td>
            </tr>
          ` : ''}
        </table>
      </div>
    `;

    let myFacHtml = '';
    if (myFac) {
      const memRows = fd.members.map(m => `
        <tr>
          <td><b>${esc(m.username)}</b></td>
          <td class="num">Lv.${m.level}</td>
          <td>${m.isOnline ? '<span class="c-green">Online</span>' : '<span class="c-muted">Offline</span>'}</td>
        </tr>
      `).join('');

      myFacHtml = `
        <div class="sec-title">ALIANSIMU: [${esc(myFac.tag)}] ${esc(myFac.name)}</div>
        <div class="box">
          <div class="inline-form" style="gap:12px; align-items:center">
            ${renderFactionBannerSvg(myFac.colorCss, myFac.banner, 56)}
            <div>
              <div><b style="color:${esc(myFac.colorCss)}">[${esc(myFac.tag)}] ${esc(myFac.name)}</b> · <span class="mono small">${esc(myFac.colorCss)}</span></div>
              <div class="small">${esc(myFac.description || 'Tidak ada deskripsi.')}</div>
              <div class="small c-muted">Kapasitas pertahanan maksimal per titik Penaklukan Galaksi: <b>${fmt(fd.members.length * 50000)} kapal</b> (${fd.members.length} anggota × 50.000).</div>
            </div>
          </div>
          <div style="margin-top:8px">
            <button class="btn btn-sm btn-danger" id="btn-leave-faction">Keluar dari Aliansi</button>
          </div>
        </div>
        ${bannerEditorHtml(true)}
        <div class="sec-title">ANGGOTA ALIANSI (${fd.members.length})</div>
        <div class="tbl-wrap">
          <table>
            <tr><th>Anggota</th><th class="num">Level</th><th>Status</th></tr>
            ${memRows}
          </table>
        </div>
      `;
    } else {
      myFacHtml = `
        <div class="sec-title">DIRIKAN ALIANSI BARU</div>
        <div class="tbl-wrap">
          <table>
            <tr><th style="width:28%">Tag (2-5 Huruf/Angka)</th><td><input type="text" id="fac-tag" maxlength="5" placeholder="Contoh: NOVA"></td></tr>
            <tr><th>Nama Aliansi</th><td><input type="text" id="fac-name" maxlength="32" placeholder="Contoh: Orion Empire" style="width:240px"></td></tr>
            <tr><th>Deskripsi</th><td><input type="text" id="fac-desc" maxlength="140" placeholder="Visi singkat aliansi..." style="width:100%"></td></tr>
          </table>
        </div>
        ${bannerEditorHtml(false)}
        <div class="box center">
          <button class="btn btn-ok" id="btn-create-faction" style="padding:6px 18px">Dirikan Aliansi &amp; Terapkan Banner</button>
        </div>
      `;
    }

    const facRows = fd.factions.map(f => `
      <tr>
        <td class="center" style="width:44px">${renderFactionBannerSvg(f.colorCss, f.banner, 34)}</td>
        <td class="mono"><b style="color:${esc(f.colorCss)}">[${esc(f.tag)}]</b></td>
        <td>
          <b style="color:${esc(f.colorCss)}">${esc(f.name)}</b>
          <div class="small c-muted">${esc(f.description)}</div>
        </td>
        <td class="mono small"><span class="color-swatch" style="background:${esc(f.colorCss)}"></span>${esc(f.colorCss)}</td>
        <td class="num">${f.memberCount} komandan</td>
        <td class="center">
          ${!fd.myFactionId
            ? `<button class="btn btn-sm btn-ok" data-join-fac="${f.id}">Gabung</button>`
            : (fd.myFactionId === f.id ? '<span class="c-green">Aliansimu</span>' : '<span class="c-muted">-</span>')}
        </td>
      </tr>
    `).join('');

    const html = `
      ${myFacHtml}
      <div class="sec-title">DAFTAR ALIANSI DI GALAKSI (TANPA PERINGKAT)</div>
      <div class="tbl-wrap">
        <table>
          <tr><th class="center">Banner</th><th>Tag</th><th>Nama Aliansi</th><th>Warna RGB</th><th class="num">Anggota</th><th class="center">Aksi</th></tr>
          ${facRows || '<tr><td colspan="6" class="center c-muted">Belum ada Aliansi berdiri di galaksi. Jadilah pendiri pertama!</td></tr>'}
        </table>
      </div>
    `;

    renderShell(html);

    // Live update pratinjau banner & warna RGB (tanpa animasi)
    const updatePreview = () => {
      const clamp = v => Math.max(0, Math.min(255, Math.round(Number(v) || 0)));
      d.colorR = clamp(document.getElementById('rgb-r-num')?.value);
      d.colorG = clamp(document.getElementById('rgb-g-num')?.value);
      d.colorB = clamp(document.getElementById('rgb-b-num')?.value);
      d.banner.shape = document.getElementById('bn-shape')?.value || 'shield';
      d.banner.pattern = document.getElementById('bn-pattern')?.value || 'stripe';
      d.banner.emblem = document.getElementById('bn-emblem')?.value || 'star';
      d.banner.accentR = clamp(document.getElementById('acc-r')?.value);
      d.banner.accentG = clamp(document.getElementById('acc-g')?.value);
      d.banner.accentB = clamp(document.getElementById('acc-b')?.value);
      const css = `rgb(${d.colorR}, ${d.colorG}, ${d.colorB})`;
      const prev = document.getElementById('banner-live-preview');
      const sw = document.getElementById('rgb-swatch-preview');
      const txt = document.getElementById('rgb-text-preview');
      if (prev) prev.innerHTML = renderFactionBannerSvg(css, d.banner, 68);
      if (sw) sw.style.background = css;
      if (txt) txt.textContent = css;
    };

    for (const ch of ['r', 'g', 'b']) {
      const rng = document.getElementById(`rgb-${ch}-range`);
      const num = document.getElementById(`rgb-${ch}-num`);
      if (rng && num) {
        rng.oninput = () => { num.value = rng.value; updatePreview(); };
        num.oninput = () => { rng.value = Math.max(0, Math.min(255, Number(num.value) || 0)); updatePreview(); };
      }
    }
    for (const id of ['bn-shape', 'bn-pattern', 'bn-emblem', 'acc-r', 'acc-g', 'acc-b']) {
      const el = document.getElementById(id);
      if (el) el.onchange = updatePreview;
    }

    const btnSaveCustom = document.getElementById('btn-save-faction-custom');
    if (btnSaveCustom) {
      btnSaveCustom.onclick = async () => {
        updatePreview();
        const description = document.getElementById('edit-fac-desc').value.trim();
        try {
          await api('/api/factions/customize', {
            method: 'POST',
            body: { colorR: d.colorR, colorG: d.colorG, colorB: d.colorB, banner: d.banner, description },
          });
          setNotice('ok', 'Warna RGB & Banner Aliansi berhasil disimpan! Peta Penaklukan langsung diperbarui.');
          await switchTab('factions');
        } catch (e) { setNotice('error', e.message); render(); }
      };
    }

    const btnLeave = document.getElementById('btn-leave-faction');
    if (btnLeave) {
      btnLeave.onclick = async () => {
        try {
          await api('/api/factions/leave', { method: 'POST' });
          setNotice('ok', 'Kamu telah keluar dari Aliansi. Garnisunmu di titik aliansi dikembalikan ke Ibu Kota.');
          await switchTab('factions');
        } catch (e) { setNotice('error', e.message); render(); }
      };
    }

    const btnCreate = document.getElementById('btn-create-faction');
    if (btnCreate) {
      btnCreate.onclick = async () => {
        updatePreview();
        const tag = document.getElementById('fac-tag').value.trim();
        const name = document.getElementById('fac-name').value.trim();
        const description = document.getElementById('fac-desc').value.trim();
        try {
          await api('/api/factions/create', {
            method: 'POST',
            body: { tag, name, description, colorR: d.colorR, colorG: d.colorG, colorB: d.colorB, banner: d.banner },
          });
          setNotice('ok', `Aliansi [${tag.toUpperCase()}] berhasil didirikan dengan banner & warna RGB pilihanmu!`);
          await switchTab('factions');
        } catch (e) { setNotice('error', e.message); render(); }
      };
    }

    document.querySelectorAll('[data-join-fac]').forEach(btn => {
      btn.onclick = async () => {
        const factionId = Number(btn.getAttribute('data-join-fac'));
        try {
          await api('/api/factions/join', { method: 'POST', body: { factionId } });
          setNotice('ok', 'Berhasil bergabung ke Aliansi!');
          await switchTab('factions');
        } catch (e) { setNotice('error', e.message); render(); }
      };
    });
  }

  // ============================================================
  // TAB BARU: CONQUER THE GALAXY (PETA GELEMBUNG VORONOI ALA STARFRONT)
  // ============================================================
  function clipPolygonHalfPlane(poly, px, py, nx, ny, sameOwnerEdge) {
    if (poly.length < 3) return [];
    const out = [];
    const n = poly.length;
    const dist = (v) => (v.x - px) * nx + (v.y - py) * ny;
    for (let i = 0; i < n; i++) {
      const cur = poly[i];
      const nxt = poly[(i + 1) % n];
      const dCur = dist(cur);
      const dNxt = dist(nxt);
      const inCur = dCur <= 1e-6;
      const inNxt = dNxt <= 1e-6;
      if (inCur && inNxt) {
        out.push({ x: cur.x, y: cur.y, sameOwner: cur.sameOwner });
      } else if (inCur && !inNxt) {
        out.push({ x: cur.x, y: cur.y, sameOwner: cur.sameOwner });
        const t = dCur / (dCur - dNxt);
        out.push({
          x: cur.x + (nxt.x - cur.x) * t,
          y: cur.y + (nxt.y - cur.y) * t,
          sameOwner: sameOwnerEdge,
        });
      } else if (!inCur && inNxt) {
        const t = dCur / (dCur - dNxt);
        out.push({
          x: cur.x + (nxt.x - cur.x) * t,
          y: cur.y + (nxt.y - cur.y) * t,
          sameOwner: cur.sameOwner,
        });
      }
    }
    return out;
  }

  function computeBubblePolygon(s, allSectors, bubbleR) {
    const steps = 72;
    const enemyGap = 1.6;
    let poly = [];
    for (let k = 0; k < steps; k++) {
      const ang = (k / steps) * Math.PI * 2;
      poly.push({
        x: s.x + Math.cos(ang) * bubbleR,
        y: s.y + Math.sin(ang) * bubbleR,
        sameOwner: false,
      });
    }
    for (const other of allSectors) {
      if (other.id === s.id) continue;
      const dx = other.x - s.x;
      const dy = other.y - s.y;
      const d = Math.hypot(dx, dy);
      if (d <= 1e-6 || d >= bubbleR * 2) continue;
      const nx = dx / d;
      const ny = dy / d;
      const isSame = other.ownerKey === s.ownerKey;
      const shift = isSame ? 0 : enemyGap;
      const px = (s.x + other.x) * 0.5 - nx * shift;
      const py = (s.y + other.y) * 0.5 - ny * shift;
      poly = clipPolygonHalfPlane(poly, px, py, nx, ny, isSame);
      if (poly.length < 3) break;
    }
    return poly;
  }

  function getConquestViewBox(meta, view) {
    const W = meta.width || 1300;
    const H = meta.height || 860;
    const zoom = Math.max(0.65, Math.min(3.5, view.zoom || 1));
    const vw = W / zoom;
    const vh = H / zoom;
    const cx = Math.max(60, Math.min(W - 60, view.cx ?? W * 0.5));
    const cy = Math.max(60, Math.min(H - 60, view.cy ?? H * 0.5));
    view.cx = cx;
    view.cy = cy;
    view.zoom = zoom;
    return { x: cx - vw * 0.5, y: cy - vh * 0.5, w: vw, h: vh };
  }

  function buildConquestSvg(sectors, edges, selectedId, meta, view) {
    const W = meta.width || 1300;
    const H = meta.height || 860;
    const bubbleR = meta.bubbleRadius || 78;
    const byId = new Map(sectors.map(s => [s.id, s]));

    // 1. Hitung poligon gelembung Voronoi per sektor (gabung jadi awan jika pemilik sama, nempel rata tanpa tumpang tindih jika lawan!)
    const ownerGroups = new Map();
    for (const s of sectors) {
      const poly = computeBubblePolygon(s, sectors, bubbleR);
      if (!ownerGroups.has(s.ownerKey)) {
        ownerGroups.set(s.ownerKey, { label: s.ownerLabel, rgb: s.colorRgb, css: s.colorCss, polys: [], nodes: [] });
      }
      const grp = ownerGroups.get(s.ownerKey);
      grp.polys.push(poly);
      grp.nodes.push(s);
    }

    // 2. Cari komponen awan yang saling menyentuh (jarak < 2 * bubbleR & pemilik sama) untuk penempatan nama wilayah
    const visited = new Set();
    const clouds = [];
    for (const s of sectors) {
      if (visited.has(s.id)) continue;
      const compNodes = [];
      const q = [s];
      visited.add(s.id);
      while (q.length > 0) {
        const cur = q.shift();
        compNodes.push(cur);
        for (const nxt of sectors) {
          if (visited.has(nxt.id) || nxt.ownerKey !== cur.ownerKey) continue;
          if (Math.hypot(nxt.x - cur.x, nxt.y - cur.y) < bubbleR * 2 - 2) {
            visited.add(nxt.id);
            q.push(nxt);
          }
        }
      }
      clouds.push({ label: s.ownerLabel, css: s.colorCss, nodes: compNodes });
    }

    // Latar belakang bintang statis ringan
    let bgStars = '';
    for (let i = 0; i < 85; i++) {
      const sx = ((i * 251 + 47) % (W - 20)) + 10;
      const sy = ((i * 173 + 31) % (H - 20)) + 10;
      bgStars += `<circle cx="${sx}" cy="${sy}" r="${i % 5 === 0 ? 1.4 : 0.85}" fill="#bcd7f5" opacity="${i % 3 === 0 ? 0.5 : 0.22}"/>`;
    }

    // Lapisan isi awan (opacity seragam pada grup -> bebas celah & bebas tumpang tindih!) + garis batas luar & perbatasan lawan
    let fillLayers = '';
    let borderLayers = '';
    for (const [, grp] of ownerGroups.entries()) {
      const polyEls = grp.polys.map(poly => {
        if (poly.length < 3) return '';
        const pts = poly.map(v => `${v.x.toFixed(1)},${v.y.toFixed(1)}`).join(' ');
        return `<polygon points="${pts}"/>`;
      }).join('');
      fillLayers += `<g fill="${grp.css}" stroke="${grp.css}" stroke-width="0.8" stroke-linejoin="round" opacity="0.22">${polyEls}</g>`;

      // Gambar hanya tepi luar & tepi perbatasan lawan (lewati tepi sesama pemilik agar menyatu seperti awan)
      const dParts = [];
      for (const poly of grp.polys) {
        const n = poly.length;
        for (let i = 0; i < n; i++) {
          const a = poly[i];
          if (a.sameOwner) continue;
          const b = poly[(i + 1) % n];
          dParts.push(`M${a.x.toFixed(1)},${a.y.toFixed(1)}L${b.x.toFixed(1)},${b.y.toFixed(1)}`);
        }
      }
      borderLayers += `<path d="${dParts.join('')}" fill="none" stroke="${grp.css}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" opacity="0.92"/>`;
    }

    // Jalur konstelasi bintang antar titik
    let edgeSvg = '';
    for (const [aId, bId] of edges) {
      const a = byId.get(aId);
      const b = byId.get(bId);
      if (!a || !b) continue;
      const sameOwner = a.ownerKey === b.ownerKey;
      const col = sameOwner ? a.colorCss : '#4a6285';
      edgeSvg += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${col}" stroke-width="${sameOwner ? 1.2 : 0.9}" opacity="${sameOwner ? 0.52 : 0.28}"/>`;
    }

    // Titik-titik sektor tak beraturan (klik langsung di peta)
    let nodesSvg = '';
    for (const s of sectors) {
      const isSel = s.id === selectedId;
      const d = isSel ? 10 : 6.5;
      const pts = `${s.x},${s.y - d} ${s.x + d},${s.y} ${s.x},${s.y + d} ${s.x - d},${s.y}`;
      nodesSvg += `
        <g data-pick-sector="${s.id}" style="cursor:pointer">
          <circle cx="${s.x}" cy="${s.y}" r="18" fill="transparent"/>
          ${isSel ? `<circle cx="${s.x}" cy="${s.y}" r="15" fill="none" stroke="#ffffff" stroke-width="2"/>` : ''}
          <polygon points="${pts}" fill="#050a14" stroke="${isSel ? '#ffffff' : s.colorCss}" stroke-width="${isSel ? 2.4 : 1.8}"/>
          <circle cx="${s.x}" cy="${s.y}" r="${isSel ? 3.2 : 2.1}" fill="${isSel ? '#ffffff' : s.colorCss}"/>
          <text x="${s.x}" y="${s.y + 18}" text-anchor="middle" fill="${isSel ? '#ffffff' : '#c7d8ee'}" font-size="${isSel ? 10.5 : 8.5}" font-weight="${isSel ? 'bold' : 'normal'}" font-family="Verdana,Arial,sans-serif" opacity="${isSel ? 1 : 0.82}">${esc(s.id)}</text>
        </g>
      `;
    }

    // Nama penguasa di dalam awan wilayahnya (aman dari lubang tengah!)
    let labelsSvg = '';
    for (const comp of clouds) {
      let lx = comp.nodes.reduce((sum, n) => sum + n.x, 0) / comp.nodes.length;
      let ly = comp.nodes.reduce((sum, n) => sum + n.y, 0) / comp.nodes.length;

      // Jika titik tengah jatuh di lubang kosong, geser ke sub-klaster terpadat dalam awan
      const nearAny = comp.nodes.some(n => Math.hypot(n.x - lx, n.y - ly) <= bubbleR * 0.92);
      if (!nearAny && comp.nodes.length > 2) {
        let bestNode = comp.nodes[0];
        let bestScore = -1;
        for (const n of comp.nodes) {
          let sc = 0;
          for (const m of comp.nodes) {
            if (Math.hypot(n.x - m.x, n.y - m.y) < bubbleR * 1.95) sc++;
          }
          if (sc > bestScore) { bestScore = sc; bestNode = n; }
        }
        const localGroup = comp.nodes.filter(m => Math.hypot(bestNode.x - m.x, bestNode.y - m.y) < bubbleR * 1.95);
        lx = localGroup.reduce((sum, n) => sum + n.x, 0) / localGroup.length;
        ly = localGroup.reduce((sum, n) => sum + n.y, 0) / localGroup.length;
      }

      const cnt = comp.nodes.length;
      const fontSize = cnt >= 10 ? 34 : (cnt >= 5 ? 24 : (cnt >= 2 ? 17 : 13));
      const tx = Math.round(lx);
      const ty = Math.round(ly) - (cnt === 1 ? 16 : 4);
      labelsSvg += `
        <text x="${tx}" y="${ty}" text-anchor="middle" fill="#040812" stroke="#040812" stroke-width="5" opacity="0.78"
              font-size="${fontSize}" font-weight="bold" font-family="Verdana,Arial,sans-serif" style="pointer-events:none">${esc(comp.label)}</text>
        <text x="${tx}" y="${ty}" text-anchor="middle" fill="${comp.css}" opacity="0.92"
              font-size="${fontSize}" font-weight="bold" font-family="Verdana,Arial,sans-serif" style="pointer-events:none">${esc(comp.label)}</text>
      `;
    }

    const vb = getConquestViewBox(meta, view);
    return `
      <svg id="conquest-svg" xmlns="http://www.w3.org/2000/svg" viewBox="${vb.x.toFixed(1)} ${vb.y.toFixed(1)} ${vb.w.toFixed(1)} ${vb.h.toFixed(1)}" preserveAspectRatio="xMidYMid meet" class="conquest-svg">
        <rect x="-400" y="-400" width="${W + 800}" height="${H + 800}" fill="#050a14"/>
        ${bgStars}
        ${fillLayers}
        ${borderLayers}
        ${edgeSvg}
        ${nodesSvg}
        ${labelsSvg}
      </svg>
    `;
  }

  function renderConquest() {
    const cd = store.conquestData;
    const st = store.state;
    const p = st.activePlanet;
    const cfg = store.config;
    if (!cd || !cd.sectors) {
      renderShell('<div class="box">Memuat Peta Penaklukan Galaksi...</div>');
      return;
    }

    const meta = cd.mapMeta || { width: 1300, height: 860, bubbleRadius: 78 };
    const sel = cd.sectors.find(s => s.id === store.selectedSectorId) || cd.sectors[0];
    if (sel) store.selectedSectorId = sel.id;
    const maxCap = cd.maxGarrisonPerPlayer || 50000;
    const remCap = Math.max(0, maxCap - (sel.myGarrisonCount || 0));

    // Ringkasan legenda penguasa untuk kotak pojok kiri atas peta
    const ownerCounts = new Map();
    for (const s of cd.sectors) {
      if (!ownerCounts.has(s.ownerKey)) {
        ownerCounts.set(s.ownerKey, { label: s.ownerLabel, css: s.colorCss, count: 0 });
      }
      ownerCounts.get(s.ownerKey).count += 1;
    }
    const legendRowsHtml = Array.from(ownerCounts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 7)
      .map(it => `
        <div class="map-legend-row">
          <span><span class="color-swatch" style="background:${esc(it.css)}; width:9px; height:9px"></span>${esc(it.label)}</span>
          <b style="color:${esc(it.css)}">${it.count}</b>
        </div>
      `).join('');

    // Ringkasan armada bertahan di sektor terpilih
    let defDetailHtml = '';
    if (sel.ownerType === 'npc') {
      const list = Object.entries(sel.npcShips || {}).filter(([, q]) => q > 0)
        .map(([id, q]) => `${cfg.SHIPS[id]?.name || id}: <b>${fmt(q)}</b>`).join(', ');
      defDetailHtml = list || '<span class="c-muted">Tidak ada garnisun</span>';
    } else {
      const memList = (sel.garrisonsByMember || []).map(g =>
        `${esc(g.username)}: <b>${fmt(g.count)} / ${fmt(maxCap)}</b> kapal`
      ).join(' | ');
      defDetailHtml = memList || '<span class="c-muted">Belum ada garnisun pertahanan (rentan direbut!)</span>';
    }

    // Daftar kapal siaga di planet aktif untuk dikirim menyerang / memperkuat titik
    const availShips = Object.entries(p.ships || {}).filter(([, q]) => q > 0);
    const shipInputRows = availShips.map(([id, avail]) => {
      const s = cfg.SHIPS[id];
      return `
        <tr>
          <td><img class="thumb-unit-sm" src="/img/ships/${esc(id)}.jpg" alt="${esc(s.name)}"><b>${esc(s.name)}</b></td>
          <td class="num small">${s.hull}/${s.shield}/${s.damage}</td>
          <td class="num"><b>${fmt(avail)}</b></td>
          <td class="nowrap">
            <input type="number" min="0" max="${avail}" value="0" data-cq-ship="${id}">
            <button class="btn btn-sm" data-cq-all="${id}" data-max="${avail}">Semua</button>
          </td>
        </tr>
      `;
    }).join('');

    const voidDropsText = (sel.voidDrops || []).length > 0
      ? sel.voidDrops.map(id => cfg.SHIPS[id]?.name || id).join(', ')
      : '-';

    const zoomPct = Math.round((store.mapView.zoom || 1) * 100);

    const html = `
      <div class="sec-title">CONQUER THE GALAXY — PETA PENAKLUKAN GALAKSI (${cd.sectors.length} TITIK · KLIK LANGSUNG DI PETA)</div>
      <div class="box small">
        Rebut titik galaksi untuk memperoleh <b>Kredit &amp; Antimateri/hari</b> bagi setiap pemain (tanpa batas tampung).
        Wilayah sesama penguasa menyatu membentuk awan; perbatasan dengan lawan saling menempel tanpa tumpang tindih.
        Pemain solo tampil <b style="color:rgb(154,164,178)">abu-abu</b>; anggota aliansi tampil dengan <b>Nama &amp; Warna RGB Aliansi</b>.
        Maksimal pertahanan <b>50.000 kapal/pemain/titik</b>.
      </div>

      <div class="conquest-map-wrap">
        <div class="map-legend">${legendRowsHtml}</div>
        ${buildConquestSvg(cd.sectors, cd.edges, sel.id, meta, store.mapView)}
        <div class="map-hint">Klik titik untuk memilih · Geser peta atau pakai tombol panah &amp; zoom</div>
        <div class="map-controls">
          <div class="map-ctrl-box">
            <div class="map-dpad">
              <span></span>
              <button class="btn" id="map-pan-up" title="Geser Atas">&#9650;</button>
              <span></span>
              <button class="btn" id="map-pan-left" title="Geser Kiri">&#9664;</button>
              <button class="btn" id="map-center-sel" title="Pusatkan ke Titik Terpilih">&#9678;</button>
              <button class="btn" id="map-pan-right" title="Geser Kanan">&#9654;</button>
              <span></span>
              <button class="btn" id="map-pan-down" title="Geser Bawah">&#9660;</button>
              <span></span>
            </div>
          </div>
          <div class="map-ctrl-box">
            <div class="map-zoom-bar">
              <button class="btn" id="map-zoom-out" title="Perkecil (Zoom Out)">&#8722;</button>
              <span class="map-zoom-lbl" id="map-zoom-lbl">${zoomPct}%</span>
              <button class="btn" id="map-zoom-in" title="Perbesar (Zoom In)">+</button>
              <button class="btn btn-sm" id="map-zoom-reset" title="Reset Peta">Reset</button>
            </div>
          </div>
        </div>
      </div>

      <div class="sec-title">TITIK TERPILIH: ${esc(sel.name)} (${esc(sel.id)}) — TIER ${sel.tier}</div>
      <div class="tbl-wrap">
        <table>
          <tr>
            <th style="width:26%">Penguasa Saat Ini</th>
            <td>
              <div class="inline-form" style="gap:6px">
                ${sel.ownerBanner ? renderFactionBannerSvg(sel.colorCss, sel.ownerBanner, 28) : `<span class="color-swatch" style="background:${esc(sel.colorCss)}"></span>`}
                <b style="color:${esc(sel.colorCss)}">${esc(sel.ownerLabel)}</b>
                ${sel.ownerType === 'player' ? '<span class="small c-muted">(Solo · Tanpa Aliansi)</span>' : (sel.ownerType === 'faction' ? '<span class="small c-cyan">(Aliansi)</span>' : '<span class="small c-muted">(NPC)</span>')}
              </div>
            </td>
            <th style="width:22%">Hadiah Harian / Pemain</th>
            <td class="mono"><span class="c-amber"><b>+${fmt(sel.creditsPerDay)}</b> Kredit/hari</span> · <span class="c-void"><b>+${fmt(sel.antimatterPerDay)}</b> Antimateri/hari</span></td>
          </tr>
          <tr>
            <th>Total Garnisun Bertahan</th>
            <td><b>${fmt(sel.totalDefenders)} kapal</b> <div class="small">${defDetailHtml}</div></td>
            <th>Drop Blueprint The Void</th>
            <td class="small c-void">${esc(voidDropsText)}</td>
          </tr>
          ${sel.canReinforce ? `
            <tr>
              <th>Kuota Pertahananmu</th>
              <td colspan="3">
                Garnisunmu di titik ini: <b>${fmt(sel.myGarrisonCount)} / ${fmt(maxCap)} kapal</b> (Sisa kuota: <b>${fmt(remCap)}</b> kapal).
                ${sel.myGarrisonCount > 0 ? `<button class="btn btn-sm btn-danger" id="btn-cq-withdraw" style="margin-left:8px">Tarik Garnisun Saya ke ${esc(p.name)}</button>` : ''}
              </td>
            </tr>
          ` : ''}
        </table>
      </div>

      <div class="sec-title">KERAHKAN ARMADA DARI PLANET AKTIF (${esc(p.name)}) KE ${esc(sel.name)}</div>
      <div class="tbl-wrap">
        <table>
          <tr><th>Kapal Siaga</th><th class="num">H/S/D</th><th class="num">Siaga</th><th>Jumlah Dikirim</th></tr>
          ${shipInputRows || '<tr><td colspan="4" class="center c-muted">Belum ada kapal bersiaga di planet aktif. Buat kapal di Galangan Kapal atau beli cepat di Toko Kredit.</td></tr>'}
        </table>
      </div>
      <div class="box center inline-form" style="width:100%; justify-content:center">
        <button class="btn" id="btn-cq-allships">Pilih Semua Kapal</button>
        ${!sel.isOwnedByMe
          ? `<button class="btn btn-danger" id="btn-cq-attack" ${!availShips.length ? 'disabled' : ''}>Serang &amp; Rebut Titik ${esc(sel.id)}</button>`
          : `<button class="btn btn-ok" id="btn-cq-reinforce" ${!availShips.length || remCap <= 0 ? 'disabled' : ''}>Kirim Pertahanan (Sisa Kuota ${fmt(remCap)})</button>`}
        ${sel.npcOrigin === 'void'
          ? `<button class="btn" id="btn-cq-voidraid" style="border-color:#9d4edd; color:#e0aaff" ${!availShips.length ? 'disabled' : ''}>Ekspedisi The Void (Farm Antimateri &amp; Blueprint)</button>`
          : ''}
      </div>
    `;

    renderShell(html);

    // Kontrol Geser (Pan) & Zoom Peta langsung pada SVG viewBox (instan, tanpa animasi)
    const svgEl = document.getElementById('conquest-svg');
    const zoomLblEl = document.getElementById('map-zoom-lbl');
    const applyViewBox = () => {
      if (!svgEl) return;
      const vb = getConquestViewBox(meta, store.mapView);
      svgEl.setAttribute('viewBox', `${vb.x.toFixed(1)} ${vb.y.toFixed(1)} ${vb.w.toFixed(1)} ${vb.h.toFixed(1)}`);
      if (zoomLblEl) zoomLblEl.textContent = `${Math.round(store.mapView.zoom * 100)}%`;
    };

    const panStep = () => 150 / (store.mapView.zoom || 1);
    document.getElementById('map-pan-up').onclick = () => { store.mapView.cy -= panStep(); applyViewBox(); };
    document.getElementById('map-pan-down').onclick = () => { store.mapView.cy += panStep(); applyViewBox(); };
    document.getElementById('map-pan-left').onclick = () => { store.mapView.cx -= panStep(); applyViewBox(); };
    document.getElementById('map-pan-right').onclick = () => { store.mapView.cx += panStep(); applyViewBox(); };
    document.getElementById('map-center-sel').onclick = () => {
      store.mapView.cx = sel.x;
      store.mapView.cy = sel.y;
      if (store.mapView.zoom < 1.35) store.mapView.zoom = 1.5;
      applyViewBox();
    };
    document.getElementById('map-zoom-in').onclick = () => { store.mapView.zoom = Math.min(3.5, store.mapView.zoom * 1.25); applyViewBox(); };
    document.getElementById('map-zoom-out').onclick = () => { store.mapView.zoom = Math.max(0.65, store.mapView.zoom / 1.25); applyViewBox(); };
    document.getElementById('map-zoom-reset').onclick = () => {
      store.mapView = { cx: meta.width * 0.5, cy: meta.height * 0.5, zoom: 1.0 };
      applyViewBox();
    };

    // Geser peta dengan mouse/sentuhan (drag) tanpa mengganggu klik titik
    let dragState = null;
    let movedDuringDrag = false;
    if (svgEl) {
      svgEl.onpointerdown = (ev) => {
        if (ev.button !== 0 && ev.pointerType === 'mouse') return;
        dragState = {
          pointerId: ev.pointerId,
          startX: ev.clientX,
          startY: ev.clientY,
          origCx: store.mapView.cx,
          origCy: store.mapView.cy,
        };
        movedDuringDrag = false;
        try { svgEl.setPointerCapture(ev.pointerId); } catch {}
      };
      svgEl.onpointermove = (ev) => {
        if (!dragState || ev.pointerId !== dragState.pointerId) return;
        const dxPx = ev.clientX - dragState.startX;
        const dyPx = ev.clientY - dragState.startY;
        if (!movedDuringDrag && Math.hypot(dxPx, dyPx) > 6) {
          movedDuringDrag = true;
          svgEl.classList.add('dragging');
        }
        if (movedDuringDrag) {
          const rect = svgEl.getBoundingClientRect();
          const vb = getConquestViewBox(meta, store.mapView);
          const scale = Math.max(vb.w / Math.max(1, rect.width), vb.h / Math.max(1, rect.height));
          store.mapView.cx = dragState.origCx - dxPx * scale;
          store.mapView.cy = dragState.origCy - dyPx * scale;
          applyViewBox();
        }
      };
      const endDrag = (ev) => {
        if (!dragState || ev.pointerId !== dragState.pointerId) return;
        svgEl.classList.remove('dragging');
        try { svgEl.releasePointerCapture(ev.pointerId); } catch {}
        dragState = null;
      };
      svgEl.onpointerup = endDrag;
      svgEl.onpointercancel = endDrag;
    }

    document.querySelectorAll('[data-pick-sector]').forEach(el => {
      el.onclick = () => {
        if (movedDuringDrag) return;
        store.selectedSectorId = el.getAttribute('data-pick-sector');
        clearNotice();
        render();
      };
    });

    document.querySelectorAll('[data-cq-all]').forEach(btn => {
      btn.onclick = () => {
        const id = btn.getAttribute('data-cq-all');
        const max = Number(btn.getAttribute('data-max'));
        const inp = document.querySelector(`[data-cq-ship="${id}"]`);
        if (inp) inp.value = max;
      };
    });

    const btnAll = document.getElementById('btn-cq-allships');
    if (btnAll) {
      btnAll.onclick = () => document.querySelectorAll('[data-cq-all]').forEach(b => b.click());
    }

    const collectShips = () => {
      const ships = {};
      document.querySelectorAll('[data-cq-ship]').forEach(inp => {
        const qty = Math.floor(Number(inp.value) || 0);
        if (qty > 0) ships[inp.getAttribute('data-cq-ship')] = qty;
      });
      return ships;
    };

    const runAttack = async (raidVoid) => {
      const ships = collectShips();
      try {
        const res = await api('/api/conquest/attack', {
          method: 'POST',
          body: { originPlanetId: p.id, sectorId: sel.id, ships, raidVoid },
        });
        applyState(res.state);
        store.conquestData = await api('/api/conquest');
        const r = res.result;
        const bpTxt = (r.blueprintDrops || []).length ? ` | Blueprint: ${r.blueprintDrops.map(x => x.name).join(', ')}` : '';
        if (r.outcome === 'attacker_win') {
          setNotice('ok', `${raidVoid ? 'Ekspedisi The Void MENANG!' : `Titik ${sel.name} BERHASIL DIREBUT!`} (+${fmt(r.captureCredits)} Kredit, +${fmt(r.antimatterGain)} Antimateri, +${fmt(r.atkXp)} XP${bpTxt}). Lihat rincian di tab Laporan.`);
        } else {
          setNotice('error', `Pertempuran di ${sel.name} selesai (${r.outcome === 'draw' ? 'SERI' : 'KALAH'}). ${fmt(r.returnedCount)} kapal selamat kembali. Lihat rincian di tab Laporan.`);
        }
        render();
      } catch (e) { setNotice('error', e.message); render(); }
    };

    const btnAtk = document.getElementById('btn-cq-attack');
    if (btnAtk) btnAtk.onclick = () => runAttack(false);

    const btnVoidRaid = document.getElementById('btn-cq-voidraid');
    if (btnVoidRaid) btnVoidRaid.onclick = () => runAttack(true);

    const btnReinf = document.getElementById('btn-cq-reinforce');
    if (btnReinf) {
      btnReinf.onclick = async () => {
        const ships = collectShips();
        try {
          const res = await api('/api/conquest/reinforce', {
            method: 'POST',
            body: { originPlanetId: p.id, sectorId: sel.id, ships },
          });
          applyState(res.state);
          store.conquestData = await api('/api/conquest');
          setNotice('ok', `Berhasil mengirim ${fmt(res.result.sendCount)} kapal pertahanan! Total garnisunmu di ${sel.name}: ${fmt(res.result.myTotalGarrison)} / ${fmt(maxCap)} kapal.`);
          render();
        } catch (e) { setNotice('error', e.message); render(); }
      };
    }

    const btnWithdraw = document.getElementById('btn-cq-withdraw');
    if (btnWithdraw) {
      btnWithdraw.onclick = async () => {
        try {
          const res = await api('/api/conquest/withdraw', {
            method: 'POST',
            body: { targetPlanetId: p.id, sectorId: sel.id },
          });
          applyState(res.state);
          store.conquestData = await api('/api/conquest');
          setNotice('ok', `${fmt(res.result.withdrawnCount)} kapal garnisun ditarik kembali ke ${p.name}.`);
          render();
        } catch (e) { setNotice('error', e.message); render(); }
      };
    }
  }

  // ============================================================
  // TAB BARU: TOKO KREDIT (BELI MATERIAL & KAPAL INSTAN TANPA WAKTU)
  // ============================================================
  function renderShop() {
    const st = store.state;
    const p = st.activePlanet;
    const cfg = store.config;
    const live = getLiveResources();

    const matRows = (cfg.SHOP_MATERIAL_PACKS || []).map(pk => {
      const canBuy = live.credits >= pk.credits;
      const content = [
        pk.metal > 0 ? `Metal +${fmt(pk.metal)}` : '',
        pk.crystal > 0 ? `Kristal +${fmt(pk.crystal)}` : '',
        pk.deut > 0 ? `Deut +${fmt(pk.deut)}` : '',
      ].filter(Boolean).join(' | ');
      return `
        <tr>
          <td><b>${esc(pk.name)}</b></td>
          <td class="mono small">${content}</td>
          <td class="num c-amber"><b>${fmt(pk.credits)} Kredit</b></td>
          <td class="nowrap">
            <div class="inline-form">
              <input type="number" min="1" max="1000" value="1" id="shop-mat-qty-${pk.id}">
              <button class="btn btn-sm btn-ok" data-buy-mat="${pk.id}" ${!canBuy ? 'disabled' : ''}>Beli Instan</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    const stdShips = Object.values(cfg.SHIPS).filter(s => !s.isVoid);
    const shipRows = stdShips.map(s => {
      const price = cfg.SHIP_CREDIT_PRICES[s.id] || 10;
      const maxBuy = Math.floor(live.credits / price);
      return `
        <tr>
          <td class="thumb-cell"><img class="thumb-unit" src="/img/ships/${esc(s.id)}.jpg" alt="${esc(s.name)}"></td>
          <td><b>${esc(s.name)}</b> <span class="small c-cyan">[${esc(s.cls)}]</span></td>
          <td class="num small">${s.hull} / ${s.shield} / ${s.damage}</td>
          <td class="num c-amber"><b>${fmt(price)} Kr</b></td>
          <td class="num">${fmt(p.ships[s.id] || 0)}</td>
          <td class="nowrap">
            <div class="inline-form">
              <input type="number" min="1" value="1" id="shop-ship-qty-${s.id}">
              <button class="btn btn-sm" data-shop-fill="${s.id}" data-val="10">10</button>
              <button class="btn btn-sm" data-shop-fill="${s.id}" data-val="${maxBuy}">Max(${fmt(maxBuy)})</button>
              <button class="btn btn-sm btn-ok" data-buy-ship="${s.id}" ${maxBuy <= 0 ? 'disabled' : ''}>Beli Instan</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    const html = `
      <div class="sec-title">TOKO KREDIT — PEMBELIAN INSTAN TANPA WAKTU TUNGGU (100% NON-P2W)</div>
      <div class="box small">
        Kredit milikmu: <b class="c-amber">${fmt(live.credits)} Kredit</b> (kapasitas tampung tidak terbatas · diperoleh dari menguasai titik di <b>Penaklukan Galaksi</b>).
        Seluruh material &amp; kapal yang dibeli langsung masuk ke planet aktif <b>${esc(p.name)}</b> dalam <b>0 detik</b>!
      </div>

      <div class="sec-title">PAKET MATERIAL INSTAN (0 DETIK)</div>
      <div class="tbl-wrap">
        <table>
          <tr><th>Paket Material</th><th>Isi</th><th class="num">Harga</th><th>Beli</th></tr>
          ${matRows}
        </table>
      </div>

      <div class="sec-title">BELI KAPAL INSTAN TANPA ANTREAN GALANGAN (0 DETIK)</div>
      <div class="tbl-wrap">
        <table>
          <tr><th class="center">Gambar</th><th>Kapal</th><th class="num">H / S / D</th><th class="num">Harga / Unit</th><th class="num">Siaga</th><th>Beli Cepat</th></tr>
          ${shipRows}
        </table>
      </div>
    `;

    renderShell(html);

    document.querySelectorAll('[data-buy-mat]').forEach(btn => {
      btn.onclick = async () => {
        const packId = btn.getAttribute('data-buy-mat');
        const qty = Number(document.getElementById(`shop-mat-qty-${packId}`).value) || 1;
        try {
          const res = await api('/api/shop/material', { method: 'POST', body: { planetId: p.id, packId, qty } });
          applyState(res.state);
          setNotice('ok', `Material instan berhasil dikirim ke ${p.name}!`);
          render();
        } catch (e) { setNotice('error', e.message); render(); }
      };
    });

    document.querySelectorAll('[data-shop-fill]').forEach(btn => {
      btn.onclick = () => {
        const id = btn.getAttribute('data-shop-fill');
        const val = Number(btn.getAttribute('data-val'));
        const inp = document.getElementById(`shop-ship-qty-${id}`);
        if (inp) inp.value = Math.max(1, val);
      };
    });

    document.querySelectorAll('[data-buy-ship]').forEach(btn => {
      btn.onclick = async () => {
        const shipId = btn.getAttribute('data-buy-ship');
        const qty = Number(document.getElementById(`shop-ship-qty-${shipId}`).value) || 0;
        try {
          const res = await api('/api/shop/ship', { method: 'POST', body: { planetId: p.id, shipId, qty } });
          applyState(res.state);
          setNotice('ok', `${fmt(qty)}x ${cfg.SHIPS[shipId].name} langsung bersiaga di ${p.name} (0 detik)!`);
          render();
        } catch (e) { setNotice('error', e.message); render(); }
      };
    });
  }

  // ============================================================
  // TAB BARU: LAB THE VOID (7 KAPAL BARU THE VOID + BLUEPRINT & ANTIMATERI)
  // ============================================================
  function renderVoidLab() {
    const st = store.state;
    const p = st.activePlanet;
    const cfg = store.config;
    const live = getLiveResources();
    const bps = st.user.blueprints || {};
    const unlocked = st.user.voidUnlocked || [];

    const rows = (cfg.VOID_SHIP_IDS || []).map(id => {
      const s = cfg.SHIPS[id];
      const isDone = unlocked.includes(id);
      const haveBp = bps[id] || 0;
      const canResearch = !isDone && haveBp >= s.blueprintReq && live.antimatter >= s.researchAntimatter;

      return `
        <tr>
          <td class="thumb-cell"><img class="thumb-unit" src="/img/ships/${esc(s.id)}.jpg" alt="${esc(s.name)}"></td>
          <td>
            <b class="c-void">${esc(s.name)}</b> <span class="small c-muted">[${esc(s.cls)}]</span>
            <div class="small c-muted">${esc(s.desc)}</div>
            <div class="small mono c-muted">Biaya produksi/unit: M:${fmt(s.cost.metal)} K:${fmt(s.cost.crystal)} D:${fmt(s.cost.deut)} <span class="c-void">AM:${fmt(s.cost.antimatter)}</span></div>
          </td>
          <td class="num small">${s.hull} / ${s.shield} / ${s.damage}</td>
          <td class="num">
            ${isDone
              ? '<span class="c-green"><b>Selesai</b></span>'
              : `<b class="${haveBp >= s.blueprintReq ? 'c-green' : 'c-amber'}">${fmt(haveBp)} / ${fmt(s.blueprintReq)}</b> BP`}
          </td>
          <td class="num c-void"><b>${fmt(s.researchAntimatter)} AM</b></td>
          <td class="center">
            ${isDone
              ? `<button class="btn btn-sm btn-ok" data-go-shipyard="1">Buat di Galangan</button>`
              : `<button class="btn btn-sm ${canResearch ? 'btn-ok' : ''}" data-research-void="${s.id}" ${!canResearch ? 'disabled' : ''}>Teliti Blueprint</button>`}
          </td>
        </tr>
      `;
    }).join('');

    const html = `
      <div class="sec-title">LABORATORIUM THE VOID — 7 KAPAL BARU ALIEN THE VOID</div>
      <div class="box small">
        Antimateri milikmu: <b class="c-void">${fmt(live.antimatter)} Antimateri</b> (tanpa batas tampung).<br>
        <b>Cara membuka Kapal The Void:</b>
        (1) Kumpulkan <b>Blueprint</b> &amp; <b>Antimateri</b> dari <b>Sektor Alien The Void (S42–S60)</b> di tab <b>Penaklukan</b>.
        (2) Teliti Blueprint di bawah menggunakan Antimateri.
        (3) Setelah terbuka, buat kapal The Void tanpa batas jumlah di tab <b>Galangan Kapal</b>!
        <div style="margin-top:6px"><button class="btn btn-sm" id="btn-goto-conquest">Buka Peta Penaklukan (Cari Sektor The Void)</button></div>
      </div>

      <div class="tbl-wrap">
        <table>
          <tr>
            <th class="center">Gambar</th>
            <th>Kapal The Void (7 Versi)</th>
            <th class="num">Hull / Shd / Dmg</th>
            <th class="num">Blueprint</th>
            <th class="num">Riset Antimateri</th>
            <th class="center">Status / Aksi</th>
          </tr>
          ${rows}
        </table>
      </div>
    `;

    renderShell(html);

    document.getElementById('btn-goto-conquest').onclick = () => {
      store.selectedSectorId = 'S42';
      store.mapView = { cx: 830, cy: 520, zoom: 1.35 };
      switchTab('conquest');
    };
    document.querySelectorAll('[data-go-shipyard]').forEach(btn => {
      btn.onclick = () => switchTab('shipyard');
    });
    document.querySelectorAll('[data-research-void]').forEach(btn => {
      btn.onclick = async () => {
        const shipId = btn.getAttribute('data-research-void');
        try {
          const res = await api('/api/void/research', { method: 'POST', body: { shipId, planetId: p.id } });
          applyState(res.state);
          setNotice('ok', `Penelitian ${cfg.SHIPS[shipId].name} selesai! Kapal kini terbuka permanen di Galangan Kapal.`);
          render();
        } catch (e) { setNotice('error', e.message); render(); }
      };
    });
  }

  // ============================================================
  // TAB 12: MENU -> PENGATURAN (LOG-OUT & HAPUS AKUN) + PANDUAN
  // ============================================================
  function renderMenu() {
    const st = store.state;
    const u = st.user;
    const isAccount = u.accountType === 'account';
    const sub = store.menuSubTab || 'settings';

    let bodyHtml = '';
    if (sub === 'settings') {
      const retentionHtml = isAccount
        ? '<span class="c-green">Permanen (Akun Terdaftar — tidak dihapus otomatis)</span>'
        : '<span class="c-amber">Main Gratis — seluruh progres dihapus otomatis jika tidak log-in selama 30 hari berturut-turut.</span>';

      const deleteSection = !store.showDeleteConfirm
        ? `
          <div class="danger-box">
            <b>PERINGATAN HAPUS AKUN:</b> Menghapus akun bersifat <b>PERMANEN</b> dan tidak dapat dikembalikan.
            Seluruh Sistem Bintang, 7 planet &amp; koloni, bangunan, riset, seluruh armada, laporan, pesan, dan keanggotaan faksi akan dihapus selamanya.
          </div>
          <button class="btn btn-danger" id="btn-show-delete">Hapus Akun Saya</button>
        `
        : `
          <div class="danger-box">
            <b>KONFIRMASI TERAKHIR — TINDAKAN INI TIDAK DAPAT DIBATALKAN!</b><br>
            Kamu benar-benar akan menghapus akun <b>${esc(u.username)}</b> beserta seluruh planet, koloni, riset, dan armadamu secara permanen.
            Masukkan kata sandi dan ketik <b>HAPUS</b> untuk melanjutkan.
          </div>
          <div class="tbl-wrap">
            <table>
              <tr>
                <th style="width:34%">Kata Sandi Akun</th>
                <td><input type="password" id="del-pass" placeholder="Masukkan kata sandimu" style="width:240px"></td>
              </tr>
              <tr>
                <th>Ketik <span class="c-red">HAPUS</span></th>
                <td><input type="text" id="del-confirm" placeholder="Ketik HAPUS" style="width:240px"></td>
              </tr>
              <tr>
                <td colspan="2" class="inline-form">
                  <button class="btn btn-danger" id="btn-confirm-delete">Ya, Hapus Akun Permanen</button>
                  <button class="btn" id="btn-cancel-delete">Batal</button>
                </td>
              </tr>
            </table>
          </div>
        `;

      bodyHtml = `
        <div class="sec-title">PENGATURAN AKUN</div>
        <div class="tbl-wrap">
          <table>
            <tr><th style="width:32%">Nama Komandan</th><td><b>${esc(u.username)}</b> (Lv.${u.level})</td></tr>
            <tr><th>Jenis Login</th><td>${isAccount ? '<b class="c-green">Pilihan 1 — Akun Permanen</b>' : '<b class="c-amber">Pilihan 2 — Main Gratis (30 Hari)</b>'}</td></tr>
            ${isAccount ? `<tr><th>Email Terdaftar</th><td class="mono">${esc(u.email || '-')}</td></tr>` : ''}
            <tr><th>Status Progres</th><td>${retentionHtml}</td></tr>
            <tr><th>Terdaftar Sejak</th><td class="mono small">${fmtDate(u.createdAt)}</td></tr>
          </table>
        </div>

        <div class="sec-title">SESI &amp; LOG-OUT</div>
        <div class="box">
          <div class="small c-muted" style="margin-bottom:6px">
            Keluar dari perangkat ini. Kamu bisa masuk kembali kapan saja sesuai pilihan log-in akumu.
          </div>
          <button class="btn" id="btn-settings-logout">Log-out (Keluar dari Akun)</button>
        </div>

        <div class="sec-title">ZONA BERBAHAYA — HAPUS AKUN</div>
        <div class="box">
          ${deleteSection}
        </div>
      `;
    } else {
      bodyHtml = `
        <div class="sec-title">PANDUAN SINGKAT ASTRAFRONT</div>
        <div class="tbl-wrap">
          <table>
            <tr><th style="width:26%">Topik</th><th>Penjelasan</th></tr>
            <tr><td><b>Ekonomi &amp; Gudang</b></td><td>Tingkatkan Tambang Metal, Ekstraktor Kristal, Kilang Deuterium, dan Reaktor Fusi agar efisiensi 100%. Bangun Gudang &amp; Bunker Perlindungan agar sumber daya aman dari raid.</td></tr>
            <tr><td><b>Kolonisasi 7 Planet</b></td><td>Riset <b>Astro-Kolonisasi Lv.1</b>, bangun <b>Galangan Kapal Lv.3</b>, buat <b>1 Kapal Koloni</b>, lalu buka tab <b>Sistem</b> dan klik <b>Kolonisasi</b> pada planet kosong.</td></tr>
            <tr><td><b>Armada 5–900</b></td><td>Tersedia 18 versi kapal dan 5 turret pertahanan tanpa batas jumlah produksi. Stat dasar Hull/Shield/Damage berada pada skala 5–900 dan diperkuat oleh Riset &amp; Level Komandan.</td></tr>
            <tr><td><b>Raid &amp; Perisai COC</b></td><td>Buka tab <b>Galaksi</b> untuk mengintai &amp; menyerang Sektor Perompak NPC atau pemain lain. Planet pemain yang kalah di-raid mendapat Perisai Damai 15 menit.</td></tr>
            <tr><td><b>Tanpa P2W &amp; Tanpa Rank</b></td><td>Semua murni strategi dan pertumbuhan tanpa batas level. Tidak ada sistem rank maupun pembelian berbayar.</td></tr>
          </table>
        </div>
      `;
    }

    const html = `
      <div class="sec-title">MENU UTAMA</div>
      <div class="box inline-form">
        <button class="btn ${sub === 'settings' ? 'btn-ok' : ''}" id="btn-menu-settings">Pengaturan</button>
        <button class="btn ${sub === 'guide' ? 'btn-ok' : ''}" id="btn-menu-guide">Panduan Singkat</button>
      </div>
      ${bodyHtml}
    `;

    renderShell(html);

    document.getElementById('btn-menu-settings').onclick = () => {
      store.menuSubTab = 'settings';
      clearNotice();
      render();
    };
    document.getElementById('btn-menu-guide').onclick = () => {
      store.menuSubTab = 'guide';
      clearNotice();
      render();
    };

    const btnLogout = document.getElementById('btn-settings-logout');
    if (btnLogout) {
      btnLogout.onclick = async () => {
        await api('/api/logout', { method: 'POST' }).catch(() => {});
        setSavedToken('');
        store.state = null;
        store.authStep = 'choose';
        store.authChoice = null;
        store.showDeleteConfirm = false;
        setNotice('ok', 'Kamu telah berhasil log-out.');
        render();
      };
    }

    const btnShowDel = document.getElementById('btn-show-delete');
    if (btnShowDel) {
      btnShowDel.onclick = () => {
        store.showDeleteConfirm = true;
        clearNotice();
        render();
      };
    }

    const btnCancelDel = document.getElementById('btn-cancel-delete');
    if (btnCancelDel) {
      btnCancelDel.onclick = () => {
        store.showDeleteConfirm = false;
        clearNotice();
        render();
      };
    }

    const btnConfirmDel = document.getElementById('btn-confirm-delete');
    if (btnConfirmDel) {
      btnConfirmDel.onclick = async () => {
        const password = document.getElementById('del-pass').value;
        const confirmText = document.getElementById('del-confirm').value.trim();
        try {
          await api('/api/account/delete', { method: 'POST', body: { password, confirmText } });
          setSavedToken('');
          store.state = null;
          store.authStep = 'choose';
          store.authChoice = null;
          store.showDeleteConfirm = false;
          setNotice('ok', 'Akun dan seluruh progres permainan telah dihapus secara permanen.');
          render();
        } catch (e) {
          setNotice('error', e.message);
          render();
        }
      };
    }
  }

  // ============================================================
  // ROUTER RENDER UTAMA
  // ============================================================
  function render() {
    if (!store.state) {
      renderAuth();
      return;
    }
    switch (store.tab) {
      case 'overview':  renderOverview(); break;
      case 'system':    renderMySystem(); break;
      case 'buildings': renderBuildings(); break;
      case 'defenses':  renderDefenses(); break;
      case 'shipyard':  renderShipyard(); break;
      case 'research':  renderResearch(); break;
      case 'fleet':     renderFleet(); break;
      case 'conquest':  renderConquest(); break;
      case 'shop':      renderShop(); break;
      case 'voidlab':   renderVoidLab(); break;
      case 'galaxy':    renderGalaxy(); break;
      case 'reports':   renderReports(); break;
      case 'comms':     renderComms(); break;
      case 'factions':  renderFactions(); break;
      case 'menu':      renderMenu(); break;
      default:          renderOverview(); break;
    }
  }

  async function init() {
    try {
      store.config = await api('/api/config');
      try {
        await refreshState();
      } catch {
        store.state = null;
      }
      render();
    } catch (e) {
      appEl.innerHTML = `<div class="notice error">Gagal terhubung ke server AstraFront: ${esc(e.message)}</div>`;
    }
  }

  init();
})();
