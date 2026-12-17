// Халал боз үй — Finvest мини-тиркемеси. Түнкү сахна: түндүк, уук, кереге жарык болуп жанат.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const BOT = 'FinvestKGBot';
const tg = window.Telegram?.WebApp;
if (tg) { tg.ready(); tg.expand(); try { tg.setHeaderColor('#03050b'); tg.setBackgroundColor('#03050b'); } catch (e) {} }
const $ = (id) => document.getElementById(id);

// ---------- Маалымат: screener.py жазган data.json ----------
const SECTOR_KY = {
  'Information Technology': 'Технология', 'Health Care': 'Саламаттык', 'Financials': 'Каржы',
  'Consumer Discretionary': 'Керектөө (цикл.)', 'Industrials': 'Өнөр жай', 'Communication Services': 'Байланыш',
  'Energy': 'Энергетика', 'Materials': 'Чийки зат', 'Utilities': 'Коммуналдык', 'Real Estate': 'Кыймылсыз мүлк',
  'Consumer Staples': 'Керектөө (тур.)',
};
let DATA;
try {
  DATA = await (await fetch('data.json?v=' + Date.now(), { cache: 'no-store' })).json();
} catch (e) {
  $('sub').textContent = 'Скринердин маалыматы азырынча жок — бир аздан кийин кайра ачыңыз.';
  throw e;
}
const UPDATED = new Date(DATA.updated);
const updStr = `${UPDATED.toLocaleDateString('ru-RU')} ${UPDATED.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`;
$('sub').textContent = `S&P 500 · ${updStr} · AAOIFI`;
const SECTORS = [...new Set(DATA.items.map(x => x.sector))].map(s => ({ key: s, name: SECTOR_KY[s] || s }));
const secIdx = Object.fromEntries(SECTORS.map((s, i) => [s.key, i]));
const ST_IDX = { halal: 0, doubt: 1, haram: 2 };
const STATUS = [
  { label: 'Халал', hex: '#13803f' },
  { label: 'Шектүү', hex: '#b07d10' },
  { label: 'Харам', hex: '#a82638' },
].map(s => ({ ...s, color: new THREE.Color(s.hex) }));
let seed = 42; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// ---------- Сахна: караңгы түн ----------
const NIGHT = new THREE.Color('#03050b');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); // телефондо 2-3х тыгыздык видеокартаны оорлотот
renderer.setSize(innerWidth, innerHeight);
$('scene').appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = NIGHT;
scene.fog = new THREE.Fog(NIGHT, 20, 70);
const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 200);
camera.position.set(0, 4.2, 9.5);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1.7, 0);
controls.enableDamping = true; controls.enablePan = false;
controls.minDistance = 3.7; controls.maxDistance = 16;
controls.maxPolarAngle = Math.PI * 0.47; controls.minPolarAngle = 0.05;
controls.autoRotate = true; controls.autoRotateSpeed = 0.7;
controls.addEventListener('start', () => { controls.autoRotate = false; $('hint').style.opacity = 0; });

// Жарык тегерек (glow) текстурасы — бир жолу түзүлөт
function radialTex(inner, outer = 'rgba(0,0,0,0)') {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, inner); gr.addColorStop(0.35, inner.replace(/[\d.]+\)$/, '0.35)')); gr.addColorStop(1, outer);
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const glowTex = radialTex('rgba(217,162,27,1)');
const ADD = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };

// Жылдыздар
{
  const N = 1400, p = new Float32Array(N * 3), c = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const th = rnd() * Math.PI * 2, ph = Math.acos(0.05 + rnd() * 0.95), r = 90;
    p.set([r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph), r * Math.sin(ph) * Math.sin(th)], i * 3);
    const b = 0.4 + rnd() * 0.6, blue = rnd() < 0.3;
    c.set([b * (blue ? 0.75 : 1), b * (blue ? 0.85 : 0.97), b], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, fog: false })));
}
// Алыстагы тоолордун силуэти
{
  const geos = [];
  for (let i = 0; i < 34; i++) {
    const a = i / 34 * Math.PI * 2 + rnd() * 0.1, h = 5 + rnd() * 11, w = 7 + rnd() * 8, r = 62 + rnd() * 10;
    const g = new THREE.ConeGeometry(w, h, 4 + Math.floor(rnd() * 3));
    g.translate(Math.cos(a) * r, h / 2 - 0.5, Math.sin(a) * r); geos.push(g);
  }
  scene.add(new THREE.Mesh(mergeGeometries(geos), new THREE.MeshBasicMaterial({ color: '#070b16', fog: false })));
}
// Жер жана боз үйдүн жарыгы түшкөн так
const ground = new THREE.Mesh(new THREE.CircleGeometry(80, 64), new THREE.MeshBasicMaterial({ color: '#04070e' }));
ground.rotation.x = -Math.PI / 2; scene.add(ground);
const pool = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshBasicMaterial({ map: glowTex, color: '#a8741a', opacity: 0.18, ...ADD }));
pool.rotation.x = -Math.PI / 2; pool.position.y = 0.01; scene.add(pool);

// ---------- Жаркыраган материалдар ----------
const GOLD = new THREE.Color('#b07d10');
const goldCore = new THREE.MeshBasicMaterial({ color: '#9c6c0c', transparent: true, opacity: 0.9 });
const goldHalo = new THREE.MeshBasicMaterial({ color: GOLD, opacity: 0.18, ...ADD });
// Жарык жыгач: ичке ачык өзөк + калың тунук нур (additive)
function glowTube(curve, r, segs = 24, core = goldCore, halo = goldHalo) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, segs, r, 6, false), core));
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, segs, r * 2.8, 8, false), halo));
  return g;
}
function glowRing(radius, y, r, core = goldCore, halo = goldHalo) {
  const g = new THREE.Group();
  for (const [rr, m] of [[r, core], [r * 2.8, halo]]) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(radius, rr, 8, 120), m); t.rotation.x = Math.PI / 2; g.add(t);
  }
  g.position.y = y; return g;
}

// ---------- Кереге ----------
const R = 3, H = 1.6, ROWS = 11;
const DOOR = { cols: [0, 1], rows: 7 };
const COLS = Math.max(30, Math.ceil((DATA.items.length + DOOR.cols.length * DOOR.rows) / ROWS));
const dA = Math.PI * 2 / COLS, rowH = H / (ROWS + 1);
const isDoor = (c, r) => DOOR.cols.includes(c) && r < DOOR.rows;
const ang = (c) => (c + 0.5) * dA + Math.PI / 2 + dA; // эшик алдыда
const pt = (a, y, rr = R + 0.01) => [Math.cos(a) * rr, y, Math.sin(a) * rr];

const cells = [], colSector = [];
{ let n = 0;
  for (let c = 0; c < COLS; c++) {
    const cnt = {};
    for (let r = 0; r < ROWS; r++) {
      if (isDoor(c, r) || n >= DATA.items.length) continue;
      const it = DATA.items[n++], s = secIdx[it.sector];
      cnt[s] = (cnt[s] || 0) + 1;
      cells.push({ c, r, a: ang(c) + (r % 2 ? dA / 2 : 0), y: (r + 1) * rowH, sector: s, status: ST_IDX[it.status] ?? 1, item: it });
    }
    const top = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
    colSector[c] = top ? +top[0] : (colSector[c - 1] ?? 0);
  }
}
const secStats = SECTORS.map(() => [0, 0, 0]); cells.forEach(k => secStats[k.sector][k.status]++);
const secColor = secStats.map(s => { const n = s[0] + s[1] + s[2], h = s[0] / n;
  return h > .42 ? STATUS[0].color : h > .22 ? STATUS[1].color : STATUS[2].color; });

// Ромбдор — жарык (unlit) түстөр, бир меш
const pos = new Float32Array(cells.length * 18), colr = new Float32Array(cells.length * 18);
cells.forEach((k, i) => {
  const w = dA * 0.42, h = rowH * 0.85;
  const L = pt(k.a - w, k.y), Rt = pt(k.a + w, k.y), T = pt(k.a, k.y + h), B = pt(k.a, k.y - h);
  [L, B, Rt, L, Rt, T].forEach((v, j) => pos.set(v, (i * 6 + j) * 3));
});
const kGeo = new THREE.BufferGeometry();
kGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
kGeo.setAttribute('color', new THREE.BufferAttribute(colr, 3));
const kMesh = new THREE.Mesh(kGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.72 }));
scene.add(kMesh);
// Ар бир ромбдун артындагы жумшак нур — бир меш, additive
const haloGeo = kGeo.clone();
{ const hp = haloGeo.attributes.position.array;
  cells.forEach((k, i) => { const w = dA * 0.62, h = rowH * 1.25, rr = R - 0.02;
    const L = pt(k.a - w, k.y, rr), Rt = pt(k.a + w, k.y, rr), T = pt(k.a, k.y + h, rr), B = pt(k.a, k.y - h, rr);
    [L, B, Rt, L, Rt, T].forEach((v, j) => hp.set(v, (i * 6 + j) * 3)); }); }
haloGeo.setAttribute('color', kGeo.attributes.color); // түсү ромбдор менен бирге өзгөрөт
scene.add(new THREE.Mesh(haloGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, opacity: 0.14, ...ADD })));

// Тикерлер ромбдордун үстүндө — бир canvas-атлас, бир меш
{
  const SW = 128, SH = 40, PER = 32, rowsA = Math.ceil(cells.length / PER);
  const atlas = document.createElement('canvas'); atlas.width = SW * PER; atlas.height = SH * rowsA;
  const ctx = atlas.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.lineWidth = 6; ctx.lineJoin = 'round'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  cells.forEach((k, i) => {
    const sx = i % PER, sy = Math.floor(i / PER), txt = k.item.t;
    let fs = 30; ctx.font = `800 ${fs}px system-ui, sans-serif`;
    const w = ctx.measureText(txt).width; if (w > SW - 10) { fs = Math.floor(fs * (SW - 10) / w); ctx.font = `800 ${fs}px system-ui, sans-serif`; }
    ctx.strokeText(txt, sx * SW + SW / 2, sy * SH + SH / 2 + 1); // кара чеги — ар кандай түстө окулат
    ctx.fillText(txt, sx * SW + SW / 2, sy * SH + SH / 2 + 1);
  });
  const tex = new THREE.CanvasTexture(atlas);
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy(); tex.colorSpace = THREE.SRGBColorSpace;
  const n = cells.length, tp = new Float32Array(n * 18), tuv = new Float32Array(n * 12), AW = SW * PER, AH = SH * rowsA;
  cells.forEach((k, i) => {
    const w = dA * 0.30, h = rowH * 0.30, rr = R + 0.016;
    // Сырттан караганда бурч өскөн сайын солго кетет → текст туура окулушу үчүн сол жагы a+w
    const BL = pt(k.a + w, k.y - h, rr), BR = pt(k.a - w, k.y - h, rr), TR = pt(k.a - w, k.y + h, rr), TL = pt(k.a + w, k.y + h, rr);
    [BL, BR, TR, BL, TR, TL].forEach((v, j) => tp.set(v, (i * 6 + j) * 3));
    const sx = i % PER, sy = Math.floor(i / PER);
    const u0 = sx * SW / AW, u1 = (sx + 1) * SW / AW, v1 = 1 - sy * SH / AH, v0 = 1 - (sy + 1) * SH / AH;
    tuv.set([u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1], i * 12);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(tp, 3)); g.setAttribute('uv', new THREE.BufferAttribute(tuv, 2));
  scene.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })));
}

// Кереге торчосу — алтын жарык сызыктар
{
  const pts = [], slope = (dA / 2) / rowH, N = 24;
  for (let k = 0; k < COLS; k++) {
    const a0 = k * dA + Math.PI / 2 + dA + dA / 2;
    for (const dir of [1, -1]) for (let i = 0; i < N; i++) {
      const y1 = i / N * H, y2 = (i + 1) / N * H;
      pts.push(...pt(a0 + dir * slope * y1, y1, R + 0.005), ...pt(a0 + dir * slope * y2, y2, R + 0.005));
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  scene.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#8a640a', opacity: 0.35, ...ADD })));
}
scene.add(glowRing(R, 0.02, 0.03), glowRing(R, H, 0.035));
// Канаттардын чеги (секторлор ортосу)
{ const geos = [], halos = [];
  for (let c = 0; c < COLS; c++) if (colSector[c] !== colSector[(c + COLS - 1) % COLS]) {
    const a = ang(c) - dA / 2, x = Math.cos(a) * R, z = Math.sin(a) * R;
    const g1 = new THREE.CylinderGeometry(0.025, 0.025, H, 6); g1.translate(x, H / 2, z); geos.push(g1);
    const g2 = new THREE.CylinderGeometry(0.07, 0.07, H, 8); g2.translate(x, H / 2, z); halos.push(g2);
  }
  if (geos.length) { scene.add(new THREE.Mesh(mergeGeometries(geos), goldCore), new THREE.Mesh(mergeGeometries(halos), goldHalo)); } }
// Эшик — ичинен жарык түшүп турат
{ const a = ang(1) - dA / 2, dh = DOOR.rows * rowH, wd = dA * 2 * R * 0.95;
  const door = new THREE.Mesh(new THREE.PlaneGeometry(wd, dh), new THREE.MeshBasicMaterial({ color: '#7a3d10', side: THREE.DoubleSide }));
  door.position.set(Math.cos(a) * (R + 0.02), dh / 2, Math.sin(a) * (R + 0.02)); door.lookAt(Math.cos(a) * 10, dh / 2, Math.sin(a) * 10);
  scene.add(door);
  const dg = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#b8741a', opacity: 0.4, ...ADD }));
  dg.position.set(Math.cos(a) * (R + 0.4), dh / 2, Math.sin(a) * (R + 0.4)); dg.scale.set(2.4, 2.4, 1); scene.add(dg); }

// ---------- Ууктар — ар бир сектор бир меш (өзөк + нур) ----------
const TY = H + 1.75, TR = 0.72, UUK = 72;
const uukGroups = SECTORS.map((_, s) => ({ s, core: [], halo: [], curves: [] }));
for (let i = 0; i < UUK; i++) {
  const a = (i + 0.5) / UUK * Math.PI * 2 + Math.PI / 2 + dA;
  const c = Math.floor(((a - Math.PI / 2 - dA) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) / dA);
  const s = colSector[c];
  const P = (rr, y) => new THREE.Vector3(Math.cos(a) * rr, y, Math.sin(a) * rr);
  const curve = new THREE.CatmullRomCurve3([P(R, H), P(R * 0.9, H + 0.3), P(R * 0.6, H + 1.05), P(TR + 0.05, TY - 0.05)]);
  uukGroups[s].core.push(new THREE.TubeGeometry(curve, 20, 0.022, 5, false));
  uukGroups[s].halo.push(new THREE.TubeGeometry(curve, 20, 0.065, 6, false));
  uukGroups[s].curves.push(curve);
}
const uuks = uukGroups.filter(g => g.core.length).map(g => {
  const core = new THREE.MeshBasicMaterial({ color: GOLD.clone(), transparent: true, opacity: 0.85 });
  const halo = new THREE.MeshBasicMaterial({ color: GOLD.clone(), opacity: 0.16, ...ADD });
  scene.add(new THREE.Mesh(mergeGeometries(g.core), core), new THREE.Mesh(mergeGeometries(g.halo), halo));
  return { s: g.s, core, halo, curves: g.curves };
});

// ---------- Түндүк — эң жарык жер ----------
const tunduk = new THREE.Group(); tunduk.position.y = TY; scene.add(tunduk);
tunduk.add(glowRing(TR, 0, 0.06));
{ const geos = [], halos = [];
  for (const o of [-0.32, 0, 0.32]) {
    const half = Math.sqrt(TR * TR - o * o);
    for (const axis of ['x', 'z']) {
      const A = axis === 'x' ? new THREE.Vector3(-half, 0, o) : new THREE.Vector3(o, 0, -half);
      const B = axis === 'x' ? new THREE.Vector3(half, 0, o) : new THREE.Vector3(o, 0, half);
      const M = A.clone().add(B).multiplyScalar(0.5); M.y = 0.42;
      const cv = new THREE.QuadraticBezierCurve3(A, M, B);
      geos.push(new THREE.TubeGeometry(cv, 20, 0.03, 6, false)); halos.push(new THREE.TubeGeometry(cv, 20, 0.09, 8, false));
    }
  }
  tunduk.add(new THREE.Mesh(mergeGeometries(geos), goldCore), new THREE.Mesh(mergeGeometries(halos), goldHalo)); }
const tGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#d9a21b', opacity: 0.55, ...ADD }));
tGlow.scale.set(4.2, 4.2, 1); tGlow.position.y = 0.15; tunduk.add(tGlow);

// Түндүктөгү сан — бир эле canvas кайра тартылат
const topCv = document.createElement('canvas'); topCv.width = 512; topCv.height = 90;
const topCtx = topCv.getContext('2d'), topTex = new THREE.CanvasTexture(topCv); topTex.colorSpace = THREE.SRGBColorSpace;
const topLabel = new THREE.Sprite(new THREE.SpriteMaterial({ map: topTex, transparent: true, depthWrite: false }));
topLabel.scale.set(512 / 90 * 0.34, 0.34, 1); topLabel.position.set(0, TY + 1.0, 0); scene.add(topLabel);
let topN = -1;
function setTopLabel(n) {
  if (n === topN) return; topN = n;
  topCtx.clearRect(0, 0, 512, 90);
  topCtx.font = '700 54px system-ui, sans-serif'; topCtx.textAlign = 'center'; topCtx.textBaseline = 'middle';
  topCtx.shadowColor = '#b8860b'; topCtx.shadowBlur = 14; topCtx.fillStyle = '#e0a830';
  topCtx.fillText(`${n} / ${cells.length} халал`, 256, 46);
  topTex.needsUpdate = true;
}
// Сектор аттары
function textSprite(text, size, color) {
  const cv = document.createElement('canvas'), ctx = cv.getContext('2d');
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  const w = Math.ceil(ctx.measureText(text).width) + 30; cv.width = w; cv.height = size * 1.6;
  ctx.font = `600 ${size}px system-ui, sans-serif`; ctx.textBaseline = 'middle';
  ctx.shadowColor = '#000'; ctx.shadowBlur = 8; ctx.fillStyle = color; ctx.fillText(text, 15, cv.height / 2);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
  sp.scale.set(w / cv.height * 0.26, 0.26, 1); return sp;
}
SECTORS.forEach((s, i) => {
  const cs = colSector.map((v, c) => v === i ? c : -1).filter(c => c >= 0); if (!cs.length) return;
  const a = ang((cs[0] + cs[cs.length - 1]) / 2);
  const sp = textSprite(s.name, 44, '#a8b4c8');
  sp.position.set(Math.cos(a) * (R + 0.75), 0.25, Math.sin(a) * (R + 0.75)); scene.add(sp);
});

// ---------- Скринер анимациясы ----------
const DIM = new THREE.Color('#1a2335');
const sparkMat = new THREE.SpriteMaterial({ map: glowTex, color: '#e0b040', ...ADD });
const sparks = uuks.flatMap(u => u.curves.filter((_, i) => i % 2 === 0).map(curve => {
  const m = new THREE.Sprite(sparkMat); m.scale.set(0.35, 0.35, 1); m.visible = false; scene.add(m); return { m, u, curve };
}));
let t0 = 0, animEnd = 0, animating = false;
function plan() {
  t0 = performance.now() / 1000;
  cells.forEach(k => { k.at = 0.9 + k.sector * 0.32 + (ROWS - 1 - k.r) * 0.07 + rnd() * 0.25; });
  uuks.forEach(u => { u.at = 0.3 + u.s * 0.32; });
  animEnd = Math.max(...cells.map(k => k.at), ...uuks.map(u => u.at)) + 1;
  animating = true;
}
plan();
$('replay').onclick = () => { plan(); hideCard(); };

const tmp = new THREE.Color();
const stat = [$('nH'), $('nD'), $('nX')], shown = [-1, -1, -1];
function update(now) {
  if (!animating) return;                  // анимация бүткөндөн кийин эч нерсе эсептелбейт
  let t = now / 1000 - t0;
  if (t >= animEnd) { t = animEnd; animating = false; }
  const live = [0, 0, 0];
  cells.forEach((k, i) => {
    const f = Math.min(1, Math.max(0, (t - k.at) / 0.35));
    if (f > 0) live[k.status]++;
    tmp.copy(DIM).lerp(STATUS[k.status].color, f);
    for (let j = 0; j < 6; j++) { const o = (i * 6 + j) * 3; colr[o] = tmp.r; colr[o + 1] = tmp.g; colr[o + 2] = tmp.b; }
  });
  kGeo.attributes.color.needsUpdate = true;
  uuks.forEach(u => {
    const f = Math.min(1, Math.max(0, (t - u.at) / 0.6));
    u.core.color.copy(GOLD).lerp(secColor[u.s], f);
    u.halo.color.copy(GOLD).lerp(secColor[u.s], f);
    u.halo.opacity = 0.16 + (f > 0 && f < 1 ? (1 - f) * 0.45 : 0);
  });
  sparks.forEach(s => { const f = (t - s.u.at) / 0.7; s.m.visible = f > 0 && f < 1;
    if (s.m.visible) s.m.position.copy(s.curve.getPoint(1 - f)); });
  for (let s = 0; s < 3; s++) if (shown[s] !== live[s]) { shown[s] = live[s]; stat[s].textContent = live[s]; }
  setTopLabel(live[0]);
}

// ---------- Карточка: боттогудай акция маалыматы + халал эсеби ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (v) => v == null ? '—' : '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function big(v) {
  if (!v) return '—';
  if (v >= 1e12) return '$' + (v / 1e12).toFixed(2) + ' трлн';
  if (v >= 1e9) return '$' + (v / 1e9).toFixed(1) + ' млрд';
  return '$' + (v / 1e6).toFixed(0) + ' млн';
}
function rangeBar(p, lo, hi, w = 10) {
  if (p == null || !lo || !hi || hi <= lo) return '';
  const pos = Math.max(0, Math.min(1, (p - lo) / (hi - lo))), f = Math.round(pos * w);
  return `<span class="bar">${'▰'.repeat(f)}${'▱'.repeat(w - f)}</span> <span class="m">(диапазондун ${Math.round(pos * 100)}% деңгээлинде)</span>`;
}
function openLink(url) { tg?.openLink ? tg.openLink(url) : window.open(url, '_blank'); }
function openBot(t) { const u = `https://t.me/${BOT}?start=${encodeURIComponent(t)}`; tg?.openTelegramLink ? tg.openTelegramLink(u) : window.open(u, '_blank'); }

function showCard(k) {
  const it = k.item, st = STATUS[k.status], ss = secStats[k.sector], n = ss[0] + ss[1] + ss[2];
  const ch = it.chg;
  const chTxt = ch == null ? '' : ` (${ch >= 0 ? '🟢 +' : '🔻 '}${ch.toFixed(2)}%)`;
  const ratios = it.ratios.map(r => r.value == null
    ? `<div>▫️ ${esc(r.name)}: <span class="m">маалымат жок</span></div>`
    : `<div>${r.value < r.limit ? '✅' : '❌'} ${esc(r.name)}: <b>${r.value.toFixed(1)}%</b> <span class="m">(чек ${r.limit}%дан аз)</span></div>`).join('');
  const reasons = it.reasons?.length ? `<div class="m" style="color:${st.hex}">${it.reasons.map(esc).join(' · ')}</div>`
    : it.note ? `<div class="m">ℹ️ ${esc(it.note)}</div>` : '';
  $('card').innerHTML = `
    <button class="x" id="cx" aria-label="Жабуу">✕</button>
    <div class="t">🔎 ${esc(it.name)} · <code>${esc(it.t)}</code>
      <span class="badge" style="background:${st.hex}22;color:${st.hex}">${st.label}</span></div>
    <div>💵 Баасы: <b>${money(it.price)}</b>${chTxt} <span class="m">· ${updStr}</span></div>
    <div>🏭 ${esc(SECTORS[k.sector].name)}${it.industry ? ' · ' + esc(it.industry) : ''}</div>
    <div>🏦 Капитализация: ${big(it.mcap)}</div>
    ${it.low52 && it.high52 ? `<div>📊 Акыркы 1 жыл: ${money(it.low52)} — ${money(it.high52)}</div><div>${rangeBar(it.price, it.low52, it.high52)}</div>` : ''}
    ${it.pe ? `<div>📐 P/E: ${it.pe.toFixed(1)} <span class="m">— баасы жылдык пайдадан ${Math.round(it.pe)} эсе көп</span></div>` : ''}
    ${it.div ? `<div>💸 Дивиденд: жылына ~${it.div.toFixed(2)}%</div>` : ''}
    <div class="sec"><b>☪️ Халал текшерүү (AAOIFI №21)</b>
      <div class="m">Секторунда ${ss[0]} халал / ${n}</div>${ratios}${reasons}</div>
    <div class="acts">
      <button id="cb" class="main">🤖 Ботто толук</button>
      ${it.tv ? '<button id="ctv">📈 TradingView</button>' : ''}
    </div>
    <div class="m" style="margin-top:8px">Билим берүү үчүн гана — фатва да, каржылык кеңеш да эмес. Маалымат: Yahoo Finance, күнүнө бир жолу жаңыланат.</div>`;
  $('cx').onclick = hideCard;
  $('cb').onclick = () => openBot(it.t);
  if (it.tv) $('ctv').onclick = () => openLink(it.tv);
  $('card').scrollTop = 0;
  $('card').classList.add('show');
  tg?.HapticFeedback?.selectionChanged();
}
function hideCard() { $('card').classList.remove('show'); }

const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(); let down = null;
renderer.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
  ndc.set(e.clientX / innerWidth * 2 - 1, -e.clientY / innerHeight * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObject(kMesh)[0];
  if (!hit) { hideCard(); return; }
  showCard(cells[Math.floor(hit.faceIndex / 2)]);
});

// ---------- Камера экранга ылайыкташат ----------
function fitCamera() {
  const halfV = THREE.MathUtils.degToRad(camera.fov / 2);
  const d = Math.max(9.5, 4.0 / (Math.tan(halfV) * camera.aspect));
  const dir = camera.position.clone().sub(controls.target).normalize();
  camera.position.copy(controls.target).addScaledVector(dir, d);
  controls.maxDistance = d * 1.6;
  scene.fog.near = d + 8; scene.fog.far = d + 60;
}
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); fitCamera();
});
fitCamera();

renderer.setAnimationLoop(now => { update(now); controls.update(); renderer.render(scene, camera); });
