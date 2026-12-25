# SPDX-License-Identifier: GPL-3.0-or-later
"""Simulacao de tecido no Blender: a roupa nasce ajustada ao corpo em repouso e
acompanha o corpo ate a pose, criando dobras de verdade."""
import struct, tempfile, os
import bpy
import numpy as np

S = .1  # decimetro -> metro


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def add_mesh(name, v, faces):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(p) for p in v], [], [tuple(int(i) for i in f) for f in faces])
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def write_pc2(path, frames):
    n = len(frames[0])
    with open(path, 'wb') as f:
        f.write(struct.pack('<12siiffi', b'POINTCACHE2\0', 1, n, 1., 1., len(frames)))
        for p in frames:
            f.write(np.asarray(p, '<f4').tobytes())


def follow(ob, frames, name):
    path = os.path.join(tempfile.gettempdir(), f'{name}.pc2')
    write_pc2(path, frames)
    m = ob.modifiers.new('cache', 'MESH_CACHE')
    m.cache_format = 'PC2'
    m.filepath = path
    m.frame_start = 1
    m.play_mode = 'SCENE'
    m.interpolation = 'NONE'
    m.forward_axis, m.up_axis = 'POS_Y', 'POS_Z'
    return m


def simulate(body_frames, body_faces, cloth_frames, cloth_faces, pins, settle=30, grow=.05, mass=.35, tension=12, bend=1.2,
             distance=.012, self_distance=.008, quality=7, gravity=(0, -9.8, 0), damping=5, air=1., friction=12, extra=None, log=True):
    """Frames em decimetros, eixo y para cima. Devolve os vertices finais da roupa."""
    reset()
    sc = bpy.context.scene
    total = len(body_frames) + settle
    hold = lambda fr: [p * S for p in fr] + [fr[-1] * S] * settle
    sc.frame_start, sc.frame_end = 1, total
    sc.gravity = gravity
    body = add_mesh('corpo', body_frames[0] * S, body_faces)
    follow(body, hold(body_frames), 'corpo')
    body.modifiers.new('colisao', 'COLLISION')
    body.collision.thickness_outer = .006
    body.collision.cloth_friction = friction
    for k, (v, f) in enumerate(extra or []):
        o = add_mesh(f'extra{k}', v * S, f)
        o.modifiers.new('colisao', 'COLLISION')
        o.collision.thickness_outer = .004
    cloth = add_mesh('roupa', cloth_frames[0] * S, cloth_faces)
    follow(cloth, hold(cloth_frames), 'roupa')
    g = cloth.vertex_groups.new(name='pin')
    for i, w in enumerate(pins):
        if w > 0:
            g.add([i], float(w), 'REPLACE')
    m = cloth.modifiers.new('tecido', 'CLOTH')
    c = m.settings
    c.quality = quality
    c.mass = mass
    c.tension_stiffness = c.compression_stiffness = tension
    c.shear_stiffness = tension * .5
    c.bending_stiffness = bend
    c.tension_damping = c.compression_damping = damping
    c.shear_damping = damping
    c.air_damping = air
    c.vertex_group_mass = 'pin'
    c.pin_stiffness = 1.
    c.shrink_min = -grow
    k = m.collision_settings
    k.distance_min = distance
    k.collision_quality = 3
    k.use_self_collision = self_distance > 0
    if self_distance > 0:
        k.self_distance_min = self_distance
    m.point_cache.frame_start, m.point_cache.frame_end = 1, total
    import time
    t0 = time.time()
    for f in range(1, total + 1):
        sc.frame_set(f)
        if log and f % 15 == 0:
            print(f'  quadro {f}/{total} {time.time() - t0:.0f}s', flush=True)
    dg = bpy.context.evaluated_depsgraph_get()
    ev = cloth.evaluated_get(dg)
    me = ev.to_mesh()
    out = np.empty(len(me.vertices) * 3, 'f4')
    me.vertices.foreach_get('co', out)
    return out.reshape(-1, 3).astype(float) / S
