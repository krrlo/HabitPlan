import * as THREE from './lib/three.module.min.js';

// 습관 정원 3D 마을: 캐릭터, 습관 나무, 성공할수록 늘어나는 집
export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xbfe6ff);
  scene.fog = new THREE.Fog(0xbfe6ff, 22, 48);

  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  let camAngle = 0.6, camPitch = 0.62, camDist = 15;
  const placeCamera = () => {
    camera.position.set(
      Math.sin(camAngle) * Math.cos(camPitch) * camDist,
      Math.sin(camPitch) * camDist,
      Math.cos(camAngle) * Math.cos(camPitch) * camDist);
    camera.lookAt(0, 0.8, 0);
  };

  scene.add(new THREE.HemisphereLight(0xffffff, 0x88aa77, 1.0));
  const sun = new THREE.DirectionalLight(0xfff2cc, 1.4);
  sun.position.set(6, 12, 5);
  scene.add(sun);

  // ---- 땅 ----
  const ground = new THREE.Mesh(
    new THREE.CylinderGeometry(11, 11.6, 0.8, 40),
    new THREE.MeshLambertMaterial({ color: 0x7fcf6a }));
  ground.position.y = -0.4;
  scene.add(ground);
  const path = new THREE.Mesh(
    new THREE.CylinderGeometry(1.7, 1.7, 0.05, 32),
    new THREE.MeshLambertMaterial({ color: 0xe9d9a6 }));
  path.position.y = 0.02;
  scene.add(path);

  // ---- 공유 재질/지오메트리 ----
  const mat = c => new THREE.MeshLambertMaterial({ color: c });
  const M = {
    trunk: mat(0x8b5e3c), leaf: mat(0x3fae4e), leafDark: mat(0x2f8f45),
    wilt: mat(0xa88a4a), wall: null, door: mat(0x7a4b2a),
    flower: mat(0xff7aa8), fruit: mat(0xff5a4a), soil: mat(0x8b6b4a),
    skin: mat(0xffd9b3), shirt: mat(0x4c8dff), hat: mat(0xff8a3d), eye: mat(0x222222),
  };
  const G = {
    cyl: new THREE.CylinderGeometry(0.12, 0.16, 1, 8),
    cone: new THREE.ConeGeometry(1, 1, 8),
    sphere: new THREE.SphereGeometry(1, 12, 10),
    box: new THREE.BoxGeometry(1, 1, 1),
    roof: new THREE.ConeGeometry(1, 1, 4),
  };
  const WALLS = [0xfff1d6, 0xffd6d6, 0xd6ecff, 0xe3ffd6, 0xf2d6ff, 0xffe9a8];
  const ROOFS = [0xd9534f, 0x5b7fd6, 0x8e5bd6, 0xe0892f, 0x3fa58a];

  const mesh = (g, m, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z); o.scale.set(sx, sy, sz);
    return o;
  };

  // ---- 습관 나무 (단계 0~5, 시들면 갈색) ----
  function buildTree(stage, wilted) {
    const t = new THREE.Group();
    t.add(mesh(G.cyl, M.soil, 0, 0.04, 0, 3.2, 0.1, 3.2));   // 흙 받침
    if (stage === 0) {
      t.add(mesh(G.sphere, M.soil, 0, 0.12, 0, 0.2, 0.14, 0.2));
      return t;
    }
    const h = [0, 0.35, 0.8, 1.2, 1.6, 2.1][stage];
    const leafM = wilted ? M.wilt : (stage % 2 ? M.leaf : M.leafDark);
    t.add(mesh(G.cyl, M.trunk, 0, h / 2, 0, 0.8 + stage * 0.12, h, 0.8 + stage * 0.12));
    if (stage === 1) {
      t.add(mesh(G.sphere, leafM, 0, h + 0.1, 0, 0.22, 0.18, 0.22));
    } else {
      const r = 0.35 + stage * 0.14;
      const crown = mesh(G.sphere, leafM, 0, h + r * 0.7, 0, r, r * 0.9, r);
      t.add(crown);
      if (stage >= 3) t.add(mesh(G.sphere, leafM, r * 0.5, h + r * 0.3, 0, r * 0.65, r * 0.6, r * 0.65));
      if (stage >= 4 && !wilted) {
        for (let i = 0; i < 4; i++) {
          const a = i * Math.PI / 2 + 0.4;
          t.add(mesh(G.sphere, stage === 5 ? M.fruit : M.flower,
            Math.cos(a) * r * 0.9, h + r * (0.5 + 0.3 * (i % 2)), Math.sin(a) * r * 0.9, 0.12, 0.12, 0.12));
        }
      }
    }
    if (wilted) { t.rotation.z = 0.18; t.scale.y = 0.85; }
    return t;
  }

  // ---- 집 ----
  function buildHouse(i) {
    const g = new THREE.Group();
    const w = new THREE.MeshLambertMaterial({ color: WALLS[i % WALLS.length] });
    const r = new THREE.MeshLambertMaterial({ color: ROOFS[i % ROOFS.length] });
    g.add(mesh(G.box, w, 0, 0.55, 0, 1.3, 1.1, 1.3));
    const roof = mesh(G.roof, r, 0, 1.5, 0, 1.25, 0.9, 1.25);
    roof.rotation.y = Math.PI / 4;
    g.add(roof);
    g.add(mesh(G.box, M.door, 0, 0.35, 0.66, 0.34, 0.7, 0.06));
    g.add(mesh(G.box, M.skin, 0.4, 0.7, 0.66, 0.22, 0.22, 0.05));
    return g;
  }
  // i번째 집 자리: 바깥쪽 고리에 순서대로
  function housePos(i) {
    const ring = i < 8 ? 0 : 1, k = ring ? i - 8 : i;
    const n = ring ? 10 : 8;
    const a = (k / n) * Math.PI * 2 + (ring ? 0.3 : 0);
    const rad = ring ? 9.0 : 6.6;
    return [Math.cos(a) * rad, Math.sin(a) * rad];
  }
  // j번째 습관 나무 자리: 안쪽 고리
  function treePos(j, n) {
    const a = (j / Math.max(n, 1)) * Math.PI * 2 + Math.PI / 6;
    const rad = n === 1 ? 2.8 : 3.2 + (j % 2) * 0.6;
    return [Math.cos(a) * rad, Math.sin(a) * rad];
  }

  const treeGroup = new THREE.Group();
  const houseGroup = new THREE.Group();
  scene.add(treeGroup, houseGroup);
  let houseCount = -1;           // 처음엔 애니메이션 없이 배치
  const popping = [];

  // 장식용 나무/풀 (고정)
  const deco = new THREE.Group();
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + 0.2, rad = 10.2;
    const p = new THREE.Group();
    p.add(mesh(G.cyl, M.trunk, 0, 0.3, 0, 0.7, 0.6, 0.7));
    p.add(mesh(G.cone, M.leafDark, 0, 0.9, 0, 0.45, 0.9, 0.45));
    p.position.set(Math.cos(a) * rad, 0, Math.sin(a) * rad);
    deco.add(p);
  }
  scene.add(deco);

  // ---- 캐릭터 ----
  const hero = new THREE.Group();
  const body = new THREE.Group();
  body.add(mesh(G.sphere, M.shirt, 0, 0.45, 0, 0.32, 0.4, 0.28));
  const head = new THREE.Group();
  head.add(mesh(G.sphere, M.skin, 0, 0, 0, 0.3, 0.3, 0.3));
  head.add(mesh(G.sphere, M.eye, -0.11, 0.03, 0.26, 0.04, 0.05, 0.04));
  head.add(mesh(G.sphere, M.eye, 0.11, 0.03, 0.26, 0.04, 0.05, 0.04));
  head.add(mesh(G.cone, M.hat, 0, 0.36, 0, 0.26, 0.4, 0.26));
  head.position.y = 1.1;
  body.add(head);
  const legL = mesh(G.cyl, M.eye, -0.12, 0.12, 0, 0.8, 0.24, 0.8);
  const legR = mesh(G.cyl, M.eye, 0.12, 0.12, 0, 0.8, 0.24, 0.8);
  hero.add(body, legL, legR);
  hero.position.set(0, 0, 0.6);
  scene.add(hero);

  let target = new THREE.Vector3(1.5, 0, 1);
  let wait = 0, jumpT = -1, sad = false;
  const pickTarget = () => {
    const a = Math.random() * Math.PI * 2, r = 1 + Math.random() * 4.2;
    target.set(Math.cos(a) * r, 0, Math.sin(a) * r);
  };

  // ---- 꽃가루(축하) ----
  const confetti = [];
  const CONF_COLORS = [0xff5a8a, 0xffd34d, 0x5ad1ff, 0x7cf08a, 0xc08cff];
  function celebrate() {
    jumpT = 0;
    for (let i = 0; i < 36; i++) {
      const m = mesh(G.box, mat(CONF_COLORS[i % 5]), hero.position.x, 1.2, hero.position.z, 0.08, 0.08, 0.08);
      scene.add(m);
      confetti.push({ m, vx: (Math.random() - 0.5) * 3.2, vy: 3 + Math.random() * 3, vz: (Math.random() - 0.5) * 3.2, life: 1.4 });
    }
  }

  // ---- 상태 반영 ----
  function update({ habits, houses, anyWilted }) {
    sad = anyWilted;
    while (treeGroup.children.length) treeGroup.remove(treeGroup.children[0]);
    habits.forEach((h, j) => {
      const t = buildTree(h.stage, h.wilted);
      const [x, z] = treePos(j, habits.length);
      t.position.set(x, 0, z);
      treeGroup.add(t);
    });
    const want = Math.min(houses, 18);
    if (houseCount < 0) {
      for (let i = 0; i < want; i++) addHouse(i, false);
    } else {
      for (let i = houseCount; i < want; i++) addHouse(i, true);
      while (houseGroup.children.length > want) houseGroup.remove(houseGroup.children.pop());
    }
    houseCount = want;
  }
  function addHouse(i, animate) {
    const h = buildHouse(i);
    const [x, z] = housePos(i);
    h.position.set(x, 0, z);
    h.rotation.y = Math.atan2(-x, -z);
    houseGroup.add(h);
    if (animate) { h.scale.setScalar(0.01); popping.push({ o: h, t: 0 }); }
  }

  // ---- 카메라 드래그 ----
  let drag = null;
  canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (!drag) return;
    camAngle -= (e.clientX - drag.x) * 0.008;
    camPitch = Math.min(1.2, Math.max(0.25, camPitch + (e.clientY - drag.y) * 0.006));
    drag = { x: e.clientX, y: e.clientY };
  });
  const endDrag = () => { drag = null; };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  // ---- 크기/루프 ----
  function resize() {
    const w = canvas.clientWidth || 300, h = canvas.clientHeight || 300;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    camDist = w / h < 1 ? 25 : 16;
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  const clock = new THREE.Clock();
  let time = 0;
  function frame() {
    requestAnimationFrame(frame);
    if (document.hidden) { clock.getDelta(); return; }
    const dt = Math.min(clock.getDelta(), 0.05);
    time += dt;

    if (!drag) camAngle += dt * 0.05;
    placeCamera();

    // 캐릭터 이동
    const speed = sad ? 0.9 : 1.6;
    const to = target.clone().sub(hero.position); to.y = 0;
    const dist = to.length();
    let moving = false;
    if (jumpT < 0) {
      if (wait > 0) wait -= dt;
      else if (dist < 0.1) { wait = 0.8 + Math.random() * 1.6; pickTarget(); }
      else {
        to.normalize();
        hero.position.addScaledVector(to, speed * dt);
        hero.rotation.y = Math.atan2(to.x, to.z);
        moving = true;
      }
    }
    const swing = moving ? Math.sin(time * 10) * 0.5 : 0;
    legL.rotation.x = swing; legR.rotation.x = -swing;
    body.position.y = moving ? Math.abs(Math.sin(time * 10)) * 0.06 : Math.sin(time * 2) * 0.012;
    head.rotation.x = sad ? 0.35 : 0;
    // 점프
    if (jumpT >= 0) {
      jumpT += dt;
      const p = jumpT / 0.9;
      hero.position.y = Math.max(0, Math.sin(p * Math.PI * 2) * 0.9 * (1 - p * 0.3));
      hero.rotation.y += dt * 9;
      if (p >= 1) { jumpT = -1; hero.position.y = 0; }
    }
    // 집 등장 애니메이션
    for (let i = popping.length - 1; i >= 0; i--) {
      const p = popping[i]; p.t += dt;
      const k = Math.min(p.t / 0.7, 1);
      const s = k < 1 ? 1 + Math.sin(k * Math.PI) * 0.25 * (1 - k) : 1;
      p.o.scale.setScalar(Math.max(0.01, k * s));
      if (k >= 1) popping.splice(i, 1);
    }
    // 꽃가루
    for (let i = confetti.length - 1; i >= 0; i--) {
      const c = confetti[i];
      c.life -= dt; c.vy -= 9 * dt;
      c.m.position.x += c.vx * dt; c.m.position.y += c.vy * dt; c.m.position.z += c.vz * dt;
      c.m.rotation.x += dt * 8; c.m.rotation.y += dt * 6;
      if (c.life <= 0 || c.m.position.y < 0) { scene.remove(c.m); c.m.material.dispose(); confetti.splice(i, 1); }
    }
    // 나무 살랑살랑
    treeGroup.children.forEach((t, i) => { t.rotation.z = (t.userData.base ?? (t.userData.base = t.rotation.z)) + Math.sin(time * 1.5 + i) * 0.02; });

    renderer.render(scene, camera);
  }
  frame();

  return { update, celebrate };
}
