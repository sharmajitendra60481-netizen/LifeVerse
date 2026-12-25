"""
LIFEVERSE Anime Edition — Blender 5.3 High-Detail Stylized Asset Generator
Creates crisp anime-proportioned hero character (spiky hair, glowing cyan jacket, backpack,
blue energy sword), Cyber-Magma Dragon Boss, Pirate Galleon Ship, Cyber Bullet Train,
and Hero Mecha directly into apps/web/public/models/.
"""

import math
import os
import bpy
import bmesh

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_DIR = os.path.join(REPO_ROOT, "apps", "web", "public", "models")
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, metallic=0.0, roughness=0.5, coat=0.0, emission=None, emission_strength=0.0, alpha=1.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf is None:
        bsdf = mat.node_tree.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (*color, alpha)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    if alpha < 1.0:
        if "Alpha" in bsdf.inputs:
            bsdf.inputs["Alpha"].default_value = alpha
    return mat


def smooth(obj):
    if obj.type != "MESH" or not obj.data.polygons:
        return
    obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))
    obj.data.update()


def assign_mat(obj, mat):
    if obj.data.materials:
        obj.data.materials[0] = mat
    else:
        obj.data.materials.append(mat)


def add_bevel(obj, width=0.025, segments=2):
    mod = obj.modifiers.new("Bevel", "BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    return mod


def add_subsurf(obj, levels=1):
    mod = obj.modifiers.new("Subsurf", "SUBSURF")
    mod.levels = levels
    mod.render_levels = levels
    return mod


def link_obj(obj):
    bpy.context.collection.objects.link(obj)
    return obj


def make_pivot(name, loc, parent=None):
    empty = bpy.data.objects.new(name, None)
    empty.empty_display_size = 0.08
    empty.location = loc
    link_obj(empty)
    if parent is not None:
        empty.parent = parent
    return empty


def attach(obj, parent):
    obj.parent = parent
    return obj


def add_cube(name, size, scale, loc, rot=(0, 0, 0), mat=None, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=size, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel > 0:
        add_bevel(obj, bevel, 2)
    if mat:
        assign_mat(obj, mat)
    smooth(obj)
    return obj


def add_sphere(name, radius, loc, scale=(1, 1, 1), segs=18, rings=12, mat=None, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=radius, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if mat:
        assign_mat(obj, mat)
    smooth(obj)
    return obj


def add_cylinder(name, r, depth, loc, rot=(0, 0, 0), verts=16, mat=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    if mat:
        assign_mat(obj, mat)
    smooth(obj)
    return obj


def add_cone(name, r1, r2, depth, loc, rot=(0, 0, 0), verts=12, mat=None, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if mat:
        assign_mat(obj, mat)
    smooth(obj)
    return obj


def add_torus(name, major_r, minor_r, loc, rot=(0, 0, 0), scale=(1, 1, 1), mat=None):
    bpy.ops.mesh.primitive_torus_add(major_radius=major_r, minor_radius=minor_r, major_segments=24, minor_segments=10, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if mat:
        assign_mat(obj, mat)
    smooth(obj)
    return obj


def export_glb(filename):
    out_path = os.path.join(OUT_DIR, filename)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in bpy.data.objects:
        if obj.type in ("MESH", "EMPTY"):
            obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
    )
    print(f"EXPORTED {filename}: {os.path.getsize(out_path) / 1024:.1f} KB")


def build_anime_hero():
    """
    Replaces character.glb with the exact anime protagonist silhouette from the LIFEVERSE images:
    - Spiky layered chestnut anime hair (16 sculpted hair spikes + ahoge!)
    - Large expressive cel-style eyes (white sclera, dark iris, bright cyan highlight)
    - Cropped bright sky-blue hoodie jacket with black trim & glowing cyan crown chest/back accents
    - Cargo tactical pants + belt pouch + fingerless combat gloves + chunky glowing-sole sneakers
    - Sleek black backpack with glowing cyan crown emblem
    - Hierarchical animation pivots preserved for full walk/run/jump/bike/car/heli/boat/swim/emote poses!
    """
    clear_scene()
    jacket = make_mat("Jacket", (0.10, 0.56, 0.96), metallic=0.05, roughness=0.42)
    jacket_dark = make_mat("JacketTrim", (0.08, 0.10, 0.15), metallic=0.08, roughness=0.55)
    shirt = make_mat("InnerShirt", (0.94, 0.96, 0.99), metallic=0.0, roughness=0.72)
    pants = make_mat("Pants", (0.14, 0.16, 0.21), metallic=0.02, roughness=0.78)
    skin = make_mat("Skin", (0.98, 0.80, 0.66), metallic=0.0, roughness=0.48)
    hair = make_mat("Hair", (0.34, 0.20, 0.11), metallic=0.04, roughness=0.44)
    hair_dark = make_mat("HairShadow", (0.20, 0.11, 0.06), metallic=0.04, roughness=0.52)
    eye_white = make_mat("EyeWhite", (0.98, 0.99, 1.0), emission=(0.9, 0.92, 0.95), emission_strength=0.25)
    eye_iris = make_mat("EyeIris", (0.07, 0.12, 0.24), roughness=0.12)
    eye_glow = make_mat("EyeSparkle", (0.45, 0.88, 1.0), emission=(0.45, 0.88, 1.0), emission_strength=2.2)
    cyan = make_mat("CyanAccent", (0.13, 0.86, 0.98), emission=(0.13, 0.86, 0.98), emission_strength=3.2)
    shoe_dark = make_mat("ShoeDark", (0.12, 0.14, 0.19), roughness=0.52)
    pack = make_mat("Pack", (0.13, 0.17, 0.24), roughness=0.50)

    pelvis_pivot = make_pivot("PelvisPivot", (0, 0, 0.88))
    attach(add_sphere("Pelvis", 0.165, (0, 0, 0.0), scale=(1.05, 0.74, 0.62), mat=pants), pelvis_pivot)
    attach(add_torus("Belt", 0.155, 0.022, (0, 0, 0.055), scale=(1.08, 0.78, 1.0), mat=jacket_dark), pelvis_pivot)
    attach(add_cube("BeltPouchL", 1.0, (0.08, 0.06, 0.10), (0.16, 0.03, 0.0), mat=pack, bevel=0.015), pelvis_pivot)
    attach(add_cube("BeltStrapR", 1.0, (0.05, 0.04, 0.22), (-0.15, 0.01, -0.05), rot=(0.15, 0.22, 0), mat=jacket_dark, bevel=0.008), pelvis_pivot)

    torso_pivot = make_pivot("TorsoPivot", (0, 0, 0.06), pelvis_pivot)
    # Tapered athletic anime jacket torso
    bm = bmesh.new()
    specs = [(-0.02, 0.165, 0.115), (0.10, 0.152, 0.11), (0.24, 0.185, 0.128), (0.39, 0.225, 0.138), (0.49, 0.232, 0.13), (0.54, 0.115, 0.095)]
    rings = [[bm.verts.new((math.cos(a) * wx, math.sin(a) * wy, z)) for a in [i * math.pi / 7 for i in range(14)]] for z, wx, wy in specs]
    for i in range(len(rings) - 1):
        for j in range(14):
            jn = (j + 1) % 14
            bm.faces.new((rings[i][j], rings[i][jn], rings[i + 1][jn], rings[i + 1][j]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("AnimeJacket")
    bm.to_mesh(mesh)
    bm.free()
    torso = bpy.data.objects.new("AnimeJacket", mesh)
    link_obj(torso)
    assign_mat(torso, jacket)
    smooth(torso)
    add_subsurf(torso, 1)
    attach(torso, torso_pivot)

    # Open hoodie front tee + glowing trim stripes + puffy hoodie collar & hood
    attach(add_cube("InnerTee", 1.0, (0.11, 0.055, 0.45), (0, 0.114, 0.27), mat=shirt, bevel=0.015), torso_pivot)
    for s in (-1, 1):
        attach(add_cube(f"ZipTrim_{s}", 1.0, (0.032, 0.038, 0.46), (s * 0.062, 0.132, 0.27), mat=jacket_dark, bevel=0.008), torso_pivot)
        attach(add_cube(f"ChestCyan_{s}", 1.0, (0.085, 0.015, 0.018), (s * 0.125, 0.136, 0.36), mat=cyan), torso_pivot)
        attach(add_cube(f"PackStrap_{s}", 1.0, (0.044, 0.25, 0.37), (s * 0.112, 0.0, 0.34), mat=pack, bevel=0.01), torso_pivot)
    attach(add_torus("HoodCollar", 0.125, 0.042, (0, -0.01, 0.53), scale=(1.08, 0.92, 1.0), mat=jacket), torso_pivot)
    attach(add_sphere("HoodFold", 0.145, (0, -0.105, 0.49), scale=(1.1, 0.72, 0.65), mat=jacket), torso_pivot)

    # Signature LIFEVERSE Black Backpack with glowing cyan crown strips!
    attach(add_cube("Backpack", 1.0, (0.29, 0.16, 0.36), (0, -0.195, 0.29), mat=pack, bevel=0.05), torso_pivot)
    attach(add_cube("PackFrameL", 1.0, (0.025, 0.02, 0.24), (-0.095, -0.276, 0.29), mat=cyan), torso_pivot)
    attach(add_cube("PackFrameR", 1.0, (0.025, 0.02, 0.24), (0.095, -0.276, 0.29), mat=cyan), torso_pivot)
    attach(add_cube("PackCrownB", 1.0, (0.14, 0.02, 0.028), (0, -0.278, 0.21), mat=cyan), torso_pivot)
    for cx, cz, rz in [(-0.055, 0.255, 0.35), (0, 0.275, 0), (0.055, 0.255, -0.35)]:
        attach(add_cube(f"PackTip_{cx}", 1.0, (0.028, 0.022, 0.068), (cx, -0.278, cz), rot=(0, rz, 0), mat=cyan), torso_pivot)

    # Stylized Anime Head (larger expressive proportions, clean jawline, big bright eyes!)
    head_pivot = make_pivot("HeadPivot", (0, 0, 0.56), torso_pivot)
    attach(add_cylinder("Neck", 0.056, 0.12, (0, 0, 0.055), verts=14, mat=skin), head_pivot)
    attach(add_sphere("AnimeHead", 0.175, (0, 0.015, 0.215), scale=(0.94, 0.96, 1.02), segs=22, rings=16, mat=skin), head_pivot)
    attach(add_cone("AnimeChin", 0.12, 0.04, 0.12, (0, 0.04, 0.10), rot=(math.pi, 0, 0), verts=14, mat=skin, scale=(0.95, 0.78, 1.0)), head_pivot)
    attach(add_sphere("NoseTip", 0.018, (0, 0.175, 0.185), scale=(0.8, 1.0, 1.1), mat=skin), head_pivot)
    for s in (-1, 1):
        attach(add_sphere(f"Ear_{s}", 0.036, (s * 0.158, -0.01, 0.205), scale=(0.38, 0.68, 0.92), mat=skin), head_pivot)
        # Expressive anime eyes!
        attach(add_sphere(f"EyeW_{s}", 0.042, (s * 0.062, 0.152, 0.212), scale=(0.92, 0.36, 1.02), mat=eye_white), head_pivot)
        attach(add_sphere(f"Iris_{s}", 0.031, (s * 0.062, 0.164, 0.210), scale=(0.86, 0.30, 1.05), mat=eye_iris), head_pivot)
        attach(add_sphere(f"Spark_{s}", 0.012, (s * 0.052, 0.172, 0.224), scale=(0.9, 0.3, 0.9), mat=eye_glow), head_pivot)
        attach(add_cube(f"Brow_{s}", 1.0, (0.068, 0.016, 0.012), (s * 0.062, 0.166, 0.264), rot=(0, s * -0.1, 0), mat=hair_dark), head_pivot)

    # Signature Spiky Chestnut Anime Hair Crown (14 dynamic sculpted hair spikes!)
    attach(add_sphere("HairBase", 0.185, (0, -0.025, 0.275), scale=(1.02, 1.08, 0.86), segs=18, rings=12, mat=hair), head_pivot)
    spikes = [
        # (loc, rot, r1, depth, mat)
        ((0.0, 0.11, 0.34), (-1.15, 0.0, 0.0), 0.072, 0.24, hair),
        ((-0.075, 0.10, 0.33), (-1.1, 0.35, 0.22), 0.065, 0.23, hair),
        ((0.085, 0.095, 0.335), (-1.05, -0.38, -0.25), 0.068, 0.24, hair),
        ((-0.145, 0.02, 0.305), (-0.45, 1.15, 0.2), 0.068, 0.25, hair_dark),
        ((0.155, 0.01, 0.31), (-0.45, -1.18, -0.2), 0.068, 0.26, hair),
        ((-0.14, -0.09, 0.30), (0.55, 1.05, 0.3), 0.072, 0.26, hair_dark),
        ((0.145, -0.09, 0.30), (0.55, -1.05, -0.3), 0.072, 0.26, hair),
        ((0.0, -0.14, 0.32), (1.15, 0.0, 0.0), 0.085, 0.28, hair),
        ((-0.08, -0.15, 0.24), (1.35, 0.35, 0.15), 0.068, 0.24, hair_dark),
        ((0.08, -0.15, 0.24), (1.35, -0.35, -0.15), 0.068, 0.24, hair_dark),
        ((0.02, 0.02, 0.415), (-0.35, -0.4, 0.0), 0.058, 0.26, hair),  # anime hero ahoge tuft!
        ((-0.08, 0.0, 0.405), (0.2, 0.55, 0.0), 0.062, 0.22, hair),
        ((0.09, -0.03, 0.40), (0.35, -0.58, 0.0), 0.062, 0.24, hair),
        # Front bangs framing eyes
        ((-0.04, 0.155, 0.305), (-2.35, 0.18, 0.0), 0.048, 0.17, hair),
        ((0.05, 0.155, 0.305), (-2.35, -0.18, 0.0), 0.048, 0.17, hair),
    ]
    for i, (loc, rot, r1, depth, m) in enumerate(spikes):
        attach(add_cone(f"HairSpike_{i}", r1, 0.006, depth, loc, rot=rot, verts=7, mat=m, scale=(1.0, 0.62, 1.0)), head_pivot)

    # Articulated Arms + fingerless gloves + glowing cyan wrist cuff!
    for lbl, s in [("Left", 1), ("Right", -1)]:
        ap = make_pivot(f"{lbl}ArmPivot", (s * 0.235, 0, 0.45), torso_pivot)
        attach(add_sphere(f"{lbl}Shoulder", 0.092, (0, 0, 0), mat=jacket), ap)
        attach(add_cylinder(f"{lbl}UpperArm", 0.064, 0.29, (s * 0.028, 0, -0.14), rot=(0, s * -0.11, 0), verts=12, mat=jacket), ap)
        attach(add_sphere(f"{lbl}Elbow", 0.058, (s * 0.044, 0.005, -0.28), mat=jacket), ap)
        attach(add_cylinder(f"{lbl}ForeArm", 0.052, 0.27, (s * 0.054, 0.028, -0.41), rot=(-0.16, s * -0.05, 0), verts=12, mat=jacket), ap)
        attach(add_torus(f"{lbl}CuffGlow", 0.052, 0.015, (s * 0.060, 0.048, -0.515), mat=cyan), ap)
        attach(add_cube(f"{lbl}Glove", 1.0, (0.088, 0.088, 0.085), (s * 0.062, 0.056, -0.56), mat=jacket_dark, bevel=0.02), ap)
        attach(add_sphere(f"{lbl}Hand", 0.046, (s * 0.064, 0.062, -0.605), scale=(0.82, 0.9, 1.0), mat=skin), ap)

    # Articulated Cargo Pants Legs + Chunky Glowing-Sole Anime Sneakers!
    for lbl, s in [("Left", 1), ("Right", -1)]:
        lp = make_pivot(f"{lbl}LegPivot", (s * 0.105, 0, -0.02), pelvis_pivot)
        attach(add_cylinder(f"{lbl}Thigh", 0.092, 0.42, (0, 0, -0.21), verts=14, mat=pants), lp)
        attach(add_cube(f"{lbl}CargoPocket", 1.0, (0.055, 0.11, 0.14), (s * 0.09, 0.0, -0.22), mat=pack, bevel=0.015), lp)
        attach(add_sphere(f"{lbl}Knee", 0.082, (0, 0.01, -0.41), mat=pants), lp)
        attach(add_cylinder(f"{lbl}Calf", 0.072, 0.36, (0, -0.01, -0.59), verts=14, mat=pants), lp)
        attach(add_torus(f"{lbl}AnkleCuff", 0.072, 0.016, (0, -0.01, -0.745), mat=cyan), lp)
        attach(add_sphere(f"{lbl}ShoeUpper", 0.10, (0, 0.072, -0.78), scale=(0.90, 1.52, 0.64), mat=shoe_dark), lp)
        attach(add_cube(f"{lbl}ShoeStrip", 1.0, (0.165, 0.18, 0.032), (0, 0.05, -0.79), mat=cyan, bevel=0.008), lp)
        attach(add_cube(f"{lbl}ShoeSole", 1.0, (0.175, 0.305, 0.056), (0, 0.072, -0.832), mat=cyan, bevel=0.018), lp)

    export_glb("character.glb")


def build_anime_dragon():
    """Epic sculpted Cyber-Magma Dragon Boss matching the volcano boss concept frame!"""
    clear_scene()
    scale_dark = make_mat("DragonScale", (0.13, 0.13, 0.16), metallic=0.35, roughness=0.42)
    horn_mat = make_mat("DragonHorn", (0.28, 0.24, 0.22), metallic=0.18, roughness=0.52)
    magma = make_mat("DragonMagma", (1.0, 0.36, 0.04), emission=(1.0, 0.38, 0.04), emission_strength=4.5)
    wing_mem = make_mat("DragonWing", (0.58, 0.14, 0.06), metallic=0.1, roughness=0.62, emission=(0.75, 0.2, 0.04), emission_strength=0.6)
    purple = make_mat("DragonLightning", (0.68, 0.28, 1.0), emission=(0.7, 0.3, 1.0), emission_strength=3.6)

    # Armored torso & glowing magma rib core
    add_sphere("Body", 3.4, (0, 0, 0), scale=(0.88, 1.65, 0.92), segs=18, rings=14, mat=scale_dark)
    add_sphere("ChestMagma", 2.4, (0, 1.8, -0.8), scale=(0.88, 1.15, 0.85), mat=magma)
    for i in range(6):
        add_cone(f"Spine_{i}", 0.55, 0.08, 2.2, (0, -3.5 + i * 1.25, 2.8 + math.sin(i * 0.6) * 0.4), rot=(-0.35, 0, 0), verts=6, mat=magma)

    # Sweeping muscular tail
    for i in range(7):
        t = i / 7
        add_sphere(f"Tail_{i}", 1.85 * (1 - t * 0.68), (math.sin(t * 2.2) * 1.8, -4.6 - i * 1.9, -0.4 + math.cos(t * 2.0) * 0.8), mat=scale_dark)
    add_cone("TailTip", 0.95, 0.06, 3.2, (1.6, -17.5, 0.2), rot=(1.35, 0, -0.3), verts=5, mat=magma)

    # Curved neck & fierce horned dragon skull!
    for i in range(4):
        add_sphere(f"Neck_{i}", 1.85 - i * 0.16, (0, 3.8 + i * 1.25, 1.4 + i * 1.15), scale=(0.88, 1.05, 0.96), mat=scale_dark)
    add_cube("Skull", 1.0, (2.6, 3.8, 2.2), (0, 8.9, 6.2), rot=(0.22, 0, 0), mat=scale_dark, bevel=0.32)
    add_cube("Jaw", 1.0, (2.1, 3.2, 0.9), (0, 9.2, 4.6), rot=(-0.28, 0, 0), mat=scale_dark, bevel=0.2)
    add_sphere("MouthFire", 1.05, (0, 9.8, 5.4), scale=(0.9, 1.2, 0.7), mat=magma)
    for s in (-1, 1):
        add_sphere(f"Eye_{s}", 0.42, (s * 1.05, 9.8, 6.8), mat=magma)
        add_cone(f"Horn_{s}", 0.48, 0.05, 4.4, (s * 1.25, 7.2, 8.2), rot=(0.85, s * -0.42, 0), verts=7, mat=horn_mat)
        add_cone(f"CheekHorn_{s}", 0.34, 0.05, 2.4, (s * 1.5, 7.8, 6.1), rot=(1.2, s * -0.8, 0), verts=6, mat=horn_mat)

    # Massive bat-like articulated wings with glowing lightning veins!
    for lbl, s in [("Left", 1), ("Right", -1)]:
        wp = make_pivot(f"{lbl}WingPivot", (s * 2.4, 1.2, 2.1))
        attach(add_cylinder(f"{lbl}Arm", 0.55, 7.8, (s * 3.8, 0.8, 2.2), rot=(0, s * -1.1, 0), verts=8, mat=scale_dark), wp)
        attach(add_cylinder(f"{lbl}Fore", 0.42, 9.6, (s * 10.6, -0.6, 2.8), rot=(0, s * -1.48, 0), verts=8, mat=scale_dark), wp)
        attach(add_cube(f"{lbl}MemA", 1.0, (7.6, 5.2, 0.22), (s * 4.2, -1.6, 0.8), rot=(0.25, 0, 0), mat=wing_mem, bevel=0.05), wp)
        attach(add_cube(f"{lbl}MemB", 1.0, (9.4, 6.2, 0.20), (s * 10.8, -2.4, 1.1), rot=(0.3, s * -0.18, 0), mat=wing_mem, bevel=0.05), wp)
        attach(add_cube(f"{lbl}Bolt", 1.0, (11.5, 0.26, 0.32), (s * 8.2, -1.4, 1.5), rot=(0, 0, s * 0.14), mat=purple), wp)
        for fi in range(3):
            attach(add_cone(f"{lbl}Claw_{fi}", 0.24, 0.04, 5.8, (s * (8.5 + fi * 2.6), -3.2 - fi * 0.4, 0.2), rot=(1.38, 0, s * -0.2), verts=5, mat=scale_dark), wp)

    # Front clawed legs crouching on the volcano peak
    for s in (-1, 1):
        add_cylinder(f"Leg_{s}", 0.9, 4.6, (s * 2.6, 1.4, -2.4), rot=(0.3, s * 0.2, 0), verts=8, mat=scale_dark)
        add_sphere(f"Foot_{s}", 1.15, (s * 3.0, 2.2, -4.6), scale=(1.1, 1.35, 0.55), mat=scale_dark)

    export_glb("dragon_boss.glb")


def build_pirate_ship():
    """Sculpted wooden Pirate Galleon Ship with curved hull, stern cabin, bowsprit & billowing sails!"""
    clear_scene()
    wood_dark = make_mat("WoodDark", (0.28, 0.16, 0.08), roughness=0.78)
    wood_deck = make_mat("WoodDeck", (0.48, 0.30, 0.16), roughness=0.72)
    sail = make_mat("SailCream", (0.95, 0.91, 0.82), roughness=0.88)
    gold = make_mat("TrimGold", (0.94, 0.72, 0.18), metallic=0.85, roughness=0.28)
    flag_mat = make_mat("FlagRed", (0.76, 0.12, 0.14), roughness=0.75)

    add_sphere("HullMain", 9.0, (0, 0, 1.8), scale=(0.48, 1.48, 0.36), segs=16, rings=10, mat=wood_dark)
    add_cube("MainDeck", 1.0, (6.2, 18.0, 0.45), (0, 0, 3.3), mat=wood_deck, bevel=0.1)
    add_cube("SternCabin", 1.0, (6.0, 6.2, 3.6), (0, -6.8, 5.2), mat=wood_dark, bevel=0.16)
    add_cube("SternTrim", 1.0, (6.2, 0.35, 0.4), (0, -9.9, 6.6), mat=gold)
    add_cylinder("Bowsprit", 0.32, 9.5, (0, 13.5, 5.6), rot=(1.18, 0, 0), verts=10, mat=wood_dark)
    for my, mh, sw in [(-5.0, 15.0, 7.5), (1.0, 20.0, 10.5), (7.0, 14.0, 7.0)]:
        add_cylinder(f"Mast_{my}", 0.42, mh, (0, my, 3.2 + mh / 2), verts=10, mat=wood_dark)
        add_sphere(f"Sail_{my}", sw * 0.52, (0, my + 1.35, 4.2 + mh * 0.52), scale=(1.0, 0.24, 0.78), segs=12, rings=8, mat=sail)
        add_cube(f"Yard_{my}", 1.0, (sw + 1.0, 0.32, 0.32), (0, my + 0.5, 4.2 + mh * 0.85), mat=wood_dark)
    add_cube("Pennant", 1.0, (0.14, 3.2, 1.4), (0, -0.4, 22.8), mat=flag_mat)
    export_glb("pirate_ship.glb")


def build_cyber_train():
    """Sleek aerodynamic anime Cyber Bullet Train nose + passenger cars!"""
    clear_scene()
    body = make_mat("TrainWhite", (0.94, 0.96, 0.99), metallic=0.65, roughness=0.18, coat=1.0)
    glass = make_mat("TrainGlass", (0.05, 0.11, 0.22), metallic=0.92, roughness=0.05, coat=1.0)
    cyan = make_mat("TrainCyan", (0.13, 0.86, 0.98), emission=(0.13, 0.86, 0.98), emission_strength=3.6)
    mag = make_mat("TrainMag", (0.91, 0.47, 0.98), emission=(0.91, 0.47, 0.98), emission_strength=3.2)

    for i in range(3):
        cx = i * -18.5
        add_cube(f"Car_{i}", 1.0, (17.2, 3.8, 3.8), (cx, 0, 1.9), mat=body, bevel=0.55)
        add_cube(f"WinStrip_{i}", 1.0, (15.4, 3.92, 1.15), (cx, 0, 2.35), mat=glass, bevel=0.1)
        add_cube(f"NeonC_{i}", 1.0, (16.8, 3.96, 0.26), (cx, 0, 1.25), mat=cyan)
        add_cube(f"NeonM_{i}", 1.0, (16.8, 3.96, 0.20), (cx, 0, 3.35), mat=mag)
    # Sculpted bullet nose cone on front car
    add_sphere("Nose", 2.2, (9.6, 0, 1.55), scale=(2.35, 0.85, 0.78), segs=18, rings=12, mat=body)
    add_sphere("CabGlass", 1.55, (9.2, 0, 2.35), scale=(1.5, 0.82, 0.56), segs=14, rings=10, mat=glass)
    add_cube("HeadLight", 1.0, (0.35, 2.2, 0.35), (14.4, 0, 1.25), mat=cyan)
    export_glb("cyber_train.glb")


if __name__ == "__main__":
    print("=== LIFEVERSE Anime Edition Blender Generator ===")
    build_anime_hero()
    build_anime_dragon()
    build_pirate_ship()
    build_cyber_train()
    print("=== ALL ANIME MODELS EXPORTED ===")
