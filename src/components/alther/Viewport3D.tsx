import { useEffect, useImperativeHandle, useRef, useState, forwardRef } from "react";
import type * as ThreeNS from "three";
import type { WorldAdapter, WorldEntitySpec } from "@/lib/alther/types";

export interface Viewport3DHandle {
  adapter: WorldAdapter;
  stopLoop: () => void;
  focusCanvas: () => void;
}

interface Viewport3DProps {
  active: boolean;
  onRuntimeError: (message: string) => void;
}

export const Viewport3D = forwardRef<Viewport3DHandle, Viewport3DProps>(function Viewport3D(
  { active, onRuntimeError },
  ref,
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [hud, setHud] = useState<string>("");
  const [focused, setFocused] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);

  const threeRef = useRef<typeof ThreeNS | null>(null);
  const sceneRef = useRef<ThreeNS.Scene | null>(null);
  const cameraRef = useRef<ThreeNS.PerspectiveCamera | null>(null);
  const rendererRef = useRef<ThreeNS.WebGLRenderer | null>(null);
  const meshesRef = useRef<Map<string, ThreeNS.Mesh>>(new Map());
  const lightsRef = useRef<ThreeNS.Light[]>([]);
  const frameCbRef = useRef<((dt: number) => Promise<void>) | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const pendingOpsRef = useRef<Array<() => void>>([]);
  const errorCbRef = useRef(onRuntimeError);
  errorCbRef.current = onRuntimeError;

  const runOrQueue = (fn: () => void) => {
    if (sceneRef.current && threeRef.current) fn();
    else pendingOpsRef.current.push(fn);
  };

  const makeGeometry = (THREE: typeof ThreeNS, shape: WorldEntitySpec["shape"]) => {
    switch (shape) {
      case "sphere": return new THREE.SphereGeometry(0.5, 28, 20);
      case "plane": return new THREE.PlaneGeometry(1, 1);
      case "cylinder": return new THREE.CylinderGeometry(0.5, 0.5, 1, 24);
      case "torus": return new THREE.TorusGeometry(0.5, 0.08, 14, 48);
      case "cube":
      default: return new THREE.BoxGeometry(1, 1, 1);
    }
  };

  const applySpec = (mesh: ThreeNS.Mesh, spec: WorldEntitySpec) => {
    mesh.position.set(spec.x, spec.y, spec.z);
    mesh.rotation.set(spec.rx, spec.ry, spec.rz);
    mesh.scale.set(spec.sx, spec.sy, spec.sz);
    mesh.visible = spec.visible;
    const mat = mesh.material as ThreeNS.MeshStandardMaterial;
    mat.color.set(spec.color);
    mat.emissive.set(spec.emissive);
    mat.wireframe = spec.wireframe;
  };

  const adapterRef = useRef<WorldAdapter>({
    clear: () => {
      frameCbRef.current = null;
      setHud("");
      runOrQueue(() => {
        const scene = sceneRef.current!;
        for (const m of meshesRef.current.values()) {
          scene.remove(m);
          m.geometry.dispose();
          (m.material as ThreeNS.Material).dispose();
        }
        meshesRef.current.clear();
        for (const l of lightsRef.current) scene.remove(l);
        lightsRef.current = [];
      });
    },
    setSky: (color) =>
      runOrQueue(() => {
        const THREE = threeRef.current!;
        const scene = sceneRef.current!;
        scene.background = new THREE.Color(color);
        scene.fog = new THREE.FogExp2(color, 0.022);
      }),
    setCamera: (x, y, z) =>
      runOrQueue(() => {
        cameraRef.current?.position.set(x, y, z);
      }),
    lookAt: (x, y, z) =>
      runOrQueue(() => {
        cameraRef.current?.lookAt(x, y, z);
      }),
    setHud: (text) => setHud(text),
    addLight: (kind, x, y, z, color, intensity) =>
      runOrQueue(() => {
        const THREE = threeRef.current!;
        const light =
          kind === "directional"
            ? new THREE.DirectionalLight(color, intensity)
            : new THREE.PointLight(color, intensity, 60);
        light.position.set(x, y, z);
        sceneRef.current!.add(light);
        lightsRef.current.push(light);
      }),
    spawn: (spec) =>
      runOrQueue(() => {
        const THREE = threeRef.current!;
        const geom = makeGeometry(THREE, spec.shape);
        const mat = new THREE.MeshStandardMaterial({
          color: spec.color,
          emissive: spec.emissive,
          roughness: 0.35,
          metalness: 0.25,
          wireframe: spec.wireframe,
          side: spec.shape === "plane" ? THREE.DoubleSide : THREE.FrontSide,
        });
        const mesh = new THREE.Mesh(geom, mat);
        applySpec(mesh, spec);
        sceneRef.current!.add(mesh);
        meshesRef.current.set(spec.id, mesh);
      }),
    update: (spec) =>
      runOrQueue(() => {
        const mesh = meshesRef.current.get(spec.id);
        if (mesh) applySpec(mesh, spec);
      }),
    destroy: (id) =>
      runOrQueue(() => {
        const mesh = meshesRef.current.get(id);
        if (!mesh) return;
        sceneRef.current!.remove(mesh);
        mesh.geometry.dispose();
        (mesh.material as ThreeNS.Material).dispose();
        meshesRef.current.delete(id);
      }),
    onFrame: (cb) => {
      frameCbRef.current = cb;
    },
    isKeyDown: (key) => keysRef.current.has(key.toLowerCase()) || keysRef.current.has(key),
  });

  useImperativeHandle(ref, () => ({
    adapter: adapterRef.current,
    stopLoop: () => {
      frameCbRef.current = null;
    },
    focusCanvas: () => containerRef.current?.focus(),
  }));

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let disposed = false;
    let rafId = 0;
    let resizeObs: ResizeObserver | null = null;

    (async () => {
      try {
        const THREE = await import("three");
        if (disposed) return;
        threeRef.current = THREE;

        const scene = new THREE.Scene();
        scene.background = new THREE.Color("#0b111c");
        scene.add(new THREE.AmbientLight("#b8cbe8", 0.75));
        const keyLight = new THREE.DirectionalLight("#ffffff", 0.9);
        keyLight.position.set(6, 12, 8);
        scene.add(keyLight);
        scene.add(new THREE.GridHelper(18, 18, 0x26354d, 0x182233));

        const w = Math.max(el.clientWidth, 320);
        const h = Math.max(el.clientHeight, 260);
        const camera = new THREE.PerspectiveCamera(55, w / h, 0.1, 200);
        camera.position.set(0, 7, 11);
        camera.lookAt(0, 0, 0);

        const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(w, h);
        el.innerHTML = "";
        el.appendChild(renderer.domElement);

        sceneRef.current = scene;
        cameraRef.current = camera;
        rendererRef.current = renderer;

        // Flush operations queued before Three.js finished loading
        for (const op of pendingOpsRef.current) op();
        pendingOpsRef.current = [];

        resizeObs = new ResizeObserver(() => {
          if (!el || disposed) return;
          const nw = Math.max(el.clientWidth, 240);
          const nh = Math.max(el.clientHeight, 220);
          camera.aspect = nw / nh;
          camera.updateProjectionMatrix();
          renderer.setSize(nw, nh);
        });
        resizeObs.observe(el);

        let last = performance.now();
        let busy = false;
        const tick = (now: number) => {
          if (disposed) return;
          rafId = requestAnimationFrame(tick);
          const dt = Math.min((now - last) / 1000, 0.05);
          last = now;
          const cb = frameCbRef.current;
          if (cb && !busy) {
            busy = true;
            cb(dt)
              .catch((err) => {
                frameCbRef.current = null;
                errorCbRef.current(err instanceof Error ? err.message : String(err));
              })
              .finally(() => {
                busy = false;
              });
          }
          renderer.render(scene, camera);
        };
        rafId = requestAnimationFrame(tick);
      } catch (err) {
        if (!disposed) {
          setWebglError(err instanceof Error ? err.message : "WebGL 3D context unavailable");
        }
      }
    })();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObs?.disconnect();
      rendererRef.current?.dispose();
      sceneRef.current = null;
      rendererRef.current = null;
    };
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key)) {
      e.preventDefault();
    }
    keysRef.current.add(e.key);
    keysRef.current.add(e.key.toLowerCase());
  };

  const handleKeyUp = (e: React.KeyboardEvent<HTMLDivElement>) => {
    keysRef.current.delete(e.key);
    keysRef.current.delete(e.key.toLowerCase());
  };

  return (
    <div
      tabIndex={0}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        keysRef.current.clear();
      }}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      aria-label="Alther 3D Engine Viewport"
      className="relative h-full min-h-[290px] w-full overflow-hidden rounded-b-lg bg-background outline-none focus-visible:ring-1 focus-visible:ring-primary"
    >
      <div ref={containerRef} className="h-full w-full" />
      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center bg-surface p-6 text-center text-sm text-muted-foreground">
          3D Viewport unavailable ({webglError}). Scripts still run in Console mode.
        </div>
      )}
      {!active && !webglError && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-background/70 p-4 text-center">
          <p className="font-mono text-xs text-muted-foreground">
            Call <span className="text-signal-3d">world::cube()</span> or run a 3D example to activate the live engine.
          </p>
        </div>
      )}
      {hud && (
        <div className="pointer-events-none absolute top-3 left-3 rounded-md border border-border bg-background/85 px-3 py-1.5 font-mono text-xs font-medium text-primary backdrop-blur-xs">
          {hud}
        </div>
      )}
      {active && (
        <div className="pointer-events-none absolute right-3 bottom-3 rounded border border-border bg-background/80 px-2.5 py-1 font-mono text-[11px] text-muted-foreground">
          {focused ? "Keyboard active (WASD / Arrows)" : "Click 3D viewport for keyboard control"}
        </div>
      )}
    </div>
  );
});