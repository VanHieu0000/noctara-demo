// Real-time 3D ring.
// - Band: lathed comfort-fit profile (flat inside, domed outside), tapers toward the head
// - Head: curved claw prongs rising from the band, gallery rail, optional halo / pave / side stones
// - Diamond: faceted brilliant built facet by facet, custom refraction shader with dispersion ("fire")
// - Light: CC0 studio HDRI (Poly Haven), so metal and stone reflect real softboxes
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const HDR_URL = new URL('../hdr/studio.hdr', import.meta.url).href;
let hdrPromise = null;
const loadHdr = () => (hdrPromise ||= new RGBELoader().loadAsync(HDR_URL).then(t => { t.mapping = THREE.EquirectangularReflectionMapping; return t; }).catch(() => null));

const METAL_PBR = {
  'yellow-18k': { color: '#ffc566', roughness: 0.13 },
  'white-18k':  { color: '#eeeeec', roughness: 0.1 },
  'rose-18k':   { color: '#f6b49a', roughness: 0.13 },
  platinum:     { color: '#e2e3e4', roughness: 0.16 },
};

// outline of each cut, as radius factor by angle (1 = circle)
const OUTLINE = {
  round:    { sx: 1, sz: 1, f: () => 1 },
  oval:     { sx: 0.78, sz: 1.15, f: () => 1 },
  pear:     { sx: 0.82, sz: 1.15, f: () => 1, taper: true },
  marquise: { sx: 0.58, sz: 1.3, f: a => 1 - 0.18 * Math.pow(Math.abs(Math.cos(a)), 3) },
  princess: { sx: 0.95, sz: 0.95, f: a => 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) },
  cushion:  { sx: 0.97, sz: 0.97, f: a => 1 / Math.pow(Math.pow(Math.abs(Math.cos(a)), 4) + Math.pow(Math.abs(Math.sin(a)), 4), 0.25) },
  emerald:  { sx: 0.82, sz: 1.12, f: a => { const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)); return 1 / Math.max(c, s, (c + s) / 1.3); } },
  radiant:  { sx: 0.86, sz: 1.08, f: a => { const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)); return 1 / Math.max(c, s, (c + s) / 1.32); } },
};
const outline = s => OUTLINE[s] || OUTLINE.round;
function outlinePoint(shape, a, r, y = 0) {
  const o = outline(shape);
  const k = r * o.f(a);
  let x = Math.cos(a) * k * o.sx, z = Math.sin(a) * k * o.sz;
  if (o.taper && r > 0) { const t = (z / (r * o.sz) + 1) / 2; x *= 0.5 + 0.5 * t; z += (1 - t) * -0.1 * r; }
  return new THREE.Vector3(x, y, z);
}

// ---------- brilliant cut, facet by facet ----------
function brilliantGeometry(shape) {
  // [radius, height, count, angle offset]: table, crown (stars/kites), girdle top, girdle bottom, pavilion (lower girdle), then culet
  const P = Math.PI;
  const rings = [[0.55, 0.34, 8, 0], [0.74, 0.25, 8, P / 8], [0.9, 0.13, 16, P / 16], [1, 0.022, 32, 0], [1, -0.022, 32, 0], [0.8, -0.2, 16, P / 16], [0.42, -0.52, 8, P / 8]];
  const pos = [], ringIdx = [];
  for (const [r, y, n, off] of rings) {
    const ids = [];
    for (let i = 0; i < n; i++) {
      const a = off + (i / n) * Math.PI * 2;
      const p = outlinePoint(shape, a, r, y);
      ids.push({ i: pos.length / 3, a: ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) });
      pos.push(p.x, p.y, p.z);
    }
    ids.sort((m, n2) => m.a - n2.a);
    ringIdx.push(ids);
  }
  const top = pos.length / 3; pos.push(0, 0.34, 0);
  const culet = pos.length / 3; pos.push(0, -0.86, outline(shape).taper ? -0.05 : 0);
  const idx = [];
  const fan = (ring, c) => ring.forEach((v, k) => idx.push(c, v.i, ring[(k + 1) % ring.length].i));
  const stitch = (A, B) => {
    const ang = (R, k) => R[k % R.length].a + Math.PI * 2 * Math.floor(k / R.length);
    let ia = 0, ib = 0;
    while (ia < A.length || ib < B.length) {
      if (ia < A.length && (ib >= B.length || ang(A, ia + 1) < ang(B, ib + 1))) { idx.push(A[ia % A.length].i, A[(ia + 1) % A.length].i, B[ib % B.length].i); ia++; }
      else { idx.push(A[ia % A.length].i, B[(ib + 1) % B.length].i, B[ib % B.length].i); ib++; }
    }
  };
  fan(ringIdx[0], top);
  for (let r = 0; r < ringIdx.length - 1; r++) stitch(ringIdx[r], ringIdx[r + 1]);
  fan(ringIdx[ringIdx.length - 1], culet);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

// refraction + dispersion shader; flat facet normals from screen-space derivatives
function diamondMaterial(envMap) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { envMap: { value: envMap }, ior: { value: 2.42 }, disp: { value: 0.03 }, boost: { value: 1.7 } },
    vertexShader: /* glsl */`
      varying vec3 vWorld;
      void main() {
        vec4 p = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
        #endif
        vec4 w = modelMatrix * p;
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      uniform samplerCube envMap; uniform float ior; uniform float disp; uniform float boost;
      varying vec3 vWorld;
      float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      void main() {
        vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
        vec3 v = normalize(vWorld - cameraPosition);
        if (dot(n, v) > 0.0) n = -n;
        // each facet bounces light a little differently inside the stone
        vec3 q = floor(n * 31.0);
        vec3 bend = normalize(vec3(hash(q) - 0.5, hash(q + 7.1) - 0.5, hash(q + 3.7) - 0.5));
        vec3 inner = normalize(-n + bend * 0.8);
        vec3 col;
        for (int c = 0; c < 3; c++) {
          float e = ior * (1.0 + (float(c) - 1.0) * disp);
          vec3 t = refract(v, n, 1.0 / e);
          vec3 o = reflect(t, inner);
          col[c] = texture(envMap, o)[c];
        }
        vec3 r = texture(envMap, reflect(v, n)).rgb;
        float f = 0.17 + 0.83 * pow(1.0 - max(dot(-v, n), 0.0), 5.0);
        vec3 c = mix(col, r, f) * boost;
        c = mix(c, c * c * 1.4, 0.45) + vec3(0.035);   // bright body, some dark facets, crisp flashes
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// ---------- band ----------
function bandGeometry() {
  const pts = [], N = 56, r0 = 1.0, th = 0.085, w = 0.21;
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
    const ex = c < 0 ? 0.3 : 0.75; // flat inside, domed outside
    pts.push(new THREE.Vector2(r0 + th / 2 + (th / 2) * Math.sign(c) * Math.pow(Math.abs(c), ex), (w / 2) * Math.sign(s) * Math.pow(Math.abs(s), 0.45)));
  }
  let g = new THREE.LatheGeometry(pts, 220);
  g.rotateX(Math.PI / 2); // ring lies in the XY plane, top of ring = +Y
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const top = Math.pow(Math.max(0, y / Math.hypot(x, y)), 14); // 1 at the very top
    p.setZ(i, z * (1 - 0.32 * top)); // taper toward the head
  }
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g, 1e-4);
  g.computeVertexNormals();
  return g;
}

function starTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.15, 'rgba(255,250,235,.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 1.4;
  x.beginPath(); x.moveTo(32, 2); x.lineTo(32, 62); x.moveTo(2, 32); x.lineTo(62, 32); x.stroke();
  return new THREE.CanvasTexture(c);
}

export function createRing(canvas, opts = {}) {
  const mobile = matchMedia('(max-width: 900px)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.75 : 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, 0.02).texture;

  // cube map the diamond refracts (room first, studio HDRI when loaded)
  const cubeRT = new THREE.WebGLCubeRenderTarget(mobile ? 128 : 256, { type: THREE.HalfFloatType });
  new THREE.CubeCamera(0.1, 100, cubeRT).update(renderer, room);
  const gemMat = diamondMaterial(cubeRT.texture);
  loadHdr().then(hdr => {
    if (!hdr) return;
    scene.environment = pmrem.fromEquirectangular(hdr).texture;
    scene.environmentRotation.set(0, 0.6, 0);
    cubeRT.fromEquirectangularTexture(renderer, hdr);
  });

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, 0.9, opts.distance || 6.2);
  camera.lookAt(0, 0.45, 0);

  const root = new THREE.Group(); scene.add(root);
  const ring = new THREE.Group(); root.add(ring);

  const metal = new THREE.MeshPhysicalMaterial({ metalness: 1, roughness: 0.13, envMapIntensity: 1.15, side: THREE.DoubleSide });
  function setMetal(key) {
    const m = METAL_PBR[key] || { color: key, roughness: 0.13 };
    metal.color.set(m.color); metal.roughness = m.roughness;
  }
  setMetal(opts.metal || 'yellow-18k');

  ring.add(new THREE.Mesh(bandGeometry(), metal));
  const BAND_TOP = 1.085;

  const head = new THREE.Group(); ring.add(head);
  const sparkles = [];
  const starTex = starTexture();
  let state = { shape: opts.shape || 'round', style: opts.style || 'solitaire', carat: +(opts.carat || 1) };

  function disposeTree(g) {
    g.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    while (g.children.length) g.remove(g.children[0]);
  }

  // one stone + its claws + gallery rail
  function setting(group, shape, R, { bezel = false } = {}) {
    const gem = new THREE.Mesh(brilliantGeometry(shape), gemMat);
    gem.scale.setScalar(R);
    group.add(gem);
    const pav = 0.86 * R, crown = 0.34 * R;

    if (bezel) {
      const prof = [[0.62, -0.5], [1.07, -0.08], [1.07, 0.07], [0.99, 0.09], [0.97, 0.0], [0.6, -0.46]];
      const pos = [], idx = [], N = 96, P = prof.length;
      for (let i = 0; i <= N; i++) {
        const a = (i / N) * Math.PI * 2;
        for (const [r, y] of prof) { const p = outlinePoint(shape, a, r * R, y * R); pos.push(p.x, p.y, p.z); }
      }
      for (let i = 0; i < N; i++) for (let j = 0; j < P; j++) {
        const a = i * P + j, b = i * P + (j + 1) % P, c = (i + 1) * P + j, d = (i + 1) * P + (j + 1) % P;
        idx.push(a, c, b, b, c, d);
      }
      let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
      g = mergeVertices(g, 1e-5); g.computeVertexNormals();
      group.add(new THREE.Mesh(g, metal));
      // short posts down to the band
      for (const s of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, pav * 0.7, 12), metal);
        post.position.set(s * R * 0.35, -pav * 0.75, 0); head.add(post);
      }
      return;
    }

    // gallery rail under the girdle
    const railPts = [];
    for (let i = 0; i < 64; i++) railPts.push(outlinePoint(shape, (i / 64) * Math.PI * 2, R * 0.72, -pav * 0.45));
    group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railPts, true), 96, 0.016 + R * 0.02, 8, true), metal));

    const square = ['princess', 'emerald', 'radiant', 'cushion'].includes(shape);
    const n = square ? 4 : 6;
    const pr = 0.022 + R * 0.028;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (square ? Math.PI / 4 : Math.PI / 6);
      const dir = outlinePoint(shape, a, 1, 0);
      const pts = [
        new THREE.Vector3(dir.x * R * 0.32, -pav - 0.05, dir.z * R * 0.18),
        new THREE.Vector3(dir.x * R * 0.62, -pav * 0.55, dir.z * R * 0.62),
        new THREE.Vector3(dir.x * R * 1.04, -0.05 * R, dir.z * R * 1.04),
        new THREE.Vector3(dir.x * R * 1.04, 0.1 * R, dir.z * R * 1.04),
        new THREE.Vector3(dir.x * R * 0.9, crown * 0.62, dir.z * R * 0.9),
      ];
      const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 48, pr, 12), metal));
      const tip = new THREE.Mesh(new THREE.SphereGeometry(pr * 1.25, 16, 12), metal);
      tip.position.copy(pts[4]); tip.scale.y = 0.75; group.add(tip);
      const foot = new THREE.Mesh(new THREE.SphereGeometry(pr, 12, 8), metal);
      foot.position.copy(pts[0]); group.add(foot);
    }
  }

  // small stones as one instanced mesh
  function smallStones(list, r) {
    const inst = new THREE.InstancedMesh(brilliantGeometry('round'), gemMat, list.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), s = new THREE.Vector3(r, r, r);
    list.forEach(([p, normal], i) => { q.setFromUnitVectors(up, normal.clone().normalize()); m.compose(p, q, s); inst.setMatrixAt(i, m); });
    return inst;
  }

  function build() {
    disposeTree(head); sparkles.length = 0;
    const R = 0.38 * Math.cbrt(state.carat || 1);
    const pav = 0.86 * R;
    const style = state.style;
    head.position.set(0, BAND_TOP + pav + 0.04, 0);

    if (style === 'toi-et-moi') {
      const a = new THREE.Group(), b = new THREE.Group();
      const R1 = R * 0.82, R2 = R * 0.78;
      setting(a, state.shape, R1); a.position.set(-R1 * 0.95, -0.04, 0); a.rotation.z = 0.18;
      setting(b, 'pear', R2); b.position.set(R2 * 0.95, -0.06, 0); b.rotation.set(0, Math.PI / 2, -0.18);
      head.add(a, b);
    } else {
      setting(head, state.shape, R, { bezel: style === 'bezel' });
    }

    if (style === 'trilogy') {
      [-1, 1].forEach(d => {
        const g = new THREE.Group(), r2 = R * 0.6;
        setting(g, state.shape === 'round' ? 'round' : 'pear', r2);
        g.position.set(d * (R * outline(state.shape).sx + r2 * 0.95), -pav * 0.28, 0);
        g.rotation.z = -d * 0.32;
        if (state.shape !== 'round') g.rotation.y = d * Math.PI / 2;
        head.add(g);
      });
    }

    if (style === 'halo' || style === 'hidden-halo') {
      const hidden = style === 'hidden-halo';
      const list = [], count = hidden ? 20 : 24;
      const rr = hidden ? 0.74 : 1.2, yy = hidden ? -pav * 0.4 : -0.06 * R;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const p = outlinePoint(state.shape, a, R * rr, yy);
        const out = outlinePoint(state.shape, a, 1, 0).normalize();
        list.push([p, hidden ? out.clone().add(new THREE.Vector3(0, 0.4, 0)) : new THREE.Vector3(out.x * 0.35, 1, out.z * 0.35)]);
      }
      head.add(smallStones(list, hidden ? 0.034 : 0.045 * Math.max(0.8, R / 0.38)));
      const rim = [];
      for (let i = 0; i < 96; i++) rim.push(outlinePoint(state.shape, (i / 96) * Math.PI * 2, R * rr, yy - 0.03));
      head.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim, true), 160, 0.032, 10, true), metal));
    }

    // pave stones along the top of the band for the halo style
    if (style === 'halo') {
      const list = [];
      for (const side of [-1, 1]) for (let k = 0; k < 9; k++) {
        const phi = Math.PI / 2 + side * (0.42 + k * 0.085);
        const n = new THREE.Vector3(Math.cos(phi), Math.sin(phi), 0);
        list.push([n.clone().multiplyScalar(BAND_TOP + 0.005).sub(head.position), n]);
      }
      head.add(smallStones(list, 0.042));
    }

    // a few glints that flash as the ring turns
    for (let i = 0; i < 5; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
      const a = Math.random() * Math.PI * 2, r = R * (0.3 + Math.random() * 0.6);
      sp.position.copy(outlinePoint(state.shape, a, r, 0.2 * R + Math.random() * 0.1 * R));
      sp.userData = { phase: Math.random() * 10, speed: 0.6 + Math.random() * 0.9, size: 0.18 + Math.random() * 0.22 };
      sp.scale.setScalar(0.001);
      head.add(sp); sparkles.push(sp);
    }
  }
  build();

  // floating light dust
  const dustGeo = new THREE.BufferGeometry();
  const N = mobile ? 90 : 200, arr = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { arr[i * 3] = (Math.random() - 0.5) * 9; arr[i * 3 + 1] = (Math.random() - 0.3) * 6; arr[i * 3 + 2] = (Math.random() - 0.5) * 6; }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xead2a0, size: 0.02, transparent: true, opacity: opts.dust === false ? 0 : 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(dust);

  ring.rotation.set(0.32, 0, 0.06);
  root.position.set(opts.offsetX || 0, opts.offsetY || 0, 0);

  let mx = 0, my = 0, tx = 0, ty = 0, scroll = 0, spin = opts.spin ?? 0.25, drag = null, dragVel = 0;
  addEventListener('pointermove', e => { tx = (e.clientX / innerWidth - 0.5); ty = (e.clientY / innerHeight - 0.5); }, { passive: true });
  if (opts.draggable) {
    canvas.style.touchAction = 'pan-y';
    canvas.addEventListener('pointerdown', e => { drag = e.clientX; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing'; });
    canvas.addEventListener('pointermove', e => { if (drag !== null) { dragVel = (e.clientX - drag) * 0.008; ring.rotation.y += dragVel; drag = e.clientX; } });
    canvas.addEventListener('pointerup', () => { drag = null; canvas.style.cursor = 'grab'; });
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
    root.rotation.x = my * 0.2 + scroll * 0.5;
    root.rotation.z = -mx * 0.1;
    root.position.y = (opts.offsetY || 0) + Math.sin(t * 0.8) * 0.05 - scroll * 0.8;
    dust.rotation.y = t * 0.02;
    for (const sp of sparkles) {
      const u = sp.userData;
      const flash = Math.pow(Math.max(0, Math.sin(t * u.speed + u.phase + ring.rotation.y * 2)), 24);
      sp.material.opacity = flash;
      sp.scale.setScalar(0.001 + flash * u.size);
      sp.material.rotation = t * 0.4 + u.phase;
    }
    renderer.render(scene, camera);
  });

  return {
    setMetal,
    set(patch) { const before = JSON.stringify(state); state = { ...state, ...patch, carat: +(patch.carat ?? state.carat) }; if (JSON.stringify(state) !== before) build(); },
    setScroll(p) { scroll = p; },
    pulse() { dragVel = 0.25; },
    ready: loadHdr(),
  };
}
