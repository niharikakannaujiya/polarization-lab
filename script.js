/* ================= PHYSICS CONSTANTS (SIMULATED SETUP) ================= */
const P0 = 1.0;          // He-Ne laser power, mW
const LAM = 632.8e-9;    // wavelength, m
const DN = 0.0089;       // birefringence of quartz |ne-no| (approx.)
const DMAX = 80;         // max crystal thickness, micrometre
const DARK = 0.002;      // detector dark reading, mW (student subtracts it)
const SIG = 0.01;        // 1% simulated detector noise
const THR = 0.01;        // detector threshold, mW
const NROW = 12, MINUSE = 6;
const rad = x => x * Math.PI / 180, deg = x => x * 180 / Math.PI;

/* ================= LAB STATE ================= */
const S = {on:false, th:45, d:0, phi:0, fine:false, rows:[], det:0, phase:0, res:null, msg:'', mcol:'#fff', until:0};

/* Phase retardation between slow and fast components:  delta = 2*pi*dn*d/lambda */
const delta = () => 2 * Math.PI * DN * (S.d * 1e-6) / LAM;
/* Normalised transmitted intensity through polarizer(theta) -> crystal(delta) -> analyzer(phi):
   I = cos^2t cos^2p + sin^2t sin^2p + 0.5 sin2t sin2p cos(delta)   (axes = crystal axes) */
function Inorm(th, ph, del) {
  const t = rad(th), p = rad(ph);
  return Math.cos(t)**2 * Math.cos(p)**2 + Math.sin(t)**2 * Math.sin(p)**2 + 0.5 * Math.sin(2*t) * Math.sin(2*p) * Math.cos(del);
}
/* Ideal polarizer passes half of unpolarized laser power */
const Pdet = (th, ph, del) => 0.5 * P0 * Inorm(th, ph, del);
/* Theoretical ellipticity b/a from Stokes parameters */
function eTheory(th, d) {
  const del = 2 * Math.PI * DN * d * 1e-6 / LAM, t = rad(th);
  const L = Math.hypot(Math.cos(2*t), Math.sin(2*t) * Math.cos(del));
  return Math.sqrt((1 - L) / (1 + L));
}
/* Polarization state of light leaving the crystal */
function state() {
  const t = rad(S.th), a1 = Math.cos(t), a2 = Math.sin(t), s = Math.sin(delta()), c = Math.cos(delta());
  if (Math.abs(a1) < 0.03 || Math.abs(a2) < 0.03) return ['LINEAR', '(one axis only)'];
  if (Math.abs(s) < 0.03) return ['LINEAR', c > 0 ? '(azimuth = +theta)' : '(azimuth = -theta)'];
  const sense = s * Math.sin(2*t) > 0 ? 'clockwise*' : 'anticlockwise*';
  if (Math.abs(Math.abs(a1) - Math.abs(a2)) < 0.02 && Math.abs(c) < 0.05) return ['CIRCULAR', sense];
  return ['ELLIPTICAL', sense];
}

/* ================= SMALL HELPERS ================= */
function E(parent, tag, attrs) {           // create an A-Frame entity quickly
  const e = document.createElement(tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  parent.appendChild(e); return e;
}
function T(parent, value, x, y, w, color, z) {   // text whose width on screen is about w metres
  const n = Math.max(...value.split('\n').map(s => s.length));
  return E(parent, 'a-text', {value, align:'center', color:color||'#fff', width:Math.min(w*40/n, 3), position:`${x} ${y} ${z||0.03}`});
}
const SCR = {};                             // canvas id -> plane entity
function screen(W, id, x, y, z, ry, w, h) {
  SCR[id] = E(W, 'a-plane', {position:`${x} ${y} ${z}`, rotation:`0 ${ry} 0`, width:w, height:h, material:`shader:flat; src:#${id}`});
  E(SCR[id], 'a-plane', {position:'0 0 -0.01', width:w+0.06, height:h+0.06, color:'#000'});
}
function tex(id) { const m = SCR[id] && SCR[id].getObject3D('mesh'); if (m && m.material && m.material.map) m.material.map.needsUpdate = true; }
function flash(msg, col) { S.msg = msg; S.mcol = col || '#7dd3fc'; S.until = performance.now() + 3500; }
const cv = id => { const c = document.getElementById(id); return [c, c.getContext('2d')]; };
function txt(g, s, x, y, col, font, al) { g.fillStyle = col; g.font = font || '22px monospace'; g.textAlign = al || 'left'; g.fillText(s, x, y); }
function bg(id, col) { const [c, g] = cv(id); g.fillStyle = col; g.fillRect(0, 0, c.width, c.height); return [c, g]; }

/* ================= ACTIONS (every button calls one of these) ================= */
const STEP = {th:[5,1], d:[5,0.5], phi:[15,1]};   // [coarse, fine]
function nudge(k, dir) {
  const lim = k === 'd' ? [0, DMAX] : [0, 180], st = STEP[k][S.fine ? 1 : 0];
  let v = Math.round((S[k] + dir * st) * 100) / 100;
  if (v < lim[0] || v > lim[1]) { v = Math.min(Math.max(v, lim[0]), lim[1]); flash(k === 'd' ? 'OUT OF RANGE: thickness 0-80 um' : 'OUT OF RANGE: angle 0-180 deg', '#f87171'); }
  S[k] = v;
}
const acts = {
  power() { S.on = !S.on; flash(S.on ? 'Power ON (simulated laser on)' : 'Power OFF - everything stopped', S.on ? '#86efac' : '#9ca3af'); },
  thM() { nudge('th', -1); }, thP() { nudge('th', 1); },
  dM()  { nudge('d', -1); },  dP()  { nudge('d', 1); },
  phM() { nudge('phi', -1); }, phP() { nudge('phi', 1); },
  step() { S.fine = !S.fine; flash('Step size: ' + (S.fine ? 'FINE' : 'COARSE')); },
  reset() { S.th = 45; S.d = 0; S.phi = 0; S.rows = []; S.res = null; S.fine = false; flash('RESET: controls and table cleared'); },
  record() {
    if (S.rows.length >= NROW) return flash('Table full (12 rows). Press RESET', '#f87171');
    const l = S.rows[S.rows.length - 1];
    if (l && l.th === S.th && l.d === S.d && l.phi === S.phi) return flash('Same settings as last row - rotate analyzer', '#fbbf24');
    S.rows.push({th:S.th, d:S.d, phi:S.phi, P:S.det});
    flash('Reading ' + S.rows.length + ' recorded: P=' + S.det.toFixed(3) + ' mW', '#86efac');
  },
  calc() {   // Same method as a student: fit I(phi)=a0+a1cos2phi+a2sin2phi, then read off Imax, Imin, azimuth, ellipticity, delta
    if (S.rows.length < MINUSE) return flash('Need at least ' + MINUSE + ' readings', '#fbbf24');
    const last = S.rows[S.rows.length - 1];
    const use = S.rows.filter(r => r.th === last.th && r.d === last.d);   // same crystal + polarizer setting
    if (use.length < MINUSE) return flash('Need ' + MINUSE + '+ readings at SAME theta and d', '#fbbf24');
    const a = fit(use), R = Math.hypot(a[1], a[2]), Imax = a[0] + R, Imin = Math.max(a[0] - R, 0);
    let psi = deg(0.5 * Math.atan2(a[2], a[1])); if (psi < 0) psi += 180;
    const e = Math.sqrt(Imin / Imax), ratio = Imin / Imax;
    const type = ratio < 0.02 ? 'LINEAR' : (e > 0.95 ? 'CIRCULAR' : 'ELLIPTICAL');
    const s2 = Math.sin(2 * rad(last.th));
    let dm = null; if (Math.abs(s2) > 0.2) dm = deg(Math.acos(Math.max(-1, Math.min(1, a[2] / a[0] / s2))));
    let ds = (2 * Math.PI * DN * last.d * 1e-6 / LAM) * 180 / Math.PI % 360; if (ds > 180) ds = 360 - ds;
    const lines = [`Rows used: ${use.length}  (theta=${last.th}, d=${last.d} um)`,
      `Imax=${Imax.toFixed(3)} mW   Imin=${Imin.toFixed(3)} mW`,
      `Major-axis azimuth = ${psi.toFixed(1)} deg`,
      `e=b/a=sqrt(Imin/Imax)=${e.toFixed(3)} (theory ${eTheory(last.th, last.d).toFixed(3)})`,
      `Ellipticity angle = ${deg(Math.atan(e)).toFixed(1)} deg`,
      `Type: ${type}`,
      dm === null ? 'delta: n/a (theta too near an axis)' : `delta meas=${dm.toFixed(1)}  set=${ds.toFixed(1)} deg`];
    if (dm !== null && last.d > 0 && last.d < LAM * 1e6 / (2 * DN))
      lines.push(`dn est = ${(dm / 360 * LAM / (last.d * 1e-6)).toFixed(4)} (quartz 0.0089)`);
    else lines.push('dn est: needs 0 < d < 35 um (first order)');
    S.res = lines; flash('Calculation done - see RESULTS', '#86efac');
  }
};
function fit(rows) {    // least squares for I = a0 + a1 cos2phi + a2 sin2phi (dark reading subtracted)
  const M = [[0,0,0],[0,0,0],[0,0,0]], v = [0,0,0];
  rows.forEach(r => {
    const b = [1, Math.cos(rad(2*r.phi)), Math.sin(rad(2*r.phi))], y = r.P - DARK;
    for (let i = 0; i < 3; i++) { v[i] += b[i] * y; for (let j = 0; j < 3; j++) M[i][j] += b[i] * b[j]; }
  });
  for (let i = 0; i < 3; i++) {                       // Gaussian elimination
    let p = i; for (let r = i + 1; r < 3; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r;
    [M[i], M[p]] = [M[p], M[i]]; [v[i], v[p]] = [v[p], v[i]];
    for (let r = i + 1; r < 3; r++) { const f = M[r][i] / M[i][i]; for (let c = i; c < 3; c++) M[r][c] -= f * M[i][c]; v[r] -= f * v[i]; }
  }
  const x = [0,0,0];
  for (let i = 2; i >= 0; i--) { let s = v[i]; for (let j = i + 1; j < 3; j++) s -= M[i][j] * x[j]; x[i] = s / M[i][i]; }
  return x;
}
/* Nothing works unless power is ON (except the power switch itself) */
function run(a) {
  if (a !== 'power' && !S.on) { flash('Turn POWER ON first (key P)', '#fbbf24'); }
  else acts[a]();
  syncUI(); paint('cvRead', 'cvStat', 'cvGraph', 'cvEll', 'cvTab', 'cvRes');
}
let lastPress = {};
function press(el) {      // used by mouse click, touch and VR trigger; debounced so one press = one action
  const a = el.getAttribute('data-act'), now = performance.now();
  if (lastPress[a] && now - lastPress[a] < 200) return;
  lastPress[a] = now;
  const o = el.object3D.position; o.z -= 0.015; setTimeout(() => o.z += 0.015, 100);   // push-in animation
  run(a);
}

/* ================= SCREEN DRAWING ================= */
function drawRead() {
  const [c, g] = bg('cvRead', '#071a10');
  txt(g, 'LIVE READINGS - SIMULATED', 16, 32, '#7CFC9A', 'bold 24px monospace');
  if (!S.on) return txt(g, 'POWER OFF', 320, 170, '#2f4a3a', 'bold 52px monospace', 'center');
  const dd = deg(delta()), st = state();
  [`Polarizer theta : ${S.th.toFixed(1)} deg`, `Crystal d       : ${S.d.toFixed(1)} um`, `Analyzer phi    : ${S.phi.toFixed(1)} deg`,
   `Retardation del : ${dd.toFixed(1)} deg (${(dd/360).toFixed(3)} lambda)`, `Detector P      : ${S.det.toFixed(3)} mW`,
   `State: ${st[0]} ${st[1]}`].forEach((s, i) => txt(g, s, 16, 74 + i * 38, i === 4 ? '#ffe45e' : '#c8ffd8', '23px monospace'));
}
function warnList() {
  const w = [];
  if (S.det < THR) w.push(['BELOW THRESHOLD: P < 0.01 mW (extinction)', '#fbbf24']);
  if (S.d >= DMAX) w.push(['LIMIT: crystal thickness at 80 um', '#f87171']);
  if (S.th % 90 === 0) w.push(['theta on crystal axis: no phase effect', '#fbbf24']);
  if (!w.length) w.push(['All values in range - OK', '#86efac']);
  return w;
}
function drawStat() {
  const [c, g] = bg('cvStat', '#111827');
  const L = [['LASER SAFETY: never look into the beam', '#fca5a5']];
  if (!S.on) L.push(['POWER OFF - all instruments stopped', '#9ca3af']);
  else warnList().forEach(x => L.push(x));
  if (performance.now() < S.until) L.push([S.msg, S.mcol]);
  L.slice(0, 5).forEach((l, i) => txt(g, l[0], 12, 32 + i * 36, l[1], '21px monospace'));
}
function drawGraph() {
  const [c, g] = bg('cvGraph', '#0f172a');
  const L = 70, R = 620, Tp = 50, B = 370, xs = p => L + (R - L) * p / 180, ys = v => B - (B - Tp) * v / 0.5;
  txt(g, 'Detector power P vs analyzer angle (simulated)', 16, 28, '#e2e8f0', 'bold 21px monospace');
  g.strokeStyle = '#334155'; g.lineWidth = 1;
  for (let p = 0; p <= 180; p += 30) { g.beginPath(); g.moveTo(xs(p), Tp); g.lineTo(xs(p), B); g.stroke(); txt(g, p, xs(p), B + 22, '#94a3b8', '16px monospace', 'center'); }
  for (let v = 0; v <= 0.5; v += 0.1) { g.beginPath(); g.moveTo(L, ys(v)); g.lineTo(R, ys(v)); g.stroke(); txt(g, v.toFixed(1), L - 6, ys(v) + 5, '#94a3b8', '16px monospace', 'right'); }
  txt(g, 'phi (deg)', 345, B + 48, '#cbd5e1', '18px monospace', 'center'); txt(g, 'P(mW)', 6, 48, '#cbd5e1', '16px monospace');
  if (!S.on) return txt(g, 'POWER OFF', 345, 220, '#475569', 'bold 44px monospace', 'center');
  g.strokeStyle = '#38bdf8'; g.lineWidth = 2; g.beginPath();
  for (let p = 0; p <= 180; p += 2) { const y = ys(Pdet(S.th, p, delta())); p ? g.lineTo(xs(p), y) : g.moveTo(xs(p), y); }
  g.stroke();
  S.rows.forEach(r => { g.fillStyle = (r.th === S.th && r.d === S.d) ? '#f87171' : '#6b7280'; g.beginPath(); g.arc(xs(r.phi), ys(r.P), 6, 0, 7); g.fill(); });
  g.strokeStyle = '#facc15'; g.lineWidth = 3; g.beginPath(); g.arc(xs(S.phi), ys(S.det), 10, 0, 7); g.stroke();
  txt(g, 'yellow ring = now   red = recorded   grey = other settings   blue = theory curve', 16, 425, '#cbd5e1', '15px monospace');
}
function drawEll() {
  const [c, g] = bg('cvEll', '#0f172a'), cx = 240, cy = 250, sc = 170;
  txt(g, 'Polarization after crystal', 240, 28, '#e2e8f0', 'bold 21px monospace', 'center');
  g.strokeStyle = '#475569'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(cx - 200, cy); g.lineTo(cx + 200, cy); g.moveTo(cx, cy - 200); g.lineTo(cx, cy + 200); g.stroke();
  txt(g, 'axis 1', cx + 200, cy - 6, '#94a3b8', '14px monospace', 'right'); txt(g, 'axis 2', cx + 6, cy - 188, '#94a3b8', '14px monospace');
  if (!S.on) return txt(g, 'POWER OFF', cx, cy, '#475569', 'bold 40px monospace', 'center');
  const t = rad(S.th), del = delta();
  g.strokeStyle = '#facc15'; g.lineWidth = 3; g.beginPath();
  for (let u = 0; u <= 6.30; u += 0.05) { const x = cx + sc * Math.cos(t) * Math.cos(u), y = cy - sc * Math.sin(t) * Math.cos(u - del); u ? g.lineTo(x, y) : g.moveTo(x, y); }
  g.stroke();
  g.strokeStyle = '#fb923c'; g.lineWidth = 2; g.setLineDash([8, 6]); g.beginPath();   // analyzer axis
  g.moveTo(cx - 200 * Math.cos(rad(S.phi)), cy + 200 * Math.sin(rad(S.phi))); g.lineTo(cx + 200 * Math.cos(rad(S.phi)), cy - 200 * Math.sin(rad(S.phi))); g.stroke(); g.setLineDash([]);
  const u = -S.phase, x = cx + sc * Math.cos(t) * Math.cos(u), y = cy - sc * Math.sin(t) * Math.cos(u - del);   // moving E-vector tip
  g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(cx, cy); g.lineTo(x, y); g.stroke();
  g.fillStyle = '#ef4444'; g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill();
  const st = state(); txt(g, st[0] + ' ' + st[1], cx, 462, '#7dd3fc', '19px monospace', 'center');
  txt(g, 'dashed = analyzer axis', cx, 440, '#fb923c', '15px monospace', 'center');
}
function drawTab() {
  const [c, g] = bg('cvTab', '#fefce8');
  txt(g, 'OBSERVATION TABLE (simulated readings)', 320, 34, '#1e293b', 'bold 24px monospace', 'center');
  const X = [30, 110, 230, 360, 500]; ['No.', 'theta', 'd(um)', 'phi', 'P(mW)'].forEach((h, i) => txt(g, h, X[i], 80, '#7c2d12', 'bold 22px monospace'));
  g.strokeStyle = '#a16207'; g.beginPath(); g.moveTo(20, 92); g.lineTo(620, 92); g.stroke();
  for (let i = 0; i < NROW; i++) {
    const r = S.rows[i], y = 128 + i * 36;
    const v = r ? [i + 1, r.th.toFixed(1), r.d.toFixed(1), r.phi.toFixed(1), r.P.toFixed(3)] : [i + 1, '-', '-', '-', '-'];
    v.forEach((s, k) => txt(g, String(s), X[k], y, r ? '#111827' : '#a8a29e', '22px monospace'));
  }
}
function drawRes() {
  const [c, g] = bg('cvRes', '#0b1220');
  txt(g, 'RESULTS (calculated from table)', 16, 32, '#7dd3fc', 'bold 22px monospace');
  if (!S.res) return txt(g, 'Record >= 6 readings, then press CALCULATE', 16, 80, '#94a3b8', '19px monospace');
  S.res.forEach((s, i) => txt(g, s, 16, 70 + i * 40, '#e2e8f0', '19px monospace'));
}
function drawBoard() {
  const [c, g] = bg('cvBoard', '#1f2937');
  txt(g, 'PROCEDURE  (all data SIMULATED)', 320, 40, '#fde68a', 'bold 26px monospace', 'center');
  ['1. Turn POWER ON (key P).', '2. Set polarizer theta (Q / E).', '   theta=45 deg: equal axis amplitudes.',
   '3. Set crystal d (Up / Down).', '   delta = 360*dn*d/lambda.', '   d=17.8 um -> lambda/4 plate.',
   '4. Rotate analyzer phi (Left / Right).', '5. At phi = 0,15,...165 press', '   RECORD (Enter). Need >= 8 rows.',
   '6. Press CALCULATE (C): Imax, Imin,', '   azimuth, e=b/a, delta, dn.', '7. RESET (R), try new theta and d.',
   'T = coarse/fine step.  Drag mouse = look.', 'VR: point laser + trigger.', '* sense as drawn on ellipse panel'
  ].forEach((s, i) => txt(g, s, 20, 92 + i * 38, i === 14 ? '#9ca3af' : '#f1f5f9', '21px monospace'));
}
const DR = {cvRead:drawRead, cvStat:drawStat, cvGraph:drawGraph, cvEll:drawEll, cvTab:drawTab, cvRes:drawRes, cvBoard:drawBoard};
function paint() { Array.prototype.forEach.call(arguments, id => { DR[id](); tex(id); }); }

/* ================= 3D UI (buttons, labels) ================= */
const UI = {};
function hover(b, on) { b.object3D.scale.setScalar(on ? 1.1 : 1); const m = b.getObject3D('mesh'); if (m) m.material.emissive.set(on ? 0x666666 : 0x000000); }
function btn(P, act, label, x, y, w, h, col) {
  const b = E(P, 'a-box', {class:'btn', 'data-act':act, position:`${x} ${y} 0.03`, width:w, height:h, depth:0.04, color:col});
  b.lbl = T(b, label, 0, 0, w * 0.85, '#fff', 0.025);
  ['mouseenter', 'raycaster-intersected'].forEach(ev => b.addEventListener(ev, () => hover(b, true)));
  ['mouseleave', 'raycaster-intersected-cleared'].forEach(ev => b.addEventListener(ev, () => hover(b, false)));
  b.addEventListener('click', () => press(b));
  return b;
}
function syncUI() {
  UI.pwr.setAttribute('color', S.on ? '#15803d' : '#b91c1c');
  UI.led.setAttribute('color', S.on ? '#22ff66' : '#400');
  UI.lever.object3D.rotation.x = rad(S.on ? 25 : -25);
  UI.step.lbl.setAttribute('value', S.fine ? 'FINE' : 'COARSE');
  UI.vth.setAttribute('value', S.on ? S.th.toFixed(1) + ' deg' : '--');
  UI.vd.setAttribute('value', S.on ? S.d.toFixed(1) + ' um' : '--');
  UI.vph.setAttribute('value', S.on ? S.phi.toFixed(1) + ' deg' : '--');
}

/* ================= LAB COMPONENT: builds room + apparatus, animates waves ================= */
AFRAME.registerComponent('lab', {
  init: function () {
    const sc = this.el, THREE = AFRAME.THREE, W = E(sc, 'a-entity', {});
    /* ---- room ---- */
    E(W, 'a-plane', {rotation:'-90 0 0', width:8, height:8, position:'0 0 -1', color:'#6b7280'});
    E(W, 'a-plane', {position:'0 1.6 -3', width:8, height:3.2, color:'#cbd5e1'});
    E(W, 'a-plane', {position:'-3.4 1.6 -1', rotation:'0 90 0', width:8, height:3.2, color:'#b8c2d0'});
    E(W, 'a-plane', {position:'3.4 1.6 -1', rotation:'0 -90 0', width:8, height:3.2, color:'#b8c2d0'});
    E(W, 'a-plane', {position:'0 3.2 -1', rotation:'90 0 0', width:8, height:8, color:'#e5e7eb'});
    E(W, 'a-plane', {position:'0 1.6 3', rotation:'0 180 0', width:8, height:3.2, color:'#cbd5e1'});
    /* ---- table (top y=0.93, z from -2.1 to -0.8) ---- */
    E(W, 'a-box', {position:'0 0.9 -1.45', width:3.2, height:0.06, depth:1.3, color:'#8b5e3c'});
    [[-1.5,-0.85],[1.5,-0.85],[-1.5,-2.05],[1.5,-2.05]].forEach(p => E(W, 'a-box', {position:`${p[0]} 0.435 ${p[1]}`, width:0.07, height:0.87, depth:0.07, color:'#5b3d27'}));
    E(W, 'a-box', {position:'0 0.96 -1.85', width:2.6, height:0.04, depth:0.12, color:'#374151'});   // optical rail
    /* ---- optical bench: beam axis y=1.1, z=-1.85, travelling +x ---- */
    const B = E(W, 'a-entity', {position:'0 1.1 -1.85'});
    const XL = -1.05, XP = -0.6, XC = -0.15, XA = 0.35, XD = 0.95;
    E(B, 'a-box', {position:`${XL} 0 0`, width:0.3, height:0.09, depth:0.09, color:'#7f1d1d'});     // laser
    E(B, 'a-cylinder', {position:`${XL+0.16} 0 0`, rotation:'0 0 90', radius:0.02, height:0.03, color:'#111'});
    T(B, 'He-Ne laser\n632.8 nm', XL, 0.18, 0.5, '#111827', 0.03);
    const mkPol = (x, name) => {          // rotating polarizer disc with transmission-axis marker
      const g = E(B, 'a-entity', {position:`${x} 0 0`});
      E(g, 'a-torus', {radius:0.11, 'radius-tubular':0.012, rotation:'0 90 0', color:'#1f2937'});
      E(g, 'a-circle', {radius:0.1, rotation:'0 90 0', material:'color:#93c5fd; opacity:0.25; transparent:true; side:double'});
      E(g, 'a-box', {position:'0 -0.115 0', width:0.06, height:0.01, depth:0.12, color:'#1f2937'});
      const m = E(g, 'a-box', {width:0.005, height:0.005, depth:0.18, color:'#fde047'});
      T(g, name, 0, 0.19, 0.5, '#111827', 0);
      return m;
    };
    this.mP = mkPol(XP, 'Polarizer P1'); this.mA = mkPol(XA, 'Analyzer P2');
    const cr = E(B, 'a-entity', {position:`${XC} 0 0`});       // quartz crystal plate (axes: z = axis 1, y = axis 2)
    E(cr, 'a-box', {width:0.1, height:0.16, depth:0.16, material:'color:#60a5fa; opacity:0.35; transparent:true'});
    E(cr, 'a-box', {position:'0.052 0 0', width:0.004, height:0.004, depth:0.15, color:'#ef4444'});
    E(cr, 'a-box', {position:'0.052 0 0', width:0.004, height:0.15, depth:0.004, color:'#06b6d4'});
    E(cr, 'a-box', {position:'0 -0.115 0', width:0.06, height:0.01, depth:0.12, color:'#1f2937'});
    T(cr, 'Quartz crystal', 0, 0.19, 0.5, '#111827', 0);
    E(B, 'a-box', {position:`${XD} 0 0`, width:0.1, height:0.1, depth:0.1, color:'#111827'});   // photodetector
    E(B, 'a-circle', {position:`${XD-0.051} 0 0`, rotation:'0 -90 0', radius:0.035, color:'#334155'});
    this.detT = T(B, '0.000 mW', XD, 0.14, 0.45, '#facc15', 0);
    T(B, 'Photodetector', XD, 0.2, 0.5, '#111827', 0);
    const bm = (x0, x1, op) => { const e = E(B, 'a-cylinder', {position:`${(x0+x1)/2} 0 0`, rotation:'0 0 90', radius:0.004, height:x1-x0, material:'shader:flat; color:#ff2a2a; transparent:true; opacity:'+op}); return e; };
    this.b1 = bm(XL + 0.15, XP, 0.8); this.b2 = bm(XP, XA, 0.5); this.b3 = bm(XA, XD - 0.05, 0.5);
    /* ---- wave lines (E-field of the light) ---- */
    const NP = 170, X0 = XP, X1 = XD - 0.06;
    const mk = (type, col, n) => {
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      const o = new type(geo, new THREE.LineBasicMaterial({color:col})); o.frustumCulled = false; B.object3D.add(o); return o;
    };
    Object.assign(this, {NP, X0, X1, XC, XA, B, tip:mk(THREE.Line, 0xffe14a, NP), c1:mk(THREE.Line, 0xff5252, NP), c2:mk(THREE.Line, 0x40c4ff, NP), comb:mk(THREE.LineSegments, 0x9aa7b5, NP * 2), tm:{fast:0, slow:0, one:0}});
    /* ---- control panel (power supply / console), tilted toward the user ---- */
    const P = E(W, 'a-entity', {position:'0 1.07 -1.0', rotation:'-60 0 0'});
    E(P, 'a-box', {width:2.2, height:0.55, depth:0.04, color:'#2b3340'});
    T(P, 'CONTROL CONSOLE / LASER SUPPLY', 0, 0.245, 1.0, '#9ca3af', 0.025);
    UI.pwr = btn(P, 'power', '', -0.95, 0.05, 0.3, 0.22, '#b91c1c');
    UI.lever = E(UI.pwr, 'a-box', {position:'0 0 0.04', width:0.07, height:0.14, depth:0.03, color:'#f3f4f6'});
    T(P, 'POWER', -0.95, 0.19, 0.2, '#fff', 0.03);
    UI.led = E(P, 'a-sphere', {position:'-0.95 -0.1 0.04', radius:0.018, color:'#400'});
    btn(P, 'reset', 'RESET', -0.95, -0.2, 0.3, 0.1, '#92400e');
    const col = (xc, title, act, key) => {
      T(P, title, xc, 0.19, 0.38, '#e5e7eb', 0.03);
      UI['v' + key] = T(P, '--', xc, 0.095, 0.3, '#facc15', 0.03);
      btn(P, act + 'M', '-', xc - 0.11, -0.07, 0.14, 0.16, '#1d4ed8');
      btn(P, act + 'P', '+', xc + 0.11, -0.07, 0.14, 0.16, '#1d4ed8');
    };
    col(-0.5, 'POLARIZER theta', 'th', 'th'); col(-0.05, 'CRYSTAL d', 'd', 'd'); col(0.4, 'ANALYZER phi', 'ph', 'ph');
    UI.step = btn(P, 'step', 'COARSE', 0.9, 0.15, 0.32, 0.1, '#475569');
    btn(P, 'record', 'RECORD', 0.9, 0.0, 0.32, 0.12, '#15803d');
    btn(P, 'calc', 'CALCULATE', 0.9, -0.16, 0.32, 0.12, '#7e22ce');
    /* ---- screens ---- */
    screen(W, 'cvGraph', -1.5, 1.95, -2.95, 0, 1.5, 1.03);
    screen(W, 'cvEll', -0.15, 1.95, -2.95, 0, 1.0, 1.0);
    screen(W, 'cvRead', 1.3, 2.15, -2.95, 0, 1.4, 0.656);
    screen(W, 'cvStat', 1.3, 1.55, -2.95, 0, 1.4, 0.4375);
    screen(W, 'cvBoard', -2.0, 1.7, -1.2, 60, 1.7, 1.7);
    screen(W, 'cvTab', 2.0, 1.95, -1.2, -60, 1.5, 1.31);
    screen(W, 'cvRes', 2.0, 0.85, -1.2, -60, 1.5, 0.94);
    /* ---- input: laptop keys, VR triggers ---- */
    const KEYS = {p:'power', r:'reset', enter:'record', ' ':'record', c:'calc', t:'step', q:'thM', e:'thP', arrowdown:'dM', arrowup:'dP', arrowleft:'phM', arrowright:'phP'};
    window.addEventListener('keydown', ev => {
      const a = KEYS[ev.key.toLowerCase()]; if (!a) return; ev.preventDefault();
      if (ev.repeat && !/[MP]$/.test(a) || ev.repeat && a === 'step') return;   // hold-to-repeat only for +/- keys
      run(a);
    });
    sc.addEventListener('loaded', () => ['hl', 'hr'].forEach(id => {
      const h = document.getElementById(id);
      h.addEventListener('triggerdown', () => { const r = h.components.raycaster, el = r && r.intersectedEls[0]; if (el && el.classList.contains('btn')) press(el); });
    }));
    syncUI(); paint('cvRead', 'cvStat', 'cvGraph', 'cvEll', 'cvTab', 'cvRes', 'cvBoard');
  },

  tick: function (t, dt) {
    S.phase += dt * 0.0025;                                          // visual time: omega*t
    const th = rad(S.th), ph = rad(S.phi), del = delta(), A = 0.11, K = 2 * Math.PI / 0.25;   // visual wavelength 0.25 m
    this.mP.object3D.rotation.x = -th; this.mA.object3D.rotation.x = -ph;
    this.B.object3D.visible = true;
    [this.tip, this.c1, this.c2, this.comb].forEach(o => o.visible = S.on);
    [this.b1, this.b2, this.b3].forEach(b => b.object3D.visible = S.on);
    this.detT.object3D.visible = true;
    const mm = e => { const m = e.getObject3D('mesh'); return m && m.material; };
    const m3 = mm(this.b3); if (m3) m3.opacity = 0.04 + 0.8 * Inorm(S.th, S.phi, del);
    if (S.on) {
      const pT = this.tip.geometry.attributes.position, p1 = this.c1.geometry.attributes.position, p2 = this.c2.geometry.attributes.position, pc = this.comb.geometry.attributes.position;
      const XC0 = this.XC - 0.05, XC1 = this.XC + 0.05;
      for (let i = 0; i < this.NP; i++) {
        const x = this.X0 + (this.X1 - this.X0) * i / (this.NP - 1), psi = K * (x - this.X0) - S.phase;
        let d = x < XC0 ? 0 : (x < XC1 ? del * (x - XC0) / (XC1 - XC0) : del);   // retardation builds up inside the crystal
        const e1 = Math.cos(th) * Math.cos(psi), e2 = Math.sin(th) * Math.cos(psi - d);
        let ty = e2, tz = e1;
        if (x >= this.XA) { const s = Math.cos(ph) * e1 + Math.sin(ph) * e2; tz = s * Math.cos(ph); ty = s * Math.sin(ph); }   // after analyzer: linear along phi
        pT.setXYZ(i, x, ty * A, tz * A);
        p1.setXYZ(i, x, 0, x < this.XA ? e1 * A : 0);      // axis-1 component (red, along z)
        p2.setXYZ(i, x, x < this.XA ? e2 * A : 0, 0);      // axis-2 component (cyan, along y)
        pc.setXYZ(2 * i, x, 0, 0); pc.setXYZ(2 * i + 1, x, i % 4 ? 0 : ty * A, i % 4 ? 0 : tz * A);   // field vectors every 4th point
      }
      [pT, p1, p2, pc].forEach(a => a.needsUpdate = true);
    }
    /* slower updates: detector reading (4 Hz), animated ellipse (10 Hz), static panels (1 Hz) */
    if (t - this.tm.fast > 100) { this.tm.fast = t; paint('cvEll'); }
    if (t - this.tm.slow > 250) {
      this.tm.slow = t;
      const gauss = (Math.random() + Math.random() + Math.random() - 1.5) * 2;          // approx. unit-variance noise
      S.det = S.on ? Math.max(0, Pdet(S.th, S.phi, del) * (1 + SIG * gauss) + DARK) : 0;   // simulated detector reading
      this.detT.setAttribute('value', S.on ? S.det.toFixed(3) + ' mW' : 'OFF');
      paint('cvRead', 'cvStat', 'cvGraph');
    }
    if (t - this.tm.one > 1000) { this.tm.one = t; paint('cvTab', 'cvRes', 'cvBoard'); syncUI(); }
  }
});
