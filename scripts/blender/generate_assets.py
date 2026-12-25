"""
LIFEVERSE Blender 5.3 Headless 3D Asset Generator
Generates high-detail, smooth-shaded PBR .glb models directly into apps/web/public/models/.
Run with:
  "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background --python scripts/blender/generate_assets.py
"""

import math
import os
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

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
    if "Coat Roughness" in bsdf.inputs and coat > 0:
        bsdf.inputs["Coat Roughness"].default_value = 0.06
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    if alpha < 1.0:
        if "Alpha" in bsdf.inputs:
            bsdf.inputs["Alpha"].default_value = alpha
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
    return mat


def smooth(obj):
    if obj.type != "MESH" or not obj.data.polygons:
        return
    obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))
    obj.data.update()


def add_subsurf(obj, levels=2):
    mod = obj.modifiers.new("Subsurf", "SUBSURF")
    mod.levels = levels
    mod.render_levels = levels
    return mod


def add_bevel(obj, width=0.03, segments=3):
    mod = obj.modifiers.new("Bevel", "BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    return mod


def assign_mat(obj, mat):
    if obj.data.materials:
        obj.data.materials[0] = mat
    else:
        obj.data.materials.append(mat)


def link_obj(obj):
    bpy.context.collection.objects.link(obj)
    return obj


def create_loft_mesh(name, stations, mat, subsurf_levels=2):
    """
    Blender coordinate convention before glTF export (export_yup=True):
      X = right, Y = forward (+Y becomes -Z in Babylon; we rotate on import or align consistently),
      Z = up (+Z becomes +Y in Babylon).
    Each station: (y, [(x, z), ...]) closed loop of points.
    """
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    rings = []
    for y_pos, pts in stations:
        ring = [bm.verts.new((x, y_pos, z)) for (x, z) in pts]
        rings.append(ring)
    n = len(rings[0])
    for i in range(len(rings) - 1):
        r0 = rings[i]
        r1 = rings[i + 1]
        for j in range(n):
            jn = (j + 1) % n
            bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
    # Cap front & back cleanly
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    link_obj(obj)
    assign_mat(obj, mat)
    smooth(obj)
    if subsurf_levels > 0:
        add_subsurf(obj, subsurf_levels)
    return obj


def add_cylinder(name, radius, depth, loc, rot=(0, 0, 0), verts=24, mat=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    if mat:
        assign_mat(obj, mat)
    smooth(obj)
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


def add_sphere(name, radius, loc, scale=(1, 1, 1), segs=20, rings=12, mat=None, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=radius, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if mat:
        assign_mat(obj, mat)
    smooth(obj)
    return obj


def add_torus(name, major_r, minor_r, loc, rot=(0, 0, 0), major_seg=28, minor_seg=12, mat=None, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major_r,
        minor_radius=minor_r,
        major_segments=major_seg,
        minor_segments=minor_seg,
        location=loc,
        rotation=rot,
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if mat:
        assign_mat(obj, mat)
    smooth(obj)
    return obj


def make_pivot(name, loc, parent=None):
    empty = bpy.data.objects.new(name, None)
    empty.empty_display_size = 0.1
    empty.location = loc
    link_obj(empty)
    if parent is not None:
        empty.parent = parent
    return empty


def attach(obj, parent):
    """Parent obj to pivot empty while keeping obj positioned in pivot-local coords."""
    obj.parent = parent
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
    size_kb = os.path.getsize(out_path) / 1024
    print(f"EXPORTED {filename}: {size_kb:.1f} KB")


def make_wheel_assembly(prefix, x, y, z, radius, width, tire_mat, alloy_mat, caliper_mat):
    rot = (0, math.pi / 2, 0)
    tire = add_torus(f"{prefix}_tire", radius * 0.72, radius * 0.28, (x, y, z), rot=rot, major_seg=24, minor_seg=10, mat=tire_mat, scale=(1.0, 1.0, width / (radius * 0.56)))
    barrel = add_cylinder(f"{prefix}_barrel", radius * 0.54, width * 0.88, (x, y, z), rot=rot, verts=20, mat=tire_mat)
    rim = add_torus(f"{prefix}_rim", radius * 0.56, radius * 0.045, (x + (width * 0.34 if x >= 0 else -width * 0.34), y, z), rot=rot, major_seg=20, minor_seg=8, mat=alloy_mat)
    hub = add_cylinder(f"{prefix}_hub", radius * 0.16, width * 0.84, (x, y, z), rot=rot, verts=12, mat=alloy_mat)
    disc = add_cylinder(f"{prefix}_disc", radius * 0.44, width * 0.22, (x, y, z), rot=rot, verts=18, mat=alloy_mat)
    cal = add_cube(f"{prefix}_cal", 1.0, (width * 0.28, radius * 0.3, radius * 0.18), (x + (width * 0.14 if x >= 0 else -width * 0.14), y + 0.05, z - radius * 0.3), mat=caliper_mat, bevel=0.015)
    spokes = []
    sx = x + (width * 0.28 if x >= 0 else -width * 0.28)
    for i in range(5):
        a = (i / 5.0) * math.pi * 2.0
        sp = add_cube(
            f"{prefix}_sp{i}",
            1.0,
            (0.04, radius * 0.52, 0.055),
            (sx, y + math.sin(a) * radius * 0.3, z + math.cos(a) * radius * 0.3),
            rot=(a, 0, 0),
            mat=alloy_mat,
            bevel=0.008,
        )
        spokes.append(sp)
    return [tire, barrel, rim, hub, disc, cal, *spokes]


def build_supercar():
    clear_scene()
    paint = make_mat("CarPaint", (0.04, 0.58, 0.92), metallic=0.88, roughness=0.14, coat=1.0)
    carbon = make_mat("Carbon", (0.04, 0.045, 0.055), metallic=0.45, roughness=0.32, coat=0.45)
    glass = make_mat("CarGlass", (0.03, 0.06, 0.11), metallic=0.92, roughness=0.04, coat=1.0, alpha=0.86)
    alloy = make_mat("Alloy", (0.84, 0.87, 0.92), metallic=0.96, roughness=0.14)
    tire = make_mat("Tire", (0.04, 0.04, 0.05), metallic=0.05, roughness=0.86)
    caliper = make_mat("Caliper", (0.92, 0.12, 0.14), metallic=0.5, roughness=0.25, coat=0.8)
    head_led = make_mat("HeadLED", (0.92, 0.97, 1.0), emission=(0.9, 0.96, 1.0), emission_strength=4.0)
    tail_led = make_mat("TailLED", (0.96, 0.08, 0.18), emission=(1.0, 0.1, 0.2), emission_strength=4.0)

    def ring(wb, wm, wt, yb, ym, yt, cr=0.05):
        return [
            (0.0, yb), (wb * 0.72, yb), (wb, yb + (ym - yb) * 0.28),
            (wm, ym), (wm * 0.94, ym + (yt - ym) * 0.56), (wt, yt),
            (0.0, yt + cr),
            (-wt, yt), (-wm * 0.94, ym + (yt - ym) * 0.56), (-wm, ym),
            (-wb, yb + (ym - yb) * 0.28), (-wb * 0.72, yb),
        ]

    # Forward = +Y in Blender
    body_stations = [
        (-2.35, ring(0.84, 0.96, 0.78, 0.24, 0.64, 0.88, 0.03)),
        (-1.82, ring(1.06, 1.15, 0.92, 0.20, 0.76, 0.96, 0.04)),
        (-1.15, ring(1.10, 1.18, 0.95, 0.18, 0.78, 0.94, 0.04)),
        (0.05,  ring(1.00, 1.02, 0.85, 0.18, 0.70, 0.84, 0.03)),
        (1.30,  ring(1.06, 1.14, 0.90, 0.18, 0.68, 0.80, 0.04)),
        (2.05,  ring(0.90, 0.98, 0.76, 0.19, 0.48, 0.60, 0.03)),
        (2.38,  ring(0.68, 0.74, 0.60, 0.22, 0.36, 0.43, 0.02)),
    ]
    create_loft_mesh("SupercarBody", body_stations, paint, subsurf_levels=2)

    cab_stations = [
        (-1.62, ring(0.70, 0.68, 0.55, 0.88, 0.98, 1.05, 0.03)),
        (-0.78, ring(0.82, 0.78, 0.62, 0.86, 1.16, 1.32, 0.06)),
        (0.18,  ring(0.82, 0.78, 0.61, 0.80, 1.14, 1.30, 0.06)),
        (0.96,  ring(0.76, 0.72, 0.58, 0.74, 0.94, 1.01, 0.04)),
        (1.34,  ring(0.72, 0.66, 0.52, 0.72, 0.78, 0.84, 0.02)),
    ]
    create_loft_mesh("SupercarCabin", cab_stations, glass, subsurf_levels=2)

    # Roof cap, splitter, diffuser, side mirrors, GT wing, lights, exhausts
    add_sphere("RoofCap", 1.0, (0, -0.3, 1.33), scale=(0.62, 0.62, 0.06), mat=paint)
    add_cube("FrontSplitter", 1.0, (1.88, 0.34, 0.06), (0, 2.34, 0.21), mat=carbon, bevel=0.02)
    add_cube("RearDiffuser", 1.0, (1.68, 0.3, 0.22), (0, -2.32, 0.28), mat=carbon, bevel=0.03)
    add_cube("SideSkirtL", 1.0, (0.14, 2.25, 0.1), (-1.03, 0.0, 0.2), mat=carbon, bevel=0.02)
    add_cube("SideSkirtR", 1.0, (0.14, 2.25, 0.1), (1.03, 0.0, 0.2), mat=carbon, bevel=0.02)

    for s in (-1, 1):
        add_cube(f"MirrorStalk_{s}", 1.0, (0.2, 0.07, 0.04), (s * 0.98, 0.64, 0.9), mat=carbon, bevel=0.01)
        add_sphere(f"Mirror_{s}", 0.12, (s * 1.12, 0.64, 0.93), scale=(1.1, 0.7, 0.52), mat=paint)
        add_cube(f"WingStrut_{s}", 1.0, (0.05, 0.22, 0.36), (s * 0.58, -2.08, 1.02), rot=(-0.22, 0, 0), mat=carbon, bevel=0.01)
        add_cube(f"HeadLight_{s}", 1.0, (0.46, 0.14, 0.07), (s * 0.62, 2.24, 0.50), rot=(0, 0, s * -0.22), mat=head_led, bevel=0.01)
        add_cylinder(f"Exhaust_{s}", 0.075, 0.22, (s * 0.36, -2.34, 0.32), rot=(math.pi / 2, 0, 0), verts=14, mat=alloy)
        add_cylinder(f"Exhaust2_{s}", 0.075, 0.22, (s * 0.54, -2.34, 0.32), rot=(math.pi / 2, 0, 0), verts=14, mat=alloy)

    add_cube("GTWing", 1.0, (1.98, 0.38, 0.055), (0, -2.14, 1.19), rot=(0.08, 0, 0), mat=carbon, bevel=0.018)
    add_cube("GTWingEndL", 1.0, (0.035, 0.44, 0.24), (-0.98, -2.14, 1.16), mat=paint, bevel=0.01)
    add_cube("GTWingEndR", 1.0, (0.035, 0.44, 0.24), (0.98, -2.14, 1.16), mat=paint, bevel=0.01)
    add_cube("TailLightBar", 1.0, (1.76, 0.08, 0.075), (0, -2.34, 0.72), mat=tail_led, bevel=0.01)

    for lbl, wx, wy, w in [("FL", 1.02, 1.44, 0.30), ("FR", -1.02, 1.44, 0.30), ("RL", 1.04, -1.44, 0.35), ("RR", -1.04, -1.44, 0.35)]:
        make_wheel_assembly(f"W_{lbl}", wx, wy, 0.40, 0.40, w, tire, alloy, caliper)

    export_glb("supercar.glb")


def build_suv():
    clear_scene()
    paint = make_mat("SuvPaint", (0.86, 0.89, 0.94), metallic=0.72, roughness=0.22, coat=0.95)
    trim = make_mat("SuvTrim", (0.07, 0.08, 0.1), metallic=0.2, roughness=0.58)
    glass = make_mat("SuvGlass", (0.03, 0.06, 0.11), metallic=0.9, roughness=0.05, alpha=0.88)
    alloy = make_mat("Alloy", (0.82, 0.86, 0.9), metallic=0.95, roughness=0.16)
    tire = make_mat("Tire", (0.04, 0.04, 0.05), metallic=0.05, roughness=0.88)
    caliper = make_mat("Caliper", (0.95, 0.55, 0.08), metallic=0.45, roughness=0.3)
    head_led = make_mat("HeadLED", (0.94, 0.98, 1.0), emission=(0.9, 0.96, 1.0), emission_strength=3.8)
    tail_led = make_mat("TailLED", (0.96, 0.08, 0.18), emission=(1.0, 0.1, 0.2), emission_strength=3.8)

    def ring(wb, wm, wt, yb, ym, yt, cr=0.05):
        return [
            (0.0, yb), (wb * 0.72, yb), (wb, yb + (ym - yb) * 0.28),
            (wm, ym), (wm * 0.95, ym + (yt - ym) * 0.6), (wt, yt),
            (0.0, yt + cr),
            (-wt, yt), (-wm * 0.95, ym + (yt - ym) * 0.6), (-wm, ym),
            (-wb, yb + (ym - yb) * 0.28), (-wb * 0.72, yb),
        ]

    body = [
        (-2.42, ring(0.92, 1.0, 0.88, 0.42, 0.92, 1.24, 0.04)),
        (-1.60, ring(1.08, 1.16, 1.00, 0.36, 1.02, 1.30, 0.05)),
        (0.0,   ring(1.08, 1.16, 1.00, 0.36, 1.02, 1.28, 0.05)),
        (1.45,  ring(1.08, 1.16, 0.98, 0.36, 1.00, 1.26, 0.07)),
        (2.38,  ring(0.92, 0.98, 0.82, 0.40, 0.86, 1.04, 0.05)),
    ]
    create_loft_mesh("SuvBody", body, paint, subsurf_levels=2)

    cab = [
        (-2.08, ring(0.92, 0.92, 0.78, 1.22, 1.62, 1.92, 0.06)),
        (-0.8,  ring(0.96, 0.96, 0.80, 1.24, 1.66, 1.96, 0.06)),
        (0.45,  ring(0.95, 0.95, 0.80, 1.22, 1.64, 1.94, 0.06)),
        (1.30,  ring(0.88, 0.86, 0.72, 1.18, 1.38, 1.48, 0.03)),
    ]
    create_loft_mesh("SuvCabin", cab, glass, subsurf_levels=2)
    add_cube("SuvRoof", 1.0, (1.58, 2.52, 0.08), (0, -0.52, 1.98), mat=paint, bevel=0.03)
    for sx in (-0.68, 0.68):
        add_cube(f"Rack_{sx}", 1.0, (0.07, 2.2, 0.09), (sx, -0.55, 2.06), mat=trim, bevel=0.02)
        add_cube(f"HL_{sx}", 1.0, (0.48, 0.14, 0.14), (sx, 2.38, 0.92), mat=head_led, bevel=0.02)
    add_cube("TailBar", 1.0, (1.78, 0.1, 0.14), (0, -2.42, 1.08), mat=tail_led, bevel=0.02)
    add_cube("Grille", 1.0, (1.28, 0.12, 0.36), (0, 2.4, 0.76), mat=trim, bevel=0.03)
    for lbl, wx, wy in [("FL", 1.08, 1.56), ("FR", -1.08, 1.56), ("RL", 1.08, -1.56), ("RR", -1.08, -1.56)]:
        make_wheel_assembly(f"SW_{lbl}", wx, wy, 0.46, 0.46, 0.34, tire, alloy, caliper)
    export_glb("suv.glb")


def build_sportbike():
    clear_scene()
    paint = make_mat("BikePaint", (0.54, 0.30, 0.96), metallic=0.88, roughness=0.14, coat=1.0)
    carbon = make_mat("Carbon", (0.06, 0.07, 0.09), metallic=0.45, roughness=0.35)
    glass = make_mat("Glass", (0.04, 0.08, 0.14), metallic=0.9, roughness=0.05, alpha=0.78)
    alloy = make_mat("Alloy", (0.85, 0.88, 0.94), metallic=0.95, roughness=0.14)
    tire = make_mat("Tire", (0.04, 0.04, 0.05), metallic=0.05, roughness=0.85)
    cal = make_mat("Cal", (0.95, 0.16, 0.2), metallic=0.5, roughness=0.25)
    head_led = make_mat("HLED", (0.95, 0.98, 1.0), emission=(0.95, 0.98, 1.0), emission_strength=4.2)
    tail_led = make_mat("TLED", (1.0, 0.1, 0.2), emission=(1.0, 0.1, 0.2), emission_strength=4.0)

    def ring(w, yb, yt):
        ym = (yb + yt) * 0.5
        return [(0, yb), (w * 0.8, yb + 0.03), (w, ym), (w * 0.72, yt - 0.03), (0, yt), (-w * 0.72, yt - 0.03), (-w, ym), (-w * 0.8, yb + 0.03)]

    fairing = [
        (-1.12, ring(0.11, 0.82, 0.98)),
        (-0.68, ring(0.22, 0.62, 0.92)),
        (-0.18, ring(0.20, 0.44, 0.80)),
        (0.26,  ring(0.32, 0.42, 1.06)),
        (0.76,  ring(0.28, 0.48, 0.98)),
        (1.14,  ring(0.12, 0.62, 0.80)),
    ]
    create_loft_mesh("BikeFairing", fairing, paint, subsurf_levels=2)
    add_sphere("WindScreen", 0.28, (0, 0.72, 1.0), scale=(0.82, 1.25, 0.58), rot=(-0.48, 0, 0), mat=glass)
    add_sphere("Saddle", 0.26, (0, -0.32, 0.80), scale=(0.74, 1.55, 0.24), mat=carbon)
    for sx in (-0.15, 0.15):
        add_cylinder(f"Fork_{sx}", 0.032, 0.74, (sx, 0.74, 0.66), rot=(-0.42, 0, 0), verts=12, mat=alloy)
        add_cube(f"Swing_{sx}", 1.0, (0.045, 0.78, 0.1), (sx, -0.56, 0.43), mat=carbon, bevel=0.01)
    add_cylinder("Handlebar", 0.024, 0.88, (0, 0.44, 1.0), rot=(0, math.pi / 2, 0), verts=12, mat=alloy)
    add_cylinder("Exhaust", 0.068, 0.68, (0.22, -0.78, 0.48), rot=(math.pi / 2 + 0.18, 0, 0), verts=14, mat=alloy)
    add_torus("HeadHalo", 0.11, 0.024, (0, 1.15, 0.72), rot=(math.pi / 2, 0, 0), mat=head_led)
    add_cube("TailLED", 1.0, (0.22, 0.06, 0.05), (0, -1.14, 0.92), mat=tail_led, bevel=0.01)
    make_wheel_assembly("BW_F", 0.0, 0.96, 0.40, 0.40, 0.20, tire, alloy, cal)
    make_wheel_assembly("BW_R", 0.0, -0.92, 0.42, 0.42, 0.28, tire, alloy, cal)
    export_glb("sportbike.glb")


def build_helicopter():
    clear_scene()
    paint = make_mat("HeliPaint", (0.08, 0.68, 0.92), metallic=0.82, roughness=0.18, coat=1.0)
    dark = make_mat("HeliDark", (0.07, 0.08, 0.11), metallic=0.55, roughness=0.35)
    glass = make_mat("HeliGlass", (0.03, 0.07, 0.12), metallic=0.92, roughness=0.04, coat=1.0, alpha=0.82)
    alloy = make_mat("Alloy", (0.85, 0.88, 0.94), metallic=0.95, roughness=0.16)
    red_nav = make_mat("RedNav", (1, 0.1, 0.1), emission=(1, 0.1, 0.1), emission_strength=4.5)
    grn_nav = make_mat("GrnNav", (0.1, 1, 0.3), emission=(0.1, 1, 0.3), emission_strength=4.5)

    def ring(wx, zb, zt):
        zm = (zb + zt) * 0.5
        return [(0, zb), (wx * 0.72, zb + 0.12), (wx, zm), (wx * 0.76, zt - 0.12), (0, zt), (-wx * 0.76, zt - 0.12), (-wx, zm), (-wx * 0.72, zb + 0.12)]

    fuse = [
        (-2.2, ring(0.46, 1.12, 2.02)),
        (-1.2, ring(0.95, 0.78, 2.38)),
        (0.4,  ring(1.08, 0.72, 2.42)),
        (1.65, ring(0.96, 0.82, 2.15)),
        (2.45, ring(0.48, 0.98, 1.62)),
    ]
    create_loft_mesh("HeliFuselage", fuse, paint, subsurf_levels=2)
    add_sphere("HeliCanopy", 0.96, (0, 1.48, 1.56), scale=(0.94, 0.72, 1.24), mat=glass)
    add_cylinder("TailBoom", 0.36, 5.2, (0, -3.5, 1.65), rot=(math.pi / 2, 0, 0), verts=18, mat=paint)
    add_cube("TailFin", 1.0, (0.14, 1.05, 1.6), (0, -5.8, 2.2), rot=(-0.32, 0, 0), mat=paint, bevel=0.04)
    add_cube("TailStab", 1.0, (2.1, 0.48, 0.09), (0, -4.75, 1.7), mat=dark, bevel=0.02)
    for tx in (-0.56, 0.56):
        add_cylinder(f"Turbine_{tx}", 0.32, 1.9, (tx, -0.05, 2.35), rot=(math.pi / 2, 0, 0), verts=16, mat=dark)
    for sx in (-1.06, 1.06):
        add_cylinder(f"Skid_{sx}", 0.065, 3.8, (sx, 0.35, 0.12), rot=(math.pi / 2, 0, 0), verts=12, mat=alloy)
        for sy in (-0.7, 1.1):
            add_cylinder(f"Leg_{sx}_{sy}", 0.05, 0.98, (sx * 0.82, sy, 0.5), rot=(0, sx * -0.35, 0), verts=10, mat=dark)
    add_cylinder("RotorMast", 0.12, 0.82, (0, 0.25, 2.72), verts=14, mat=alloy)
    # Main rotor blades
    for i in range(4):
        a = (i / 4.0) * math.pi * 2.0
        add_cube(f"MainRotor_{i}", 1.0, (0.28, 4.6, 0.04), (math.sin(a) * 2.25, 0.25 + math.cos(a) * 2.25, 3.08), rot=(0, 0, -a), mat=dark, bevel=0.01)
    add_sphere("NavRed", 0.09, (-1.12, 0.4, 1.38), mat=red_nav)
    add_sphere("NavGrn", 0.09, (1.12, 0.4, 1.38), mat=grn_nav)
    export_glb("helicopter.glb")


def build_character():
    clear_scene()
    jacket = make_mat("Jacket", (0.14, 0.52, 0.90), metallic=0.10, roughness=0.48, coat=0.12)
    jacket_trim = make_mat("JacketTrim", (0.09, 0.11, 0.15), metallic=0.12, roughness=0.58)
    shirt = make_mat("InnerShirt", (0.90, 0.92, 0.95), metallic=0.0, roughness=0.68)
    pants = make_mat("Pants", (0.11, 0.14, 0.21), metallic=0.04, roughness=0.76)
    skin = make_mat("Skin", (0.87, 0.67, 0.51), metallic=0.0, roughness=0.54)
    hair = make_mat("Hair", (0.10, 0.07, 0.05), metallic=0.06, roughness=0.46)
    eye_dark = make_mat("EyeDark", (0.06, 0.07, 0.09), metallic=0.1, roughness=0.15, coat=0.9)
    eye_white = make_mat("EyeWhite", (0.95, 0.96, 0.98), metallic=0.0, roughness=0.2)
    shoe_upper = make_mat("Shoe", (0.93, 0.95, 0.97), metallic=0.06, roughness=0.38)
    shoe_sole = make_mat("ShoeSole", (0.16, 0.18, 0.22), metallic=0.05, roughness=0.78)
    pack = make_mat("Pack", (0.16, 0.18, 0.23), metallic=0.18, roughness=0.52)
    metal = make_mat("MetalBuckle", (0.76, 0.79, 0.84), metallic=0.9, roughness=0.22)
    shades = make_mat("Shades", (0.04, 0.05, 0.09), metallic=0.92, roughness=0.08, coat=1.0)

    # Hierarchical pivots for REAL articulated walk/run/jump/drive/emote animations!
    # Note: child locations are in their parent pivot's local space.
    pelvis_pivot = make_pivot("PelvisPivot", (0, 0, 0.88))
    attach(add_sphere("Pelvis", 0.18, (0, 0, 0.0), scale=(1.08, 0.76, 0.64), mat=pants), pelvis_pivot)
    attach(add_torus("Belt", 0.165, 0.022, (0, 0, 0.055), scale=(1.08, 0.78, 1.0), mat=jacket_trim), pelvis_pivot)
    attach(add_cube("BeltBuckle", 1.0, (0.06, 0.025, 0.042), (0, 0.132, 0.055), mat=metal, bevel=0.008), pelvis_pivot)

    # Torso pivot sits right at the waist (0, 0, 0.06) inside PelvisPivot -> world z = 0.94
    torso_pivot = make_pivot("TorsoPivot", (0, 0, 0.06), pelvis_pivot)
    bm = bmesh.new()
    specs = [
        (-0.02, 0.175, 0.12),
        (0.10,  0.168, 0.118),
        (0.24,  0.195, 0.132),
        (0.38,  0.235, 0.145),
        (0.49,  0.242, 0.138),
        (0.55,  0.125, 0.10),
    ]
    rings = []
    for z, wx, wy in specs:
        r = [bm.verts.new((math.cos(a) * wx, math.sin(a) * wy, z)) for a in [i * math.pi / 7 for i in range(14)]]
        rings.append(r)
    for i in range(len(rings) - 1):
        for j in range(14):
            jn = (j + 1) % 14
            bm.faces.new((rings[i][j], rings[i][jn], rings[i + 1][jn], rings[i + 1][j]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("JacketTorso")
    bm.to_mesh(mesh)
    bm.free()
    torso = bpy.data.objects.new("JacketTorso", mesh)
    link_obj(torso)
    assign_mat(torso, jacket)
    smooth(torso)
    add_subsurf(torso, 2)
    attach(torso, torso_pivot)

    # Open layered front shirt panel + zipper lapels + ribbed hem + folded hood + chest pockets
    attach(add_cube("InnerTee", 1.0, (0.115, 0.06, 0.48), (0, 0.118, 0.27), mat=shirt, bevel=0.02), torso_pivot)
    for s in (-1, 1):
        attach(add_cube(f"Lapel_{s}", 1.0, (0.042, 0.04, 0.46), (s * 0.068, 0.132, 0.27), rot=(0, 0, s * -0.05), mat=jacket_trim, bevel=0.012), torso_pivot)
        attach(add_cube(f"Pocket_{s}", 1.0, (0.085, 0.032, 0.09), (s * 0.13, 0.125, 0.16), mat=jacket, bevel=0.012), torso_pivot)
        attach(add_cube(f"Strap_{s}", 1.0, (0.045, 0.24, 0.36), (s * 0.115, 0.01, 0.34), mat=pack, bevel=0.012), torso_pivot)
    attach(add_torus("WaistHem", 0.165, 0.024, (0, 0, 0.0), scale=(1.06, 0.74, 1.0), mat=jacket_trim), torso_pivot)
    attach(add_torus("Collar", 0.112, 0.032, (0, -0.005, 0.54), mat=jacket_trim), torso_pivot)
    attach(add_sphere("HoodFold", 0.145, (0, -0.105, 0.50), scale=(1.08, 0.72, 0.65), mat=jacket), torso_pivot)

    # Compact sculpted daypack
    attach(add_cube("BackpackMain", 1.0, (0.28, 0.14, 0.34), (0, -0.19, 0.29), mat=pack, bevel=0.05), torso_pivot)
    attach(add_cube("BackpackPocket", 1.0, (0.21, 0.06, 0.16), (0, -0.26, 0.22), mat=jacket_trim, bevel=0.03), torso_pivot)

    # Head pivot sits at neck base (0, 0, 0.56) inside TorsoPivot -> world z = 1.50
    head_pivot = make_pivot("HeadPivot", (0, 0, 0.56), torso_pivot)
    attach(add_cylinder("Neck", 0.064, 0.13, (0, 0, 0.055), verts=16, mat=skin), head_pivot)
    attach(add_sphere("Head", 0.155, (0, 0.01, 0.20), scale=(0.88, 0.94, 1.08), segs=24, rings=16, mat=skin), head_pivot)
    attach(add_sphere("Jaw", 0.112, (0, 0.045, 0.115), scale=(0.92, 0.88, 0.72), segs=18, rings=12, mat=skin), head_pivot)
    attach(add_sphere("Nose", 0.028, (0, 0.152, 0.19), scale=(0.72, 1.05, 1.25), mat=skin), head_pivot)
    for s in (-1, 1):
        attach(add_sphere(f"Ear_{s}", 0.036, (s * 0.14, -0.01, 0.195), scale=(0.38, 0.72, 0.95), mat=skin), head_pivot)
        # Expressive eyes + brows behind sleek sunglasses
        attach(add_sphere(f"EyeW_{s}", 0.022, (s * 0.052, 0.128, 0.22), scale=(1.1, 0.55, 0.82), mat=eye_white), head_pivot)
        attach(add_sphere(f"Pupil_{s}", 0.012, (s * 0.052, 0.139, 0.22), scale=(1.0, 0.4, 1.0), mat=eye_dark), head_pivot)
        attach(add_cube(f"Brow_{s}", 1.0, (0.052, 0.016, 0.012), (s * 0.054, 0.136, 0.254), rot=(0, s * -0.08, 0), mat=hair, bevel=0.004), head_pivot)
        attach(add_cube(f"Lens_{s}", 1.0, (0.072, 0.018, 0.044), (s * 0.055, 0.154, 0.218), rot=(0, 0, s * -0.08), mat=shades, bevel=0.01), head_pivot)
    attach(add_cube("ShadeBridge", 1.0, (0.042, 0.014, 0.012), (0, 0.156, 0.224), mat=metal, bevel=0.003), head_pivot)
    # Layered styled hair crown + quiff + back taper
    attach(add_sphere("HairCrown", 0.165, (0, -0.02, 0.27), scale=(0.96, 1.06, 0.78), segs=20, rings=14, mat=hair), head_pivot)
    attach(add_sphere("HairQuiff", 0.125, (0.015, 0.085, 0.335), scale=(1.05, 0.92, 0.52), rot=(0.28, 0, -0.14), mat=hair), head_pivot)
    attach(add_sphere("HairSideL", 0.08, (-0.128, -0.025, 0.225), scale=(0.45, 0.85, 1.05), mat=hair), head_pivot)
    attach(add_sphere("HairSideR", 0.08, (0.128, -0.025, 0.225), scale=(0.45, 0.85, 1.05), mat=hair), head_pivot)
    attach(add_sphere("HairBack", 0.122, (0, -0.11, 0.195), scale=(1.04, 0.62, 0.92), mat=hair), head_pivot)

    # Articulated Arms (Shoulder pivots at ±0.245, 0, 0.45 inside TorsoPivot!)
    for lbl, s in [("Left", 1), ("Right", -1)]:
        ap = make_pivot(f"{lbl}ArmPivot", (s * 0.245, 0, 0.45), torso_pivot)
        attach(add_sphere(f"{lbl}Shoulder", 0.095, (0, 0, 0), mat=jacket), ap)
        attach(add_cylinder(f"{lbl}UpperArm", 0.068, 0.29, (s * 0.032, 0, -0.14), rot=(0, s * -0.12, 0), verts=14, mat=jacket), ap)
        attach(add_sphere(f"{lbl}Elbow", 0.062, (s * 0.048, 0.005, -0.28), mat=jacket), ap)
        attach(add_cylinder(f"{lbl}ForeArm", 0.056, 0.27, (s * 0.058, 0.028, -0.41), rot=(-0.18, s * -0.06, 0), verts=14, mat=jacket), ap)
        attach(add_torus(f"{lbl}Cuff", 0.052, 0.014, (s * 0.064, 0.05, -0.525), mat=jacket_trim), ap)
        if lbl == "Left":
            attach(add_torus("Watch", 0.050, 0.010, (s * 0.062, 0.046, -0.495), mat=metal), ap)
        attach(add_sphere(f"{lbl}Hand", 0.054, (s * 0.066, 0.058, -0.58), scale=(0.76, 0.92, 1.15), mat=skin), ap)

    # Articulated Legs (Hip pivots at ±0.112, 0, -0.02 inside PelvisPivot -> world z = 0.86)
    for lbl, s in [("Left", 1), ("Right", -1)]:
        lp = make_pivot(f"{lbl}LegPivot", (s * 0.112, 0, -0.02), pelvis_pivot)
        attach(add_cylinder(f"{lbl}Thigh", 0.094, 0.42, (0, 0, -0.21), verts=16, mat=pants), lp)
        attach(add_sphere(f"{lbl}Knee", 0.082, (0, 0.01, -0.41), mat=pants), lp)
        attach(add_cylinder(f"{lbl}Calf", 0.072, 0.37, (0, -0.01, -0.59), verts=16, mat=pants), lp)
        attach(add_torus(f"{lbl}Hem", 0.072, 0.014, (0, -0.01, -0.755), mat=jacket_trim), lp)
        attach(add_sphere(f"{lbl}ShoeUpper", 0.095, (0, 0.068, -0.785), scale=(0.86, 1.48, 0.62), mat=shoe_upper), lp)
        attach(add_cube(f"{lbl}ShoeAccent", 1.0, (0.148, 0.14, 0.04), (0, -0.01, -0.785), mat=jacket, bevel=0.015), lp)
        attach(add_cube(f"{lbl}ShoeSole", 1.0, (0.158, 0.285, 0.052), (0, 0.068, -0.832), mat=shoe_sole, bevel=0.018), lp)

    export_glb("character.glb")


def build_house_villa():
    """
    Real walk-in furnished modern villa!
    Blender frame: +Y = Front Porch & OPEN doorway (2.0m wide × 2.65m tall).
    Ground floor top = z 0.36, ceiling = z 3.76, roof peaks at z 6.45.
    Matches the exact solid wall colliders generated in packages/game-config/src/index.ts!
    """
    clear_scene()
    stucco = make_mat("Stucco", (0.88, 0.84, 0.78), metallic=0.0, roughness=0.82)
    interior = make_mat("IntWall", (0.93, 0.90, 0.85), metallic=0.0, roughness=0.88)
    stone = make_mat("Stone", (0.38, 0.40, 0.44), metallic=0.05, roughness=0.88)
    roof = make_mat("Terracotta", (0.58, 0.22, 0.14), metallic=0.04, roughness=0.66)
    wood = make_mat("Wood", (0.42, 0.27, 0.15), metallic=0.0, roughness=0.62)
    floor_tile = make_mat("FloorTile", (0.76, 0.67, 0.56), metallic=0.06, roughness=0.42)
    glass = make_mat("VillaGlass", (0.62, 0.82, 0.96), metallic=0.25, roughness=0.06, coat=1.0, alpha=0.34)
    trim = make_mat("WhiteTrim", (0.94, 0.93, 0.90), metallic=0.05, roughness=0.48)
    sofa_mat = make_mat("SofaFabric", (0.18, 0.30, 0.48), metallic=0.0, roughness=0.86)
    rug_mat = make_mat("Rug", (0.68, 0.54, 0.42), metallic=0.0, roughness=0.95)
    counter_mat = make_mat("Counter", (0.18, 0.20, 0.24), metallic=0.18, roughness=0.32)
    screen_mat = make_mat("TVScreen", (0.04, 0.06, 0.10), metallic=0.85, roughness=0.08, coat=1.0)
    lamp_glow = make_mat("CeilingLamp", (1.0, 0.90, 0.66), emission=(1.0, 0.86, 0.54), emission_strength=3.2)

    t = 0.32  # solid wall thickness
    wh = 3.40  # interior wall height (z = 0.36..3.76)
    wz = 0.36 + wh / 2

    # Solid stone foundation slab + interior hardwood/tile floor + front porch & step
    add_cube("Foundation", 1.0, (10.0, 8.0, 0.36), (0, 0, 0.18), mat=stone, bevel=0.04)
    add_cube("IntFloor", 1.0, (9.4, 7.4, 0.04), (0, 0, 0.38), mat=floor_tile)
    add_cube("Porch", 1.0, (4.2, 2.0, 0.34), (0, 5.0, 0.17), mat=stone, bevel=0.04)
    add_cube("PorchStep", 1.0, (2.6, 0.65, 0.18), (0, 6.22, 0.09), mat=stone, bevel=0.03)
    # Porch overhang + twin columns
    add_cube("PorchRoof", 1.0, (4.6, 2.2, 0.18), (0, 4.95, 3.35), mat=wood, bevel=0.03)
    for sx in (-1.95, 1.95):
        add_cylinder(f"PorchCol_{sx}", 0.13, 3.0, (sx, 5.75, 1.84), verts=12, mat=trim)

    # FRONT WALL (+Y = 3.84) with OPEN 2.2m walk-in doorway + window openings!
    add_cube("WallFrontL", 1.0, (3.74, t, wh), (-2.97, 3.84, wz), mat=stucco)
    add_cube("WallFrontR", 1.0, (3.74, t, wh), (2.97, 3.84, wz), mat=stucco)
    add_cube("WallFrontLintel", 1.0, (2.22, t, 0.72), (0, 3.84, 3.40), mat=stucco)
    # Open swung-in wooden door leaf + crisp trim frame
    add_cube("DoorFrameL", 1.0, (0.12, t + 0.08, 2.72), (-1.12, 3.84, 1.72), mat=trim)
    add_cube("DoorFrameR", 1.0, (0.12, t + 0.08, 2.72), (1.12, 3.84, 1.72), mat=trim)
    add_cube("DoorFrameT", 1.0, (2.36, t + 0.08, 0.14), (0, 3.84, 3.04), mat=trim)
    add_cube("OpenDoorLeaf", 1.0, (1.05, 0.07, 2.62), (-1.05, 3.22, 1.67), rot=(0, 0, -1.25), mat=wood, bevel=0.015)

    # BACK WALL (-Y = -3.84) with wide panoramic glass window
    add_cube("WallBackL", 1.0, (3.2, t, wh), (-3.24, -3.84, wz), mat=stucco)
    add_cube("WallBackR", 1.0, (3.2, t, wh), (3.24, -3.84, wz), mat=stucco)
    add_cube("WallBackBot", 1.0, (3.3, t, 0.95), (0, -3.84, 0.84), mat=stucco)
    add_cube("WallBackTop", 1.0, (3.3, t, 0.65), (0, -3.84, 3.44), mat=stucco)
    add_cube("BackWinGlass", 1.0, (3.28, 0.06, 1.82), (0, -3.84, 2.22), mat=glass)
    add_cube("BackWinFrame", 1.0, (0.10, t + 0.06, 1.85), (0, -3.84, 2.22), mat=trim)

    # LEFT & RIGHT SOLID WALLS (±X = ±4.84) with real see-through framed windows!
    for sx in (-1, 1):
        wx = sx * 4.84
        add_cube(f"WallSideF_{sx}", 1.0, (t, 2.6, wh), (wx, 2.54, wz), mat=stucco)
        add_cube(f"WallSideB_{sx}", 1.0, (t, 2.6, wh), (wx, -2.54, wz), mat=stucco)
        add_cube(f"WallSideBot_{sx}", 1.0, (t, 2.52, 0.95), (wx, 0, 0.84), mat=stucco)
        add_cube(f"WallSideTop_{sx}", 1.0, (t, 2.52, 0.65), (wx, 0, 3.44), mat=stucco)
        add_cube(f"SideWinGlass_{sx}", 1.0, (0.06, 2.48, 1.82), (wx, 0, 2.22), mat=glass)

    # Front exterior decorative window frames
    for wx in (-3.0, 3.0):
        add_cube(f"FrontWinFrame_{wx}", 1.0, (1.65, 0.14, 1.45), (wx, 4.02, 2.15), mat=trim, bevel=0.02)
        add_cube(f"FrontWinGlass_{wx}", 1.0, (1.42, 0.18, 1.22), (wx, 4.02, 2.15), mat=glass)

    # Interior ceiling slab + warm glowing pendant lamps
    add_cube("Ceiling", 1.0, (9.8, 7.8, 0.22), (0, 0, 3.84), mat=interior)
    for lx in (-2.2, 2.2):
        add_cylinder(f"LampRod_{lx}", 0.03, 0.45, (lx, 0.0, 3.55), verts=8, mat=counter_mat)
        add_sphere(f"LampShade_{lx}", 0.28, (lx, 0.0, 3.25), scale=(1.2, 1.2, 0.65), mat=lamp_glow)

    # Interior divider wall leaving wide central walkway
    add_cube("DividerWall", 1.0, (0.18, 2.8, 3.32), (0.85, -2.25, 2.04), mat=interior)

    # FURNISHED LIVING ROOM (west side)
    add_cube("Rug", 1.0, (3.2, 2.6, 0.03), (-2.55, 0.4, 0.415), mat=rug_mat)
    add_cube("SofaBase", 1.0, (2.4, 0.92, 0.42), (-2.6, -1.0, 0.61), mat=sofa_mat, bevel=0.06)
    add_cube("SofaBack", 1.0, (2.4, 0.24, 0.56), (-2.6, -1.36, 1.02), mat=sofa_mat, bevel=0.05)
    add_cube("SofaArmL", 1.0, (0.24, 0.92, 0.34), (-3.72, -1.0, 0.88), mat=sofa_mat, bevel=0.04)
    add_cube("SofaArmR", 1.0, (0.24, 0.92, 0.34), (-1.48, -1.0, 0.88), mat=sofa_mat, bevel=0.04)
    add_cube("CoffeeTable", 1.0, (1.35, 0.72, 0.42), (-2.6, 0.35, 0.61), mat=wood, bevel=0.03)
    add_cube("MediaConsole", 1.0, (2.1, 0.48, 0.56), (-2.6, 2.45, 0.68), mat=wood, bevel=0.03)
    add_cube("TV", 1.0, (1.65, 0.08, 0.92), (-2.6, 2.52, 1.48), mat=screen_mat, bevel=0.015)

    # FURNISHED KITCHEN & DINING (east side)
    add_cube("KitchenCounter", 1.0, (3.1, 0.76, 0.92), (2.95, -2.95, 0.86), mat=counter_mat, bevel=0.03)
    add_cube("KitchenIsland", 1.0, (2.2, 0.92, 0.92), (2.75, -0.75, 0.86), mat=trim, bevel=0.03)
    add_cube("IslandTop", 1.0, (2.3, 1.02, 0.08), (2.75, -0.75, 1.34), mat=wood, bevel=0.02)
    add_cube("Fridge", 1.0, (0.92, 0.82, 2.05), (4.15, -1.95, 1.42), mat=trim, bevel=0.04)
    add_cube("DiningTable", 1.0, (1.9, 1.1, 0.78), (2.8, 1.55, 0.79), mat=wood, bevel=0.03)
    for cx in (2.15, 3.45):
        for cy in (0.85, 2.25):
            add_cube(f"Chair_{cx}_{cy}", 1.0, (0.48, 0.48, 0.46), (cx, cy, 0.63), mat=sofa_mat, bevel=0.03)

    # Pitched Terracotta hipped roof with overhangs + stone chimney
    bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=8.1, radius2=1.0, depth=2.6, location=(0, 0, 5.25), rotation=(0, 0, math.pi / 4))
    r = bpy.context.active_object
    r.name = "Roof"
    r.scale = (1.04, 0.84, 1.0)
    bpy.ops.object.transform_apply(scale=True)
    assign_mat(r, roof)
    add_cube("Chimney", 1.0, (1.05, 1.05, 2.1), (2.8, -1.6, 5.85), mat=stone, bevel=0.05)
    export_glb("house_villa.glb")


def build_tower_modern():
    """Real-life architectural curtain-wall skyscraper with open lobby canopy, structural columns, sky terrace & rooftop helipad!"""
    clear_scene()
    glass = make_mat("TowerGlass", (0.08, 0.17, 0.29), metallic=0.88, roughness=0.12, coat=1.0)
    concrete = make_mat("Concrete", (0.42, 0.45, 0.50), metallic=0.15, roughness=0.68)
    steel = make_mat("Steel", (0.20, 0.24, 0.30), metallic=0.85, roughness=0.28)
    win_glow = make_mat("WinBand", (0.98, 0.88, 0.66), emission=(0.95, 0.82, 0.48), emission_strength=0.95)
    cyan = make_mat("CyanCrown", (0.13, 0.83, 0.93), emission=(0.13, 0.83, 0.93), emission_strength=2.8)
    heli_white = make_mat("HeliMark", (0.92, 0.94, 0.96), metallic=0.1, roughness=0.65)
    red_av = make_mat("AvRed", (1.0, 0.12, 0.14), emission=(1.0, 0.12, 0.14), emission_strength=4.5)

    # Grand double-height lobby podium + cantilevered steel entrance canopy & columns
    add_cube("LobbyFloor", 1.0, (22.0, 22.0, 0.6), (0, 0, 0.3), mat=concrete, bevel=0.12)
    add_cube("LobbyCore", 1.0, (16.5, 16.5, 5.6), (0, 0, 3.2), mat=glass, bevel=0.15)
    add_cube("LobbyRoof", 1.0, (21.6, 21.6, 1.0), (0, 0, 6.2), mat=concrete, bevel=0.14)
    add_cube("Canopy", 1.0, (10.5, 4.4, 0.42), (0, 11.4, 4.5), mat=steel, bevel=0.06)
    for sx in (-9.6, -4.8, 4.8, 9.6):
        add_cylinder(f"LobbyColF_{sx}", 0.48, 5.6, (sx, 9.6, 3.2), verts=14, mat=concrete)
        add_cylinder(f"LobbyColB_{sx}", 0.48, 5.6, (sx, -9.6, 3.2), verts=14, mat=concrete)

    # Lower glass shaft with structural corner concrete fins & floor spandrel bands
    add_cube("Tier1Core", 1.0, (16.6, 16.6, 26.0), (0, 0, 19.6), mat=glass, bevel=0.25)
    for sx in (-8.3, 8.3):
        for sy in (-8.3, 8.3):
            add_cube(f"CornerCol_{sx}_{sy}", 1.0, (1.15, 1.15, 26.4), (sx, sy, 19.6), mat=concrete, bevel=0.12)
    for z in range(10, 33, 4):
        add_cube(f"Spandrel1_{z}", 1.0, (17.1, 17.1, 0.55), (0, 0, z), mat=win_glow if z % 8 == 2 else steel)
    # Sky-garden setback terrace + upper shaft
    add_cube("TerraceSlab", 1.0, (18.2, 18.2, 0.9), (0, 0, 32.8), mat=concrete, bevel=0.14)
    add_cube("TerraceRail", 1.0, (17.9, 17.9, 0.45), (0, 0, 33.4), mat=cyan)
    add_cube("Tier2Core", 1.0, (12.8, 12.8, 15.0), (0, 0, 40.6), mat=glass, bevel=0.22)
    for z in range(36, 48, 4):
        add_cube(f"Spandrel2_{z}", 1.0, (13.3, 13.3, 0.5), (0, 0, z), mat=win_glow if z % 8 == 0 else steel)
    # Mechanical penthouse + chiller units + rooftop helipad 'H' ring
    add_cube("RoofDeck", 1.0, (13.8, 13.8, 0.8), (0, 0, 48.2), mat=concrete, bevel=0.1)
    add_cube("RoofCrown", 1.0, (14.0, 14.0, 0.45), (0, 0, 48.8), mat=cyan)
    add_cube("MechPenthouse", 1.0, (4.8, 4.2, 3.2), (-3.8, -3.6, 50.1), mat=steel, bevel=0.12)
    add_cube("ChillerA", 1.0, (2.2, 1.6, 1.4), (3.8, -4.0, 49.3), mat=concrete, bevel=0.08)
    add_torus("HeliPadRing", 3.6, 0.22, (1.4, 1.4, 48.66), major_seg=28, minor_seg=8, mat=heli_white)
    add_cube("HeliH_L", 1.0, (0.45, 2.8, 0.08), (0.3, 1.4, 48.66), mat=heli_white)
    add_cube("HeliH_R", 1.0, (0.45, 2.8, 0.08), (2.5, 1.4, 48.66), mat=heli_white)
    add_cube("HeliH_C", 1.0, (2.2, 0.45, 0.08), (1.4, 1.4, 48.66), mat=heli_white)
    add_cylinder("Spire", 0.34, 11.5, (-3.8, -3.6, 57.0), verts=12, mat=steel)
    add_sphere("AvBeacon", 0.55, (-3.8, -3.6, 62.9), mat=red_av)
    export_glb("tower_modern.glb")


def build_speedboat():
    """Sculpted V-hull fiberglass speedboat with cockpit seating, curved windshield & twin outboard motors!"""
    clear_scene()
    hull_paint = make_mat("BoatPaint", (0.04, 0.58, 0.92), metallic=0.78, roughness=0.18, coat=1.0)
    deck_white = make_mat("DeckWhite", (0.94, 0.96, 0.98), metallic=0.12, roughness=0.28, coat=0.75)
    teak = make_mat("Teak", (0.56, 0.36, 0.18), metallic=0.0, roughness=0.68)
    glass = make_mat("BoatGlass", (0.06, 0.14, 0.24), metallic=0.88, roughness=0.06, coat=1.0, alpha=0.68)
    chrome = make_mat("Chrome", (0.86, 0.89, 0.94), metallic=0.96, roughness=0.14)
    seat = make_mat("SeatLeather", (0.14, 0.17, 0.22), metallic=0.05, roughness=0.58)
    motor_mat = make_mat("Outboard", (0.08, 0.09, 0.12), metallic=0.58, roughness=0.34)
    cyan = make_mat("BoatGlow", (0.13, 0.83, 0.93), emission=(0.13, 0.83, 0.93), emission_strength=2.8)
    red_nav = make_mat("RedNav", (1, 0.1, 0.1), emission=(1, 0.1, 0.1), emission_strength=4.2)
    grn_nav = make_mat("GrnNav", (0.1, 1, 0.3), emission=(0.1, 1, 0.3), emission_strength=4.2)

    def v_ring(w_top, w_bot, z_keel, z_chine, z_deck):
        return [
            (0.0, z_keel),
            (w_bot, z_chine),
            (w_top, z_deck),
            (w_top * 0.86, z_deck + 0.06),
            (0.0, z_deck + 0.09),
            (-w_top * 0.86, z_deck + 0.06),
            (-w_top, z_deck),
            (-w_bot, z_chine),
        ]

    # Forward = +Y in Blender
    hull_stations = [
        (-3.2, v_ring(1.08, 0.92, -0.25, 0.06, 0.82)),
        (-1.6, v_ring(1.18, 0.96, -0.32, 0.02, 0.88)),
        (0.2,  v_ring(1.16, 0.90, -0.30, 0.04, 0.94)),
        (1.9,  v_ring(0.86, 0.54, -0.18, 0.14, 1.02)),
        (3.0,  v_ring(0.38, 0.18, 0.08, 0.36, 1.06)),
        (3.55, v_ring(0.06, 0.04, 0.62, 0.78, 1.04)),
    ]
    create_loft_mesh("BoatHull", hull_stations, hull_paint, subsurf_levels=2)
    # Teak cockpit floor & rear swim deck
    add_cube("CockpitDeck", 1.0, (1.92, 3.6, 0.10), (0, -0.95, 0.86), mat=teak, bevel=0.03)
    add_cube("SwimPlatform", 1.0, (2.05, 0.75, 0.12), (0, -3.45, 0.42), mat=teak, bevel=0.03)
    # Crisp white upper gunwale trim + cyan hull stripe
    for s in (-1, 1):
        add_cube(f"Gunwale_{s}", 1.0, (0.14, 4.4, 0.14), (s * 1.08, -0.45, 0.94), mat=deck_white, bevel=0.04)
        add_cube(f"Stripe_{s}", 1.0, (0.06, 4.2, 0.08), (s * 1.15, -0.35, 0.68), mat=cyan)
        add_cylinder(f"BowRail_{s}", 0.03, 2.35, (s * 0.52, 2.05, 1.14), rot=(math.pi / 2 + 0.05, 0, s * -0.28), verts=10, mat=chrome)
    # Wrap-around tinted windshield & dashboard console
    add_cube("Dash", 1.0, (1.68, 0.58, 0.42), (0, 0.82, 1.08), mat=deck_white, bevel=0.05)
    add_cube("Windshield", 1.0, (1.72, 0.78, 0.52), (0, 0.78, 1.38), rot=(-0.56, 0, 0), mat=glass, bevel=0.04)
    add_torus("Wheel", 0.20, 0.03, (0.42, 0.52, 1.24), rot=(0.48, 0, 0), mat=chrome)
    # Captain chairs + rear stern lounge bench
    for sx in (-0.42, 0.42):
        add_cube(f"SeatBase_{sx}", 1.0, (0.56, 0.52, 0.34), (sx, -0.22, 1.06), mat=seat, bevel=0.05)
        add_cube(f"SeatBack_{sx}", 1.0, (0.56, 0.16, 0.56), (sx, -0.46, 1.40), rot=(0.14, 0, 0), mat=seat, bevel=0.04)
    add_cube("RearBench", 1.0, (1.82, 0.68, 0.38), (0, -2.35, 1.08), mat=seat, bevel=0.06)
    add_cube("RearBenchBack", 1.0, (1.82, 0.20, 0.50), (0, -2.72, 1.38), mat=seat, bevel=0.05)
    # Twin outboard engines
    for sx in (-0.44, 0.44):
        add_cube(f"MotorHead_{sx}", 1.0, (0.38, 0.52, 0.58), (sx, -3.45, 0.96), mat=motor_mat, bevel=0.05)
        add_cube(f"MotorLeg_{sx}", 1.0, (0.14, 0.26, 0.78), (sx, -3.52, 0.36), mat=motor_mat, bevel=0.02)
    add_sphere("NavRed", 0.075, (-0.75, 2.15, 1.08), mat=red_nav)
    add_sphere("NavGrn", 0.075, (0.75, 2.15, 1.08), mat=grn_nav)
    export_glb("speedboat.glb")


def build_pine_tree():
    clear_scene()
    bark = make_mat("Bark", (0.24, 0.15, 0.09), roughness=0.95)
    needles_dark = make_mat("PineDark", (0.05, 0.20, 0.10), roughness=0.86)
    needles_mid = make_mat("PineMid", (0.09, 0.28, 0.13), roughness=0.82)
    needles_tip = make_mat("PineTip", (0.14, 0.36, 0.15), roughness=0.78)
    mats = [needles_dark, needles_mid, needles_tip]

    # Tapered organic trunk with flared root base
    bpy.ops.mesh.primitive_cone_add(vertices=10, radius1=0.56, radius2=0.14, depth=10.8, location=(0, 0, 5.4))
    trunk = bpy.context.active_object
    trunk.name = "Trunk"
    assign_mat(trunk, bark)
    smooth(trunk)

    # Multi-layered radiating conifer branch clusters (realistic irregular silhouette!)
    tiers = [
        (3.0, 2.9, 6),
        (4.3, 2.65, 7),
        (5.6, 2.35, 6),
        (6.8, 1.98, 6),
        (8.0, 1.60, 5),
        (9.1, 1.24, 5),
        (10.1, 0.85, 4),
    ]
    for ti, (z, spread, branches) in enumerate(tiers):
        for bi in range(branches):
            a = (bi / branches) * math.pi * 2.0 + ti * 0.65
            rad = spread * (0.68 + 0.18 * math.sin(bi * 2.7 + ti * 1.9))
            bx = math.cos(a) * rad * 0.56
            by = math.sin(a) * rad * 0.56
            bz = z - 0.18 * (bi % 2)
            m = mats[(ti + bi) % len(mats)]
            bough = add_sphere(
                f"Bough_{ti}_{bi}",
                0.78,
                (bx, by, bz),
                scale=(spread * 0.42, 0.72, 0.42),
                segs=9,
                rings=6,
                mat=m,
                rot=(0.18, 0.24, a),
            )
            # Small outer drooping needle tip for jagged conifer silhouette
            if ti < 5:
                add_sphere(
                    f"Tip_{ti}_{bi}",
                    0.46,
                    (math.cos(a) * rad * 0.92, math.sin(a) * rad * 0.92, bz - 0.28),
                    scale=(1.25, 0.65, 0.42),
                    segs=7,
                    rings=5,
                    mat=needles_tip if bi % 2 == 0 else needles_mid,
                    rot=(0.12, 0.35, a),
                )
    # Tapered natural leader crown tuft
    add_sphere("CrownPeak", 0.55, (0, 0, 11.2), scale=(0.68, 0.68, 1.65), segs=9, rings=6, mat=needles_tip)
    export_glb("pine_tree.glb")


def build_palm_tree():
    clear_scene()
    bark = make_mat("PalmBark", (0.38, 0.26, 0.15), roughness=0.93)
    leaf_a = make_mat("PalmLeafA", (0.12, 0.42, 0.14), roughness=0.72)
    leaf_b = make_mat("PalmLeafB", (0.19, 0.50, 0.17), roughness=0.68)
    coconut = make_mat("Coconut", (0.28, 0.16, 0.08), roughness=0.82)

    # Gracefully curved ringed trunk with flared base
    segs = 11
    cx, cy, cz = 0.0, 0.0, 0.0
    for i in range(segs):
        t = i / segs
        nx = math.sin(t * 1.45) * 1.55
        ny = math.cos(t * 1.1) * 0.22 - 0.22
        nz = (i + 1) * 0.88
        r1 = 0.34 * (1 - t * 0.46) + (0.10 if i == 0 else 0.0)
        r2 = 0.30 * (1 - t * 0.46)
        bpy.ops.mesh.primitive_cone_add(
            vertices=10,
            radius1=r1,
            radius2=r2,
            depth=0.96,
            location=((cx + nx) * 0.5, (cy + ny) * 0.5, (cz + nz) * 0.5),
            rotation=(-(ny - cy) * 0.6, (nx - cx) * 0.7, 0),
        )
        seg = bpy.context.active_object
        seg.name = f"TrunkSeg_{i}"
        assign_mat(seg, bark)
        smooth(seg)
        cx, cy, cz = nx, ny, nz

    # Cluster of 4 coconuts tucked under the crown
    for i in range(4):
        a = (i / 4.0) * math.pi * 2.0
        add_sphere(f"Coconut_{i}", 0.17, (cx + math.cos(a) * 0.24, cy + math.sin(a) * 0.24, cz - 0.15), segs=9, rings=6, mat=coconut)

    # 10 arched multi-segment feathered palm fronds drooping gracefully!
    for i in range(10):
        a = (i / 10.0) * math.pi * 2.0
        lift = 0.55 if i % 2 == 0 else 0.22
        dx = math.cos(a)
        dy = math.sin(a)
        m = leaf_a if i % 2 == 0 else leaf_b
        # 4 overlapping arched leaf ribbons forming a curved frond spine
        pts = [
            (0.85, lift + 0.35, 0.85, 0.38),
            (1.95, lift + 0.52, 1.05, 0.54),
            (3.05, lift + 0.10, 0.95, 0.46),
            (3.95, lift - 0.65, 0.75, 0.28),
        ]
        for si, (dist, dz, sx, sy) in enumerate(pts):
            add_sphere(
                f"Frond_{i}_{si}",
                0.72,
                (cx + dx * dist, cy + dy * dist, cz + dz),
                scale=(sx, sy, 0.09),
                segs=7,
                rings=5,
                mat=m,
                rot=(0.0, 0.12 - si * 0.24, a),
            )
    export_glb("palm_tree.glb")


if __name__ == "__main__":
    print("=== LIFEVERSE Blender 5.3 Asset Pipeline ===")
    build_supercar()
    build_suv()
    build_sportbike()
    build_helicopter()
    build_character()
    build_house_villa()
    build_tower_modern()
    build_speedboat()
    build_pine_tree()
    build_palm_tree()
    print("=== ALL GLB ASSETS EXPORTED SUCCESSFULLY ===")
