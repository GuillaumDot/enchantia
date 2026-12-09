#!/usr/bin/env bash
# Enchantia — optimize_audio.sh V2 (Bloc 3B ; logique inchangée vs V1 : seuls les sons sources ont été enrichis) : WAV sources -> MP3 de jeu (www/audio/), via FFmpeg (libmp3lame).
#
# Usage :
#   scripts/optimize_audio.sh [DOSSIER_WAV] [DOSSIER_SORTIE]
#     DOSSIER_WAV    défaut : /workspace/enchantia/audio_src/wav   (produit par scripts/synth_audio.py)
#     DOSSIER_SORTIE défaut : <ce dépôt>/www/audio
#
# One-shots ({clé}_{1..4}.wav, les 4 variantes sont déjà synthétisées distinctement par synth_audio.py,
# audio.js ajoute en plus ±8 % de pitch / ±10 % de gain) :
#   - suppression du silence début/fin (seuil -55 dB)
#   - normalisation : les sons font < 1 s, loudnorm y est peu fiable -> on vise un « RMS peak »
#     (fenêtre 50 ms) par famille (pas plus discrets que les coups), plafonné à -1 dBFS crête
#   - micro-fondus anti-clic (4 ms de silence + fondu 3 ms en entrée, 15 ms en sortie)
#   - MP3 mono 64 kbps CBR 44,1 kHz, sans tags ID3
# Stems (music_*_stem.wav) :
#   - pas de trim ni de fondu (boucles) ; gain LINÉAIRE vers -16 LUFS intégrés (mesure loudnorm),
#     plafonné à -1 dBTP, pour ne pas abîmer le raccord de boucle
#   - MP3 stéréo 96 kbps CBR ; l'en-tête LAME/Xing (délai encodeur + padding) permet un décodage gapless.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
SRC="${1:-/workspace/enchantia/audio_src/wav}"
OUT="${2:-$HERE/../www/audio}"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
mkdir -p "$OUT"
command -v ffmpeg >/dev/null || { echo "ffmpeg introuvable" >&2; exit 1; }

target_rms() { # RMS peak visé (dBFS) par famille
  case "$1" in
    step_*) echo -24 ;; miss) echo -22 ;; bow_shot) echo -17 ;; arrow_impact) echo -16 ;;
    clash) echo -15 ;; hit) echo -14 ;; crit) echo -13 ;; wood_break) echo -14 ;; *) echo -18 ;;
  esac
}
stat_db() { # $1 fichier, $2 libellé astats -> valeur dB
  ffmpeg -hide_banner -nostats -i "$1" -af "astats=length=0.05:measure_perchannel=none:measure_overall=RMS_peak+Peak_level" -f null - 2>&1 \
    | awk -v k="$2" -F': ' 'index($0,k" dB:"){v=$2} END{print v}'
}
MP3OPT=(-c:a libmp3lame -map_metadata -1 -id3v2_version 0 -write_id3v1 0)

n=0
for f in "$SRC"/*_[1-4].wav; do
  [ -e "$f" ] || { echo "aucun WAV dans $SRC (lancer synth_audio.py)" >&2; exit 1; }
  base="$(basename "$f" .wav)"; key="${base%_[1-4]}"
  t="$TMP/$base.wav"
  ffmpeg -hide_banner -v error -y -i "$f" -ac 1 -af \
    "silenceremove=start_periods=1:start_threshold=-55dB,areverse,silenceremove=start_periods=1:start_threshold=-55dB,areverse" \
    -c:a pcm_f32le "$t"
  dur="$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$t")"
  rms="$(stat_db "$t" "RMS peak")"; pk="$(stat_db "$t" "Peak level")"
  g="$(awk -v T="$(target_rms "$key")" -v r="$rms" -v p="$pk" 'BEGIN{a=T-r; b=-1-p; printf "%.2f", (a<b?a:b)}')"
  st="$(awk -v d="$dur" 'BEGIN{printf "%.4f", d+0.004-0.015}')"
  for round in 1 2 3; do  # si le MP3 DÉCODÉ dépasse -0,5 dBFS (dépassement du codec), on baisse le gain
    ffmpeg -hide_banner -v error -y -i "$t" -af "volume=${g}dB,adelay=4:all=1,afade=t=in:d=0.003,afade=t=out:st=${st}:d=0.015" \
      "${MP3OPT[@]}" -b:a 64k -ac 1 -ar 44100 "$OUT/$base.mp3"
    dpk="$(stat_db "$OUT/$base.mp3" "Peak level")"
    awk -v p="$dpk" 'BEGIN{exit !(p<=-0.5)}' && break
    g="$(awk -v g="$g" -v p="$dpk" 'BEGIN{printf "%.2f", g-(p+1.0)}')"
  done
  printf '%-22s %6.3fs gain %+6.2f dB\n' "$base.mp3" "$dur" "$g"; n=$((n+1))
done

for name in music_explore_stem music_combat_stem; do
  f="$SRC/$name.wav"; [ -e "$f" ] || { echo "manque $f" >&2; exit 1; }
  js="$(ffmpeg -hide_banner -nostats -i "$f" -af loudnorm=I=-16:TP=-1:print_format=json -f null - 2>&1 | sed -n '/{/,/}/p')"
  I="$(echo "$js" | awk -F'"' '/input_i/{print $4}')"; TP="$(echo "$js" | awk -F'"' '/input_tp/{print $4}')"
  g="$(awk -v i="$I" -v tp="$TP" 'BEGIN{a=-16-i; b=-1-tp; printf "%.2f", (a<b?a:b)}')"
  ffmpeg -hide_banner -v error -y -i "$f" -af "volume=${g}dB" "${MP3OPT[@]}" -b:a 96k -ac 2 -ar 44100 "$OUT/$name.mp3"
  printf '%-22s  %s LUFS -> gain %+6.2f dB (TP source %s)\n' "$name.mp3" "$I" "$g" "$TP"; n=$((n+1))
done
echo "OK : $n fichiers dans $OUT ($(du -sk "$OUT" | cut -f1) Ko)"
