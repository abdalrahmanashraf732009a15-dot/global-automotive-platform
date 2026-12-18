#!/usr/bin/env python3
"""optimize_glb.py - headless GLB optimizer for the VISION 3D studio assets.

Runs inside Blender, no GUI, no extra Python packages:

    blender --background --python scripts/3d/optimize_glb.py -- in.glb out.glb

What it does, in order:

1. imports the source GLB into an empty scene;
2. collapses every mesh with a Decimate modifier (COLLAPSE) at ``--ratio``;
3. exports a GLB with Draco mesh compression;
4. puts every embedded image back exactly as it was in the source file
   (see "Images" below);
5. re-imports its own output as a validity check and prints the measured
   byte sizes and triangle counts before and after.

Images
------
Blender's glTF exporter normally copies a packed original through unchanged,
but a picture that one material uses as colour and another uses as data gets
split in two, and the copy comes out re-encoded (PNG). That would mean the
optimizer had touched a texture, so step 4 rewrites every image payload in the
exported file with the byte-identical payload from the source GLB, matched by
the exporter's ``Image_<n>`` name (``<n>`` is the source image index) or by
exact byte hash. The script fails instead of shipping a re-encoded image: every
output image must end up byte-identical to a source image, or the run exits 4.
No image is ever converted to AVIF or WebP, resized, or dropped.

Never touches the original
--------------------------
The output must be a separate ``*-optimized.glb`` path; a path that resolves to
the input is refused, and the input is only ever read.

Blender version
---------------
The script itself runs on Blender 3.6 and newer. The *assets* in this repo are
compressed with ``EXT_meshopt_compression``, which Blender can only read from
5.2 on; on 3.6-5.1 the import fails with "Extension EXT_meshopt_compression is
not available on this addon version". Use Blender 5.2+ for these files.
"""

from __future__ import annotations

import hashlib
import json
import os
import struct
import sys
import traceback

import bpy  # provided by Blender


USAGE = (
    "usage: blender --background --python scripts/3d/optimize_glb.py -- "
    "IN.glb OUT.glb [--ratio 0.5] [--draco-level 6] [--no-decimate] "
    "[--no-image-passthrough] [--no-verify] [--min-saving 50] "
    "[--allow-any-name] [--json]"
)

GLB_MAGIC = 0x46546C67
CHUNK_JSON = 0x4E4F534A
CHUNK_BIN = 0x004E4942


# --------------------------------------------------------------------------
# arguments
# --------------------------------------------------------------------------

def die(message, code=2):
    print(f"optimize_glb: error: {message}", file=sys.stderr)
    sys.exit(code)


def parse_args(argv):
    # Blender passes everything after the bare "--" to the script.
    args = argv[argv.index("--") + 1 :] if "--" in argv else []

    opts = {
        "ratio": 0.5,
        "draco_level": 6,
        "draco_position_bits": 14,
        "draco_normal_bits": 10,
        "draco_texcoord_bits": 12,
        "decimate": True,
        "passthrough_images": True,
        "verify": True,
        "min_saving": None,
        "allow_any_name": False,
        "json": False,
        "positional": [],
    }

    takes_value = {
        "--ratio": ("ratio", float),
        "--draco-level": ("draco_level", int),
        "--draco-position-bits": ("draco_position_bits", int),
        "--draco-normal-bits": ("draco_normal_bits", int),
        "--draco-texcoord-bits": ("draco_texcoord_bits", int),
        "--min-saving": ("min_saving", float),
    }
    flags = {
        "--no-decimate": ("decimate", False),
        "--no-image-passthrough": ("passthrough_images", False),
        "--no-verify": ("verify", False),
        "--allow-any-name": ("allow_any_name", True),
        "--json": ("json", True),
    }

    i = 0
    while i < len(args):
        a = args[i]
        if a in takes_value:
            if i + 1 >= len(args):
                die(f"{a} needs a value\n{USAGE}")
            key, cast = takes_value[a]
            try:
                opts[key] = cast(args[i + 1])
            except ValueError:
                die(f"{a} expects a number, got {args[i + 1]!r}")
            i += 2
        elif a in flags:
            key, value = flags[a]
            opts[key] = value
            i += 1
        elif a in ("-h", "--help"):
            print(USAGE)
            sys.exit(0)
        elif a.startswith("--"):
            die(f"unknown option {a}\n{USAGE}")
        else:
            opts["positional"].append(a)
            i += 1

    if len(opts["positional"]) != 2:
        die(f"expected an input and an output GLB path, got {opts['positional']}\n{USAGE}")

    if not 0.0 < opts["ratio"] <= 1.0:
        die(f"--ratio must be in (0, 1], got {opts['ratio']}")

    return opts


def validate_paths(src, dst, allow_any_name):
    if not os.path.isfile(src):
        die(f"input file not found: {src}")
    if not src.lower().endswith(".glb"):
        die(f"input is not a .glb: {src}")
    if not dst.lower().endswith(".glb"):
        die(f"output must be a .glb: {dst}")

    # The original is never modified. Checked on resolved paths so a symlink
    # or a "./" spelling cannot slip past it.
    if os.path.realpath(src) == os.path.realpath(dst):
        die("output path resolves to the input file; refusing to overwrite the original")

    if not allow_any_name and not os.path.basename(dst).endswith("-optimized.glb"):
        die(
            "output must be named *-optimized.glb so the original stays untouched "
            f"(got {os.path.basename(dst)}); pass --allow-any-name to override"
        )

    os.makedirs(os.path.dirname(os.path.abspath(dst)), exist_ok=True)


# --------------------------------------------------------------------------
# GLB container helpers (plain Python, no Blender types)
# --------------------------------------------------------------------------

def read_glb(path):
    """Return (json_dict, binary_chunk_bytes) for a .glb file."""
    with open(path, "rb") as fh:
        data = fh.read()
    if len(data) < 12:
        die(f"{path} is too short to be a GLB")
    magic, version, total = struct.unpack("<III", data[:12])
    if magic != GLB_MAGIC:
        die(f"{path} is not a GLB (bad magic)")
    if version != 2:
        die(f"{path} is glTF version {version}; only 2 is supported")

    off = 12
    js = None
    binary = b""
    end = min(total, len(data))
    while off + 8 <= end:
        chunk_len, chunk_type = struct.unpack("<II", data[off : off + 8])
        chunk = data[off + 8 : off + 8 + chunk_len]
        if chunk_type == CHUNK_JSON:
            js = json.loads(chunk)
        elif chunk_type == CHUNK_BIN:
            binary = chunk
        off += 8 + chunk_len
    if js is None:
        die(f"{path} has no JSON chunk")
    return js, binary


def write_glb(path, js, binary):
    js_bytes = json.dumps(js, separators=(",", ":")).encode("utf-8")
    js_bytes += b" " * ((4 - len(js_bytes) % 4) % 4)
    bin_bytes = binary + b"\x00" * ((4 - len(binary) % 4) % 4)

    total = 12 + 8 + len(js_bytes) + (8 + len(bin_bytes) if bin_bytes else 0)
    out = bytearray(struct.pack("<III", GLB_MAGIC, 2, total))
    out += struct.pack("<II", len(js_bytes), CHUNK_JSON) + js_bytes
    if bin_bytes:
        out += struct.pack("<II", len(bin_bytes), CHUNK_BIN) + bin_bytes
    with open(path, "wb") as fh:
        fh.write(out)


def image_payloads(js, binary):
    """(mime, bytes) for every embedded image, in image order."""
    out = []
    for img in js.get("images", []):
        bv_index = img.get("bufferView")
        if bv_index is None:  # an external URI image; nothing embedded to keep
            out.append((img.get("mimeType"), None))
            continue
        bv = js["bufferViews"][bv_index]
        start = bv.get("byteOffset", 0)
        out.append((img.get("mimeType"), binary[start : start + bv["byteLength"]]))
    return out


def source_image_index(image_name, payload, sources):
    """Which source image an exported image came from.

    Blender names an imported image ``Image_<n>`` where n is its index in the
    source file, and keeps that name on export. A byte-identical payload is
    also accepted, so a renamed file still maps.
    """
    if image_name and image_name.startswith("Image_"):
        suffix = image_name[len("Image_") :]
        if suffix.isdigit() and int(suffix) < len(sources):
            return int(suffix)
    if payload is not None:
        for idx, (_, data) in enumerate(sources):
            if data is not None and data == payload:
                return idx
    return None


def passthrough_images(src_path, dst_path):
    """Rewrite every image payload in dst with the byte-identical source bytes."""
    src_js, src_bin = read_glb(src_path)
    sources = image_payloads(src_js, src_bin)

    report = {
        "source_images": len(sources),
        "images_identical": 0,
        "images_restored": 0,
        "images_unmapped": 0,
    }
    if not sources:
        return report

    js, binary = read_glb(dst_path)
    images = js.get("images", [])
    if not images:
        report["images_unmapped"] = len(sources)
        return report

    # Current payload of each exported image, plus where it lives in the bin chunk.
    slices = []
    for img in images:
        bv_index = img.get("bufferView")
        if bv_index is None:
            slices.append(None)
            continue
        bv = js["bufferViews"][bv_index]
        start = bv.get("byteOffset", 0)
        slices.append((bv_index, start, bv["byteLength"], binary[start : start + bv["byteLength"]]))

    # Decide the replacement payload for each exported image.
    replacement = {}
    for idx, img in enumerate(images):
        if slices[idx] is None:
            continue
        _, _, _, payload = slices[idx]
        src_idx = source_image_index(img.get("name"), payload, sources)
        if src_idx is None:
            report["images_unmapped"] += 1
            continue
        src_mime, src_bytes = sources[src_idx]
        if src_bytes is None:
            report["images_unmapped"] += 1
            continue
        if src_bytes == payload:
            report["images_identical"] += 1
        else:
            report["images_restored"] += 1
        replacement[slices[idx][0]] = (src_bytes, src_mime, hashlib.sha256(src_bytes).hexdigest())

    if report["images_unmapped"]:
        return report  # caller turns this into a hard failure

    # Rebuild the bin chunk: walk the bufferViews by offset, copy the gaps,
    # substitute the image views, keep every other view's bytes untouched.
    order = sorted(
        ((bv.get("byteOffset", 0), i) for i, bv in enumerate(js["bufferViews"])),
        key=lambda t: t[0],
    )
    new_bin = bytearray()
    for start, bv_index in order:
        bv = js["bufferViews"][bv_index]
        length = bv["byteLength"]
        if start > len(binary):
            die(f"bufferView {bv_index} starts past the end of the binary chunk")
        if bv_index in replacement:
            payload = replacement[bv_index][0]
            bv["byteLength"] = len(payload)
            bv["byteOffset"] = len(new_bin)
            new_bin += payload
        else:
            bv["byteOffset"] = len(new_bin)
            new_bin += binary[start : start + length]
        new_bin += b"\x00" * ((4 - len(new_bin) % 4) % 4)

    for img, mime in zip(images, [replacement.get(s[0], (None, None, None))[1] if s else None for s in slices]):
        if mime:
            img["mimeType"] = mime

    if js.get("buffers"):
        js["buffers"][0]["byteLength"] = len(new_bin)

    write_glb(dst_path, js, bytes(new_bin))

    # Prove it: every exported image must now hash to its source bytes.
    js2, bin2 = read_glb(dst_path)
    src_hashes = {
        hashlib.sha256(data).hexdigest() for _, data in sources if data is not None
    }
    for mime, data in image_payloads(js2, bin2):
        if data is None:
            continue
        if hashlib.sha256(data).hexdigest() not in src_hashes:
            report["images_unmapped"] += 1
    return report


# --------------------------------------------------------------------------
# Blender geometry work
# --------------------------------------------------------------------------

def triangle_count(mesh):
    return sum(max(0, len(p.vertices) - 2) for p in mesh.polygons)


def scene_meshes():
    return [o for o in bpy.context.scene.objects if o.type == "MESH"]


def total_triangles():
    return sum(triangle_count(o.data) for o in scene_meshes())


def apply_decimate(obj, ratio):
    """Collapse a mesh in place without an operator context.

    ``modifier_apply`` wants a UI-ish context that is awkward in background
    mode, so the modifier is evaluated through the depsgraph and the evaluated
    mesh replaces the object's data.
    """
    if obj.data.shape_keys is not None:
        return False, "shape keys"

    before = triangle_count(obj.data)

    mod = obj.modifiers.new(name="wp7_decimate", type="DECIMATE")
    mod.decimate_type = "COLLAPSE"
    mod.ratio = ratio
    mod.use_collapse_triangulate = True

    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    evaluated = obj.evaluated_get(depsgraph)
    new_mesh = bpy.data.meshes.new_from_object(
        evaluated, preserve_all_data_layers=True, depsgraph=depsgraph
    )

    obj.modifiers.clear()
    old = obj.data
    obj.data = new_mesh
    if old.users == 0:
        bpy.data.meshes.remove(old)

    after = triangle_count(obj.data)
    if after == 0:
        return False, "decimate produced an empty mesh"
    return True, f"{before}->{after} tris"


def export_glb(dst, opts):
    kwargs = dict(
        filepath=dst,
        export_format="GLB",
        use_selection=False,
        export_apply=False,
        export_yup=True,
        export_animations=True,
        export_skins=True,
        export_morph=True,
        export_materials="EXPORT",
        # Images are never re-encoded by intent: any payload the exporter does
        # rewrite is replaced by the source bytes afterwards.
        export_image_format="AUTO",
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=opts["draco_level"],
        export_draco_position_quantization=opts["draco_position_bits"],
        export_draco_normal_quantization=opts["draco_normal_bits"],
        export_draco_texcoord_quantization=opts["draco_texcoord_bits"],
    )
    try:
        bpy.ops.export_scene.gltf(**kwargs)
        return
    except TypeError as exc:  # an option this Blender build does not know
        print(f"optimize_glb: note: full option set rejected ({exc}); retrying with the core set")
    bpy.ops.export_scene.gltf(
        filepath=dst,
        export_format="GLB",
        use_selection=False,
        export_image_format="AUTO",
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=opts["draco_level"],
    )


def verify_output(path):
    """Re-import the optimized file: a file Blender cannot read is not shippable."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    return {
        "mesh_objects": len(scene_meshes()),
        "triangles": total_triangles(),
        "materials": len(bpy.data.materials),
        "images": len(bpy.data.images),
    }


# --------------------------------------------------------------------------
# main
# --------------------------------------------------------------------------

def main():
    opts = parse_args(sys.argv)
    src, dst = opts["positional"]
    validate_paths(src, dst, opts["allow_any_name"])

    before_bytes = os.path.getsize(src)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=src)

    meshes = scene_meshes()
    if not meshes:
        die(f"no mesh objects in {src}")

    triangles_before = total_triangles()

    skipped = []
    if opts["decimate"]:
        for obj in meshes:
            ok, note = apply_decimate(obj, opts["ratio"])
            if not ok:
                skipped.append(f"{obj.name}: {note}")
    else:
        skipped.append("decimation disabled by --no-decimate")

    triangles_after = total_triangles()

    export_glb(dst, opts)
    if not os.path.isfile(dst):
        die(f"exporter reported success but {dst} does not exist")

    images = {"source_images": 0, "images_identical": 0, "images_restored": 0, "images_unmapped": 0}
    if opts["passthrough_images"]:
        images = passthrough_images(src, dst)
        if images["images_unmapped"]:
            print(
                "optimize_glb: error: could not match every exported image back to a "
                f"source image ({images}); refusing to ship a re-encoded texture",
                file=sys.stderr,
            )
            sys.exit(4)

    verification = None
    if opts["verify"]:
        verification = verify_output(dst)

    after_bytes = os.path.getsize(dst)
    saved_bytes = before_bytes - after_bytes
    saved_pct = (saved_bytes / before_bytes * 100.0) if before_bytes else 0.0

    result = {
        "input": src,
        "output": dst,
        "blender": bpy.app.version_string,
        "bytes_before": before_bytes,
        "bytes_after": after_bytes,
        "bytes_saved": saved_bytes,
        "saved_pct": round(saved_pct, 2),
        "triangles_before": triangles_before,
        "triangles_after": triangles_after,
        "decimate_ratio": opts["ratio"] if opts["decimate"] else None,
        "draco_level": opts["draco_level"],
        "mesh_objects": len(meshes),
        "images": images,
        "verification": verification,
        "skipped": skipped,
    }

    print(
        "optimize_glb: "
        f"{os.path.basename(src)} {before_bytes} -> {after_bytes} bytes "
        f"({result['saved_pct']}% smaller), "
        f"tris {triangles_before} -> {triangles_after}, "
        f"Blender {bpy.app.version_string}"
    )
    print(
        "optimize_glb: images "
        f"source={images['source_images']} identical={images['images_identical']} "
        f"restored={images['images_restored']} unmapped={images['images_unmapped']}"
    )
    for note in skipped:
        print(f"optimize_glb: skipped {note}")
    print("OPTIMIZE_RESULT " + json.dumps(result, sort_keys=True))

    if opts["min_saving"] is not None and saved_pct < opts["min_saving"]:
        print(
            f"optimize_glb: error: saved {result['saved_pct']}% but "
            f"--min-saving {opts['min_saving']}% was required",
            file=sys.stderr,
        )
        sys.exit(3)

    sys.exit(0)


if __name__ == "__main__":
    try:
        main()
    except SystemExit:
        raise
    except Exception:  # noqa: BLE001 - a traceback beats a silent half-run
        traceback.print_exc()
        sys.exit(2)
