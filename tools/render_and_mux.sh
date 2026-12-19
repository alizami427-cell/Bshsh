#!/usr/bin/env bash
# Render Remotion (TANPA <Audio>) lalu mux audio asli dengan FFmpeg dan jalankan QA metrik cepat.
#
# Usage:
#   render_and_mux.sh <entry.tsx> <CompositionId> <audio> <out.mp4> [--concurrency N] [--codec h264|prores|vp9] [--alpha] [--gl angle|swangle|egl|vulkan|...] [--browser PATH] [--skip-render raw.mp4]
#
# --codec      : h264 (default), prores (ProRes 422/4444 .mov), atau vp9 (WebM).
# --alpha      : ekspor dengan channel alpha (hanya prores -> prores-profile=4444, atau vp9 -> yuva420p).
# --gl         : renderer OpenGL Chromium (v4.0, WAJIB dipertimbangkan untuk scene three.js): angle (disarankan Remotion untuk 3D di mesin ber-GPU),
#                swangle (software; mesin tanpa GPU/sandbox, lambat tapi jalan). Bila frame 3D hitam/kosong, ganti nilai ini.
# --browser    : jalur executable Chromium/chrome-headless-shell sendiri (mis. sandbox tanpa akses unduh Chrome).
# --skip-render: lewati render, pakai video mentah yang sudah ada (file mentah TIDAK dihapus saat selesai).
set -euo pipefail

if [ "$#" -lt 4 ]; then sed -n '2,15p' "$0"; exit 1; fi
ENTRY="$1"; COMP="$2"; AUDIO="$3"; OUT="$4"; shift 4
CONC="$(nproc 2>/dev/null || echo 2)"; RAW=""; SKIP=0; CODEC="h264"; ALPHA=0; GL=""; BROWSER=""
while [ "$#" -gt 0 ]; do
  case "$1" in
    --concurrency) CONC="$2"; shift 2 ;;
    --codec) CODEC="$2"; shift 2 ;;
    --alpha) ALPHA=1; shift 1 ;;
    --gl) GL="$2"; shift 2 ;;
    --browser) BROWSER="$2"; shift 2 ;;
    --skip-render) SKIP=1; RAW="$2"; shift 2 ;;
    *) echo "Argumen tidak dikenal: $1" >&2; exit 1 ;;
  esac
done

# Ekstensi output harus cocok dengan kontainer codec (alpha ProRes -> .mov, VP9 -> .webm); koreksi otomatis + peringatan.
OUT_EXT="${OUT##*.}"
case "$CODEC" in
  prores) WANT_EXT="mov" ;;
  vp9)    WANT_EXT="webm" ;;
  *)      WANT_EXT="mp4" ;;
esac
if [ "$CODEC" = "h264" ]; then
  case "$OUT_EXT" in
    mp4|mov|mkv) ;;
    *) echo "PERINGATAN: ekstensi .$OUT_EXT tidak cocok untuk h264; memakai .mp4" >&2; OUT="${OUT%.*}.mp4" ;;
  esac
elif [ "$OUT_EXT" != "$WANT_EXT" ]; then
  echo "PERINGATAN: codec $CODEC membutuhkan .$WANT_EXT (bukan .$OUT_EXT); output diubah ke ${OUT%.*}.$WANT_EXT" >&2
  OUT="${OUT%.*}.$WANT_EXT"
fi

command -v ffmpeg >/dev/null || { echo "ffmpeg tidak ditemukan" >&2; exit 1; }
command -v ffprobe >/dev/null || { echo "ffprobe tidak ditemukan" >&2; exit 1; }
[ -f "$AUDIO" ] || { echo "Audio tidak ada: $AUDIO" >&2; exit 1; }

TMP_RAW=""
cleanup() {
  if [ -n "$TMP_RAW" ] && [ -f "$TMP_RAW" ]; then
    rm -f "$TMP_RAW"
  fi
}
trap cleanup EXIT

if [ "$SKIP" -eq 0 ]; then
  EXT="mp4"
  EXTRA_ARGS=(--codec="$CODEC")
  if [ "$CODEC" = "prores" ]; then
    EXT="mov"
    [ "$ALPHA" -eq 1 ] && EXTRA_ARGS+=(--prores-profile=4444 --image-format=png --pixel-format=yuva444p10le)
  elif [ "$CODEC" = "vp9" ]; then
    EXT="webm"
    [ "$ALPHA" -eq 1 ] && EXTRA_ARGS+=(--image-format=png --pixel-format=yuva420p)
  elif [ "$ALPHA" -eq 1 ]; then
    echo "PERINGATAN: --alpha tidak didukung oleh h264; gunakan --codec prores atau --codec vp9." >&2
  fi
  [ -n "$GL" ] && EXTRA_ARGS+=(--gl="$GL")
  [ -n "$BROWSER" ] && EXTRA_ARGS+=(--browser-executable="$BROWSER")
  TMP_RAW="$(mktemp --suffix=".raw.${EXT}")"
  RAW="$TMP_RAW"
  echo ">> Render $COMP (codec=$CODEC, alpha=$ALPHA, gl=${GL:-default}, concurrency=$CONC) -> $RAW"
  npx remotion render "$ENTRY" "$COMP" "$RAW" "${EXTRA_ARGS[@]}" --concurrency="$CONC"
fi
[ -f "$RAW" ] || { echo "Video mentah tidak ada: $RAW" >&2; exit 1; }

dur() { ffprobe -v error -show_entries format=duration -of csv=p=0 "$1"; }
VD="$(dur "$RAW")"; AD="$(dur "$AUDIO")"
echo ">> Durasi video=${VD}s audio=${AD}s"
awk -v v="$VD" -v a="$AD" 'BEGIN{d=(v>a)?v-a:a-v; if(d>0.5) printf "PERINGATAN: selisih durasi %.2fs (-shortest akan memotong yang lebih panjang)\n", d}'

echo ">> Mux audio -> $OUT"
ACODEC=(-c:a aac -b:a 192k)
if [ "$CODEC" = "vp9" ] || [[ "$OUT" == *.webm ]]; then
  ACODEC=(-c:a libopus -b:a 160k)
fi
ffmpeg -y -loglevel error -i "$RAW" -i "$AUDIO" -map 0:v:0 -map 1:a:0 -c:v copy "${ACODEC[@]}" -shortest "$OUT"

echo ">> QA metrik (sekunder, bukan target)"
python3 "$(dirname "$0")/qa_and_audio_tools.py" metrics "$OUT" --fps 10
echo ">> Selesai: $OUT"
