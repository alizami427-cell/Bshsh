// Jalankan: npx tsx scripts/mograph_kit.test.ts   (butuh: remotion, react)
import assert from 'node:assert/strict';
import {
  splitChars, unitDelay, charReveal, maskReveal, karaokeFill, typewriter, fitFontSize, stackLayout, formatNumber, countUp,
  drawOn, rgbSplit, impactShake, lastBeat,
  EZ, add, longTail, measureTextWidth, expZoom, expZoomFocus, velBlur, beatBloom, msToFrames, scaleFrames, resScale, prog,
  lyricAt, safeArea, steppedGlitch, irisClip, irisMaxRadius, whipTransition, registerMotion, auditAll, clearMotionRegistry,
  type LyricLine,
} from './mograph_kit';

const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);

// add(): mulai 0, selesai tepat delta, clamp di luar rentang
near(add(0, 10, 50, 100), 0);
near(add(50, 10, 50, 100), 100);
near(add(999, 10, 50, 100), 100);

// Aditif: dua segmen overlap -> hasil akhir = jumlah delta (tanpa lompatan)
const y = (f: number) => 700 + add(f, 10, 60, -400, EZ.sharpMax) + add(f, 50, 90, 394, EZ.fastGlide);
near(y(200), 700 - 400 + 394);
for (let f = 1; f < 100; f++) assert.ok(Math.abs(y(f) - y(f - 1)) < 60, `lonjakan di f${f}`);

// longTail: titik awal & akhir
near(longTail(0, 0, 50, 0.12, 1), 0.12);
near(longTail(50, 0, 50, 0.12, 1), 1);

// expoPop harus >75% di t=10% (jebakan pop-in panjang)
assert.ok(EZ.expoPop(0.1) > 0.75);
assert.ok(EZ.sharpMax(0.1) < 0.05);

// expZoom: ujung-ujung tepat, rasio per langkah konstan (laju optik konstan)
near(expZoom(7.3, 1.08, 0), 7.3);
near(expZoom(7.3, 1.08, 1), 1.08, 1e-9);
const r1 = expZoom(7.3, 1.08, 0.3) / expZoom(7.3, 1.08, 0.2);
const r2 = expZoom(7.3, 1.08, 0.8) / expZoom(7.3, 1.08, 0.7);
near(r1, r2, 1e-9);

// expZoomFocus: ujung tepat di titik target
const a = expZoomFocus(100, 200, 6, 500, 400, 1, 0);
const b = expZoomFocus(100, 200, 6, 500, 400, 1, 1);
near(a.x, 100); near(a.y, 200); near(b.x, 500, 1e-6); near(b.y, 400, 1e-6);

// velBlur: 0 saat lambat, dibatasi maxBlur
near(velBlur(10, 9), 0);
near(velBlur(1000, 0, 0.14, 28), 28);

// beatBloom: puncak di beat, 0 di luar
near(beatBloom(30, 30, 6, 0.28), 0.28);
near(beatBloom(40, 30, 6, 0.28), 0);

// fps & resolusi
assert.equal(msToFrames(1000, 30), 30);
assert.equal(msToFrames(1000, 60), 60);
assert.equal(scaleFrames(118, 30, 60), 236);
near(resScale(10, 3840), 20);
near(prog(5, 0, 10), 0.5);

console.log('mograph_kit tests: OK');

// ---------- v3.2 ----------
import {auditMotion, nearestBeat, snapToBeat, beatPulse, beatPhase, inSilence, pickEasing, stagger, wordBlurIn, slamIn, safeFlip, layerCrossfade, unfoldSize} from './mograph_kit';

// beat helpers
const beats = [30, 60, 90, 120];
assert.equal(nearestBeat(44, beats), 30);
assert.equal(nearestBeat(46, beats), 60);
assert.equal(nearestBeat(5, beats), 30);
assert.equal(nearestBeat(500, beats), 120);
assert.equal(nearestBeat(10, []), null);
assert.equal(snapToBeat(62, beats, 3), 60);
assert.equal(snapToBeat(70, beats, 3), 70);
near(beatPulse(30, beats), 1);
near(beatPulse(10, beats), 0);
assert.ok(beatPulse(35, beats) < 1 && beatPulse(35, beats) > 0);
near(beatPhase(45, beats), 0.5);
assert.equal(inSilence(150, [[140, 170]]), true);

// MOTION LINT: piecewise (BURUK) harus terdeteksi freeze; aditif (BAIK) harus bersih
const piecewise = (f: number) => (f < 60 ? 700 - 400 * EZ.sharpMax(prog(f, 10, 60)) : 300 + 394 * EZ.sharpMax(prog(f, 60, 110)));
const additive = (f: number) => 700 + add(f, 10, 60, -400, EZ.sharpMax) + add(f, 50, 100, 394, EZ.fastGlide);
const bad = auditMotion(piecewise, 0, 130);
const good = auditMotion(additive, 0, 130);
assert.ok(bad.some((i) => i.kind === 'freeze'), 'piecewise harus terdeteksi freeze: ' + JSON.stringify(bad));
assert.equal(good.filter((i) => i.kind === 'freeze').length, 0, 'aditif tidak boleh freeze: ' + JSON.stringify(good));
// spike: sakelar boolean 1 frame
const snap = auditMotion((f) => (f < 50 ? 0 : 200), 0, 100);
assert.ok(snap.some((i) => i.kind === 'spike' && i.from === 50));
// jendela hening dikecualikan
assert.equal(auditMotion(piecewise, 0, 130, {ignore: [[0, 130]]}).length, 0);

// pickEasing
assert.equal(pickEasing('pop'), EZ.expoPop);
assert.equal(pickEasing('cameraLong', 100), EZ.sharpMax);
assert.equal(pickEasing('cameraLong', 50), EZ.sharpDeep);
assert.equal(pickEasing('cameraLong', 20), EZ.fastGlide);
assert.equal(stagger(3, 4, 10), 22);

// presets aman
const w0 = wordBlurIn(0, 0), w1 = wordBlurIn(60, 0);
assert.equal(w1.filter, 'blur(0.00px)');
assert.ok(Number(w0.opacity) < 0.2);
assert.equal(slamIn(0, 0).transform, 'scale(1.4500)'); // objek hadir penuh & besar di frame pertama
assert.equal(slamIn(60, 0).transform, 'scale(1.0000)');
assert.equal(safeFlip(1, 'out').angle, 72);
assert.ok(Math.abs(safeFlip(0.3, 'in').angle) <= 72);
near(safeFlip(0.5).blurPx, 5);
near(layerCrossfade(0, 0), 0); near(layerCrossfade(8, 0), 1); near(layerCrossfade(99, 0), 1);
const us = unfoldSize(100, 0, 30, 100, 50, 600, 380);
near(us.width, 600); near(us.height, 380);
console.log('v3.2 tests: OK');

// ---------- v3.4 ----------
// measureTextWidth fallback di lingkungan tanpa DOM harus proporsional terhadap ukuran font px
const w72 = measureTextWidth('Hello', '700 72px "Inter", sans-serif');
const w24 = measureTextWidth('Hello', '400 24px "Inter", sans-serif');
near(w72 / w24, 3, 1e-6);
console.log('v3.4 tests: OK');

// ---------------- v3.5 ----------------
// lyricAt: baris aktif, progres, kata terkini; di luar baris -> index -1
const LY: LyricLine[] = [
  {start: 30, end: 90, text: 'halo dunia', words: [{text: 'halo', start: 30, end: 55}, {text: 'dunia', start: 55, end: 90}]},
  {start: 100, end: 140, text: 'baris dua', words: [{text: 'baris', start: 100, end: 120}, {text: 'dua', start: 120, end: 140}]},
];
assert.equal(lyricAt(10, LY).index, -1);
assert.equal(lyricAt(30, LY).index, 0);
assert.equal(lyricAt(30, LY).wordIndex, 0);
assert.equal(lyricAt(60, LY).wordIndex, 1);
near(lyricAt(60, LY).progress, 0.5);
assert.equal(lyricAt(95, LY).index, -1);            // celah antar baris
assert.equal(lyricAt(95, LY, 10).index, 0);         // holdAfter menahan baris
assert.equal(lyricAt(130, LY).line?.text, 'baris dua');
assert.equal(lyricAt(500, LY).index, -1);
assert.equal(lyricAt(5, []).index, -1);

// safeArea: vertikal menyisakan lebih banyak di bawah/kanan; area dalam selalu positif
const sv = safeArea(1080, 1920);
assert.ok(sv.bottom > sv.top && sv.right > sv.left && sv.w > 0 && sv.h > 0);
near(sv.x + sv.w + sv.right, 1080, 1e-6);
const sl = safeArea(1920, 1080);
near(sl.top, 54); near(sl.left, 96);

// steppedGlitch: bertahap (nilai konstan selama hold), deterministik, pose akhir bersih, tak pernah di luar [0,1]
const g0 = steppedGlitch(0, 10), g10 = steppedGlitch(10, 10), g11 = steppedGlitch(11, 10), g12 = steppedGlitch(12, 10);
assert.equal(g0.pose, 0); assert.equal(g10.pose, 1); assert.equal(g11.pose, 1); assert.equal(g12.pose, 2);
assert.deepEqual(steppedGlitch(12, 10, {seed: 3}), steppedGlitch(12, 10, {seed: 3}));
const gEnd = steppedGlitch(999, 10);
assert.equal(gEnd.progress, 1); near(gEnd.dx, 0); near(gEnd.dy, 0); assert.equal(gEnd.active, false);
assert.ok(Math.abs(g10.dx) <= 24 && Math.abs(g10.dy) <= 24 * 0.4);

// irisClip: mulai 0, berakhir pada maxR; irisMaxRadius = jarak ke sudut terjauh
const ir0 = irisClip(0, 5, 20, 960, 540, 1000), ir1 = irisClip(25, 5, 20, 960, 540, 1000);
near(ir0.radius, 0); near(ir1.radius, 1000);
assert.ok(ir1.clipPath.startsWith('circle(1000.00px at 960px 540px'));
near(irisMaxRadius(1920, 1080), Math.hypot(960, 540));
near(irisMaxRadius(1920, 1080, 0, 0), Math.hypot(1920, 1080));

// whipTransition: filmstrip tanpa celah (inX - outX = width), ujung tepat, blur hanya saat cepat
const wt0 = whipTransition(0, 10, 30, 1, 1920), wtE = whipTransition(40, 10, 30, 1, 1920);
near(wt0.outX, 0); near(wt0.inX, 1920); near(wtE.outX, -1920); near(wtE.inX, 0); assert.equal(wtE.done, true);
let maxBlur = 0;
for (let f = 5; f <= 45; f++) {
  const t = whipTransition(f, 10, 30, -1, 1080);
  near(t.inX - t.outX, -1080, 1e-6);
  assert.ok(!('opacity' in t.outStyle) && !('opacity' in t.inStyle), 'tidak boleh menyentuh opacity (jebakan 8)');
  maxBlur = Math.max(maxBlur, t.blurPx);
}
assert.ok(maxBlur > 0, 'whip harus punya motion blur');
near(whipTransition(0, 10, 30).blurPx, 0);

// registry lint: versi aditif lolos, versi piecewise/snap terdeteksi dan diberi nama
clearMotionRegistry();
registerMotion('aditif', (f) => 700 + add(f, 10, 60, -400, EZ.sharpMax) + add(f, 50, 90, 394, EZ.fastGlide), 0, 150);
assert.equal(auditAll(false).length, 0);
registerMotion('snap', (f) => (f < 50 ? 0 : 300), 0, 100);
const flagged = auditAll(false);
assert.ok(flagged.some((i) => i.name === 'snap' && i.kind === 'spike'), JSON.stringify(flagged));
registerMotion('snap', (f) => add(f, 40, 70, 300, EZ.sharpMax), 0, 100);   // nama sama = menimpa
assert.equal(auditAll(false).filter((i) => i.name === 'snap').length, 0);
clearMotionRegistry();

console.log('mograph_kit v3.5 tests: OK');

// ---------------- v4.0 (3D) ----------------
import {
  orbitPos, pixelPerfectDist, fitDistance, expDolly, dollyZoom, evalCam3D, project3D, screenSpeed3D, velBlur3D,
  registerCam3D, seededRandom, fibonacciSphere, ringPoints, gridPoints, zScale, zCompensate, world3D, lenV3, DEG,
  type Cam3D, type V3,
} from './mograph_kit';

// orbitPos: jarak selalu = dist; azimuth 0 di +Z; elevasi 90 di atas target
const op = orbitPos([1, 2, 3], 37, 21, 8);
near(lenV3([op[0] - 1, op[1] - 2, op[2] - 3]), 8, 1e-9);
const op0 = orbitPos([0, 0, 0], 0, 0, 5); near(op0[2], 5); near(op0[0], 0); near(op0[1], 0);
near(orbitPos([0, 0, 0], 0, 90, 5)[1], 5, 1e-9);

// pixelPerfectDist: bidang z=0 -> 1 world unit = 1 px (titik (+100, +50) jatuh tepat 100 px kanan, 50 px atas dari pusat)
const fov40 = 40, dpp = pixelPerfectDist(1080, fov40);
const camPP: Cam3D = {pos: [0, 0, dpp], target: [0, 0, 0], fov: fov40, roll: 0};
const ppC = project3D([0, 0, 0], camPP, 1920, 1080); near(ppC.x, 960, 1e-6); near(ppC.y, 540, 1e-6); near(ppC.scale, 1, 1e-9);
const ppP = project3D([100, 50, 0], camPP, 1920, 1080); near(ppP.x, 1060, 1e-6); near(ppP.y, 490, 1e-6);
// fitDistance: objek setinggi 10 mengisi 100% tinggi frame -> ujung atasnya tepat di tepi atas layar
const fd = fitDistance(10, 50, 1);
const fdTop = project3D([0, 5, 0], {pos: [0, 0, fd], target: [0, 0, 0], fov: 50, roll: 0}, 1920, 1080); near(fdTop.y, 0, 1e-6);

// project3D: titik di belakang kamera tidak terlihat; roll 90 deg memutar sumbu layar
assert.equal(project3D([0, 0, dpp + 100], camPP, 1920, 1080).visible, false);
const rolled = project3D([100, 0, 0], {...camPP, roll: 90}, 1920, 1080);
near(rolled.x, 960, 1e-6); assert.ok(Math.abs(rolled.y - 540) > 90, 'roll harus memutar sumbu layar');

// expDolly = kebalikan dari expZoom (skala ~ 1/jarak): laju optik konstan
const D = 1000;
for (const p of [0, 0.2, 0.5, 0.9, 1]) near(D / expDolly(D / 7.3, D / 1.08, p), expZoom(7.3, 1.08, p), 1e-9);
const rd1 = expDolly(40, 4, 0.3) / expDolly(40, 4, 0.2), rd2 = expDolly(40, 4, 0.8) / expDolly(40, 4, 0.7);
near(rd1, rd2, 1e-9);

// dollyZoom: tinggi subjek di layar konstan (scale di jarak dist = konstan) untuk semua p
const dz0 = dollyZoom(0, 30, 80, 12);
near(dz0.fov, 30, 1e-9); near(dz0.dist, 12, 1e-9);
const hAt = (p: number) => { const z = dollyZoom(p, 30, 80, 12); return pixelPerfectDist(1, z.fov) === 0 ? 0 : z.dist * 2 * Math.tan((z.fov * DEG) / 2); };
for (const p of [0.25, 0.5, 0.75, 1]) near(hAt(p), hAt(0), 1e-9);
near(dollyZoom(1, 30, 80, 12).fov, 80, 1e-9);

// evalCam3D: aditif -> tanpa lompatan, akhir = jumlah delta, jarak = hasil kali rasio (zoom eksponensial multi-segmen)
const mv = [
  {s: 0, e: 60, dAz: 70, zoom: 0.5, ez: EZ.sharpMax},
  {s: 45, e: 105, dAz: -20, dEl: 25, zoom: 0.8, ez: EZ.amMid},
  {s: 90, e: 150, dTarget: [2, 1, 0] as V3, dFov: -10, ez: EZ.amSmooth},
];
const cEnd = evalCam3D(999, mv, {az: -30, el: 5, dist: 20, fov: 45});
near(cEnd.az, -30 + 70 - 20, 1e-9); near(cEnd.el, 30, 1e-9); near(cEnd.dist, 20 * 0.5 * 0.8, 1e-9);
near(cEnd.fov, 35, 1e-9); near(cEnd.target[0], 2, 1e-9);
near(lenV3(subV3x(cEnd.pos, cEnd.target)), cEnd.dist, 1e-9);
function subV3x(a: V3, b: V3): V3 { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
let maxStep = 0, prevDist = evalCam3D(0, mv, {dist: 20}).dist;
for (let f = 1; f < 160; f++) { const d = evalCam3D(f, mv, {dist: 20}).dist; maxStep = Math.max(maxStep, Math.abs(d / prevDist - 1)); prevDist = d; }
assert.ok(maxStep < 0.08, 'zoom jarak tidak boleh melompat: ' + maxStep);

// registerCam3D: kamera aditif lolos lint; kamera snap 1 frame terdeteksi dengan nama sumbu
clearMotionRegistry();
registerCam3D('cam', (f) => evalCam3D(f, mv.slice(0, 2), {az: -30, dist: 20}), 0, 130, {ignore: [[110, 130]]});
const camLint = auditAll(false).filter((i) => i.kind === 'spike');
assert.equal(camLint.length, 0, JSON.stringify(camLint));
clearMotionRegistry();
registerCam3D('bad', (f) => ({pos: [f < 50 ? 0 : 30, 0, 10], target: [0, 0, 0], fov: 40, roll: 0}), 0, 100);
assert.ok(auditAll(false).some((i) => i.name === 'bad.pos.x' && i.kind === 'spike'));
clearMotionRegistry();

// velBlur3D: kamera diam -> 0; kamera menyapu cepat -> > 0 dan <= maxBlur
const camA: Cam3D = {pos: [0, 0, 30], target: [0, 0, 0], fov: 40, roll: 0};
near(velBlur3D([0, 0, 0], camA, [0, 0, 0], camA, 1920, 1080), 0);
const camB: Cam3D = {...camA, pos: orbitPos([0, 0, 0], 25, 0, 30)};
const vb = velBlur3D([3, 0, 0], camB, [3, 0, 0], camA, 1920, 1080);
assert.ok(vb > 0 && vb <= 28, 'vb=' + vb);
assert.ok(screenSpeed3D([3, 0, 0], camB, [3, 0, 0], camA, 3840, 2160) > 0);

// seededRandom: deterministik & rentang [0,1); tata letak
const sr1 = seededRandom(42), sr2 = seededRandom(42), sr3 = seededRandom(43);
const seq1 = Array.from({length: 50}, sr1), seq2 = Array.from({length: 50}, sr2), seq3 = Array.from({length: 50}, sr3);
assert.deepEqual(seq1, seq2); assert.notDeepEqual(seq1, seq3);
assert.ok(seq1.every((v) => v >= 0 && v < 1));
for (const p of fibonacciSphere(64, 3)) near(lenV3(p), 3, 1e-9);
assert.equal(fibonacciSphere(1).length, 1);
for (const p of ringPoints(12, 4, 1)) { near(Math.hypot(p[0], p[2]), 4, 1e-9); near(p[1], 1); }
const gp = gridPoints(4, 3, 10, 20); assert.equal(gp.length, 12);
near(gp.reduce((a, p) => a + p[0], 0), 0, 1e-9); near(gp.reduce((a, p) => a + p[1], 0), 0, 1e-9);

// CSS 3D: zScale & kompensasi; world3D memberi perspective di outer dan preserve-3d di inner
near(zScale(0, 1200), 1); near(zScale(600, 1200), 2); assert.ok(zScale(-600, 1200) < 1);
near(zScale(300, 1200) * zCompensate(300, 1200), 1, 1e-12);
const w3 = world3D({width: 1920, height: 1080, perspective: 1000, ry: 20});
assert.equal(w3.outer.perspective, '1000px'); assert.equal(w3.inner.transformStyle, 'preserve-3d');
assert.ok(String(w3.inner.transform).startsWith('rotateX(0deg) rotateY(20deg)'));

console.log('mograph_kit v4.0 (3D) tests: OK');

// ===================== v4.1: tipografi kinetik =====================

// splitChars: grafem (aksen, emoji ZWJ) tidak terpecah; spasi tidak memakai indeks stagger
const sc = splitChars('Héllo 👨‍👩‍👧 ok');
assert.equal(sc.filter((u) => !u.space).length, 'Héllo'.length + 1 + 2);
assert.deepEqual(sc.filter((u) => !u.space).map((u) => u.i), [0, 1, 2, 3, 4, 5, 6, 7]);
assert.ok(sc.filter((u) => u.space).every((u) => u.i === -1));
assert.equal(sc.map((u) => u.ch).join(''), 'Héllo 👨‍👩‍👧 ok');

// unitDelay: urutan tiap arah + total membatasi delay terakhir
near(unitDelay(0, 10, {per: 3}), 0); near(unitDelay(9, 10, {per: 3}), 27);
near(unitDelay(9, 10, {total: 18}), 18); near(unitDelay(0, 10, {from: 'end', per: 2}), 18);
assert.ok(unitDelay(4, 9, {from: 'center', per: 2}) < unitDelay(0, 9, {from: 'center', per: 2}));
assert.ok(unitDelay(0, 9, {from: 'edges', per: 2}) < unitDelay(4, 9, {from: 'edges', per: 2}));
const rnd = Array.from({length: 12}, (_, i) => unitDelay(i, 12, {from: 'random', seed: 5, per: 2}));
assert.deepEqual(rnd, Array.from({length: 12}, (_, i) => unitDelay(i, 12, {from: 'random', seed: 5, per: 2})));
assert.ok(rnd.every((d) => d >= 0 && d <= 22));
assert.equal(unitDelay(0, 1, {total: 10}), 0);   // satu huruf: tidak membagi dengan nol

// charReveal: awal tersembunyi, akhir BERSIH untuk semua gaya
for (const st of ['rise', 'drop', 'blur', 'slam'] as const) {
  const a = charReveal(0, 10, st, 22), z = charReveal(10 + 22, 10, st, 22);
  assert.equal(a.opacity, 0); assert.equal(z.opacity, 1);
  assert.equal(z.filter, 'blur(0.00px)');
  assert.ok(/(translateY\((-?0\.0000)em\)|scale\(1\.0000\))/.test(String(z.transform)), String(z.transform));
  // tidak ada frame kosong di tengah gerak: opacity monoton naik
  let prev = -1; for (let f = 10; f <= 32; f++) { const o = Number(charReveal(f, 10, st, 22).opacity); assert.ok(o >= prev - 1e-9); prev = o; }
}

// maskReveal: mulai tertutup penuh (110%), akhir 0, tanpa opacity
const m0 = maskReveal(0, 5, 24), m1 = maskReveal(5 + 24, 5, 24);
assert.equal(m0.inner.transform, 'translateY(110.000%)'); assert.equal(m1.inner.transform, 'translateY(0.000%)');
assert.equal((m0.inner as any).opacity, undefined); assert.equal(m0.wrap.overflow, 'hidden');
assert.equal(maskReveal(0, 5, 24, 'left').inner.transform, 'translateX(110.000%)');

// karaokeFill: stop gradient mengikuti progres, ter-clamp
assert.ok(String(karaokeFill(0.5, '#555', '#fff').backgroundImage).includes('50.00%'));
assert.ok(String(karaokeFill(2, '#555', '#fff').backgroundImage).includes('100.00%'));
assert.ok(String(karaokeFill(-1, '#555', '#fff').backgroundImage).includes('0.00%'));

// typewriter: monoton, selesai tepat di panjang teks, aman untuk emoji
const tw = (f: number) => typewriter(f, 10, 'Halo 👋', 0.5);
assert.equal(tw(9).count, 0); assert.equal(tw(10).count, 1);
let twp = 0; for (let f = 0; f < 60; f++) { const c = tw(f).count; assert.ok(c >= twp); twp = c; }
assert.equal(tw(999).shown, 'Halo 👋'); assert.ok(tw(999).done);

// fitFontSize + stackLayout (estimasi tanpa DOM: lebar sebanding dengan panjang teks x ukuran)
const fs1 = fitFontSize('AB', 'X', 1000), fs2 = fitFontSize('ABCD', 'X', 1000);
near(fs1 / fs2, 2, 1e-6);
assert.equal(fitFontSize('A', 'X', 1000, {max: 50}), 50); assert.equal(fitFontSize('ABCDEFGHIJ', 'X', 10, {min: 30}), 30);
const SL = stackLayout(['HI', 'KINETIC', 'TYPE'], 'X', {w: 1600, h: 5000}, {lineHeight: 1});
assert.equal(SL.fit, 1);
for (const ln of SL.lines) near(ln.width, 1600, 1e-6);                 // tiap baris mengisi lebar
assert.ok(SL.lines[0].fontSize > SL.lines[1].fontSize);                 // baris pendek lebih besar
for (let i = 1; i < SL.lines.length; i++) near(SL.lines[i].y, SL.lines[i - 1].y + SL.lines[i - 1].height, 1e-9);
const SL2 = stackLayout(['HI', 'KINETIC', 'TYPE'], 'X', {w: 1600, h: 300}, {lineHeight: 1});   // terlalu tinggi -> dikecilkan seragam
assert.ok(SL2.fit < 1); near(SL2.totalHeight, 300, 1e-6);
assert.ok(SL2.lines.every((l) => l.width <= 1600 + 1e-6 && l.x >= 0));
near(SL2.lines[0].y, 0, 1e-6);                                          // memenuhi kotak: mulai di atas
const SLg = stackLayout(['AA', 'BBBB'], 'X', {w: 1000, h: 5000}, {lineHeight: 1, gap: 20});
near(SLg.lines[1].y - (SLg.lines[0].y + SLg.lines[0].height), 20, 1e-9);

// formatNumber (id/en), pembulatan, negatif
assert.equal(formatNumber(1234567), '1.234.567'); assert.equal(formatNumber(1234567.5, 1), '1.234.567,5');
assert.equal(formatNumber(1234567.5, 1, 'en'), '1,234,567.5'); assert.equal(formatNumber(999), '999');
assert.equal(formatNumber(-1500), '-1.500'); assert.equal(formatNumber(-0.0001, 2), '0,00'); assert.equal(formatNumber(0), '0');

// countUp: awal, akhir TEPAT, monoton, ekor panjang (tidak pernah mundur)
near(countUp(0, 10, 40, 0, 1250).value, 0); assert.equal(countUp(50, 10, 40, 0, 1250).value, 1250);
assert.equal(countUp(999, 10, 40, 0, 1250).text, '1.250');
let cu = -1; for (let f = 10; f <= 50; f++) { const v = countUp(f, 10, 40, 0, 1250).value; assert.ok(v >= cu); cu = v; }
assert.equal(countUp(50, 10, 40, 0, 99.9, {decimals: 1, prefix: 'Rp ', suffix: ' jt'}).text, 'Rp 99,9 jt');
assert.ok(countUp(20, 10, 40, 0, 1000).value > 500);                    // expoPop: >50% sudah lewat di 25% waktu (cepat di awal, merayap di akhir)

// drawOn
const d0 = drawOn(0, 10, 30), d1 = drawOn(40, 10, 30);
assert.equal(d0.visible, false); near(d0.strokeDashoffset, 1); assert.equal(d1.visible, true); near(d1.strokeDashoffset, 0);
near(drawOn(40, 10, 30, 800).strokeDashoffset, 0); assert.equal(drawOn(10, 10, 30, 800).strokeDasharray, '800');

// rgbSplit: 0 sebelum hit, puncak di hit, TEPAT 0 setelah dur; merah dan biru berlawanan
near(rgbSplit(9, 10).amount, 0); near(rgbSplit(10, 10, 10, 14).amount, 14); near(rgbSplit(20, 10, 10, 14).amount, 0); near(rgbSplit(500, 10).amount, 0);
const rs = rgbSplit(11, 10, 10, 14, 30); near(rs.r.x, -rs.b.x, 1e-12); near(rs.r.y, -rs.b.y, 1e-12); assert.ok(rs.r.y > 0);
let ra = 99; for (let f = 10; f <= 20; f++) { const a = rgbSplit(f, 10).amount; assert.ok(a <= ra + 1e-12); ra = a; }

// impactShake: nol sebelum/sesudah, aktif di jendela, deterministik, amplitudo terbatas, meluruh
const sk = (f: number) => impactShake(f, 30, {dur: 12, amp: 20, seed: 3});
for (const f of [0, 29]) { assert.equal(sk(f).x, 0); assert.equal(sk(f).active, false); }
for (const f of [42, 43, 1000]) { assert.equal(sk(f).x, 0); assert.equal(sk(f).y, 0); assert.equal(sk(f).rot, 0); }
assert.ok(sk(30).active && sk(41).active);
assert.deepEqual(sk(33), sk(33)); assert.notDeepEqual(impactShake(33, 30, {seed: 1}), impactShake(33, 30, {seed: 2}));
let peak = 0, late = 0;
for (let f = 30; f < 42; f++) { const s = sk(f); assert.ok(Math.abs(s.x) <= 20 && Math.abs(s.y) <= 14 + 1e-9); if (f < 34) peak = Math.max(peak, Math.abs(s.x)); if (f >= 38) late = Math.max(late, Math.abs(s.x)); }
assert.ok(peak > late, `peak ${peak} late ${late}`);
let nonZero = 0; for (let f = 30; f < 42; f++) if (sk(f).x !== 0) nonZero++;
assert.ok(nonZero >= 8);

// lastBeat
assert.equal(lastBeat(5, [10, 20]), null); assert.equal(lastBeat(10, [10, 20]), 10); assert.equal(lastBeat(19, [10, 20]), 10); assert.equal(lastBeat(99, [10, 20]), 20);

console.log('mograph_kit v4.1 (tipografi kinetik) tests: OK');
