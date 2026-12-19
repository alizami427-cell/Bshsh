# Bedah Referensi Otomatis: Alang_video_no_watermark.mp4

_Dibuat oleh `reverse` (kinetic-mograph-master v4.2). Semua angka adalah perkiraan; konfirmasi dengan menonton `overview.png` / `scenes/` dan jalankan `compare` setelah scaffold dibangun._

## Ringkasan

- Sumber: 576x1024 @ 30 fps, 36.01s (1080 frame dianalisis); area konten [0, 220, 576, 580]
- Scene terdeteksi: **15** (rata-rata 2.4s, 23.3 pergantian/menit)
- Transisi masuk: cut x4, dissolve x7, whip x3
- Gerak kamera: zoom-in x1, zoom-in + rotasi/tilt + pan x4, zoom-out + pan x1, zoom-in + pan x2, statis / drift halus x1, zoom-out ringan x2, zoom-out ringan + rotasi/tilt x1, zoom-in ringan + rotasi/tilt + pan x1, zoom-out + rotasi/tilt x1, zoom-out x1
- Tema: gelap x11, terang x4
- Palet global: #121217 (71.2%), #fbfbfb (23.9%), #534d4f (1.2%), #0d84fa (1.0%); aksen #0d84fa
- Kurva EZ dominan (burst dinamis, kecocokan >= sedang): EZ.amSym x2, EZ.p5Null1 x1
- Audio: BPM ~150.0; 5/14 pergantian scene jatuh di beat (+-2 fr, 35.7%); 2/15 beat kuat punya respons gerak (13.3%)

## Tabel scene

| # | Waktu | Dur (fr) | Masuk | Kekuatan | Tema | Palet (latar / aksen) | Kamera | Burst |
|---|---|---|---|---|---|---|---|---|
| 1 | 0.0-1.63s | 49 | start | awal | gelap | #08080a / - | zoom-in | 0 |
| 2 | 1.63-6.0s | 131 | cut 2fr | lemah | gelap | #1d1d1d / - | zoom-in + rotasi/tilt + pan | 5 |
| 3 | 6.0-7.67s | 50 | dissolve 12fr | sedang | gelap | #000000 / - | zoom-in + rotasi/tilt + pan | 0 |
| 4 | 7.67-9.53s | 56 | cut 3fr | lemah | gelap | #000102 / #0983fc | zoom-out + pan | 2 |
| 5 | 9.53-13.0s | 104 | dissolve 14fr | kuat | terang | #fafafa / - | zoom-in + rotasi/tilt + pan | 1 |
| 6 | 13.0-15.9s | 87 | whip vertikal/garis 14fr | kuat | gelap | #1b121b / - | zoom-in + pan | 2 |
| 7 | 15.9-17.77s | 56 | dissolve 7fr | kuat | terang | #fcfcfc / - | zoom-in + pan | 1 |
| 8 | 17.77-18.63s | 26 | dissolve 21fr | lemah | terang | #f8f9fa / #4888df | statis / drift halus | 0 |
| 9 | 18.63-19.6s | 29 | dissolve 19fr | lemah | terang | #fafafc / #1f8df5 | zoom-out ringan | 1 |
| 10 | 19.6-20.63s | 31 | whip horizontal 11fr | kuat | gelap | #13131c / #178bf6 | zoom-out ringan + rotasi/tilt | 1 |
| 11 | 20.63-22.37s | 52 | dissolve 25fr | sedang | gelap | #12131c / #0c82f9 | zoom-out ringan | 1 |
| 12 | 22.37-23.17s | 24 | whip horizontal 9fr | sedang | gelap | #0f1422 / #d31e49 | zoom-in ringan + rotasi/tilt + pan | 1 |
| 13 | 23.17-26.1s | 88 | cut 1fr | lemah | gelap | #101525 / #a31c41 | zoom-out + rotasi/tilt | 2 |
| 14 | 26.1-29.37s | 98 | dissolve 9fr | lemah | gelap | #19191c / - | zoom-in + rotasi/tilt + pan | 0 |
| 15 | 29.37-36.0s | 199 | cut 3fr | lemah | gelap | #0b0c14 / - | zoom-out | 2 |

## Detail dan resep per scene

### Scene 1: 0.0-1.63s (49 fr), gelap, latar #08080a

- Energi gerak rata-rata 0.32 (p95 0.58), 11.1% frame hampir-diam
- Kamera terukur: zoom-in; net dx +0.006W, dy -0.000H, zoom x1.2531, rotasi -1.6 derajat (keyakinan 87% frame)
- Kamera zoom-in (net x1.2531): `longTail(...)` pada skala atau `expZoom()`; kurva lihat burst di bawah.

### Scene 2: 1.63-6.0s (131 fr), gelap, latar #1d1d1d

- Energi gerak rata-rata 1.54 (p95 3.53), 0.0% frame hampir-diam
- Kamera terukur: zoom-in + rotasi/tilt + pan; net dx -0.047W, dy -0.027H, zoom x1.3062, rotasi -7.6 derajat (keyakinan 87% frame)
- Masuk: cut keras tepat di beat: `snapToBeat(frame, BEATS, 2)`.
- Kamera zoom-in + rotasi/tilt + pan (net x1.3062): `longTail(...)` pada skala atau `expZoom()`; kurva lihat burst di bawah.
- Pan net (-0.05W, -0.03H): rantai `add()`/`evalCamChain()` dengan overlap 65-84% bila arah berganti.
- Rotasi net -7.6 derajat: `evalCam6D()` atau `world3D()` (perspektif/tilt); hindari wobble sin/cos.
- Gerak stabil f2-16 (14 fr, kecepatan relatif konstan: drift/ketik/loop): `longTail` panjang beramplitudo kecil atau ketik (`typewriter`); kurva EZ tidak bermakna di sini.
- Gerak stabil f22-43 (21 fr, kecepatan relatif konstan: drift/ketik/loop): `longTail` panjang beramplitudo kecil atau ketik (`typewriter`); kurva EZ tidak bermakna di sini.
- Gerak stabil f51-69 (18 fr, kecepatan relatif konstan: drift/ketik/loop): `longTail` panjang beramplitudo kecil atau ketik (`typewriter`); kurva EZ tidak bermakna di sini.
- Gerak stabil f77-103 (26 fr, kecepatan relatif konstan: drift/ketik/loop): `longTail` panjang beramplitudo kecil atau ketik (`typewriter`); kurva EZ tidak bermakna di sini.

### Scene 3: 6.0-7.67s (50 fr), gelap, latar #000000

- Energi gerak rata-rata 0.5 (p95 1.06), 5.0% frame hampir-diam
- Kamera terukur: zoom-in + rotasi/tilt + pan; net dx +0.082W, dy -0.032H, zoom x1.6347, rotasi -7.8 derajat (keyakinan 93% frame)
- Masuk: dissolve/blend ~12 fr: `layerCrossfade(f, start, 12)` dengan dua layer tumpang tindih (jangan unmount langsung).
- Kamera zoom-in + rotasi/tilt + pan (net x1.6347): `longTail(...)` pada skala atau `expZoom()`; kurva lihat burst di bawah.
- Pan net (+0.08W, -0.03H): rantai `add()`/`evalCamChain()` dengan overlap 65-84% bila arah berganti.
- Rotasi net -7.8 derajat: `evalCam6D()` atau `world3D()` (perspektif/tilt); hindari wobble sin/cos.

### Scene 4: 7.67-9.53s (56 fr), gelap, latar #000102

- Energi gerak rata-rata 1.48 (p95 1.96), 0.0% frame hampir-diam
- Kamera terukur: zoom-out + pan; net dx -0.111W, dy -0.041H, zoom x0.7078, rotasi +0.8 derajat (keyakinan 100% frame)
- Masuk: cut keras; boleh dikunci ke beat bila perlu (`snapToBeat`).
- Kamera zoom-out + pan (net x0.7078): `longTail(...)` pada skala atau `expZoom()`; kurva lihat burst di bawah.
- Pan net (-0.11W, -0.04H): rantai `add()`/`evalCamChain()` dengan overlap 65-84% bila arah berganti.
- Gerak stabil f5-25 (20 fr, kecepatan relatif konstan: drift/ketik/loop): `longTail` panjang beramplitudo kecil atau ketik (`typewriter`); kurva EZ tidak bermakna di sini.
- Gerak stabil f29-44 (15 fr, kecepatan relatif konstan: drift/ketik/loop): `longTail` panjang beramplitudo kecil atau ketik (`typewriter`); kurva EZ tidak bermakna di sini.

### Scene 5: 9.53-13.0s (104 fr), terang, latar #fafafa

- Energi gerak rata-rata 1.72 (p95 3.6), 1.1% frame hampir-diam
- Kamera terukur: zoom-in + rotasi/tilt + pan; net dx -0.106W, dy +0.342H, zoom x1.2053, rotasi +9.4 derajat (keyakinan 99% frame)
- Masuk: dissolve/blend ~14 fr: `layerCrossfade(f, start, 14)` dengan dua layer tumpang tindih (jangan unmount langsung).
- Kamera zoom-in + rotasi/tilt + pan (net x1.2053): `longTail(...)` pada skala atau `expZoom()`; kurva lihat burst di bawah.
- Pan net (-0.11W, +0.34H): rantai `add()`/`evalCamChain()` dengan overlap 65-84% bila arah berganti.
- Rotasi net +9.4 derajat: `evalCam6D()` atau `world3D()` (perspektif/tilt); hindari wobble sin/cos.
- Burst f42-97 (55 fr): profil kecepatan datar (mendekati linear) (kecocokan sedang); bila ini gerak objek, ganti dengan `EZ.sharpMax`/`EZ.expoPop`.

### Scene 6: 13.0-15.9s (87 fr), gelap, latar #1b121b

- Energi gerak rata-rata 1.48 (p95 2.42), 0.0% frame hampir-diam
- Kamera terukur: zoom-in + pan; net dx -0.067W, dy -0.015H, zoom x1.1998, rotasi +0.1 derajat (keyakinan 90% frame)
- Masuk: whip (vertikal/garis) 14 fr: `whipTransition()` + `velBlur()` (keluar scene lama `EZ.whipExit`/`EZ.hyperExit`).
- Kamera zoom-in + pan (net x1.1998): `longTail(...)` pada skala atau `expZoom()`; kurva lihat burst di bawah.
- Pan net (-0.07W, -0.02H): rantai `add()`/`evalCamChain()` dengan overlap 65-84% bila arah berganti.
- Gerak stabil f11-31 (20 fr, kecepatan relatif konstan: drift/ketik/loop): `longTail` panjang beramplitudo kecil atau ketik (`typewriter`); kurva EZ tidak bermakna di sini.
- Gerak stabil f39-73 (34 fr, kecepatan relatif konstan: drift/ketik/loop): `longTail` panjang beramplitudo kecil atau ketik (`typewriter`); kurva EZ tidak bermakna di sini.
- Burst f73-83 (10 fr): profil kecepatan datar (mendekati linear) (kecocokan rendah; cek manual); bila ini gerak objek, ganti dengan `EZ.sharpMax`/`EZ.expoPop`.
- Burst f39-83 terdiri dari 2 puncak (valley/puncak: 0.35): pecah menjadi 2 `add()` beroverlap 65-84%.

### Scene 7: 15.9-17.77s (56 fr), terang, latar #fcfcfc

- Energi gerak rata-rata 2.84 (p95 7.34), 0.0% frame hampir-diam
- Kamera terukur: zoom-in + pan; net dx -0.197W, dy +0.149H, zoom x1.3685, rotasi -0.8 derajat (keyakinan 100% frame)
- Masuk: dissolve/blend ~7 fr: `layerCrossfade(f, start, 7)` dengan dua layer tumpang tindih (jangan unmount langsung).
- Kamera zoom-in + pan (net x1.3685): `longTail(...)` pada skala atau `expZoom()`; kurva lihat burst di bawah.
- Pan net (-0.20W, +0.15H): rantai `add()`/`evalCamChain()` dengan overlap 65-84% bila arah berganti.
- Gerak stabil f7-32 (25 fr, kecepatan relatif konstan: drift/ketik/loop): `longTail` panjang beramplitudo kecil atau ketik (`typewriter`); kurva EZ tidak bermakna di sini.
- Burst f32-42 (10 fr): `longTail(f, 32, 10, ..., EZ.ultraWhip)` (kecocokan rendah; cek manual).
- Burst f7-42 terdiri dari 2 puncak (valley/puncak: 0.37): pecah menjadi 2 `add()` beroverlap 65-84%.

### Scene 8: 17.77-18.63s (26 fr), terang, latar #f8f9fa

- Energi gerak rata-rata 2.85 (p95 2.85), 0.0% frame hampir-diam
- Kamera terukur: statis / drift halus; net dx -0.000W, dy -0.002H, zoom x0.9868, rotasi +0.0 derajat (keyakinan 100% frame)
- Masuk: dissolve/blend ~21 fr: `layerCrossfade(f, start, 21)` dengan dua layer tumpang tindih (jangan unmount langsung).
- Kamera statis/drift halus: tahan elemen; bila ada drift pelan pakai `longTail` panjang (60-118 fr) beramplitudo kecil, bukan sin/cos.

### Scene 9: 18.63-19.6s (29 fr), terang, latar #fafafc

- Energi gerak rata-rata 3.01 (p95 6.59), 0.0% frame hampir-diam
- Kamera terukur: zoom-out ringan; net dx -0.034W, dy +0.013H, zoom x0.9256, rotasi +3.5 derajat (keyakinan 100% frame)
- Masuk: dissolve/blend ~19 fr: `layerCrossfade(f, start, 19)` dengan dua layer tumpang tindih (jangan unmount langsung).
- Kamera zoom-out ringan (net x0.9256): `longTail(...)` pada skala atau `expZoom()`; kurva lihat burst di bawah.
- Burst f9-21 (12 fr): `longTail(f, 9, 12, ..., EZ.ultraWhip)` (kecocokan rendah; cek manual).

### Scene 10: 19.6-20.63s (31 fr), gelap, latar #13131c

- Energi gerak rata-rata 2.46 (p95 5.61), 0.0% frame hampir-diam
- Kamera terukur: zoom-out ringan + rotasi/tilt; net dx -0.016W, dy -0.045H, zoom x0.9128, rotasi -9.8 derajat (keyakinan 50% frame)
- Masuk: whip (horizontal) 11 fr: `whipTransition()` + `velBlur()` (keluar scene lama `EZ.whipExit`/`EZ.hyperExit`).
- Kamera zoom-out ringan + rotasi/tilt (net x0.9128): `longTail(...)` pada skala atau `expZoom()`; kurva lihat burst di bawah.
- Rotasi net -9.8 derajat: `evalCam6D()` atau `world3D()` (perspektif/tilt); hindari wobble sin/cos.
- Burst f7-17 (10 fr): `longTail(f, 7, 10, ..., EZ.ultraWhip)` (kecocokan rendah; cek manual).

### Scene 11: 20.63-22.37s (52 fr), gelap, latar #12131c

- Energi gerak rata-rata 1.09 (p95 1.74), 0.0% frame hampir-diam
- Kamera terukur: zoom-out ringan; net dx +0.013W, dy +0.009H, zoom x0.9493, rotasi +0.7 derajat (keyakinan 45% frame)
- Masuk: dissolve/blend ~25 fr: `layerCrossfade(f, start, 25)` dengan dua layer tumpang tindih (jangan unmount langsung).
- Kamera zoom-out ringan (net x0.9493): `longTail(...)` pada skala atau `expZoom()`; kurva lihat burst di bawah.
- Burst f15-22 (7 fr): `longTail(f, 15, 7, ..., EZ.p5Null1)` (kecocokan sedang).
- Gerak stabil f22-39 (17 fr, kecepatan relatif konstan: drift/ketik/loop): `longTail` panjang beramplitudo kecil atau ketik (`typewriter`); kurva EZ tidak bermakna di sini.
- Burst f15-39 terdiri dari 2 puncak (valley/puncak: 0.51): pecah menjadi 2 `add()` beroverlap 65-84%.

### Scene 12: 22.37-23.17s (24 fr), gelap, latar #0f1422

- Energi gerak rata-rata 1.77 (p95 2.52), 0.0% frame hampir-diam
- Kamera terukur: zoom-in ringan + rotasi/tilt + pan; net dx +0.010W, dy -0.231H, zoom x1.1429, rotasi -5.2 derajat (keyakinan 100% frame)
- Masuk: whip (horizontal) 9 fr: `whipTransition()` + `velBlur()` (keluar scene lama `EZ.whipExit`/`EZ.hyperExit`).
- Kamera zoom-in ringan + rotasi/tilt + pan (net x1.1429): `longTail(...)` pada skala atau `expZoom()`; kurva lihat burst di bawah.
- Pan net (+0.01W, -0.23H): rantai `add()`/`evalCamChain()` dengan overlap 65-84% bila arah berganti.
- Rotasi net -5.2 derajat: `evalCam6D()` atau `world3D()` (perspektif/tilt); hindari wobble sin/cos.
- Gerak stabil f9-21 (12 fr, kecepatan relatif konstan: drift/ketik/loop): `longTail` panjang beramplitudo kecil atau ketik (`typewriter`); kurva EZ tidak bermakna di sini.

### Scene 13: 23.17-26.1s (88 fr), gelap, latar #101525

- Energi gerak rata-rata 1.78 (p95 2.99), 0.0% frame hampir-diam
- Kamera terukur: zoom-out + rotasi/tilt; net dx -0.045W, dy +0.012H, zoom x0.607, rotasi +5.0 derajat (keyakinan 83% frame)
- Masuk: cut keras; boleh dikunci ke beat bila perlu (`snapToBeat`).
- Kamera zoom-out + rotasi/tilt (net x0.607): `longTail(...)` pada skala atau `expZoom()`; kurva lihat burst di bawah.
- Rotasi net +5.0 derajat: `evalCam6D()` atau `world3D()` (perspektif/tilt); hindari wobble sin/cos.
- Gerak stabil f3-17 (14 fr, kecepatan relatif konstan: drift/ketik/loop): `longTail` panjang beramplitudo kecil atau ketik (`typewriter`); kurva EZ tidak bermakna di sini.
- Burst f22-41 (19 fr): `longTail(f, 22, 19, ..., EZ.amSym)`.
- Gerak stabil f41-75 (34 fr, kecepatan relatif konstan: drift/ketik/loop): `longTail` panjang beramplitudo kecil atau ketik (`typewriter`); kurva EZ tidak bermakna di sini.
- Burst f22-75 terdiri dari 2 puncak (valley/puncak: 0.59): pecah menjadi 2 `add()` beroverlap 65-84%.

### Scene 14: 26.1-29.37s (98 fr), gelap, latar #19191c

- Energi gerak rata-rata 0.59 (p95 1.7), 10.0% frame hampir-diam
- Kamera terukur: zoom-in + rotasi/tilt + pan; net dx +0.035W, dy +0.110H, zoom x1.3255, rotasi -6.1 derajat (keyakinan 88% frame)
- Masuk: dissolve/blend ~9 fr: `layerCrossfade(f, start, 9)` dengan dua layer tumpang tindih (jangan unmount langsung).
- Kamera zoom-in + rotasi/tilt + pan (net x1.3255): `longTail(...)` pada skala atau `expZoom()`; kurva lihat burst di bawah.
- Pan net (+0.03W, +0.11H): rantai `add()`/`evalCamChain()` dengan overlap 65-84% bila arah berganti.
- Rotasi net -6.1 derajat: `evalCam6D()` atau `world3D()` (perspektif/tilt); hindari wobble sin/cos.

### Scene 15: 29.37-36.0s (199 fr), gelap, latar #0b0c14

- Energi gerak rata-rata 0.51 (p95 1.1), 24.7% frame hampir-diam
- Kamera terukur: zoom-out; net dx +0.011W, dy +0.003H, zoom x0.8564, rotasi -2.1 derajat (keyakinan 94% frame)
- Masuk: cut keras; boleh dikunci ke beat bila perlu (`snapToBeat`).
- Kamera zoom-out (net x0.8564): `longTail(...)` pada skala atau `expZoom()`; kurva lihat burst di bawah.
- Gerak stabil f16-35 (19 fr, kecepatan relatif konstan: drift/ketik/loop): `longTail` panjang beramplitudo kecil atau ketik (`typewriter`); kurva EZ tidak bermakna di sini.
- Gerak stabil f74-93 (19 fr, kecepatan relatif konstan: drift/ketik/loop): `longTail` panjang beramplitudo kecil atau ketik (`typewriter`); kurva EZ tidak bermakna di sini.

## Cara memakai blueprint

1. Lihat `overview.png` dan `scenes/scene_XX.png` untuk membaca isi tiap scene (teks, objek, tata letak); itu TIDAK diukur otomatis.
2. Bila jumlah scene terasa terlalu banyak/sedikit, ulangi dengan `--scenes N` atau `--sensitivity` (lebih kecil = lebih sedikit batas).
3. Salin `blueprint.ts` dan `BlueprintScaffold.tsx` ke `src/` proyek (bersama `mograph_kit.tsx`), daftarkan komposisi `Blueprint`, lalu `npm run dev`.
4. Isi tiap scene mengikuti resep di atas; pakai `BEATS`, `STRONG_BEATS`, `SILENCES`, dan `toCamMoves(sceneId, W, H)` dari `blueprint.ts`.
5. Render lalu `python3 tools/qa_and_audio_tools.py compare out/final.mp4 <referensi> --strips 5`; kerjakan temuan dampak TINGGI.

## Batasan

- Kamera diukur sebagai gerak GLOBAL (similarity: translasi, zoom, rotasi). Objek yang bergerak sendiri, perspektif 3D, dan konten yang berubah total tidak terukur dengan baik (lihat keyakinan).
- Kurva EZ dicocokkan dari energi gerak (proksi kecepatan); gerak stabil (ketik, drift) ditandai dan tidak diberi kurva. Kecocokan 'rendah' = tebakan.
- Jenis transisi (cut/whip/dissolve/fade) adalah heuristik; whip vs dissolve bisa tertukar pada transisi dengan perubahan kecerahan besar.
- Batas scene pada video gelap/UI yang mirip bisa terlewat, dan peristiwa di dalam scene bisa terhitung batas (kolom Kekuatan 'lemah').
- Teks, font, bentuk objek, efek 3D, dan semantik tidak dibaca; itu tugas pengamatan visual.
