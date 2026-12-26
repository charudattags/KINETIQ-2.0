import type { Landmark, RecordedFrame } from '../../sdk';
import { tokenToHexNumber } from '../palette';

const BONES: Array<[number, number]> = [
  [11, 12],
  [11, 23],
  [12, 24],
  [23, 24],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [23, 25],
  [25, 27],
  [27, 31],
  [24, 26],
  [26, 28],
  [28, 32],
  [11, 7],
  [12, 8],
];

export interface StageHandle {
  dispose: () => void;
  setFrames: (frames: RecordedFrame[]) => void;
}

/**
 * Lazy Three.js 3D motion-study stage.
 * Used ONLY on Splash and Summary, never during Live Workout.
 * Renders real landmark coordinates + chronophotography bone trails.
 * Falls back cleanly and notifies caller if WebGL is unavailable.
 */
export async function mountKinetiqStage(opts: {
  container: HTMLElement;
  frames: RecordedFrame[];
  animate: boolean;
  isCancelled?: () => boolean;
  onWebglError?: () => void;
}): Promise<StageHandle | null> {
  let THREE: typeof import('three');
  try {
    THREE = await import('three');
  } catch {
    opts.onWebglError?.();
    return null;
  }
  if (opts.isCancelled?.()) return null;

  let renderer: import('three').WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  } catch {
    opts.onWebglError?.();
    return null;
  }
  if (opts.isCancelled?.()) {
    renderer.dispose();
    return null;
  }

  const boneColor = tokenToHexNumber('--bone');
  const ashColor = tokenToHexNumber('--ash');
  const signalColor = tokenToHexNumber('--signal');

  const width = Math.max(240, opts.container.clientWidth);
  const height = Math.max(240, opts.container.clientHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height);
  // Remove only previous canvas instances cleanly rather than wiping concurrent mounts
  for (const child of Array.from(opts.container.querySelectorAll('canvas'))) {
    child.remove();
  }
  opts.container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 20);
  camera.position.set(1.25, 0.3, 2.35);
  camera.lookAt(0, -0.05, 0);

  // Subtle architectural protractor ring + floor reference rules (ink/bone/signal palette)
  const group = new THREE.Group();
  scene.add(group);

  const arcGeo = new THREE.RingGeometry(0.88, 0.89, 64, 1, 0, Math.PI);
  const arcMat = new THREE.MeshBasicMaterial({
    color: boneColor,
    transparent: true,
    opacity: 0.18,
    side: THREE.DoubleSide,
  });
  const arc = new THREE.Mesh(arcGeo, arcMat);
  arc.rotation.x = -Math.PI / 2;
  arc.position.y = -0.88;
  group.add(arc);

  const gridHelper = new THREE.GridHelper(2.4, 12, ashColor, ashColor);
  gridHelper.position.y = -0.88;
  (gridHelper.material as import('three').Material).transparent = true;
  (gridHelper.material as import('three').Material).opacity = 0.28;
  group.add(gridHelper);

  let activeFrames = opts.frames;
  let skeletonLines: import('three').LineSegments | null = null;
  let trailLines: import('three').LineSegments[] = [];

  const buildSkeletonGeometry = (lms: Landmark[]) => {
    const positions: number[] = [];
    for (const [a, b] of BONES) {
      const pa = lms[a];
      const pb = lms[b];
      if (!pa || !pb) continue;
      positions.push(pa.x, -pa.y, -pa.z, pb.x, -pb.y, -pb.z);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    return geo;
  };

  const clearMeshes = () => {
    if (skeletonLines) {
      skeletonLines.geometry.dispose();
      (skeletonLines.material as import('three').Material).dispose();
      group.remove(skeletonLines);
      skeletonLines = null;
    }
    for (const t of trailLines) {
      t.geometry.dispose();
      (t.material as import('three').Material).dispose();
      group.remove(t);
    }
    trailLines = [];
  };

  const renderStaticExposures = (frames: RecordedFrame[]) => {
    clearMeshes();
    if (!frames.length) return;
    // Render chronophotography exposures across space if multiple frames exist
    const count = Math.min(5, frames.length);
    for (let i = 0; i < count; i++) {
      const idx = Math.round((i / Math.max(1, count - 1)) * (frames.length - 1));
      const f = frames[idx];
      const geo = buildSkeletonGeometry(f.world);
      const isLast = i === count - 1;
      const mat = new THREE.LineBasicMaterial({
        color: f.faults.length && isLast ? signalColor : boneColor,
        transparent: true,
        opacity: isLast ? 0.92 : 0.14 + (i / count) * 0.18,
      });
      const line = new THREE.LineSegments(geo, mat);
      if (count > 1) {
        line.position.x = (i - (count - 1) / 2) * 0.16;
      }
      group.add(line);
      trailLines.push(line);
    }
  };

  renderStaticExposures(activeFrames);

  let raf = 0;
  let disposed = false;
  let idx = 0;
  let lastTick = performance.now();

  const onResize = () => {
    if (disposed) return;
    const w = Math.max(240, opts.container.clientWidth);
    const h = Math.max(240, opts.container.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };
  window.addEventListener('resize', onResize);

  const tick = (now: number) => {
    if (disposed) return;
    raf = requestAnimationFrame(tick);
    const dt = (now - lastTick) / 1000;
    if (opts.animate && dt > 0.04) {
      lastTick = now;
      group.rotation.y += dt * 0.24;
      if (activeFrames.length > 1) {
        idx = (idx + 1) % activeFrames.length;
        const f = activeFrames[idx];
        if (!skeletonLines) {
          const mat = new THREE.LineBasicMaterial({ color: signalColor, transparent: true, opacity: 0.95 });
          skeletonLines = new THREE.LineSegments(buildSkeletonGeometry(f.world), mat);
          group.add(skeletonLines);
        } else {
          skeletonLines.geometry.dispose();
          skeletonLines.geometry = buildSkeletonGeometry(f.world);
        }
      }
    }
    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(tick);

  return {
    setFrames(next: RecordedFrame[]) {
      activeFrames = next;
      idx = 0;
      renderStaticExposures(next);
    },
    dispose() {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      clearMeshes();
      arcGeo.dispose();
      arcMat.dispose();
      gridHelper.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === opts.container) {
        opts.container.removeChild(renderer.domElement);
      }
    },
  };
}
