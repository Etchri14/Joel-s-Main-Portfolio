import * as THREE from './vendor/three.module.min.js';
import { GLTFLoader } from './vendor/loaders/GLTFLoader.js';
import { OrbitControls } from './vendor/controls/OrbitControls.js';

// Fish-viewer: loads the SMA Robotic Fish assembly as two rigid outer
// shells (the nose cone, and the body+tail cast as one piece, same as the
// real assembly) and lets the visitor toggle between assembled and
// exploded states, with drag-to-orbit on top.

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function initFishViewer(container) {
  const canvas = container.querySelector('canvas');
  const toggleBtn = container.querySelector('.explode-toggle');

  const scene = new THREE.Scene();
  scene.background = null;

  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 5000);
  camera.position.set(300, 90, 230);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const hemi = new THREE.HemisphereLight(0xf2f0ec, 0x1a1a1a, 1.1);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(200, 300, 250);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0x8fd6ae, 0.5);
  fill.position.set(-250, -100, -150);
  scene.add(fill);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 120;
  controls.maxDistance = 900;
  controls.target.set(0, 0, 0);

  let autoRotate = true;
  controls.addEventListener('start', () => { autoRotate = false; });

  const group = new THREE.Group();
  scene.add(group);

  let nose = null, bodyTail = null;
  let exploded = false;
  let progress = 0; // 0 = assembled, 1 = exploded; eased toward the target each frame

  const NOSE_OFFSET = 50;     // mm the nose cone pulls out (-X) when exploded
  const BODYTAIL_OFFSET = 50; // mm the body+tail shell pulls out (+X) when exploded

  const loader = new GLTFLoader();
  loader.load('models/tuna_parts.glb', (gltf) => {
    gltf.scene.traverse((child) => {
      if (!child.isMesh) return;
      child.material = new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        roughness: 0.75,
        metalness: 0.05,
      });
      if (child.name === 'Nose') {
        nose = child;
        child.material.roughness = 0.22;
        child.material.clearcoat = 0.7;
        child.material.clearcoatRoughness = 0.2;
      } else if (child.name === 'BodyTail') {
        bodyTail = child;
        child.material.roughness = 0.7;
        child.material.clearcoat = 0.15;
      }
    });
    group.add(gltf.scene);

    // Center the whole assembly and frame the camera to it.
    const box = new THREE.Box3().setFromObject(group);
    const center = box.getCenter(new THREE.Vector3());
    group.position.sub(center);
    const size = box.getSize(new THREE.Vector3()).length();
    camera.position.setLength(size * 1.15);
    controls.update();

    container.classList.add('is-loaded');
    renderLoop();
  }, undefined, (err) => {
    console.error('Fish model failed to load:', err);
    container.classList.add('is-error');
  });

  function setExploded(state) {
    if (state === exploded) return;
    exploded = state;
    toggleBtn.textContent = exploded ? 'Assemble' : 'Exploded View';
    toggleBtn.setAttribute('aria-pressed', String(exploded));
  }

  toggleBtn.addEventListener('click', () => setExploded(!exploded));

  function applyExplodeProgress(p) {
    if (nose) nose.position.x = -NOSE_OFFSET * p;
    if (bodyTail) bodyTail.position.x = BODYTAIL_OFFSET * p;
  }

  function resize() {
    const w = container.clientWidth;
    const h = container.clientHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }
  new ResizeObserver(resize).observe(container);
  resize();

  function renderLoop() {
    requestAnimationFrame(renderLoop);
    const target = exploded ? 1 : 0;
    // Framerate-independent-ish exponential ease toward the target. Snaps
    // straight there under reduced motion instead of animating.
    if (prefersReducedMotion) {
      progress = target;
    } else {
      progress += (target - progress) * 0.14;
      if (Math.abs(target - progress) < 0.001) progress = target;
    }
    applyExplodeProgress(progress);
    if (autoRotate && !prefersReducedMotion) {
      group.rotation.y += 0.0022;
    }
    controls.update();
    renderer.render(scene, camera);
  }
}

document.querySelectorAll('.fish-viewer').forEach(initFishViewer);
