"""
normalize_glb.py - Normalisation batch des .glb Enchantia (Blender headless).

Usage :
  blender -b --factory-startup -P scripts/normalize_glb.py -- --in SRC_DIR --out www/models [options]

Options :
  --keys a,b,c        ne traite que ces clés (nom de fichier sans .glb)
  --enterable         force le mode toit escamotable sur tous les fichiers traités
  --interactive       force la conservation des pivots Pivot_* sur tous les fichiers traités
  --no-auto           désactive la détection automatique par clé (table MANIFEST ci-dessous,
                      calquée sur www/src/asset_manifest.js)
  --roof-height 2.4   hauteur (m) au-delà de laquelle une face est du toit si aucun objet/matériau
                      ne correspond à --roof-regex
  --roof-regex REGEX  objets/matériaux de toiture (défaut : roof|thatch|shingle)
  --budget-prop 1500  tris max bâtiment/prop/bête
  --budget-gear 400   tris max arme/armure/prothèse
  --ao-rays 32        rayons par coin pour l'AO
  --draco             compression Draco (OFF par défaut : GLTFLoader du jeu sans DRACOLoader)
  --no-wear           désactive l'usure V2 (AO seule dans COLOR_0)
  --no-quantize       désactive KHR_mesh_quantization (gltf-transform)
  --gltf-transform P  chemin du binaire gltf-transform (défaut : PATH / $GLTF_TRANSFORM)

Étapes par fichier :
 1. RIG_SPEC : 1 u = 1 m, Y-up (export glTF), façade +Z, transformations appliquées, base posée à Y = 0
    (sauf armes/armures/prothèses : origine = poignée / centre du torse / emboîture, conservée).
 2. Suppression des faces sous Y = 0 (objets posés au sol) et fusion des sommets en double.
 3. --enterable : toiture -> mesh unique "roof_detachable" (1 matériau), reste -> "base_interior" (1 matériau).
 4. --interactive : chaque Empty Pivot_* est conservé avec son nom, ses enfants fusionnés en un mesh.
 5. Fusion des sous-meshes statiques ; les objets dont le nom contient leaf/leaves/banner/cloth/cape
    (balancement au vent côté code), wings ou plank_ (destructible) restent séparés.
 6. Décimation au-delà du budget de tris.
 7. AO cuite en vertex colors (attribut "Color" -> COLOR_0 -> attribut three.js "color").
    V2 : AO x usure (variation par pièce, bruit, arêtes claires, rouille sur fer, mousse sur pierre,
    coulures sur enduit, salissure au pied). COLOR_0 = AO x usure / 1.25 et couleur de base x 1.25.
    tree_pine (InstancedMesh) et bâtiments : albédo x AO x usure cuit dans COLOR_0 + 1 seul matériau.
    Les autres modèles gardent leurs matériaux séparés (métal = nom contenant iron/metal/steel/mail/plate).
    Variantes de réserve {clé}_v2/_v3 : mêmes règles que {clé}.
 8. Export .glb (sans Draco par défaut), puis quantization optionnelle (KHR_mesh_quantization).
"""
import bpy, bmesh, sys, os, re, math, argparse, subprocess, shutil
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

# Catégories de www/src/asset_manifest.js (lignes 9-28)
COMMON = {'tree_pine', 'rock_large', 'prop_barrel', 'prop_crate', 'prop_well', 'prop_cart', 'prop_brazier', 'prop_lantern'}
BUILDINGS = {'house_z1_01', 'tavern_z1', 'watchtower_z2'}
INTERACTIVE = {'int_chest', 'prop_door_wood', 'prop_portcullis'}
HIERARCHY = {'base_mesh_humanoid'}          # hiérarchie RIG_SPEC conservée telle quelle
GEAR_PREFIX = ('wpn_', 'armor_', 'prost_')  # budget arme/armure/prothèse, origine conservée
INSTANCED = {'tree_pine'}                  # getInstancedSource (render3d.js:212) : 1 mesh / 1 matériau, albédo cuit
INSTANCED_POSITION_FLOAT = {'tree_pine', 'base_mesh_humanoid'}  # tree_pine : getInstancedSource lit la géométrie sans
# transform de nœud ; base mesh : les nœuds Mesh_*/Pivot_* doivent garder position/échelle RIG_SPEC exactes

def base_key(k): return re.sub(r'_v\d+$', '', k)  # variantes de réserve {clé}_v2 / _v3 -> règles de la clé
SWAY_RE = re.compile(r'leaf|leaves|banner|cloth|cape', re.I)
GAME_METAL_RE = re.compile(r'metal|iron|steel|blade|mail|plate', re.I)  # asset_manifest.js:41 (nom matériau + nom objet)
KEEP_RE = re.compile(r'^(wings|plank_)', re.I)


def parse():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument('--in', dest='src', required=True); p.add_argument('--out', required=True)
    p.add_argument('--keys', default=''); p.add_argument('--enterable', action='store_true')
    p.add_argument('--interactive', action='store_true'); p.add_argument('--no-auto', action='store_true')
    p.add_argument('--roof-height', type=float, default=2.4); p.add_argument('--roof-regex', default=r'roof|thatch|shingle')
    p.add_argument('--budget-prop', type=int, default=1500); p.add_argument('--budget-gear', type=int, default=400)
    p.add_argument('--ao-rays', type=int, default=32); p.add_argument('--draco', action='store_true')
    p.add_argument('--no-wear', action='store_true')
    p.add_argument('--no-quantize', action='store_true'); p.add_argument('--gltf-transform', default=os.environ.get('GLTF_TRANSFORM', ''))
    return p.parse_args(argv)


def clean_name(n): return re.sub(r'\.\d{3}$', '', n)


def tri_count(objs): return sum(len(p.vertices) - 2 for o in objs for p in o.data.polygons)


def apply_world(o):
    """Cuit la transformation monde dans le mesh, sans parent."""
    mw = o.matrix_world.copy(); o.parent = None
    o.data.transform(mw); o.matrix_world = Matrix.Identity(4)


def apply_local_to(o, parent):
    """Cuit la transformation relative à `parent` dans le mesh ; l'objet devient enfant direct à l'identité."""
    local = parent.matrix_world.inverted() @ o.matrix_world
    o.parent = parent; o.matrix_parent_inverse = Matrix.Identity(4); o.matrix_basis = Matrix.Identity(4)
    o.data.transform(local)


def join(objs, name):
    objs = [o for o in objs if o.type == 'MESH']
    if not objs: return None
    for o in objs: o.data = o.data.copy() if o.data.users > 1 else o.data
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    j = bpy.context.view_layer.objects.active
    for coll in (bpy.data.objects, bpy.data.meshes):  # libère le nom (datablocks orphelins des objets fusionnés)
        ex = coll.get(name)
        if ex is not None and ex not in (j, j.data): ex.name = name + '_old'
    j.name = name; j.data.name = name
    return j


def bm_cleanup(o, clip_ground):
    bm = bmesh.new(); bm.from_mesh(o.data)
    mw = o.matrix_world
    if clip_ground:
        dead = [f for f in bm.faces if max((mw @ v.co).z for v in f.verts) <= 1e-4 and min((mw @ v.co).z for v in f.verts) < -1e-4]
        bmesh.ops.delete(bm, geom=dead, context='FACES')
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(o.data); bm.free()


def split_faces(o, pred, name):
    """Sépare dans un nouvel objet les faces pour lesquelles pred(poly) est vrai."""
    bm = bmesh.new(); bm.from_mesh(o.data)
    sel = [f for f in bm.faces if pred(f)]
    if not sel: bm.free(); return None
    bpy.ops.object.select_all(action='DESELECT')
    me2 = o.data.copy(); o2 = o.copy(); o2.data = me2; bpy.context.scene.collection.objects.link(o2)
    keep_idx = {f.index for f in sel}
    bmesh.ops.delete(bm, geom=sel, context='FACES'); bm.to_mesh(o.data); bm.free()
    bm2 = bmesh.new(); bm2.from_mesh(me2); bm2.faces.ensure_lookup_table()
    bmesh.ops.delete(bm2, geom=[f for f in bm2.faces if f.index not in keep_idx], context='FACES')
    bm2.to_mesh(me2); bm2.free()
    o2.name = name; me2.name = name
    return o2


def mat_color(m):
    if not m or not m.use_nodes: return (0.8, 0.8, 0.8), (0, 0, 0)
    b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not b: return (0.8, 0.8, 0.8), (0, 0, 0)
    c = b.inputs['Base Color'].default_value; e = b.inputs['Emission Color'].default_value
    s = b.inputs['Emission Strength'].default_value
    return (c[0], c[1], c[2]), (e[0] * s, e[1] * s, e[2] * s)


def fib_dirs(n):
    out, g = [], math.pi * (3 - math.sqrt(5))
    for i in range(n):  # hémisphère pondéré cosinus (z+)
        r = math.sqrt((i + 0.5) / n); a = i * g
        out.append(Vector((r * math.cos(a), r * math.sin(a), math.sqrt(max(0, 1 - r * r)))))
    return out


def build_bvh(objs, ground):
    verts, polys = [], []
    for o in objs:
        mw = o.matrix_world; base = len(verts)
        verts += [mw @ v.co for v in o.data.vertices]
        polys += [[base + i for i in p.vertices] for p in o.data.polygons]
    if ground:
        b = len(verts); verts += [Vector((-50, -50, 0)), Vector((50, -50, 0)), Vector((50, 50, 0)), Vector((-50, 50, 0))]
        polys.append([b, b + 1, b + 2, b + 3])
    return BVHTree.FromPolygons(verts, polys) if polys else None



# ---------------------------------------------------------------- V2 : usure et variation en vertex colors (COLOR_0)
HEAD = 1.25  # marge : COLOR_0 = AO x usure / HEAD (<= 1, quantifiable), couleur de base du matériau x HEAD
CLS = [('emit', re.compile(r'glow|ember|coal|flame', re.I)),
       ('metal', re.compile(r'iron|metal|steel|brass|blade|mail|plate|pewter|hoop|hinge', re.I)),
       ('stone', re.compile(r'stone|rock|rubble|slate|grave|pillar|clay', re.I)),
       ('plaster', re.compile(r'plaster', re.I)),
       ('wood', re.compile(r'wood|timber|plank|bark|haft|door|gate|mantel|lid|floor|shield|bow|oar|hull|log|crate|barrel|stump|peg|toggle', re.I)),
       ('cloth', re.compile(r'cloth|linen|sash|banner|awning|blanket|robe|tunic|gambeson|sack|cushion|leather|rope|straw|thatch|roof|hay|net', re.I))]
def mclass(m):
    n = m.name if m else ''
    for c, r in CLS:
        if r.search(n): return c
    return 'other'

def _h(ix, iy, iz, s):
    h = (ix * 73856093 ^ iy * 19349663 ^ iz * 83492791 ^ s * 2654435761) & 0xffffffff
    h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff
    return ((h ^ (h >> 16)) & 0xffff) / 65535.0

def vnoise(p, s=0):
    ix, iy, iz = math.floor(p.x), math.floor(p.y), math.floor(p.z); fx, fy, fz = p.x - ix, p.y - iy, p.z - iz
    fx, fy, fz = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy), fz * fz * (3 - 2 * fz)
    def L(a, b, t): return a + (b - a) * t
    c = [[[_h(ix + i, iy + j, iz + k, s) for k in (0, 1)] for j in (0, 1)] for i in (0, 1)]
    return L(L(L(c[0][0][0], c[0][0][1], fz), L(c[0][1][0], c[0][1][1], fz), fy), L(L(c[1][0][0], c[1][0][1], fz), L(c[1][1][0], c[1][1][1], fz), fy), fx)

def islands(me):
    par = list(range(len(me.vertices)))
    def f(i):
        while par[i] != i: par[i] = par[par[i]]; i = par[i]
        return i
    for e in me.edges:
        a, b = f(e.vertices[0]), f(e.vertices[1])
        if a != b: par[a] = b
    return [f(i) for i in range(len(me.vertices))]

def wear(cls, mname, wp, n, isl, edge, grounded):
    if cls == 'emit': return None  # lueurs : AO seule, couleur inchangée (pas d'effet néon)
    r1 = _h(isl, 7, 3, 1); r2 = _h(isl, 11, 5, 2)
    n1 = vnoise(wp * 2.2, 3); n2 = vnoise(wp * 7.0, 4)
    v = (0.9 + 0.1 * r1) * (0.9 + 0.14 * n1 + 0.06 * (n2 - 0.5))
    f = [v * (1 + (r2 - 0.5) * 0.06), v, v * (1 - (r2 - 0.5) * 0.06)]
    def tint(t, a):
        for i in range(3): f[i] *= 1 + (t[i] - 1) * max(0.0, min(1.0, a))
    if cls == 'metal':
        for i in range(3): f[i] *= 1 + 0.28 * edge
        if not re.search(r'steel|brass|blade|mail|plate|pewter', mname, re.I): tint((1.0, 0.78, 0.6), (n1 - 0.55) * 2.2)
    elif cls == 'wood':
        g = vnoise(Vector((wp.x * 9, wp.y * 9, wp.z * 1.2)), 5)
        for i in range(3): f[i] *= (1 + 0.16 * edge) * (0.92 + 0.1 * g)
    elif cls == 'stone':
        for i in range(3): f[i] *= 1 + 0.12 * edge
        if n.z > 0.4 and wp.z < 1.6 and not re.search(r'hearth|forge|soot|plinth', mname, re.I): tint((0.74, 0.9, 0.64), (n2 - 0.45) * 2.5 * n.z)
    elif cls == 'plaster':
        st = vnoise(Vector((wp.x * 6, wp.y * 6, wp.z * 0.7)), 6)
        tint((0.8, 0.78, 0.72), (st - 0.5) * 2.2)
    if grounded and wp.z < 0.45:
        tint((0.8, 0.82, 0.72), (1 - wp.z / 0.45) * (0.5 if cls == 'cloth' else 1.0))
    return tuple(min(HEAD, x) for x in f)

def boost_materials(objs):
    done = set()
    for o in objs:
        for m in o.data.materials:
            if not m or m.name in done or not m.use_nodes: continue
            done.add(m.name); b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
            if b and mclass(m) != 'emit':
                c = b.inputs['Base Color'].default_value; b.inputs['Base Color'].default_value = (min(1, c[0] * HEAD), min(1, c[1] * HEAD), min(1, c[2] * HEAD), c[3])

def bake_ao(o, bvh, nrays, dist, bake_albedo, use_wear=True, grounded=True):
    me = o.data; mw = o.matrix_world; nm = mw.to_3x3().inverted().transposed()
    dirs = fib_dirs(nrays)
    attr = me.color_attributes.get('Color') or me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
    cols = [mat_color(m) for m in me.materials] or [((0.8, 0.8, 0.8), (0, 0, 0))]
    clss = [(mclass(m), m.name if m else '') for m in me.materials] or [('other', '')]
    isl = islands(me)
    vn = [Vector() for _ in me.vertices]
    for p in me.polygons:
        for vi in p.vertices: vn[vi] += p.normal
    vn = [v.normalized() if v.length > 1e-9 else Vector((0, 0, 1)) for v in vn]
    cache = {}
    for p in me.polygons:
        n = (nm @ p.normal).normalized()
        cl, mn_ = clss[min(p.material_index, len(clss) - 1)]
        aw = min(1.0, math.sqrt(0.05 / max(p.area, 1e-6)))
        t = n.orthogonal().normalized(); bt = n.cross(t)
        base, emi = cols[min(p.material_index, len(cols) - 1)]
        for li in p.loop_indices:
            vi = me.loops[li].vertex_index; key = (vi, round(n.x, 3), round(n.y, 3), round(n.z, 3))
            if key not in cache:
                org = mw @ me.vertices[vi].co
                org = org + n * 0.003 + (mw @ p.center - org) * 0.02
                hits = 0
                if bvh:
                    for d in dirs:
                        w = t * d.x + bt * d.y + n * d.z
                        if bvh.ray_cast(org, w, dist)[0] is not None: hits += 1
                cache[key] = max(0.45, 1.0 - 0.75 * hits / nrays)
            ao = cache[key]
            if use_wear:
                edge = max(0.0, min(1.0, (1 - p.normal.dot(vn[vi])) * 2.5)) * aw
                w = wear(cl, mn_, mw @ me.vertices[vi].co, n, isl[vi], edge, grounded)
            else:
                w = None
            if w is None: w = (1.0, 1.0, 1.0) if bake_albedo else (HEAD, HEAD, HEAD)
            if bake_albedo:
                c = [min(1.0, base[i] * HEAD * ao * w[i] / HEAD + emi[i]) for i in range(3)]
            else:
                c = [min(1.0, ao * w[i] / HEAD) for i in range(3)]
            attr.data[li].color = (c[0], c[1], c[2], 1.0)
    me.color_attributes.active_color = attr
    try: me.color_attributes.render_color_index = me.color_attributes.find('Color')
    except Exception: pass


def single_material(o, name, rough=0.9):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (1, 1, 1, 1)
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = 0.0
    o.data.materials.clear(); o.data.materials.append(m)
    for p in o.data.polygons: p.material_index = 0


def decimate(objs, budget):
    tot = tri_count(objs)
    if tot <= budget: return tot
    ratio = budget / tot * 0.97
    for o in objs:
        bpy.context.view_layer.objects.active = o
        md = o.modifiers.new('dec', 'DECIMATE'); md.ratio = ratio; md.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=md.name)
    return tri_count(objs)


def process(key, src, dst, a):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=src)
    auto = not a.no_auto
    gear = key.startswith(GEAR_PREFIX); bk = base_key(key)
    enterable = a.enterable or (auto and bk in BUILDINGS)
    interactive = a.interactive or (auto and bk in INTERACTIVE)
    hierarchy = auto and bk in HIERARCHY
    instanced = auto and bk in INSTANCED  # V2 : seuls tree_pine (et ses variantes) restent 1 mesh / 1 matériau
    grounded = not gear and not hierarchy
    budget = a.budget_gear if gear else a.budget_prop
    scene = bpy.context.scene
    for o in scene.objects: o.name = clean_name(o.name)

    pivots = [o for o in scene.objects if o.type == 'EMPTY' and o.name.startswith('Pivot_')] if (interactive or hierarchy) else []
    meshes = [o for o in scene.objects if o.type == 'MESH']

    def pivot_of(o):
        p = o.parent
        while p is not None:
            if p in pivots: return p
            p = p.parent
        return None

    if hierarchy:  # base mesh : on garde tous les nœuds, on cuit seulement rotation/échelle locales
        for o in meshes:  # rotation/échelle cuites, position du nœud conservée (Mesh_Torso en (0,1.25,0)…)
            rs = o.matrix_basis.to_3x3().to_4x4()
            o.data.transform(rs); loc = o.matrix_basis.translation.copy()
            o.matrix_basis = Matrix.Translation(loc)
        finals = meshes
    else:
        statics, groups = [], {}
        for o in meshes:
            pv = pivot_of(o)
            if pv: apply_local_to(o, pv); groups.setdefault(pv, []).append(o)
            else: apply_world(o); statics.append(o)
        # Empties non-pivots inutiles
        for o in list(scene.objects):
            if o.type == 'EMPTY' and o not in pivots:
                for c in o.children: c.parent = None
                bpy.data.objects.remove(o)
        finals = []
        roof_re = re.compile(a.roof_regex, re.I)
        if enterable:
            roof_objs = [o for o in statics if roof_re.search(o.name) or any(m and roof_re.search(m.name) for m in o.data.materials)]
            rest = [o for o in statics if o not in roof_objs]
            base = join(rest, 'base_interior_tmp')
            if not roof_objs and base:  # repli : faces au-dessus de --roof-height
                r = split_faces(base, lambda f: f.calc_center_median().z > a.roof_height, 'roof_tmp')
                roof_objs = [r] if r else []
            roof = join(roof_objs, 'roof_tmp2')
            if roof: roof.name = roof.data.name = 'roof_detachable'
            if base: base.name = base.data.name = 'base_interior'
            finals += [x for x in (base, roof) if x]
        else:
            sway = [o for o in statics if SWAY_RE.search(o.name)]
            keep = [o for o in statics if KEEP_RE.search(o.name) and o not in sway]
            rest = [o for o in statics if o not in sway and o not in keep]
            if instanced:  # un seul mesh / un seul matériau (getInstancedSource)
                j = join(statics, key + ('_leaves' if sway else '')); finals.append(j)
            else:
                if rest and GAME_METAL_RE.search(key):  # armor_mail / armor_plate : le nom du nœud rendrait tout métallique
                    met = [o for o in rest if any(m and GAME_METAL_RE.search(m.name) for m in o.data.materials)]
                    non = [o for o in rest if o not in met]
                    if met: finals.append(join(met, key))
                    if non: finals.append(join(non, 'fittings'))
                elif rest: finals.append(join(rest, key))
                if sway: finals.append(join(sway, clean_name(sway[0].name)))
                finals += keep
        for pv, objs in groups.items():
            names = [clean_name(o.name) for o in objs]
            j = join(objs, min(names, key=len))  # 'lid' / 'door' / 'bars' (nom le plus court du groupe)
            j.parent = pv; finals.append(j)

    finals = [o for o in finals if o]
    print("NODES", key, [(o.name, len(o.data.polygons), o.parent.name if o.parent else None) for o in finals])
    # Sol à Y = 0 (Z Blender)
    if grounded:
        minz = min((o.matrix_world @ v.co).z for o in finals for v in o.data.vertices)
        if abs(minz) > 1e-5:
            tops = {o if o.parent is None else o.parent for o in finals}
            for t in tops:
                if t.type == 'MESH' and t.parent is None: t.data.transform(Matrix.Translation((0, 0, -minz)))
                else: t.location.z -= minz
            bpy.context.view_layer.update()
    for o in finals: bm_cleanup(o, grounded)
    tris = decimate(finals, budget)
    # AO
    allb = [o for o in finals]
    size = max((max((o.matrix_world @ v.co)[i] for o in allb for v in o.data.vertices) - min((o.matrix_world @ v.co)[i] for o in allb for v in o.data.vertices)) for i in range(3))
    dist = max(0.1, min(1.2, size * 0.2))
    bvh_all = build_bvh(allb, grounded)
    bvh_noroof = build_bvh([o for o in allb if o.name != 'roof_detachable'], grounded)
    for o in finals:
        bake_alb = instanced or enterable
        bake_ao(o, bvh_noroof if (enterable and o.name == 'base_interior') else bvh_all, a.ao_rays, dist, bake_alb, not a.no_wear, grounded)
        if bake_alb: single_material(o, o.name + '_mat')
        for uv in list(o.data.uv_layers): o.data.uv_layers.remove(uv)
    if not a.no_wear: boost_materials([o for o in finals if not (instanced or enterable)])
    # Unicité du nom roof_detachable
    if enterable:
        n = [o.name for o in scene.objects if 'roof_detachable' in o.name.lower()]
        assert n == ['roof_detachable'], n
    tmp = dst + '.tmp.glb'
    bpy.ops.export_scene.gltf(filepath=tmp, export_format='GLB', export_yup=True, export_apply=True,
                              export_texcoords=False, export_normals=True, export_tangents=False,
                              export_vertex_color='ACTIVE', export_all_vertex_colors=False,
                              export_active_vertex_color_when_no_material=True,
                              export_materials='EXPORT', export_animations=False, export_skins=False,
                              export_morph=False, export_cameras=False, export_lights=False, export_extras=False,
                              export_draco_mesh_compression_enable=a.draco)
    gt = a.gltf_transform or shutil.which('gltf-transform')
    if not a.no_quantize and gt and not a.draco:
        args = [gt, 'quantize', tmp, dst, '--quantize-normal', '10', '--quantize-color', '16']
        if bk in INSTANCED_POSITION_FLOAT: args += ['--pattern', 'COLOR_0']  # POSITION/NORMAL restent en float (core glTF, sans extension)
        r = subprocess.run(args, capture_output=True, text=True)
        if r.returncode != 0: print('QUANTIZE-FAIL', key, r.stderr[-400:]); shutil.move(tmp, dst)
        else: os.remove(tmp)
    else:
        shutil.move(tmp, dst)
    print('OK %-22s tris=%5d  %6.1f Ko  enterable=%d interactive=%d' % (key, tris, os.path.getsize(dst) / 1024, enterable, interactive))


def main():
    a = parse()
    os.makedirs(a.out, exist_ok=True)
    keys = [k for k in a.keys.split(',') if k]
    files = sorted(f for f in os.listdir(a.src) if f.endswith('.glb'))
    for f in files:
        k = f[:-4]
        if keys and k not in keys: continue
        process(k, os.path.join(a.src, f), os.path.join(a.out, f), a)


main()
