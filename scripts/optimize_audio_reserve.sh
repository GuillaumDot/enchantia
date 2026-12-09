#!/usr/bin/env bash
# Enchantia — optimize_audio_reserve.sh V2 (Bloc 3B, banque « réserve ») : WAV -> MP3 dans www/audio/ via FFmpeg.
#
# Usage : scripts/optimize_audio_reserve.sh [DOSSIER_WAV] [DOSSIER_SORTIE]
#   DOSSIER_WAV    défaut : /workspace/enchantia/audio_src/wav_reserve  (produit par synth_audio_reserve.py)
#   DOSSIER_SORTIE défaut : <ce dépôt>/www/audio
# Ne traite QUE les fichiers de la réserve (liste ci-dessous) : la banque alignée sur le code n'est pas touchée.
#
# One-shots (SFX) :  trim silence début/fin (-55 dB) -> gain vers -16 LUFS intégrés (mesure EBU R128 sur 1 s min.)
#                    puis limiteur crête -1 dBFS -> silence 4 ms + fondu 3 ms (entrée) / 15 ms (sortie) anti-clic
#                    -> MP3 mono 64 kbps CBR 44,1 kHz (SFX < 25 Ko).
# Boucles (ui_heartbeat_low + amb_*) : AUCUN trim ni fondu (sinon la boucle casse) ; gain LINÉAIRE vers -16 LUFS,
#                    plafonné à -1 dBFS crête ; ui_heartbeat_low mono 64 kbps ; ambiances stéréo 96 kbps CBR (< 350 Ko).
#                    L'en-tête LAME/Xing (délai + padding) permet le décodage gapless (vérifié par tools/verify_reserve.py).
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
SRC="${1:-/workspace/enchantia/audio_src/wav_reserve}"
OUT="${2:-$HERE/../www/audio}"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
mkdir -p "$OUT"
command -v ffmpeg >/dev/null || { echo "ffmpeg introuvable" >&2; exit 1; }
TARGET_LUFS=-16
# Hiérarchie des niveaux conservée : les pas de la réserve (step_cobble) sont 10 dB sous les coups/sorts (comme steps -24 / hits -14 dans optimize_audio.sh)
target_for() { case "$1" in step_*) echo -26 ;; *) echo -16 ;; esac; }
MP3OPT=(-c:a libmp3lame -map_metadata -1 -id3v2_version 0 -write_id3v1 0)

SFX4="step_cobble hit_blade hit_armor hit_crit_dismember bow_release wood_shatter"
SFX1="door_creak spell_fire spell_frost spell_shadow grisou_detonate ui_parchment ui_iron_click"
LOOP_MONO="ui_heartbeat_low"
AMBS="amb_z1_village amb_z2_marches amb_z3_swamp amb_z4_ruins amb_z5_peaks amb_rain_loop amb_rain"

lufs() { # intégré LUFS d'un fichier (complété à 1 s de silence si plus court)
  ffmpeg -hide_banner -nostats -i "$1" -af "apad=whole_dur=1,ebur128=framelog=quiet" -f null - 2>&1 \
    | awk '/^ *I: .*LUFS/{v=$2} END{print v}'
}
peakdb() { ffmpeg -hide_banner -nostats -i "$1" -af "astats=measure_perchannel=none:measure_overall=Peak_level" -f null - 2>&1 \
    | awk -F': ' 'index($0,"Peak level dB:"){v=$2} END{print v}'; }

oneshot() { # $1 base ; WAV $SRC/$1.wav
  local base="$1" t="$TMP/$1.wav" o="$TMP/$1.out.wav" I I2 dur g st i TL LIM pk
  ffmpeg -hide_banner -v error -y -i "$SRC/$base.wav" -ac 1 -af \
    "silenceremove=start_periods=1:start_threshold=-55dB,areverse,silenceremove=start_periods=1:start_threshold=-55dB,areverse" \
    -c:a pcm_f32le "$t"
  dur="$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$t")"
  st="$(awk -v d="$dur" 'BEGIN{printf "%.4f", d+0.004-0.015}')"
  TL="$(target_for "$base")"; LIM=0.891
  I="$(lufs "$t")"; g="$(awk -v i="$I" -v T="$TL" 'BEGIN{printf "%.2f", T-i}')"
  # 3 tours : (a) gain recalé après limiteur ; (b) si le MP3 DÉCODÉ dépasse -0,5 dBFS (dépassement du codec), on baisse le plafond
  for round in 1 2 3; do
    for i in 1 2 3; do
      ffmpeg -hide_banner -v error -y -i "$t" \
        -af "volume=${g}dB,alimiter=limit=${LIM}:attack=2:release=40:level=disabled,adelay=4:all=1,afade=t=in:d=0.003,afade=t=out:st=${st}:d=0.015" \
        -c:a pcm_f32le "$o"
      I2="$(lufs "$o")"; g="$(awk -v g="$g" -v i="$I2" -v T="$TL" 'BEGIN{printf "%.2f", g+(T-i)}')"
    done
    ffmpeg -hide_banner -v error -y -i "$t" \
      -af "volume=${g}dB,alimiter=limit=${LIM}:attack=2:release=40:level=disabled,adelay=4:all=1,afade=t=in:d=0.003,afade=t=out:st=${st}:d=0.015" \
      "${MP3OPT[@]}" -b:a 64k -ac 1 -ar 44100 "$OUT/$base.mp3"
    pk="$(peakdb "$OUT/$base.mp3")"
    awk -v p="$pk" 'BEGIN{exit !(p<=-0.5)}' && break
    LIM="$(awk -v l="$LIM" -v p="$pk" 'BEGIN{printf "%.4f", l*exp(log(10)*(-1.0-p)/20)}')"
  done
  printf '%-30s %6.3fs  brut %7s LUFS -> gain final %+6.2f dB (plafond %s, crête MP3 décodé %s dB)\n' "$base.mp3" "$dur" "$I" "$g" "$LIM" "$pk"
}
loop() { # $1 base, $2 kbps, $3 canaux
  local base="$1" f="$SRC/$1.wav" I pk g
  I="$(lufs "$f")"; pk="$(peakdb "$f")"
  g="$(awk -v i="$I" -v p="$pk" -v T="$TARGET_LUFS" 'BEGIN{a=T-i; b=-1-p; printf "%.2f", (a<b?a:b)}')"
  ffmpeg -hide_banner -v error -y -i "$f" -af "volume=${g}dB" "${MP3OPT[@]}" -b:a "$2" -ac "$3" -ar 44100 "$OUT/$base.mp3"
  printf '%-30s boucle %7s LUFS -> gain %+6.2f dB (crête source %s dB)\n' "$base.mp3" "$I" "$g" "$pk"
}

n=0
for k in $SFX4; do for v in 1 2 3 4; do [ -e "$SRC/${k}_$v.wav" ] || { echo "manque $SRC/${k}_$v.wav" >&2; exit 1; }
  oneshot "${k}_$v"; n=$((n+1)); done; done
for k in $SFX1; do [ -e "$SRC/$k.wav" ] || { echo "manque $SRC/$k.wav" >&2; exit 1; }; oneshot "$k"; n=$((n+1)); done
for k in $LOOP_MONO; do [ -e "$SRC/$k.wav" ] || { echo "manque $SRC/$k.wav" >&2; exit 1; }; loop "$k" 64k 1; n=$((n+1)); done
for k in $AMBS; do [ -e "$SRC/$k.wav" ] || { echo "manque $SRC/$k.wav" >&2; exit 1; }; loop "$k" 96k 2; n=$((n+1)); done
echo "OK : $n fichiers réserve écrits dans $OUT (dossier total : $(du -sk "$OUT" | cut -f1) Ko)"
