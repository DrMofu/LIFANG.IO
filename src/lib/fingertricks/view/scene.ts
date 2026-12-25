import { PerspectiveCamera, Scene, WebGLRenderer } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { PlaybackFrame, PlaybackStep } from "../playback";
import { decodeCompactGlove } from "./compact-glove";
import { createCube, type CubeView } from "./cube";
import { makeHand } from "./hand";

export async function mountScene(
  canvas: HTMLCanvasElement, steps: readonly PlaybackStep[], view: CubeView, glove: ArrayBuffer, signal: AbortSignal,
) {
  const geometry = await decodeCompactGlove(glove);
  if (signal.aborted) {
    geometry.dispose();
    return;
  }
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, .025, 24);
  camera.position.set(.34, .55, 1).setLength(5.3);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.minDistance = 1.8;
  controls.maxDistance = 9;
  const cube = createCube(steps, view);
  const left = makeHand(geometry, "L"), right = makeHand(geometry, "R");
  scene.add(cube.root, left.mesh, right.mesh);
  const render = () => renderer.render(scene, camera);
  controls.addEventListener("change", render);

  function resize() {
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const initialHeight = 2 * controls.position0.length() * Math.tan(camera.fov * Math.PI / 360);
    camera.zoom = initialHeight / Math.max(2.45 / camera.aspect, 1.9);
    // OrbitControls captured zoom before the canvas was sized. Refresh only
    // the fitted zoom, never the user's current orbit or dolly distance.
    controls.zoom0 = camera.zoom;
    camera.updateProjectionMatrix();
    render();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  signal.addEventListener("abort", () => {
    observer.disconnect();
    controls.removeEventListener("change", render);
    controls.dispose();
    cube.dispose();
    left.mesh.material.dispose();
    right.mesh.material.dispose();
    geometry.dispose();
    renderer.dispose();
  }, { once: true });
  return {
    focus: cube.focus,
    reset: () => controls.reset(),
    draw(frame: PlaybackFrame) {
      cube.show(frame.stepIndex, frame.turnProgress, frame.light);
      left.update(frame.hands.L, frame.light?.L);
      right.mesh.visible = !frame.leftOnly;
      if (right.mesh.visible) right.update(frame.hands.R, frame.light?.R);
      render();
    },
  };
}
