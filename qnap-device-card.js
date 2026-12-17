/* qnap-device-card v0.1.0 - Lovelace card for QNAP NAS (disforw/qnap integration entities) */
const VERSION = "0.1.0";
const rx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const h = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const CSS = `
:host { display:block; }
ha-card { padding:16px; }
.hdr { display:flex; align-items:center; justify-content:space-between; margin-bottom:12px; }
.title { font-size:18px; font-weight:500; }
.sub { font-size:12px; color:var(--secondary-text-color); }
.badge { padding:2px 10px; border-radius:12px; font-size:12px; font-weight:600; color:#fff; background:var(--disabled-text-color); cursor:pointer; }
.badge.ok { background:var(--success-color, #43a047); }
.badge.bad { background:var(--error-color, #db4437); }
.sec { margin:14px 0 6px; font-size:12px; text-transform:uppercase; letter-spacing:.06em; color:var(--secondary-text-color); }
.chassis { background:#262a30; border-radius:10px; padding:10px; display:grid; grid-template-columns:repeat(auto-fit,minmax(88px,1fr)); gap:8px; box-shadow:inset 0 0 0 2px #3a3f47; }
.bay { background:linear-gradient(#3b4048,#2e3238); border-radius:6px; padding:8px 8px 6px; color:#e6e6e6; position:relative; cursor:pointer; min-height:64px; display:flex; flex-direction:column; gap:3px; }
.bay.empty { opacity:.4; cursor:default; }
.led { position:absolute; top:8px; right:8px; width:9px; height:9px; border-radius:50%; background:#777; box-shadow:0 0 5px 1px transparent; }
.led.ok { background:#4cd964; box-shadow:0 0 6px 1px #4cd96488; }
.led.bad { background:#ff3b30; box-shadow:0 0 6px 1px #ff3b3088; }
.slot { font-size:11px; opacity:.7; }
.mdl { font-size:11px; line-height:1.2; word-break:break-all; min-height:13px; }
.tmp { margin-top:auto; font-size:13px; font-weight:600; }
.tmp.warn { color:#ffb300; } .tmp.hot { color:#ff5252; }
.bars { display:grid; gap:8px; }
.row { display:grid; grid-template-columns:54px 1fr auto; align-items:center; gap:10px; font-size:13px; cursor:pointer; }
.track { height:10px; border-radius:5px; background:var(--divider-color, #ddd); overflow:hidden; }
.fill { height:100%; border-radius:5px; background:var(--primary-color); }
.fill.warn { background:var(--warning-color, #ffa600); } .fill.hot { background:var(--error-color, #db4437); }
.val { min-width:84px; text-align:right; color:var(--secondary-text-color); }
.chips { display:flex; flex-wrap:wrap; gap:8px; margin-top:8px; }
.chip { font-size:12px; padding:3px 10px; border-radius:12px; background:var(--secondary-background-color); cursor:pointer; }
.chip.warn { color:var(--warning-color, #ffa600); } .chip.hot { color:var(--error-color, #db4437); }
.ports { display:grid; grid-template-columns:repeat(auto-fit,minmax(86px,1fr)); gap:8px; }
.port { text-align:center; padding:8px 4px; border-radius:8px; background:var(--secondary-background-color); cursor:pointer; font-size:12px; }
.jack { width:34px; height:26px; margin:0 auto 4px; border-radius:3px; background:#2b2f35; border:2px solid #555; position:relative; }
.jack::before { content:""; position:absolute; left:6px; right:6px; bottom:0; height:9px; background:#111; }
.jack i { position:absolute; top:2px; width:5px; height:5px; border-radius:50%; background:#666; }
.jack i:first-child { left:2px; } .jack i:last-child { right:2px; }
.port.up .jack { border-color:#4cd964; }
.port.up .jack i:first-child { background:#4cd964; box-shadow:0 0 4px #4cd964; }
.port.up .jack i:last-child { background:#ffb300; box-shadow:0 0 4px #ffb300; }
.port.down { opacity:.55; }
.pn { font-weight:600; } .pi { color:var(--secondary-text-color); font-size:11px; }
svg { width:100%; height:auto; display:block; font-family:sans-serif; }
svg g[data-e] { cursor:pointer; }
`;

class QnapDeviceCard extends HTMLElement {
  setConfig(config) {
    this._config = {
      name: "QNAP TVS-473",
      prefix: "qnap_tvs",                 // sensor.<prefix>_cpu_usage ...
      drive_prefix: "server_qnap_tvs",    // sensor.<drive_prefix>_drive_0_1_status ...
      bays: ["0:3", null, "0:5", "0:6"],  // front bays 1-4 (null = empty)
      ssds: ["0:1"],                         // M.2 slots
      show_drives: true,
      show_stats: true,
      show_network: true,
      temp_warn: 45,
      temp_hot: 55,
      ...config,
    };
    if (!this.shadowRoot) {
      this.attachShadow({ mode: "open" });
      this.shadowRoot.addEventListener("click", (ev) => {
        const el = ev.composedPath().find((n) => n.dataset && n.dataset.e);
        if (el) this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId: el.dataset.e }, bubbles: true, composed: true }));
      });
    }
    this._sig = null;
  }

  set hass(hass) {
    this._hass = hass;
    const m = this._collect();
    const sig = JSON.stringify(m);
    if (sig === this._sig) return;
    this._sig = sig;
    this._render(m);
  }

  getCardSize() { return 8; }
  static getStubConfig() { return {}; }

  _num(st, id) {
    const s = st[id];
    if (!s) return null;
    const n = parseFloat(s.state);
    return Number.isNaN(n) ? null : n;
  }

  _collect() {
    const c = this._config, st = this._hass.states, p = c.prefix, dp = c.drive_prefix;
    const m = { drives: [], volumes: [], nets: [] };
    m.status = st[`sensor.${p}_status`]?.state ?? "unknown";
    m.cpu = this._num(st, `sensor.${p}_cpu_usage`);
    m.cpuT = this._num(st, `sensor.${p}_cpu_temperature`);
    m.sysT = this._num(st, `sensor.${p}_system_temperature`);
    m.mem = this._num(st, `sensor.${p}_memory_usage`);
    m.memUsed = this._num(st, `sensor.${p}_memory_used`);

    const dre = new RegExp(`^sensor\\.${rx(dp)}_drive_(\\d+)_(\\d+)_status$`);
    const vre = new RegExp(`^sensor\\.(?:${rx(p)}|${rx(dp)})_volume_used_(.+)$`);
    const seen = new Set();
    for (const id in st) {
      let r = dre.exec(id);
      if (r) {
        const tid = `sensor.${dp}_drive_${r[1]}_${r[2]}_temperature`;
        m.drives.push({ id, key: `${r[1]}:${r[2]}`, n: +r[1] * 100 + +r[2], status: st[id].state, model: st[id].attributes.Model, temp: this._num(st, tid), tid });
        continue;
      }
      r = vre.exec(id);
      if (r && !seen.has(r[1])) {
        seen.add(r[1]);
        const name = r[1];
        const free = st[`sensor.${p}_free_space_${name}`];
        m.volumes.push({
          id, name, used: this._num(st, id),
          free: free ? this._num(st, free.entity_id) : null, fid: free?.entity_id,
          size: free?.attributes["Volume Size"] ?? null,
          status: st[`sensor.${dp}_volume_status_${name}`]?.state ?? null,
        });
      }
    }
    m.drives.sort((a, b) => a.n - b.n);
    for (let i = 0; i < 8; i++) {
      const id = `sensor.${p}_eth${i}_link`, s = st[id];
      if (!s) continue;
      const a = s.attributes;
      m.nets.push({ id, name: `eth${i}`, up: s.state === "Up", ip: a["IP Address"], speed: a["Max Speed"] });
    }
    return m;
  }

  _tc(t) {
    const c = this._config;
    return t == null ? "" : t >= c.temp_hot ? "hot" : t >= c.temp_warn ? "warn" : "";
  }
  _lvl(v) { return v == null ? "" : v >= 90 ? "hot" : v >= 75 ? "warn" : ""; }

  _bar(label, pct, right, eid) {
    const w = pct == null ? 0 : Math.max(0, Math.min(100, pct));
    return `<div class="row" data-e="${h(eid)}"><span>${h(label)}</span>
      <div class="track"><div class="fill ${this._lvl(pct)}" style="width:${w}%"></div></div>
      <span class="val">${h(right)}</span></div>`;
  }

  _front(m) {
    const c = this._config;
    const byKey = Object.fromEntries(m.drives.map((d) => [d.key, d]));
    const isSsd = (d) => /ssd|m\.2|nvme|wds|sa500|x400|evo|crucial|kingston|sandisk/i.test(d.model || "");
    const real = m.drives.filter((d) => d.model || d.temp != null);
    let bays = c.bays ? c.bays.map((k) => byKey[k] || null) : real.filter((d) => !isSsd(d));
    let ssds = c.ssds ? c.ssds.map((k) => byKey[k] || null) : real.filter(isSsd);
    bays = bays.slice(0, 4);
    while (bays.length < 4) bays.push(null);
    ssds = ssds.slice(0, 4);
    while (ssds.length < 2) ssds.push(null);
    const col = (d) => (!d ? "#555" : d.status === "OK" ? "#4cd964" : ["unavailable", "unknown"].includes(d.status) ? "#888" : "#ff3b30");
    const tcol = (t) => { const l = this._tc(t); return l === "hot" ? "#ff5252" : l === "warn" ? "#ffb300" : "#f0f0f0"; };
    const short = (s, n) => (s && s.length > n ? s.slice(0, n - 1) + "…" : s || "");
    const tmp = (d) => (d.temp == null ? "—" : d.temp + " °C");
    const ok = ["good", "ok", "ready"].includes(String(m.status).toLowerCase());
    let s = `<svg viewBox="0 0 480 262"><defs>
      <linearGradient id="ch" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3e45"/><stop offset="1" stop-color="#23262b"/></linearGradient>
      <linearGradient id="dr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#555b63"/><stop offset="1" stop-color="#3a3f46"/></linearGradient></defs>
      <rect x="1" y="1" width="478" height="260" rx="14" fill="url(#ch)" stroke="#555" stroke-width="2"/>
      <text x="16" y="28" font-size="15" font-weight="700" fill="#e6e6e6">${h(c.name)}</text>
      <circle cx="428" cy="22" r="4" fill="#2f9bff"/><circle cx="446" cy="22" r="4" fill="${ok ? "#4cd964" : "#ff3b30"}"/>
      <circle cx="464" cy="22" r="6" fill="none" stroke="#999" stroke-width="2"/>`;
    bays.forEach((d, i) => {
      const x = 16 + i * 116, y = 44;
      s += `<g ${d ? `data-e="${h(d.id)}"` : ""}><rect x="${x}" y="${y}" width="108" height="120" rx="6" fill="#15171a" stroke="#4a4f57"/>
        <rect x="${x + 6}" y="${y + 6}" width="96" height="88" rx="4" fill="${d ? "url(#dr)" : "#1e2024"}"/>`;
      for (let k = 0; k < 5; k++) s += `<line x1="${x + 16}" x2="${x + 92}" y1="${y + 30 + k * 6}" y2="${y + 30 + k * 6}" stroke="#1a1c20" stroke-width="2"/>`;
      s += `<text x="${x + 12}" y="${y + 22}" font-size="11" fill="#cfcfcf">${i + 1}</text>
        <circle cx="${x + 90}" cy="${y + 18}" r="7" fill="${col(d)}" opacity=".25"/><circle cx="${x + 90}" cy="${y + 18}" r="4" fill="${col(d)}"/>`;
      if (d) s += `<text x="${x + 12}" y="${y + 68}" font-size="8.5" fill="#d8d8d8">${h(short(d.model, 19))}</text>
        <text x="${x + 12}" y="${y + 86}" font-size="14" font-weight="700" fill="${tcol(d.temp)}">${h(tmp(d))}</text>`;
      else s += `<text x="${x + 54}" y="${y + 54}" font-size="10" fill="#666" text-anchor="middle">prázdno</text>`;
      s += `<rect x="${x + 30}" y="${y + 102}" width="48" height="8" rx="3" fill="${d ? "#6b7178" : "#33363b"}"/></g>`;
    });
    s += `<text x="16" y="184" font-size="10" fill="#9aa0a6">M.2 SSD</text>`;
    ssds.forEach((d, j) => {
      const x = 16 + j * 116, y = 192;
      s += `<g ${d ? `data-e="${h(d.id)}"` : ""}><rect x="${x}" y="${y}" width="108" height="52" rx="4" fill="${d ? "#1f3b2c" : "#1e2024"}" stroke="${d ? "#2f6a4a" : "#3a3d42"}"/>`;
      if (d) s += `<rect x="${x + 8}" y="${y + 8}" width="18" height="12" rx="1" fill="#0d1511"/><rect x="${x + 30}" y="${y + 8}" width="18" height="12" rx="1" fill="#0d1511"/>
        <rect x="${x + 100}" y="${y + 6}" width="6" height="40" fill="#c9a227"/>
        <circle cx="${x + 90}" cy="${y + 12}" r="4" fill="${col(d)}"/>
        <text x="${x + 8}" y="${y + 34}" font-size="8.5" fill="#cfe3d6">${h(short(d.model, 22))}</text>
        <text x="${x + 8}" y="${y + 47}" font-size="11" font-weight="700" fill="${tcol(d.temp)}">${h(tmp(d))}</text>`;
      else s += `<text x="${x + 54}" y="${y + 30}" font-size="10" fill="#666" text-anchor="middle">prázdno</text>`;
      s += `</g>`;
    });
    return s + `<rect x="16" y="250" width="22" height="7" rx="2" fill="#111"/></svg>`;
  }

  _render(m) {
    const c = this._config, p = c.prefix;
    const ok = ["good", "ok", "ready"].includes(String(m.status).toLowerCase());
    let html = `<style>${CSS}</style><ha-card>
      <div class="hdr"><div><div class="title">${h(c.name)}</div><div class="sub">${h(c.prefix)}</div></div>
      <span class="badge ${ok ? "ok" : "bad"}" data-e="sensor.${h(p)}_status">${h(m.status)}</span></div>`;

    if (c.show_drives && m.drives.length) {
      html += `<div class="sec">Čelní panel</div>` + this._front(m);
    }

    if (c.show_stats) {
      html += `<div class="sec">Výkon</div><div class="bars">`;
      html += this._bar("CPU", m.cpu, m.cpu == null ? "—" : m.cpu.toFixed(0) + " %", `sensor.${p}_cpu_usage`);
      html += this._bar("RAM", m.mem, (m.mem == null ? "—" : m.mem.toFixed(0) + " %") + (m.memUsed == null ? "" : ` · ${(m.memUsed / 1024).toFixed(1)} GB`), `sensor.${p}_memory_usage`);
      for (const v of m.volumes) {
        const right = v.used == null ? "—" : v.used + " %" + (v.free == null ? "" : ` · ${v.free.toFixed(0)} GiB volných`);
        html += this._bar(v.name, v.used, right, v.id);
      }
      html += `</div><div class="chips">`;
      if (m.cpuT != null) html += `<span class="chip ${this._tc(m.cpuT + 20)}" data-e="sensor.${h(p)}_cpu_temperature">CPU ${m.cpuT} °C</span>`;
      if (m.sysT != null) html += `<span class="chip ${this._tc(m.sysT + 10)}" data-e="sensor.${h(p)}_system_temperature">Systém ${m.sysT} °C</span>`;
      for (const v of m.volumes) if (v.status) html += `<span class="chip ${v.status === "Ready" ? "" : "hot"}">${h(v.name)}: ${h(v.status)}</span>`;
      html += `</div>`;
    }

    if (c.show_network && m.nets.length) {
      html += `<div class="sec">Síť</div><div class="ports">`;
      for (const n of m.nets) {
        const sp = n.speed ? (n.speed >= 1000 ? n.speed / 1000 + " Gbps" : n.speed + " Mbps") : "";
        html += `<div class="port ${n.up ? "up" : "down"}" data-e="${h(n.id)}"><div class="jack"><i></i><i></i></div>
          <div class="pn">${h(n.name)}</div><div class="pi">${n.up ? h(n.ip) + "<br>" + sp : "odpojeno"}</div></div>`;
      }
      html += `</div>`;
    }
    this.shadowRoot.innerHTML = html + `</ha-card>`;
  }
}

if (!customElements.get("qnap-device-card")) customElements.define("qnap-device-card", QnapDeviceCard);
window.customCards = window.customCards || [];
window.customCards.push({ type: "qnap-device-card", name: "QNAP Device Card", description: `QNAP NAS front panel, stats and network (v${VERSION})` });
