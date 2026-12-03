'use client';
import { useEffect, useRef, useState } from 'react';

declare global {
  interface Window {
    __studio?: Record<string, number | string>;
  }
}

type Props = {
  labels: {
    model: string;
    lod: string;
    coupe: string;
    suv: string;
    loading: string;
    stats: string;
  };
};

export default function StudioViewer({ labels }: Props) {
  const mount = useRef<HTMLDivElement>(null);
  const [model, setModel] = useState<'coupe' | 'suv'>('coupe');
  const [lod, setLod] = useState(0);
  const [stats, setStats] = useState('');
  const [busy, setBusy] = useState(true);

  useEffect(() => {
    let disposed = false;
    let cleanup = () => {};
    (async () => {
      const THREE = await import('three');
      const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
      const { OrbitControls } = await import('three/examples/jsm/controls/OrbitControls.js');
      const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
      const el = mount.current;
      if (!el || disposed) return;
      const w = el.clientWidth,
        h = el.clientHeight;
      const renderer = new THREE.WebGLRenderer({ antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(w, h);
      el.appendChild(renderer.domElement);
      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#1A1D24');
      scene.add(new THREE.HemisphereLight('#ffffff', '#2B303A', 1.6));
      const sun = new THREE.DirectionalLight('#ffffff', 2.2);
      sun.position.set(4, 6, 3);
      scene.add(sun);
      const floor = new THREE.Mesh(
        new THREE.CircleGeometry(6, 48),
        new THREE.MeshStandardMaterial({ color: '#0A0C10', roughness: 0.9 }),
      );
      floor.rotation.x = -Math.PI / 2;
      scene.add(floor);
      const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 100);
      camera.position.set(5, 2.2, 6);
      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(0, 0.7, 0);
      controls.enableDamping = true;
      controls.maxPolarAngle = Math.PI / 2 - 0.05;
      const loader = new GLTFLoader();
      loader.setMeshoptDecoder(MeshoptDecoder);

      const t0 = performance.now();
      setBusy(true);
      const gltf = await loader.loadAsync(`/models/${model}.lod${lod}.glb`);
      if (disposed) return;
      const loadMs = Math.round(performance.now() - t0);
      const box = new THREE.Box3().setFromObject(gltf.scene);
      const size = box.getSize(new THREE.Vector3());
      const s = 4.6 / Math.max(size.x, size.z);
      gltf.scene.scale.setScalar(s);
      const b2 = new THREE.Box3().setFromObject(gltf.scene);
      const c = b2.getCenter(new THREE.Vector3());
      gltf.scene.position.set(-c.x, -b2.min.y, -c.z);
      scene.add(gltf.scene);
      let tris = 0;
      gltf.scene.traverse((o) => {
        const m = o as import('three').Mesh;
        if (m.isMesh) {
          const g = m.geometry;
          tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
        }
      });

      let frames = 0,
        last = performance.now(),
        raf = 0,
        fps = 0;
      const tick = () => {
        controls.update();
        renderer.render(scene, camera);
        frames++;
        const now = performance.now();
        if (now - last >= 1000) {
          fps = Math.round((frames * 1000) / (now - last));
          frames = 0;
          last = now;
          window.__studio = {
            model,
            lod,
            loadMs,
            triangles: Math.round(tris),
            fps,
            drawCalls: renderer.info.render.calls,
          };
          setStats(
            `${model} LOD${lod}: ${Math.round(tris).toLocaleString()} tris, load ${loadMs} ms, ${fps} fps`,
          );
        }
        raf = requestAnimationFrame(tick);
      };
      setBusy(false);
      tick();
      cleanup = () => {
        cancelAnimationFrame(raf);
        controls.dispose();
        scene.traverse((o) => {
          const m = o as import('three').Mesh;
          if (m.isMesh) {
            m.geometry.dispose();
            const mat = m.material as import('three').Material | import('three').Material[];
            (Array.isArray(mat) ? mat : [mat]).forEach((x) => x.dispose());
          }
        });
        renderer.dispose();
        renderer.domElement.remove();
      };
    })();
    return () => {
      disposed = true;
      cleanup();
    };
  }, [model, lod]);

  return (
    <div>
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 12 }}>
        <label>
          {labels.model}{' '}
          <select value={model} onChange={(e) => setModel(e.target.value as 'coupe' | 'suv')}>
            <option value="coupe">{labels.coupe}</option>
            <option value="suv">{labels.suv}</option>
          </select>
        </label>
        <label>
          {labels.lod}{' '}
          <select value={lod} onChange={(e) => setLod(Number(e.target.value))}>
            {[0, 1, 2].map((n) => (
              <option key={n} value={n}>
                LOD {n}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div
        ref={mount}
        role="img"
        aria-label="3D viewer"
        style={{ width: '100%', height: 420, borderRadius: 12, overflow: 'hidden' }}
      />
      <p aria-live="polite" dir="ltr">
        {busy ? labels.loading : stats}
      </p>
    </div>
  );
}
