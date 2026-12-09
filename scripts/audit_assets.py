#!/usr/bin/env python3
"""
audit_assets.py - Garde-fou pre-deploiement des assets du jeu mobile Enchantia.

Usage :
    python3 audit_assets.py <root_www_dir> [<root_www_dir> ...] [--code <chemin www/src>] [--strict]

Plusieurs racines (ex. livrables/bloc1/www livrables/bloc2/www livrables/bloc3/www)
sont traitees comme UN SEUL www/ fusionne. Si un meme chemin relatif existe dans
plusieurs racines, la derniere racine donnee l'emporte (avertissement).

Dependances : Python 3, stdlib, Pillow, numpy ; ffprobe (optionnel) pour les durees audio.
Le chunk JSON des .glb est lu a la main (struct + json), sans pygltflib.
Sortie : une ligne PASS/FAIL/WARN/INFO par controle, un tableau recapitulatif.
Code de sortie : 1 si au moins un FAIL (et, avec --strict, si au moins un WARN), sinon 0.
"""
import argparse
import json
import os
import re
import shutil
import struct
import subprocess
import sys

import numpy as np
from PIL import Image

KB = 1024
MB = 1024 * 1024
RAM_LIMIT = 300 * MB
GRAY_TOL = 2  # ecart max entre canaux tolere pour un "niveaux de gris" (artefacts WebP lossy)

MATERIALS = ["cobble", "mud", "grass", "moss", "basalt", "snow", "wood", "stone", "metal"]
EXPECTED_TEXTURES = (
    [f"tex_{m}_{l}.webp" for m in MATERIALS for l in ("albedo", "normal", "rough")]
    + ["tex_water_normal.webp"]
    + [f"sky_{s}.webp" for s in ("dawn", "day", "dusk", "night")]
    + ["vfx_spell_flipbook.webp"]
)
EXPECTED_UI = (
    [f"icon_{k}.webp" for k in ("tourniquet", "heal", "wait", "map", "craft", "book")]
    + [f"float_{k}.webp" for k in ("crit", "heal", "bleed", "sever", "block", "alert")]
    + ["frame_9slice.webp"]
    + [f"portrait_{i:02d}.webp" for i in range(1, 5)]
)
ROOF_KEYS = ["house_z1_01", "tavern_z1", "watchtower_z2"]
PIVOT_KEYS = {"int_chest": "Pivot_Lid", "prop_door_wood": "Pivot_Hinge", "prop_portcullis": "Pivot_Lift"}
SMALL_TRI_PREFIXES = ("wpn_", "armor_", "prost_")
CTS_KEYS = {"damage", "crit", "heal", "miss", "bleed", "sever", "block", "xp", "signal",
            "xray_ally", "xray_enemy", "xray_interactive"}
ANIM_LAYERS = {"full", "upper", "lower"}
IMG_EXT = (".webp", ".png", ".jpg", ".jpeg")


class Report:
    def __init__(self):
        self.rows = []  # (section, status, message)

    def add(self, section, status, message):
        self.rows.append((section, status, message))
        print(f"  [{status:4}] {message}")

    def ok(self, s, m):
        self.add(s, "PASS", m)

    def fail(self, s, m):
        self.add(s, "FAIL", m)

    def warn(self, s, m):
        self.add(s, "WARN", m)

    def info(self, s, m):
        self.add(s, "INFO", m)

    def check(self, section, cond, ok_msg, fail_msg):
        (self.ok if cond else self.fail)(section, ok_msg if cond else fail_msg)


# ---------------------------------------------------------------- arborescence fusionnee
def build_merged(roots, rep):
    """relpath (avec '/') -> chemin absolu ; la derniere racine l'emporte."""
    merged = {}
    for r in roots:
        r = os.path.abspath(r)
        if not os.path.isdir(r):
            rep.fail("Entrees", f"racine introuvable : {r}")
            continue
        for dp, _dn, fn in os.walk(r):
            for f in fn:
                full = os.path.join(dp, f)
                rel = os.path.relpath(full, r).replace(os.sep, "/")
                if rel in merged and merged[rel] != full:
                    rep.warn("Entrees", f"doublon {rel} : {merged[rel]} remplace par {full}")
                merged[rel] = full
    return merged


def list_dir(merged, sub, exts=None):
    """fichiers directement dans www/<sub>/ -> {nom: chemin}"""
    out = {}
    prefix = sub.rstrip("/") + "/"
    for rel, full in merged.items():
        if rel.startswith(prefix) and "/" not in rel[len(prefix):]:
            if exts is None or rel.lower().endswith(exts):
                out[rel[len(prefix):]] = full
    return out


def fsize(p):
    return os.path.getsize(p)


def fmt_kb(n):
    return f"{n / KB:.1f} Ko"


def image_info(path):
    with Image.open(path) as im:
        return im.size, im.mode


def has_alpha(path):
    with Image.open(path) as im:
        return im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info) or "A" in im.getbands()


# ---------------------------------------------------------------- textures / UI
def check_images_folder(rep, section, files, rules):
    """rules : liste (regex_nom, (w,h), max_octets|None, rgba_requis)"""
    bad = 0
    for name in sorted(files):
        path = files[name]
        for rx, dims, maxb, need_rgba in rules:
            if not re.fullmatch(rx, name):
                continue
            probs = []
            try:
                size, mode = image_info(path)
            except Exception as e:  # image illisible
                rep.fail(section, f"{name} : illisible ({e})")
                bad += 1
                break
            if dims and size != dims:
                probs.append(f"dimensions {size[0]}x{size[1]} (attendu {dims[0]}x{dims[1]})")
            if maxb is not None and fsize(path) >= maxb:
                probs.append(f"poids {fmt_kb(fsize(path))} (limite < {fmt_kb(maxb)})")
            if need_rgba and not has_alpha(path):
                probs.append(f"pas de canal alpha (mode {mode})")
            if probs:
                rep.fail(section, f"{name} : " + " ; ".join(probs))
                bad += 1
            else:
                rep.ok(section, f"{name} : {size[0]}x{size[1]} {mode}, {fmt_kb(fsize(path))}")
            break
        else:
            if name.lower().endswith(IMG_EXT):
                rep.warn(section, f"{name} : nom hors des familles connues (non verifie)")
    return bad


def check_textures(rep, merged):
    section = "textures"
    print("\n== www/textures/ ==")
    files = list_dir(merged, "textures")
    if not files:
        rep.warn(section, "www/textures/ absent ou vide")
    rules = [
        (r"tex_.*\.webp", (256, 256), 25 * KB, False),
        (r"sky_.*\.webp", (512, 256), 40 * KB, False),
        (r"vfx_spell_flipbook\.webp", (256, 256), 25 * KB, True),
        # reserve (prompt maitre, non chargee par le code aujourd'hui)
        (r"tex_water_foam\.webp", (128, 128), 25 * KB, True),
        (r"decal_.*\.webp", (128, 128), 25 * KB, True),
        (r"vfx_flip_.*\.webp", (256, 256), 25 * KB, True),
        (r"vfx_trail_.*\.webp", (128, 32), 25 * KB, True),
    ]
    # regles specifiques avant tex_ generique
    rules.sort(key=lambda r: 1 if r[0].startswith("tex_.*") else 0)
    check_images_folder(rep, section, files, rules)
    # niveaux de gris des tex_*_normal (hors water)
    for name in sorted(files):
        if re.fullmatch(r"tex_(?!water_).*_normal\.webp", name):
            try:
                a = np.asarray(Image.open(files[name]).convert("RGB")).astype(int)
                dev = int(max(np.abs(a[..., 0] - a[..., 1]).max(), np.abs(a[..., 0] - a[..., 2]).max(),
                              np.abs(a[..., 1] - a[..., 2]).max()))
            except Exception as e:
                rep.fail(section, f"{name} : illisible ({e})")
                continue
            rep.check(section, dev <= GRAY_TOL,
                      f"{name} : niveaux de gris (ecart canaux max {dev})",
                      f"{name} : pas en niveaux de gris (ecart canaux max {dev} > {GRAY_TOL})")


def check_ui(rep, merged):
    section = "ui"
    print("\n== www/ui/ ==")
    files = list_dir(merged, "ui")
    if not files:
        rep.warn(section, "www/ui/ absent ou vide")
    rules = [
        (r"icon_.*\.webp", (128, 128), 15 * KB, True),
        (r"float_.*\.webp", (32, 32), 4 * KB, True),
        (r"ui_(frame_iron|icon_photo)\.webp", (256, 256), 25 * KB, True),
        (r"ui_(bg_parchment|map_charcoal_bg)\.webp", (256, 256), 25 * KB, False),
        (r"ui_.*\.webp", (128, 128), 15 * KB, True),
        (r"frame_9slice\.webp", (256, 256), None, True),
        (r"portrait_.*\.webp", (128, 128), 15 * KB, False),
    ]
    check_images_folder(rep, section, files, rules)


def check_expected_bloc1(rep, merged):
    section = "Bloc 1 attendus"
    print("\n== Fichiers Bloc 1 attendus ==")
    tex = list_dir(merged, "textures")
    ui = list_dir(merged, "ui")
    missing = [f"textures/{n}" for n in EXPECTED_TEXTURES if n not in tex]
    missing += [f"ui/{n}" for n in EXPECTED_UI if n not in ui]
    total = len(EXPECTED_TEXTURES) + len(EXPECTED_UI)
    rep.check(section, not missing,
              f"{total}/{total} fichiers Bloc 1 presents",
              f"{len(missing)} manquant(s) sur {total} : " + ", ".join(missing))


# ---------------------------------------------------------------- GLB
def read_glb_json(path):
    with open(path, "rb") as fh:
        data = fh.read()
    if len(data) < 20:
        raise ValueError("fichier trop court")
    magic, version, length = struct.unpack_from("<4sII", data, 0)
    if magic != b"glTF":
        raise ValueError("magic != glTF")
    if version != 2:
        raise ValueError(f"version glTF {version} (attendu 2)")
    off = 12
    while off + 8 <= min(length, len(data)):
        clen, ctype = struct.unpack_from("<II", data, off)
        if ctype == 0x4E4F534A:  # 'JSON'
            return json.loads(data[off + 8: off + 8 + clen].decode("utf-8").rstrip("\x00 \t\r\n"))
        off += 8 + clen
    raise ValueError("chunk JSON introuvable")


def glb_triangles(g):
    """Triangles reellement dessines : pour chaque noeud -> mesh, somme des primitives, multiplie par
    le nombre d'instances EXT_mesh_gpu_instancing s'il y en a."""
    accessors = g.get("accessors", [])
    meshes = g.get("meshes", [])

    def acc_count(i):
        return accessors[i].get("count", 0) if isinstance(i, int) and 0 <= i < len(accessors) else 0

    def mesh_tris(mi):
        t = 0
        for prim in meshes[mi].get("primitives", []):
            mode = prim.get("mode", 4)
            n = acc_count(prim["indices"]) if "indices" in prim else acc_count(prim.get("attributes", {}).get("POSITION"))
            if mode == 4:
                t += n // 3
            elif mode in (5, 6):
                t += max(0, n - 2)
        return t

    nodes = g.get("nodes", [])
    total = 0
    referenced = set()
    for nd in nodes:
        if "mesh" in nd:
            referenced.add(nd["mesh"])
            inst = 1
            gi = nd.get("extensions", {}).get("EXT_mesh_gpu_instancing")
            if gi:
                counts = [acc_count(a) for a in gi.get("attributes", {}).values()]
                inst = max(counts) if counts else 1
            total += mesh_tris(nd["mesh"]) * inst
    # meshes orphelins (non references par un noeud) : comptes une fois
    for mi in range(len(meshes)):
        if mi not in referenced:
            total += mesh_tris(mi)
    return total


def gltf_object_names(g):
    """Noms des objets three.js crees par GLTFLoader : un objet par noeud ; si un mesh a plusieurs
    primitives, un Group portant le nom + des enfants (nom du mesh + '_' + nom de primitive)."""
    names = []
    meshes = g.get("meshes", [])
    for nd in g.get("nodes", []):
        if "mesh" in nd and 0 <= nd["mesh"] < len(meshes):
            m = meshes[nd["mesh"]]
            base = nd.get("name") or m.get("name") or ""
            names.append(("node", base))
            prims = m.get("primitives", [])
            if len(prims) > 1:
                for p in prims:
                    pn = p.get("extras", {}).get("name", "")
                    names.append(("primitive", f"{m.get('name', '')}_{pn}"))
        else:
            names.append(("node", nd.get("name") or ""))
    return names


def load_manifest_keys(code_dir):
    path = os.path.join(code_dir, "asset_manifest.js")
    with open(path, "r", encoding="utf-8") as fh:
        t = fh.read()
    m = re.search(r"export\s+const\s+ASSET_MANIFEST\s*=\s*(?:Object\.freeze\()?\{(.*?)\n\}\)?;", t, re.S)
    body = m.group(1) if m else t
    return set(re.findall(r"(\w+):\s*E\(", body))


def check_models(rep, merged, code_dir):
    section = "models"
    print("\n== www/models/ ==")
    files = {n: p for n, p in list_dir(merged, "models").items() if n.lower().endswith(".glb")}
    manifest = None
    if code_dir:
        try:
            manifest = load_manifest_keys(code_dir)
            rep.info(section, f"ASSET_MANIFEST (asset_manifest.js) : {len(manifest)} cles")
        except Exception as e:
            rep.fail(section, f"--code : lecture d'asset_manifest.js impossible ({e})")
    if not files:
        rep.warn(section, "aucun .glb dans www/models/ (Bloc 2 non livre ?)")
        return
    for name in sorted(files):
        key = name[:-4]
        path = files[name]
        sz = fsize(path)
        rep.check(section, sz < 500 * KB, f"{name} : poids {fmt_kb(sz)}",
                  f"{name} : poids {fmt_kb(sz)} >= 500 Ko")
        if manifest is not None:
            rep.check(section, key in manifest, f"{name} : cle presente dans ASSET_MANIFEST",
                      f"{name} : '{key}' absent d'ASSET_MANIFEST (jamais charge par le jeu)")
        try:
            g = read_glb_json(path)
        except Exception as e:
            rep.fail(section, f"{name} : GLB illisible ({e})")
            continue
        exts = set(g.get("extensionsRequired", [])) | set(g.get("extensionsUsed", []))
        draco = "KHR_draco_mesh_compression" in exts or any(
            "KHR_draco_mesh_compression" in p.get("extensions", {})
            for m in g.get("meshes", []) for p in m.get("primitives", []))
        rep.check(section, not draco, f"{name} : pas de Draco",
                  f"{name} : KHR_draco_mesh_compression (le GLTFLoader du jeu n'a pas de decodeur Draco)")
        other = sorted(e for e in exts if e.startswith("EXT_meshopt") or e.startswith("KHR_texture_basisu"))
        if other:
            rep.warn(section, f"{name} : extension(s) {', '.join(other)} : decodeur a verifier cote jeu")
        tris = glb_triangles(g)
        limit = 400 if key.startswith(SMALL_TRI_PREFIXES) else 1500
        rep.check(section, tris < limit, f"{name} : {tris} triangles (< {limit})",
                  f"{name} : {tris} triangles >= {limit}")
        objs = gltf_object_names(g)
        if key in ROOF_KEYS:
            roofs = [k for k, n in objs if re.search("roof_detachable", n, re.I)]
            bad_group = any(k == "primitive" for k, n in objs if re.search("roof_detachable", n, re.I))
            rep.check(section, len(roofs) == 1 and not bad_group,
                      f"{name} : exactement 1 objet roof_detachable",
                      f"{name} : {len(roofs)} objet(s) roof_detachable (attendu exactement 1"
                      + (", dont une primitive d'un mesh multi-materiaux" if bad_group else "") + ")")
        if key in PIVOT_KEYS:
            piv = PIVOT_KEYS[key]
            n = sum(1 for _k, nm in objs if nm == piv)
            rep.check(section, n >= 1, f"{name} : noeud {piv} present",
                      f"{name} : noeud {piv} absent")


# ---------------------------------------------------------------- assets JSON
def load_json(path):
    with open(path, "r", encoding="utf-8") as fh:
        return json.load(fh)


def is_num(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool)


def check_assets_json(rep, merged):
    section = "assets JSON"
    print("\n== www/assets/ ==")
    files = list_dir(merged, "assets")
    ui = list_dir(merged, "ui")

    # anim_clips.json
    p = files.get("anim_clips.json")
    if not p:
        rep.warn(section, "anim_clips.json absent (le jeu garde ses clips integres)")
    else:
        try:
            j = load_json(p)
        except Exception as e:
            j = None
            rep.fail(section, f"anim_clips.json : JSON invalide ({e})")
        if j is not None:
            clips = j.get("clips") if isinstance(j, dict) else None
            if not isinstance(clips, dict):
                rep.fail(section, "anim_clips.json : racine {\"clips\": {...}} attendue")
            else:
                rep.ok(section, f"anim_clips.json : JSON valide, racine 'clips' ({len(clips)} clip(s))")
                for cname, c in clips.items():
                    if not isinstance(c, dict):
                        rep.fail(section, f"anim_clips.json : clip '{cname}' n'est pas un objet")
                        continue
                    if "layer" in c and c["layer"] not in ANIM_LAYERS:
                        rep.fail(section, f"anim_clips.json : clip '{cname}' layer='{c['layer']}' hors full/upper/lower")
                    if not isinstance(c.get("keys"), list):
                        rep.fail(section, f"anim_clips.json : clip '{cname}' sans tableau 'keys' (ignore par anim_blend.js:36)")
                    else:
                        for kk in c["keys"]:
                            if not (isinstance(kk, list) and len(kk) == 2 and is_num(kk[0]) and isinstance(kk[1], dict)):
                                rep.fail(section, f"anim_clips.json : clip '{cname}' cle mal formee (attendu [t_sec, {{pistes}}])")
                                break
                    if cname in ("idle", "walk"):
                        rep.warn(section, f"anim_clips.json : surcharge '{cname}' (remplace le clip integre, risque sur les deplacements)")

    # morph_presets.json
    p = files.get("morph_presets.json")
    if not p:
        rep.warn(section, "morph_presets.json absent (le jeu garde ses 6 morphologies integrees)")
    else:
        try:
            j = load_json(p)
        except Exception as e:
            j = None
            rep.fail(section, f"morph_presets.json : JSON invalide ({e})")
        if j is not None:
            a = j.get("presets") if isinstance(j, dict) else j
            if not isinstance(a, list):
                rep.fail(section, "morph_presets.json : liste ou {\"presets\": [...]} attendu")
            else:
                probs = []
                if len(a) != 6:
                    probs.append(f"{len(a)} entree(s) (attendu 6)")
                for i, v in enumerate(a):
                    sc = v if isinstance(v, list) else (v.get("scale") if isinstance(v, dict) else None)
                    if not (isinstance(sc, list) and len(sc) == 3 and all(is_num(x) and x > 0 for x in sc)):
                        probs.append(f"entree {i} : [sx,sy,sz] ou {{scale:[3]}} avec nombres > 0 attendu")
                rep.check(section, not probs, "morph_presets.json : 6 entrees [sx,sy,sz] valides",
                          "morph_presets.json : " + " ; ".join(probs))

    # combat_text_styles.json
    p = files.get("combat_text_styles.json")
    if not p:
        rep.warn(section, "combat_text_styles.json absent (le jeu garde ses styles par defaut)")
    else:
        try:
            j = load_json(p)
        except Exception as e:
            j = None
            rep.fail(section, f"combat_text_styles.json : JSON invalide ({e})")
        if j is not None:
            if not isinstance(j, dict):
                rep.fail(section, "combat_text_styles.json : objet JSON attendu a la racine")
            else:
                # cles du prompt maitre en reserve : fusionnees sans effet par vfx_text.js
                CTS_RESERVE = {"damage_normal", "damage_crit", "damage_bleed", "status_parry",
                               "status_dodge", "status_frost", "status_grisou", "bark_npc"}
                extra = sorted(set(j) - CTS_KEYS - CTS_RESERVE)
                rep.check(section, not extra, f"combat_text_styles.json : JSON valide, {len(j)} cle(s) toutes reconnues",
                          f"combat_text_styles.json : cle(s) non lue(s) par le code : {', '.join(extra)}")
                for k, v in j.items():
                    if isinstance(v, dict) and v.get("icon"):
                        icon = v["icon"]
                        fn = f"float_{icon}.webp"
                        rep.check(section, fn in ui, f"combat_text_styles.json : '{k}'.icon '{icon}' -> ui/{fn} present",
                                  f"combat_text_styles.json : '{k}'.icon '{icon}' -> ui/{fn} absent")
                    elif k.startswith("xray_"):
                        col = v.get("color") if isinstance(v, dict) else v
                        if not (isinstance(col, str) and re.fullmatch(r"#[0-9a-fA-F]{6}", col)):
                            rep.warn(section, f"combat_text_styles.json : '{k}' couleur hex #rrggbb attendue")


# ---------------------------------------------------------------- audio
def ffprobe_info(path):
    """(duree_s, canaux) ou (None, None)"""
    if not shutil.which("ffprobe"):
        return None, None
    try:
        out = subprocess.run(
            ["ffprobe", "-v", "error", "-select_streams", "a:0", "-show_entries",
             "stream=channels,duration:format=duration", "-of", "json", path],
            capture_output=True, text=True, timeout=30).stdout
        j = json.loads(out)
        st = (j.get("streams") or [{}])[0]
        dur = st.get("duration") or j.get("format", {}).get("duration")
        ch = st.get("channels")
        return (float(dur) if dur not in (None, "N/A") else None), (int(ch) if ch else None)
    except Exception:
        return None, None


def check_audio(rep, merged):
    section = "audio"
    print("\n== www/audio/ ==")
    files = list_dir(merged, "audio")
    audio = {n: p for n, p in files.items() if n.lower().endswith((".mp3", ".ogg", ".wav", ".m4a"))}
    decoded = 0.0
    if not audio:
        rep.warn(section, "aucun fichier audio dans www/audio/ (Bloc 3 audio non livre ?)")
        return 0.0
    total = sum(fsize(p) for p in audio.values())
    for name in sorted(audio):
        path = audio[name]
        sz = fsize(path)
        if not name.lower().endswith(".mp3"):
            rep.warn(section, f"{name} : format non MP3 (le code charge des .mp3)")
        if name.startswith("music_") or name.startswith("amb_"):
            rep.check(section, sz < 350 * KB, f"{name} : {fmt_kb(sz)}", f"{name} : {fmt_kb(sz)} >= 350 Ko")
        else:
            rep.check(section, sz < 25 * KB, f"{name} : {fmt_kb(sz)}", f"{name} : {fmt_kb(sz)} >= 25 Ko")
        dur, ch = ffprobe_info(path)
        if dur is not None:
            decoded += dur * 44100 * 4 * (ch or 2)
        else:
            decoded += sz * 11
    e, c = "music_explore_stem.mp3" in audio, "music_combat_stem.mp3" in audio
    rep.check(section, e == c, "stems music_explore/music_combat : " + ("les deux presents" if e else "les deux absents"),
              "stems : un seul des deux present (audio.js:94 n'active la musique que si les deux existent)")
    if e and c:
        de, _ = ffprobe_info(audio["music_explore_stem.mp3"])
        dc, _ = ffprobe_info(audio["music_combat_stem.mp3"])
        if de is None or dc is None:
            rep.warn(section, "stems : durees non comparees (ffprobe indisponible ou illisible)")
        else:
            d = abs(de - dc) * 1000
            rep.check(section, d <= 50, f"stems : durees {de:.3f}s / {dc:.3f}s (ecart {d:.0f} ms)",
                      f"stems : durees {de:.3f}s / {dc:.3f}s (ecart {d:.0f} ms > 50 ms)")
    rep.check(section, total < 12 * MB, f"total audio : {total / MB:.2f} Mo (< 12 Mo)",
              f"total audio : {total / MB:.2f} Mo >= 12 Mo")
    return decoded


# ---------------------------------------------------------------- RAM
def check_ram(rep, merged, audio_decoded):
    section = "RAM estimee"
    print("\n== Budget RAM estime ==")
    tex_ram = 0.0
    n_img = 0
    glb_ram = 0
    for rel, full in merged.items():
        top = rel.split("/", 1)[0]
        if rel.lower().endswith(IMG_EXT) and top in ("textures", "ui"):
            try:
                (w, h), _ = image_info(full)
                tex_ram += w * h * 4 * 1.33
                n_img += 1
            except Exception:
                rep.warn(section, f"{rel} : image illisible, non comptee")
        elif top == "models" and rel.lower().endswith(".glb"):
            glb_ram += fsize(full) * 3
    total = tex_ram + glb_ram + audio_decoded
    rep.info(section, f"textures/UI decodees ({n_img} images, w*h*4*1.33) : {tex_ram / MB:.2f} Mo")
    rep.info(section, f"modeles .glb (taille*3) : {glb_ram / MB:.2f} Mo")
    rep.info(section, f"audio decode : {audio_decoded / MB:.2f} Mo")
    rep.check(section, total <= RAM_LIMIT, f"RAM estimee totale : {total / MB:.2f} Mo (<= 300 Mo)",
              f"RAM estimee totale : {total / MB:.2f} Mo > 300 Mo")


# ---------------------------------------------------------------- main
def main(argv=None):
    ap = argparse.ArgumentParser(description="Garde-fou pre-deploiement des assets Enchantia.")
    ap.add_argument("roots", nargs="+", help="une ou plusieurs racines www/ (fusionnees)")
    ap.add_argument("--code", help="chemin de www/src (pour lire ASSET_MANIFEST dans asset_manifest.js)")
    ap.add_argument("--strict", action="store_true", help="les WARN comptent comme des echecs")
    args = ap.parse_args(argv)

    rep = Report()
    print("Enchantia - audit des assets")
    print("Racines : " + ", ".join(os.path.abspath(r) for r in args.roots))
    merged = build_merged(args.roots, rep)

    check_textures(rep, merged)
    check_ui(rep, merged)
    check_expected_bloc1(rep, merged)
    check_models(rep, merged, args.code)
    check_assets_json(rep, merged)
    audio_decoded = check_audio(rep, merged)
    check_ram(rep, merged, audio_decoded)

    sections = []
    for s, _st, _m in rep.rows:
        if s not in sections:
            sections.append(s)
    print("\n== Recapitulatif ==")
    print(f"{'Section':<20}{'PASS':>6}{'FAIL':>6}{'WARN':>6}{'INFO':>6}")
    tot = {"PASS": 0, "FAIL": 0, "WARN": 0, "INFO": 0}
    for s in sections:
        c = {k: sum(1 for ss, st, _ in rep.rows if ss == s and st == k) for k in tot}
        for k in tot:
            tot[k] += c[k]
        print(f"{s:<20}{c['PASS']:>6}{c['FAIL']:>6}{c['WARN']:>6}{c['INFO']:>6}")
    print(f"{'TOTAL':<20}{tot['PASS']:>6}{tot['FAIL']:>6}{tot['WARN']:>6}{tot['INFO']:>6}")
    bad = tot["FAIL"] > 0 or (args.strict and tot["WARN"] > 0)
    print("\nRESULTAT : " + ("ECHEC" if bad else "OK") + f" ({tot['FAIL']} FAIL, {tot['WARN']} WARN)")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
