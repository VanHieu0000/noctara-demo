// Real-time 3D ring: faceted lab-grown diamond (refraction + dispersion) on a polished metal band.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const SHAPE_CFG = {
  round:    { seg: 16, sx: 1, sz: 1, rot: 0 },
  oval:     { seg: 16, sx: 0.78, sz: 1.18, rot: 0 },
  emerald:  { seg: 8, sx: 0.8, sz: 1.2, rot: Math.PI / 8 },
  cushion:  { seg: 12, sx: 0.98, sz: 0.98, rot: Math.PI / 12 },
  pear:     { seg: 16, sx: 0.82, sz: 1.15, rot: 0, taper: true },
  princess: { seg: 4, sx: 1.08, sz: 1.08, rot: Math.PI / 4 },
  marquise: { seg: 16, sx: 0.6, sz: 1.3, rot: 0 },
  radiant:  { seg: 8, sx: 0.88, sz: 1.08, rot: Math.PI / 8 },
};

function diamondGeometry(shape) {
  const c = SHAPE_CFG[shape] || SHAPE_CFG.round;
  // profile of a brilliant cut: table, crown, girdle, pavilion, culet
  const pts = [
    new THREE.Vector2(0.0001, 0.36), new THREE.Vector2(0.55, 0.36),
    new THREE.Vector2(0.88, 0.17), new THREE.Vector2(1.0, 0.04), new THREE.Vector2(1.0, 0.0),
    new THREE.Vector2(0.5, -0.42), new THREE.Vector2(0.0001, -0.86),
  ];
  const g = new THREE.LatheGeometry(pts, c.seg);
  g.rotateY(c.rot);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i) * c.sx, z = pos.getZ(i) * c.sz;
    if (c.taper) { const t = (z / c.sz + 1) / 2; x *= 0.55 + 0.45 * t; z += (1 - t) * -0.12; }
    pos.setXYZ(i, x, pos.getY(i), z);
  }
  const ng = g.toNonIndexed(); ng.computeVertexNormals();
  return ng;
}

export function createRing(canvas, opts = {}) {
  const mobile = matchMedia('(max-width: 900px)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(0, 0.9, opts.distance || 6.2);
  camera.lookAt(0, 0.35, 0);

  const key = new THREE.DirectionalLight(0xfff1d6, 2.6); key.position.set(3, 5, 4); scene.add(key);
  const rim = new THREE.DirectionalLight(0xc9a96e, 2.2); rim.position.set(-4, 1, -3); scene.add(rim);
  scene.add(new THREE.AmbientLight(0xffffff, 0.25));

  const root = new THREE.Group(); scene.add(root);
  const ring = new THREE.Group(); root.add(ring);

  const metal = new THREE.MeshPhysicalMaterial({ color: opts.metal || '#d9b26a', metalness: 1, roughness: 0.16, clearcoat: 0.6, clearcoatRoughness: 0.1 });
  const gemMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, metalness: 0, roughness: 0, transmission: 1, thickness: 1.4, ior: 2.42,
    dispersion: mobile ? 2 : 5, specularIntensity: 1, clearcoat: 1, envMapIntensity: 2.2, flatShading: true,
    attenuationColor: new THREE.Color('#f4f1ff'), attenuationDistance: 3,
  });
  const smallGem = new THREE.MeshPhysicalMaterial({ color: 0xdfe3ea, metalness: 0.35, roughness: 0.05, envMapIntensity: 3.2, clearcoat: 1, iridescence: 0.6, flatShading: true });

  // band
  const band = new THREE.Mesh(new THREE.TorusGeometry(1, 0.085, mobile ? 24 : 48, mobile ? 96 : 180), metal);
  band.scale.set(1, 1, 1.25);
  ring.add(band);

  // stone + head live in this group, rebuilt when style / shape changes
  const head = new THREE.Group(); head.position.y = 1.18; ring.add(head);
  let stone = null;
  let state = { shape: opts.shape || 'round', style: opts.style || 'solitaire', carat: opts.carat || 1 };

  function clear(g) { while (g.children.length) { const c = g.children.pop(); c.geometry?.dispose(); } }

  function build() {
    clear(head);
    const s = 0.34 * Math.cbrt(+state.carat || 1);
    stone = new THREE.Mesh(diamondGeometry(state.shape), gemMat);
    stone.scale.setScalar(s); stone.position.y = 0.2 * s / 0.34;
    head.add(stone);

    // prongs rise from under the girdle and lean in over the stone
    const prongGeo = new THREE.CylinderGeometry(0.016, 0.022, 0.36, 10);
    prongGeo.translate(0, 0.18, 0);
    const n = state.style === 'bezel' ? 0 : (['princess', 'emerald', 'radiant'].includes(state.shape) ? 4 : 6);
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (n === 4 ? Math.PI / 4 : 0);
      const x = Math.cos(a) * s * 1.0 * (SHAPE_CFG[state.shape]?.sx || 1), z = Math.sin(a) * s * 1.0 * (SHAPE_CFG[state.shape]?.sz || 1);
      const p = new THREE.Mesh(prongGeo, metal);
      p.position.set(x * 0.92, -0.06, z * 0.92);
      p.quaternion.setFromUnitVectors(up, new THREE.Vector3(x * 0.12, 1, z * 0.12).normalize());
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), metal); tip.position.y = 0.36; p.add(tip);
      head.add(p);
    }
    if (state.style === 'bezel') {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(s * 1.08, s * 0.8, 0.16, 48, 1, true), metal);
      cup.scale.z = SHAPE_CFG[state.shape]?.sz || 1; cup.scale.x = SHAPE_CFG[state.shape]?.sx || 1;
      cup.material.side = THREE.DoubleSide; head.add(cup);
    }
    // basket under the stone
    const basket = new THREE.Mesh(new THREE.TorusGeometry(s * 0.55, 0.02, 8, 40), metal);
    basket.rotation.x = Math.PI / 2; basket.position.y = -0.12; head.add(basket);

    const halo = state.style === 'halo' || state.style === 'hidden-halo';
    if (halo) {
      const count = 22, r = state.style === 'halo' ? s * 1.22 : s * 0.62;
      const geo = new THREE.OctahedronGeometry(0.034, 0); geo.scale(1, 0.6, 1);
      const inst = new THREE.InstancedMesh(geo, smallGem, count);
      const m = new THREE.Matrix4();
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        m.makeTranslation(Math.cos(a) * r * (SHAPE_CFG[state.shape]?.sx || 1), state.style === 'halo' ? 0.02 : -0.18, Math.sin(a) * r * (SHAPE_CFG[state.shape]?.sz || 1));
        inst.setMatrixAt(i, m);
      }
      head.add(inst);
    }
    if (state.style === 'trilogy' || state.style === 'toi-et-moi') {
      const side = state.style === 'trilogy' ? 0.55 : 0.85;
      [-1, 1].forEach(d => {
        if (state.style === 'toi-et-moi' && d === -1) return;
        const g = new THREE.Mesh(diamondGeometry(state.style === 'toi-et-moi' ? 'pear' : state.shape), gemMat);
        g.scale.setScalar(s * side);
        g.position.set(d * s * (state.style === 'trilogy' ? 1.55 : 1.45), -0.06, 0);
        g.rotation.z = -d * 0.35;
        head.add(g);
      });
      if (state.style === 'toi-et-moi') { stone.position.x = -s * 0.55; stone.rotation.z = 0.2; }
    }
  }
  build();

  // floating light dust
  const dustGeo = new THREE.BufferGeometry();
  const N = mobile ? 120 : 260, arr = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { arr[i * 3] = (Math.random() - 0.5) * 9; arr[i * 3 + 1] = (Math.random() - 0.3) * 6; arr[i * 3 + 2] = (Math.random() - 0.5) * 6; }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xead2a0, size: 0.025, transparent: true, opacity: opts.dust === false ? 0 : 0.7, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(dust);

  // pose
  ring.rotation.set(0.42, 0, 0.1);
  root.position.set(opts.offsetX || 0, opts.offsetY || 0, 0);

  let mx = 0, my = 0, tx = 0, ty = 0, scroll = 0, spin = opts.spin ?? 0.25, drag = null, dragVel = 0;
  addEventListener('pointermove', e => { tx = (e.clientX / innerWidth - 0.5); ty = (e.clientY / innerHeight - 0.5); }, { passive: true });
  if (opts.draggable) {
    canvas.style.touchAction = 'pan-y';
    canvas.addEventListener('pointerdown', e => { drag = e.clientX; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', e => { if (drag !== null) { dragVel = (e.clientX - drag) * 0.008; ring.rotation.y += dragVel; drag = e.clientX; } });
    canvas.addEventListener('pointerup', () => { drag = null; });
    canvas.style.cursor = 'grab';
  }

  function resize() {
    const r = canvas.parentElement.getBoundingClientRect();
    renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / Math.max(1, r.height);
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas.parentElement); resize();

  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(canvas);
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    if (!visible) return;
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
    mx += (tx - mx) * 0.05; my += (ty - my) * 0.05;
    if (drag === null) { dragVel *= 0.94; ring.rotation.y += spin * dt + dragVel; }
    root.rotation.x = my * 0.25 + scroll * 0.5;
    root.rotation.z = -mx * 0.12;
    root.position.y = (opts.offsetY || 0) + Math.sin(t * 0.8) * 0.06 - scroll * 0.8;
    dust.rotation.y = t * 0.02; dust.position.y = Math.sin(t * 0.3) * 0.2;
    renderer.render(scene, camera);
  });

  return {
    setMetal(hex) { metal.color.set(hex); },
    set(patch) { const before = JSON.stringify(state); state = { ...state, ...patch }; if (JSON.stringify(state) !== before) build(); },
    setScroll(p) { scroll = p; },
    pulse() { dragVel = 0.25; },
  };
}
