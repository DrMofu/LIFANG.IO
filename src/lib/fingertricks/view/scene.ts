import { PerspectiveCamera, Scene, WebGLRenderer } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { PlaybackFrame, PlaybackStep } from "../playback";
import { decodeCompactGlove } from "./compact-glove";
import { createCube, type CubeView } from "./cube";
import { makeHand } from "./hand";

export async function mountScene(
  canvas: HTMLCanvasElement, frontArea: HTMLElement, rearArea: HTMLElement,
  steps: readonly PlaybackStep[], view: CubeView, glove: ArrayBuffer, signal: AbortSignal,
) {
  const geometry = await decodeCompactGlove(glove);
  if (signal.aborted) {
    geometry.dispose();
    return;
  }
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  const scene = new Scene();
  function viewport(area: HTMLElement, rear: boolean) {
    const camera = new PerspectiveCamera(30, 1, .025, 24);
    if (rear) camera.position.set(0, .32, -1);
    else camera.position.set(.34, .55, 1);
    camera.position.setLength(5.3);
    const controls = new OrbitControls(camera, area);
    controls.enablePan = false;
    controls.minDistance = 1.8;
    controls.maxDistance = 9;
    controls.addEventListener("change", render);
    return { area, camera, controls, rear, x: 0, y: 0, width: 0, height: 0 };
  }
  const front = viewport(frontArea, false);
  const rear = viewport(rearArea, true);
  const views = [front, rear];
  const cube = createCube(steps, view);
  const left = makeHand(geometry, "L"), right = makeHand(geometry, "R");
  scene.add(cube.root, left.mesh, right.mesh);

  // One pose and one drawing buffer. Each camera clears only its own viewport.
  renderer.setScissorTest(true);
  function render() {
    for (const pane of views) {
      if (!pane.height) continue;
      renderer.setViewport(pane.x, pane.y, pane.width, pane.height);
      renderer.setScissor(pane.x, pane.y, pane.width, pane.height);
      // Reflect world X for the back camera so the player's left stays on screen left.
      scene.scale.x = pane.rear ? -1 : 1;
      renderer.render(scene, pane.camera);
    }
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const ratio = Math.min(2, window.devicePixelRatio);
    renderer.setDrawingBufferSize(rect.width, rect.height, ratio);
    for (const pane of views) {
      const { area, camera, controls } = pane;
      const bounds = area.getBoundingClientRect();
      pane.height = bounds.height;
      if (!pane.height) continue;
      pane.x = bounds.left - rect.left;
      pane.width = bounds.width;
      pane.y = rect.bottom - bounds.bottom;
      camera.aspect = pane.width / pane.height;
      const initialHeight = 2 * controls.position0.length() * Math.tan(camera.fov * Math.PI / 360);
      camera.zoom = initialHeight / Math.max(2.45 / camera.aspect, 1.9);
      controls.zoom0 = camera.zoom;
      camera.updateProjectionMatrix();
    }
    render();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  for (const { area } of views) observer.observe(area);
  signal.addEventListener("abort", () => {
    observer.disconnect();
    for (const { controls } of views) {
      controls.removeEventListener("change", render);
      controls.dispose();
    }
    cube.dispose();
    left.mesh.material.dispose();
    right.mesh.material.dispose();
    geometry.dispose();
    renderer.dispose();
  }, { once: true });
  return {
    focus: cube.focus,
    reset: () => views.forEach(({ controls }) => controls.reset()),
    resetFront: () => front.controls.reset(),
    resetRear: () => rear.controls.reset(),
    draw(frame: PlaybackFrame) {
      cube.show(frame.stepIndex, frame.turnProgress, frame.light);
      left.update(frame.hands.L, frame.light?.L);
      right.mesh.visible = !frame.leftOnly;
      if (right.mesh.visible) right.update(frame.hands.R, frame.light?.R);
      render();
    },
  };
}
