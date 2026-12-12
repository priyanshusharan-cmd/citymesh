import { useEffect, useRef } from "react";
import * as T from "three";
import { district } from "../water/district";
export default function District() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = host.current!,
      scene = new T.Scene(),
      camera = new T.PerspectiveCamera(38, 1, 0.2, 170);
    let gl: T.WebGLRenderer | undefined;
    try {
      gl = new T.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: "low-power",
      });
      gl.setPixelRatio(Math.min(devicePixelRatio, 1.4));
      root.appendChild(gl.domElement);
      district(scene);
      camera.position.set(12, 42, 32);
      camera.lookAt(0, 0, 0);
    } catch {
      root.textContent =
        "District view unavailable. Choose Water to open the demo.";
    }
    const resize = () => {
      if (!gl) return;
      const w = root.clientWidth,
        h = root.clientHeight;
      gl.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      gl.render(scene, camera);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(root);
    resize();
    return () => {
      observer.disconnect();
      scene.traverse((obj) => {
        if (obj instanceof T.Mesh) {
          obj.geometry.dispose();
          const materials = Array.isArray(obj.material)
            ? obj.material
            : [obj.material];
          materials.forEach((m) => m.dispose());
        }
      });
      gl?.dispose();
      root.replaceChildren();
    };
  }, []);
  return <div ref={host} className="city" aria-label="Shared district" />;
}
