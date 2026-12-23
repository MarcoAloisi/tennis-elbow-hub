"""Models the tennis court shown on the site, with ITF measures, and bakes its light.

    blender -b --factory-startup -P court.py -- textures [hard,hard-base,clay,grass,indoor]
    blender -b --factory-startup -P court.py -- layers      gravel and asphalt under the slab
    blender -b --factory-startup -P court.py -- props       net, chair, benches and floodlights
    node pack.mjs                                           writes them into the frontend

Blender 5.3 with an OptiX GPU. Everything is generated here: no third-party models or textures.
Axes: x = length (player 1 on the left), y = width, z = up. Metres."""
import math
import os
import sys

import bpy
import numpy as np

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "out")
os.makedirs(OUT, exist_ok=True)
args = sys.argv[sys.argv.index("--") + 1 :]
mode = args[0]
surfaces = args[1].split(",") if len(args) > 1 else ["hard", "hard-base", "clay", "grass", "indoor"]

# 23.77 x 10.97 m (doubles), 8.23 (singles), service line 6.40 from the net. The slab is 32 x 16.
SLAB_L, SLAB_W = 32.0, 16.0
BASELINE, DOUBLES, SINGLES, SERVICE = 23.77 / 2, 10.97 / 2, 8.23 / 2, 6.40
NET_POST = DOUBLES + 0.914
W, H = 4096, 2048
rng = np.random.default_rng(4)


# --- court colour ---
def linear(hex_color):
    c = np.array([int(hex_color[i : i + 2], 16) for i in (1, 3, 5)]) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def noise(nx, ny):
    """Smooth noise: a random grid enlarged with cosine interpolation."""
    g = rng.random((ny + 2, nx + 2))
    x, y = np.linspace(0, nx, W, endpoint=False), np.linspace(0, ny, H, endpoint=False)
    xi, yi = x.astype(int), y.astype(int)
    fx = (1 - np.cos((x - xi) * np.pi)) / 2
    fy = ((1 - np.cos((y - yi) * np.pi)) / 2)[:, None]
    a = g[np.ix_(yi, xi)] * (1 - fx) + g[np.ix_(yi, xi + 1)] * fx
    b = g[np.ix_(yi + 1, xi)] * (1 - fx) + g[np.ix_(yi + 1, xi + 1)] * fx
    return a * (1 - fy) + b * fy


X = (np.linspace(0, 1, W, endpoint=False) + 0.5 / W - 0.5)[None, :] * SLAB_L
Y = (np.linspace(0, 1, H, endpoint=False) + 0.5 / H - 0.5)[:, None] * SLAB_W
PIXEL = SLAB_L / W


def stripe(distance, width):
    """1 inside the line, with a one-pixel soft edge."""
    return np.clip((width / 2 - np.abs(distance)) / PIXEL + 0.5, 0, 1)


def rect(x0, x1, y0, y1):
    def inside(v, a, b):
        return np.clip((v - a) / PIXEL + 0.5, 0, 1) * np.clip((b - v) / PIXEL + 0.5, 0, 1)

    return inside(X, x0, x1) * inside(Y, y0, y1)


def court_lines():
    whole = rect(-BASELINE, BASELINE, -DOUBLES, DOUBLES)
    m = stripe(Y, 0.06) * rect(-SERVICE, SERVICE, -1, 1)
    for s in (-1, 1):
        m = np.maximum(m, stripe(X - s * (BASELINE - 0.05), 0.10) * whole)
        for y in (DOUBLES, SINGLES):
            m = np.maximum(m, stripe(Y - s * (y - 0.025), 0.06) * whole)
        m = np.maximum(m, stripe(X - s * SERVICE, 0.06) * rect(-BASELINE, BASELINE, -SINGLES, SINGLES))
        m = np.maximum(m, stripe(Y, 0.06) * rect(*sorted((s * BASELINE, s * (BASELINE - 0.2))), -1, 1))
    return m


def wear():
    """Where players step: behind each baseline and a little in midcourt."""
    d = sum(np.exp(-(((X - s * (BASELINE + 0.5)) / 1.3) ** 2) - (Y / 3.2) ** 2) for s in (-1, 1))
    mid = sum(np.exp(-(((X - s * 8) / 3) ** 2) - (Y / 3.5) ** 2) for s in (-1, 1))
    return np.clip(d + 0.25 * mid, 0, 1)


def albedo(surface, with_lines=True):
    fine = noise(1400, 700)
    medium = 0.5 * noise(210, 105) + 0.3 * noise(90, 300) + 0.2 * noise(900, 450)
    coarse = noise(26, 13)
    inside = rect(-BASELINE, BASELINE, -DOUBLES, DOUBLES)[..., None]
    worn = wear()

    def mix(a, b, m):
        return a * (1 - m) + b * m

    if surface == "hard":
        c = mix(linear("#1F6B57"), linear("#2F6FB5"), inside) * (0.88 + 0.10 * fine + 0.10 * coarse)[..., None]
        c = mix(c, c * 0.72, (worn * (medium > 0.55))[..., None] * 0.5)
    elif surface == "clay":
        brushed = noise(40, 900)
        c = mix(linear("#A8502C"), linear("#BF5F34"), inside)
        c = c * (0.78 + 0.16 * fine + 0.12 * coarse + 0.14 * brushed)[..., None]
        dust = linear("#D98A5C") * (0.8 + 0.3 * fine)[..., None]
        c = mix(c, dust, (worn * np.clip(medium * 2 - 0.7, 0, 1))[..., None] * 0.75)
    elif surface == "grass":
        mown = (np.sin((X + 100) / 1.83 * np.pi) > 0) * 1.0
        c = mix(linear("#3E7A33"), linear("#5B9A45"), (mown * np.ones_like(Y))[..., None])
        c = c * (0.62 + 0.55 * fine + 0.15 * coarse)[..., None]
        soil = linear("#A58E57") * (0.75 + 0.4 * fine)[..., None]
        c = mix(c, soil, (np.clip(worn * 1.5, 0, 1) * np.clip(medium * 1.6 - 0.25, 0, 1))[..., None] * 0.85)
    else:
        c = mix(linear("#8C6F2C"), linear("#2B4650"), inside) * (0.90 + 0.08 * fine + 0.06 * coarse)[..., None]
    if not with_lines:
        return c
    rubbed = 0.35 * worn * (medium > 0.5) if surface in ("clay", "grass") else 0
    return mix(c, linear("#F4F3EA") * (0.92 + 0.08 * fine)[..., None], (court_lines() * (1 - rubbed))[..., None])


def save_png(name, rgb):
    h, w = rgb.shape[:2]
    image = bpy.data.images.new(name, w, h)
    image.pixels.foreach_set(np.dstack([rgb, np.ones((h, w))]).astype(np.float32).ravel())
    image.filepath_raw = os.path.join(OUT, name + ".png")
    image.file_format = "PNG"
    image.save()


# --- scene ---
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
cycles = bpy.context.preferences.addons["cycles"].preferences
cycles.compute_device_type = "OPTIX"
cycles.get_devices()
for device in cycles.devices:
    device.use = device.type == "OPTIX"
scene.cycles.device = "GPU"
scene.view_settings.view_transform = "Standard"
scene.world = bpy.data.worlds.new("world")
scene.world.use_nodes = True
background = scene.world.node_tree.nodes["Background"]
background.inputs[0].default_value = (0.35, 0.5, 0.6, 1)
background.inputs[1].default_value = 0.10


def material(name, color, roughness=0.7, emission=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    shader = m.node_tree.nodes["Principled BSDF"]
    rgba = (*linear(color), 1)
    shader.inputs["Base Color"].default_value = rgba
    shader.inputs["Roughness"].default_value = roughness
    if emission:
        shader.inputs["Emission Color"].default_value = rgba
        shader.inputs["Emission Strength"].default_value = emission
    return m


WHITE = material("white", "#F2F2EC")
STEEL = material("steel", "#7E8A86", roughness=0.4)
DARK = material("dark", "#26332E")
GREEN = material("green", "#2C5B49")
LAMP = material("lamp", "#FFFBE8", emission=6)
props = []


def box(x, y, z, sx, sy, sz, m, rotation=(0, 0, 0), bevel=0.012):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z), rotation=rotation)
    o = bpy.context.object
    o.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel and min(sx, sy, sz) > bevel * 3:
        b = o.modifiers.new("bevel", "BEVEL")
        b.width, b.segments = bevel, 1
        bpy.ops.object.modifier_apply(modifier="bevel")
    o.data.materials.append(m)
    props.append(o)
    return o


def cylinder(x, y, z, radius, height, m, vertices=12):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=height, location=(x, y, z))
    bpy.context.object.data.materials.append(m)
    props.append(bpy.context.object)


def join(start, name):
    """Joins the props added since `start` into one. The site finds it by this name."""
    group = props[start:]
    bpy.ops.object.select_all(action="DESELECT")
    for o in group:
        o.select_set(True)
    bpy.context.view_layer.objects.active = group[0]
    bpy.ops.object.join()
    group[0].name = name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    del props[start + 1 :]


def build_props():
    for s in (-1, 1):
        cylinder(0, s * NET_POST, 0.55, 0.05, 1.10, STEEL)
        cylinder(0, s * NET_POST, 1.11, 0.06, 0.03, STEEL)
    join(0, "posts")

    # Net band: 1.07 m at the posts and 0.914 in the centre.
    start, segments = len(props), 24
    for i in range(segments):
        y0, y1 = (-NET_POST + 2 * NET_POST * (i + k) / segments for k in (0, 1))
        z0, z1 = (0.914 + (1.07 - 0.914) * (abs(y) / NET_POST) ** 1.4 for y in (y0, y1))
        o = box(0, (y0 + y1) / 2, (z0 + z1) / 2 - 0.03, 0.035, y1 - y0 + 0.01, 0.075, WHITE, bevel=0)
        o.rotation_euler.x = math.atan2(z1 - z0, y1 - y0)
    box(0, 0, 0.45, 0.02, 0.06, 0.90, WHITE, bevel=0)
    join(start, "band")

    # Umpire chair, on the far side.
    start, y = len(props), NET_POST + 0.85
    for sx in (-1, 1):
        for sy in (-1, 1):
            box(sx * 0.38, y + sy * 0.32, 0.95, 0.05, 0.05, 1.9, GREEN, rotation=(sy * 0.07, -sx * 0.07, 0))
    for z in (0.4, 0.8, 1.2, 1.6):
        box(0, y - 0.36, z, 0.72, 0.05, 0.04, GREEN)
    box(0, y, 1.92, 0.8, 0.7, 0.07, GREEN)
    box(0, y + 0.3, 2.32, 0.72, 0.06, 0.75, GREEN)
    for sx in (-1, 1):
        box(sx * 0.38, y, 2.18, 0.06, 0.6, 0.05, GREEN)
    cylinder(0, y + 0.35, 3.0, 0.025, 1.3, STEEL, 8)
    bpy.ops.mesh.primitive_cone_add(vertices=10, radius1=1.05, depth=0.38, location=(0, y + 0.1, 3.7))
    bpy.context.object.data.materials.append(WHITE)
    props.append(bpy.context.object)
    join(start, "chair")

    start = len(props)
    for sx in (-1, 1):
        box(sx * 3.1, NET_POST + 0.75, 0.45, 2.2, 0.5, 0.06, WHITE)
        box(sx * 3.1, NET_POST + 1.0, 0.78, 2.2, 0.05, 0.4, WHITE)
        for k in (-0.9, 0.9):
            box(sx * 3.1 + k, NET_POST + 0.75, 0.21, 0.06, 0.45, 0.42, STEEL)
    join(start, "benches")

    start = len(props)
    for sx in (-1, 1):
        cylinder(sx * 15.3, SLAB_W / 2 - 0.5, 4.6, 0.11, 9.2, STEEL, 10)
        box(sx * 15.3, SLAB_W / 2 - 0.65, 9.3, 3.0, 0.18, 1.25, DARK)
    join(start, "masts")

    start = len(props)
    for sx in (-1, 1):
        for i in range(5):
            for j in range(2):
                box(sx * 15.3 - 1.16 + i * 0.58, SLAB_W / 2 - 0.77, 9.02 + j * 0.56, 0.46, 0.08, 0.44, LAMP, bevel=0)
    join(start, "lamps")


def add_lights():
    for x in (-13.6, 13.6):
        for y, energy in ((SLAB_W / 2 + 0.2, 2300), (-SLAB_W / 2 - 2, 1700)):
            lamp = bpy.data.lights.new("floodlight", "AREA")
            lamp.energy, lamp.size, lamp.color = energy, 2.6, (1, 0.97, 0.9)
            o = bpy.data.objects.new("floodlight", lamp)
            scene.collection.objects.link(o)
            o.location = (x, y, 10)
            d = np.array([x * 0.45, 0, 0]) - np.array(o.location)
            o.rotation_euler = (math.acos(-d[2] / np.linalg.norm(d)), 0, math.atan2(d[1], d[0]) - math.pi / 2)


def add_floor(surface):
    """`hard-base` is a hard court without its lines."""
    kind = surface.split("-")[0]
    color = albedo(kind, with_lines="-" not in surface)
    bpy.ops.mesh.primitive_plane_add(size=1)
    o = bpy.context.object
    o.scale = (SLAB_L, SLAB_W, 1)
    bpy.ops.object.transform_apply(scale=True)
    image = bpy.data.images.new("albedo", W, H, float_buffer=True)
    image.colorspace_settings.name = "Linear Rec.709"
    image.pixels.foreach_set(np.dstack([color, np.ones((H, W))]).astype(np.float32).ravel())
    image.update()
    m = bpy.data.materials.new(surface)
    m.use_nodes = True
    tree = m.node_tree
    shader = tree.nodes["Principled BSDF"]
    texture = tree.nodes.new("ShaderNodeTexImage")
    texture.image = image
    tree.links.new(texture.outputs[0], shader.inputs["Base Color"])
    shader.inputs["Roughness"].default_value = {"hard": 0.6, "indoor": 0.45}.get(kind, 0.95)
    shader.inputs["Specular IOR Level"].default_value = 0.2
    o.data.materials.append(m)
    return o, color


def select(o):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def bake_texture(surface):
    """Bakes only the light, small, and multiplies it by the colour: no grain, and sharp lines."""
    w, h = 1024, 512
    o, color = add_floor(surface)
    image = bpy.data.images.new("light", w, h, float_buffer=True)
    image.colorspace_settings.name = "Linear Rec.709"
    tree = o.data.materials[0].node_tree
    node = tree.nodes.new("ShaderNodeTexImage")
    node.image = image
    tree.nodes.active = node
    select(o)
    scene.cycles.samples, scene.cycles.use_denoising = 96, False
    scene.render.bake.use_pass_color = False
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, margin=4)
    light = np.empty(w * h * 4, np.float32)
    image.pixels.foreach_get(light)
    light = light.reshape(h, w, 4)[..., :3]
    for _ in range(2):
        p = np.pad(light, ((1, 1), (1, 1), (0, 0)), "edge")
        light = (p[2:, 1:-1] + p[:-2, 1:-1] + p[1:-1, 2:] + p[1:-1, :-2] + light * 2) / 6

    yi = np.clip((np.arange(H) + 0.5) / 4 - 0.5, 0, h - 1.001)
    xi = np.clip((np.arange(W) + 0.5) / 4 - 0.5, 0, w - 1.001)
    y0, x0 = yi.astype(int), xi.astype(int)
    fy, fx = (yi - y0)[:, None, None], (xi - x0)[None, :, None]
    top = light[np.ix_(y0, x0)] * (1 - fx) + light[np.ix_(y0, x0 + 1)] * fx
    bottom = light[np.ix_(y0 + 1, x0)] * (1 - fx) + light[np.ix_(y0 + 1, x0 + 1)] * fx
    rgb = np.clip(color * (top * (1 - fy) + bottom * fy) * 0.50, 0, 1)
    save_png(surface, np.where(rgb <= 0.0031308, rgb * 12.92, 1.055 * rgb ** (1 / 2.4) - 0.055))
    bpy.data.objects.remove(o)


def make_layers():
    """Gravel (cells around random points) and asphalt (speckle), seen on the sides of the slab."""
    w, h, n = 1024, 512, 64
    gx, gy, tones = (rng.random((n // 2 + 2, n + 2)) for _ in range(3))
    y, x = np.mgrid[0:h, 0:w]
    u, v = x / w * n, y / h * n / 2
    near, second, tone = np.full((h, w), 9.0), np.full((h, w), 9.0), np.zeros((h, w))
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            a = np.clip(v.astype(int) + dy, 0, n // 2 + 1)
            b = np.clip(u.astype(int) + dx, 0, n + 1)
            d = np.hypot(b + gx[a, b] - u, a + gy[a, b] - v)
            closer = d < near
            second = np.where(closer, near, np.minimum(second, d))
            tone = np.where(closer, tones[a, b], tone)
            near = np.minimum(near, d)
    stone = 0.35 + 0.65 * np.clip((second - near) * 5, 0, 1)
    save_png("gravel", np.clip(np.array([0.52, 0.50, 0.46]) * ((0.55 + 0.55 * tone) * stone)[..., None], 0, 1))
    save_png("asphalt", np.clip(np.array([0.17, 0.18, 0.19]) * (0.75 + 0.6 * rng.random((h, w)) ** 3)[..., None], 0, 1))


def bake_props():
    add_floor("hard")  # its colour bounces onto the props
    scene.cycles.samples = 64
    scene.render.bake.target = "VERTEX_COLORS"
    for o in props:
        o.data.color_attributes.active_color = o.data.color_attributes.new("Col", "FLOAT_COLOR", "CORNER")
        select(o)
        bpy.ops.object.bake(type="COMBINED")
        # One material that only shows the baked colour.
        m = bpy.data.materials.new("baked_" + o.name)
        m.use_nodes = True
        node = m.node_tree.nodes.new("ShaderNodeVertexColor")
        node.layer_name = "Col"
        m.node_tree.links.new(node.outputs[0], m.node_tree.nodes["Principled BSDF"].inputs["Base Color"])
        o.data.materials.clear()
        o.data.materials.append(m)
        if o.data.uv_layers:
            o.data.uv_layers.remove(o.data.uv_layers[0])
    bpy.ops.object.select_all(action="DESELECT")
    for o in props:
        o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(OUT, "props.glb"),
        use_selection=True,
        export_format="GLB",
        export_normals=False,
        export_texcoords=False,
        export_vertex_color="ACTIVE",
        export_yup=True,
        export_materials="EXPORT",
    )


if mode == "layers":
    make_layers()
else:
    build_props()  # they cast shadows on the court
    add_lights()
    if mode == "props":
        bake_props()
    else:
        for name in surfaces:
            bake_texture(name)
