# 3D model pipeline — the working recipe (17 Dec 2026)

The steps below were tested end to end. Everything is command-line; no GUI and no paid tool is involved.

## 1. Authentication

The Sketchfab API needs an account token. The token is given to the process through the environment at run time and is never committed, printed, pasted into a document or written into a file that is part of the repository:

```bash
# the runner supplies SKETCHFAB_TOKEN; nothing here reads it from a path
curl -s -H "Authorization: Token $SKETCHFAB_TOKEN" …
```

## 2. Search

```bash
curl -s -H "Authorization: Token $SKETCHFAB_TOKEN" \
 "https://api.sketchfab.com/v3/search?type=models&q=toyota%20corolla&downloadable=true&count=20&sort_by=-likeCount"
```

- `license.label` is present in search results; `license.slug` is **not** (it comes back null). Map labels yourself:
  `CC0 Public Domain`, `CC Attribution`, `CC Attribution-ShareAlike` = allowed; anything with `NonCommercial` or `NoDerivs`, plus `Standard`/`Editorial` = rejected.
- `isDownloadable` in the search result already respects the `downloadable=true` filter.
- `faceCount` is not a quality signal: toys and 2M-face shells both show up high.

## 3. Download — the rate limit and how to get past it

```bash
curl -s -H "Authorization: Token $SKETCHFAB_TOKEN" \
 "https://api.sketchfab.com/v3/models/<uid>/download"
# -> {"source":{"url":...},"gltf":{"url":...},"usdz":{"url":...},"glb":{"url":...,"size":N}}
```

`glb.url` is a signed link; fetching it needs no auth header.

**The limit:** six parallel workers produced 445 `429`s out of 458 requests, after 13 successes. The download endpoint throttles per account, not per second.

**What works:** one request at a time, `sleep 2` between downloads, and on a `429` sleep 20–45 s and retry that same uid (max 3 tries). Write a state file after each model so the run is resumable, and cap the run with a deadline so a killed shell does not lose progress:

```bash
DEADLINE_MS=105000 timeout 115 node dl.mjs   # dl.mjs: sequential loop, state.json after each item
```

Skip anything whose `glb.size` is over ~120 MB; those fail to load in the headless page below.

## 4. Inspect a GLB without a renderer

The GLB JSON chunk starts at byte 20 (12-byte header, then an 8-byte chunk header):

```python
ln = struct.unpack('<I', data[12:16])[0]
j  = json.loads(data[20:20+ln])
names = [n['name'] for n in j['nodes']] + [m['name'] for m in j['meshes']] \
      + [m.get('name','') for m in j['materials']] + [i.get('name','') for i in j.get('images',[])]
```

Grep the joined names for `seat|dashboard|steering|interior|cabin|console` — that is the interior check. Grep for
`livery|sponsor|decal|sticker|rally` — that is the modified/liveried check. Cheap, no GPU, works at scale.

## 5. Render a GLB in a headless browser

The page needs three.js and a headless Chrome/Chromium; both are development dependencies of the render step and neither is part of the application.

`page.html` — the import map **must be relative**, absolute `/node_modules/...` does not resolve over `file://`:

```html
<script type="importmap">
  {
    "imports": {
      "three": "./node_modules/three/build/three.module.js",
      "three/addons/": "./node_modules/three/examples/jsm/"
    }
  }
</script>
```

Load with `new GLTFLoader().loadAsync(url)`, frame the camera from `new THREE.Box3().setFromObject(root)`, and
`renderer.domElement.toDataURL('image/jpeg',0.85)` for each shot.

The launcher passes the flags a headless browser needs for software rendering and local file access:

```js
launch({
  headless: 'new',
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--allow-file-access-from-files',
    '--enable-unsafe-swiftshader',
    '--use-gl=angle',
    '--use-angle=swiftshader',
  ],
});
```

then it loads the page over `file://`, calls the page's `loadModel` with the model's `file://` URL, and takes three shots: front 3/4 (az 35°, el 18°), side (az 90°, el 8°), and an inside view (camera at the cabin centre, 75° fov, looking forward). Budget ~2 s per model on one CPU core; SwiftShader is software rendering.

Three gotchas that cost time:

- file access from files must be allowed, or the loader's fetch of a `file://` URL is blocked.
- The import map must be relative (above), otherwise the module graph silently never loads and the page's ready flag never appears.
- The inside view needs its own light inside the cabin; the default hemisphere light leaves the interior black.

## 6. The commercial marketplaces

Neither has an API for free downloads, so those go through a browser: click Download, save the archive, unzip. Check the licence line on the model page and record it before downloading — free models there are often `.max`/`.obj` with no interior.
