import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { COLORS, FLOOR_M, distToRing, groundAt, inRing, isWing, largest, lotsOf, outline, placeOf, sunAt, type ComplexModel, type Mesh, type ModelLot, type Part, type Point, type Thing } from "@/lib/complexModel";
import type { ComplexMap } from "@/lib/parcels";

/**
 * 단지 3D 모형 그리기. three.js가 커서 화면을 열 때만 불러와요: `await import("@/components/model3d/scene")`
 * 좌표: x는 동쪽, z는 남쪽, y는 높이 (모두 미터)
 */
export type SceneData = { map: ComplexMap; units: { id: string; lotNo: string; occupied: boolean }[]; mine: string | null; model: ComplexModel };
export type View = "all" | "top" | "home";
export type Scene3d = {
  set: (d: SceneData, keepView?: boolean) => void;
  sun: (month: number, hour: number) => boolean;
  view: (v: View | { lot: number }) => void;
  select: (lot: number | null) => void;
  labels: (on: boolean) => void;
  /** 왼쪽 단추나 한 손가락으로 끌 때: turn은 돌리기, move는 보는 자리 옮기기 */
  drag: (mode: "turn" | "move") => void;
  /** 오른쪽 몇 픽셀을 단추판이 가리는지. 단지가 남은 자리 가운데에 오게 해요 */
  cover: (px: number) => void;
  dispose: () => void;
};

type V3 = [number, number, number];
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** inPage: 글과 함께 있는 화면 속 모형. 휠과 세로로 미는 손가락은 모형이 아니라 화면을 넘겨요 */
export function createScene(box: HTMLElement, labelBox: HTMLElement, onPick: (lot: number | null) => void, inPage = false): Scene3d {
  const small = Math.min(innerWidth, innerHeight) < 600;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.domElement.style.cssText = "display:block;touch-action:none;cursor:grab";
  box.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#ffffff");
  const camera = new THREE.PerspectiveCamera(34, 1, 1, 4000);
  const controls = new OrbitControls(camera, renderer.domElement);
  Object.assign(controls, { enableDamping: !still, dampingFactor: 0.08, maxPolarAngle: 1.5, minDistance: 14, screenSpacePanning: false, zoomToCursor: true, keyPanSpeed: 30 });
  renderer.domElement.tabIndex = 0; // 화살표 키로도 옮겨요
  controls.listenToKeyEvents(renderer.domElement);
  const hemi = new THREE.HemisphereLight("#eaf2ff", "#cfc9b4", 1.5);
  const light = new THREE.DirectionalLight("#fff3df", 3);
  light.castShadow = true;
  light.shadow.mapSize.setScalar(small ? 2048 : 4096);
  light.shadow.bias = -0.0012;
  light.shadow.normalBias = small ? 0.4 : 0.3;
  scene.add(hemi, light, light.target);

  let group = new THREE.Group();
  let lots: ModelLot[] = [];
  let data: SceneData | null = null;
  let pickable: THREE.Mesh[] = [];
  let marks: { el: HTMLElement; pos: THREE.Vector3; lot: number }[] = [];
  let rim: THREE.Vector3[] = [];
  const mid = v3(0, 0, 0);
  let radius = 100;
  let now = { month: 3, hour: 11 };
  let chosen: number | null = null;
  let dirty = true;
  let showLabels = true;
  let fly: { p0: THREE.Vector3; t0: THREE.Vector3; p1: THREE.Vector3; t1: THREE.Vector3; at: number } | null = null;
  const glow = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: "#ff5b2e", transparent: true, opacity: 0.26, depthWrite: false }));
  glow.visible = false;
  scene.add(glow);

  // ── 재료와 덩어리 ──
  const mats = new Map<string, THREE.MeshStandardMaterial>();
  const mat = (color: string, o: THREE.MeshStandardMaterialParameters = {}) => {
    const key = color + JSON.stringify(o);
    if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide, ...o }));
    return mats.get(key)!;
  };
  const WALL = mat("#f5f3ee");
  const GLASS = mat("#4d626f", { roughness: 0.35, metalness: 0.1 });
  const PANEL = mat("#1f3352", { roughness: 0.3, metalness: 0.4 });
  const CONCRETE = mat("#c9c7c1");
  const colorOf = (c: number) => (COLORS[c] ?? COLORS[0]).hex;

  function put(geo: THREE.BufferGeometry, m: THREE.Material, lot?: number, cast = true) {
    const o = new THREE.Mesh(geo, m);
    o.castShadow = cast;
    o.receiveShadow = true;
    if (lot !== undefined) {
      o.userData.lot = lot;
      pickable.push(o);
    }
    group.add(o);
    return o;
  }
  const geoOf = (pos: number[], idx?: number[]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    if (idx) g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  /** 위에서 본 다각형들(구멍 포함)을 y 높이의 면으로 */
  function topOf(rings: Point[][], y: number | ((p: Point) => number)) {
    const sorted = [...rings].sort((a, b) => Math.abs(THREE.ShapeUtils.area(b.map(([x, z]) => new THREE.Vector2(x, z)))) - Math.abs(THREE.ShapeUtils.area(a.map(([x, z]) => new THREE.Vector2(x, z)))));
    const outer: { shape: THREE.Shape; ring: Point[] }[] = [];
    for (const r of sorted) {
      const pts = r.map(([x, z]) => new THREE.Vector2(x, -z));
      const host = outer.find((o) => inRing(o.ring, r[0]));
      if (host) host.shape.holes.push(new THREE.Path(pts));
      else outer.push({ shape: new THREE.Shape(pts), ring: r });
    }
    const g = new THREE.ShapeGeometry(outer.map((o) => o.shape));
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setY(i, typeof y === "number" ? y : y([p.getX(i), p.getZ(i)]));
    if (typeof y !== "number") g.computeVertexNormals();
    return g;
  }
  function sideOf(ring: Point[], y0: number | ((p: Point) => number), y1: number) {
    const pos: number[] = [];
    const lo = (p: Point) => (typeof y0 === "number" ? y0 : y0(p));
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      pos.push(a[0], lo(a), a[1], b[0], lo(b), b[1], b[0], y1, b[1], a[0], lo(a), a[1], b[0], y1, b[1], a[0], y1, a[1]);
    });
    return geoOf(pos);
  }
  const quad = (a: V3, b: V3, c: V3, d: V3, m: THREE.Material, lot?: number, cast = true) => put(geoOf([...a, ...b, ...c, ...a, ...c, ...d]), m, lot, cast);

  // ── 집 ──
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  /** 벽을 따라 띄엄띄엄 창 (실제 창 자리가 아니라 모형용) */
  function windows(p: Point, q: Point, c: Point, y: number, floors: number, lot: number) {
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (L < 3.6) return;
    const [ux, uz] = [(q[0] - p[0]) / L, (q[1] - p[1]) / L];
    let [nx, nz] = [-uz, ux];
    if (((p[0] + q[0]) / 2 - c[0]) * nx + ((p[1] + q[1]) / 2 - c[1]) * nz < 0) [nx, nz] = [-nx, -nz];
    const pos: number[] = [];
    for (let f = 0; f < Math.floor(floors + 0.2); f++)
      for (let s = 1; s < L - 2.2; s += 3.4 + rand() * 1.6) {
        const [w, lo, hi] = [1 + rand() * 1.1, y + f * FLOOR_M + (rand() < 0.35 ? 0.3 : 1), y + f * FLOOR_M + 2.35];
        const a = [p[0] + ux * s + nx * 0.05, p[1] + uz * s + nz * 0.05];
        const b = [a[0] + ux * w, a[1] + uz * w];
        pos.push(a[0], lo, a[1], b[0], lo, b[1], b[0], hi, b[1], a[0], lo, a[1], b[0], hi, b[1], a[0], hi, a[1]);
      }
    if (pos.length) put(geoOf(pos), GLASS, lot, false);
  }

  const LOOKS = { g: { roughness: 0.35, metalness: 0.1 }, r: { roughness: 0.55, metalness: 0.25 }, p: { roughness: 0.3, metalness: 0.4 }, t: { roughness: 0.2, transparent: true, opacity: 0.45 } } as const;
  /** 삼각형으로 적은 모양 그대로 */
  function mesh(m: Mesh, y: number, lot?: number) {
    let g = geoOf(m.p.map((v, i) => (i % 3 === 1 ? v + y : v)), m.i);
    if (!m.s) {
      const flat = g.toNonIndexed();
      g.dispose();
      flat.computeVertexNormals();
      g = flat;
    }
    put(g, mat(m.c, m.m && LOOKS[m.m]), lot, !m.n);
  }

  function building(p: Part, y: number, lot: number) {
    if (p.k === "m") return p.mesh.forEach((m) => mesh(m, y, lot));
    const base = outline(p);
    const top = y + p.f * FLOOR_M;
    const c: Point = [base.reduce((s, q) => s + q[0], 0) / base.length, base.reduce((s, q) => s + q[1], 0) / base.length];
    const roofless = p.k !== "g";
    if (roofless) {
      put(sideOf(base, y - 0.5, top), WALL, lot);
      put(topOf([base], top), WALL, lot);
      put(topOf([base.map(([x, z]): Point => [c[0] + (x - c[0]) * 0.93, c[1] + (z - c[1]) * 0.93])], top + 0.05), mat(colorOf(p.c)), lot, false);
      if (p.k === "d") base.forEach((a, i) => { const b = base[(i + 1) % base.length]; quad([a[0], top, a[1]], [b[0], top, b[1]], [b[0], top + 0.9, b[1]], [a[0], top + 0.9, a[1]], mat("#dfe7ea", { transparent: true, opacity: 0.45, roughness: 0.2 }), lot, false); });
      base.forEach((a, i) => windows(a, base[(i + 1) % base.length], c, y, p.f, lot));
      if (p.k === "f" && p.s) for (const t of [-0.28, 0.05]) { const at = (s: number, u: number, yy: number): V3 => { const f = (i: 0 | 1) => base[0][i] + (base[1][i] - base[0][i]) * s + (base[3][i] - base[0][i]) * u; return [f(0), yy, f(1)]; }; quad(at(0.12, 0.5 + t, top + 0.75), at(0.88, 0.5 + t, top + 0.75), at(0.88, 0.5 + t + 0.22, top + 0.4), at(0.12, 0.5 + t + 0.22, top + 0.4), PANEL, lot); }
      return;
    }
    if (!isWing(p)) return;
    const h = p.w / 2;
    const [ux, uz] = [Math.cos((p.a * Math.PI) / 180), Math.sin((p.a * Math.PI) / 180)];
    const at = (s: number, t: number, yy: number): V3 => [p.x + ux * (s - p.l / 2) - uz * t, yy, p.y + uz * (s - p.l / 2) + ux * t];
    const rise = Math.min(2.7, h * 0.85);
    const [eave, ridge, o, k, lift] = [top - 0.4, top + rise - 0.4, 0.35, rise / h, 0.22];
    put(sideOf(base, y - 0.5, eave), WALL, lot);
    for (const s of [0, p.l]) put(geoOf([...at(s, -h, eave), ...at(s, h, eave), ...at(s, 0, ridge)]), WALL, lot);
    const roof = mat(colorOf(p.c), { roughness: 0.55, metalness: 0.25 });
    const ed = eave - o * k;
    for (const g of [-1, 1]) {
      quad(at(-o, g * (h + o), ed + lift), at(p.l + o, g * (h + o), ed + lift), at(p.l + o, 0, ridge + lift), at(-o, 0, ridge + lift), roof, lot);
      quad(at(-o, g * (h + o), ed), at(p.l + o, g * (h + o), ed), at(p.l + o, g * (h + o), ed + lift), at(-o, g * (h + o), ed + lift), roof, lot);
      for (const s of [-o, p.l + o]) quad(at(s, g * (h + o), ed), at(s, 0, ridge), at(s, 0, ridge + lift), at(s, g * (h + o), ed + lift), WALL, lot);
      if ((p.s === "R" && g === 1) || (p.s === "L" && g === -1)) {
        const y1 = (t: number) => ridge - t * k + lift + 0.12;
        for (let i = 0; i < Math.floor((p.l - 2) / 2); i++) for (const [t0, t1] of [[0.12, 0.48], [0.52, 0.88]]) {
          const a = 1 + i * 2;
          quad(at(a, g * h * t0, y1(h * t0)), at(a + 1.85, g * h * t0, y1(h * t0)), at(a + 1.85, g * h * t1, y1(h * t1)), at(a, g * h * t1, y1(h * t1)), PANEL, lot);
        }
      }
    }
    // 뾰족지붕 끝에는 큰 창
    for (const [s, d] of [[0, -0.06], [p.l, 0.06]]) {
      const q = h * 0.62;
      const y3 = eave + 0.1;
      if (p.f >= 1.9) put(geoOf([at(s + d, -q, y3 - 2), at(s + d, q, y3 - 2), at(s + d, q, y3), at(s + d, -q, y3 - 2), at(s + d, q, y3), at(s + d, -q, y3), at(s + d, -q, y3), at(s + d, q, y3), at(s + d, 0, y3 + q * k)].flat()), GLASS, lot, false);
      quad(at(s + d, -q, y + 0.3), at(s + d, q, y + 0.3), at(s + d, q, y + 2.5), at(s + d, -q, y + 2.5), GLASS, lot, false);
    }
    windows(base[0], base[1], c, y, p.f, lot);
    windows(base[2], base[3], c, y, p.f, lot);
  }

  function thing(t: Thing, ground: (p: Point) => number, topAt: (p: Point) => number) {
    if (t.k === "road") {
      put(topOf(t.rings, (p) => ground(p) + 0.06), mat("#dcd9d1"), undefined, false);
      return;
    }
    if (t.k === "stairs") {
      const [a, b] = [t.a, t.b];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n = Math.max(4, Math.round(L / 0.9));
      for (let i = 0; i < n; i++) {
        const p: Point = [a[0] + ((b[0] - a[0]) * (i + 0.5)) / n, a[1] + ((b[1] - a[1]) * (i + 0.5)) / n];
        const o = put(new THREE.BoxGeometry(3, 0.5, L / n + 0.02), mat("#efece4"));
        o.position.set(p[0], ground(p) + 0.15, p[1]);
        o.rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]);
      }
      return;
    }
    const c: Point = [t.pts.reduce((s, p) => s + p[0], 0) / t.pts.length, t.pts.reduce((s, p) => s + p[1], 0) / t.pts.length];
    const inset = (k: number) => t.pts.map(([x, z]): Point => [c[0] + (x - c[0]) * k, c[1] + (z - c[1]) * k]);
    const y = topAt(c);
    if (t.k === "court") {
      put(topOf([t.pts], y + 0.05), mat("#4f9a6b"), undefined, false);
      put(topOf([inset(0.92), inset(0.88)], y + 0.08), mat("#ffffff"), undefined, false);
      return;
    }
    put(sideOf(t.pts, (p) => ground(p) - 0.5, y + 0.5), CONCRETE);
    put(topOf([t.pts], y + 0.5), mat("#7fa65c"), undefined, false);
    put(topOf([inset(0.72)], y + 0.56), mat("#d8b48a"), undefined, false);
    const part = (w: number, hh: number, d: number, color: string, dx: number, dy: number, dz: number, rx = 0) => { const o = put(new THREE.BoxGeometry(w, hh, d), mat(color)); o.position.set(c[0] + dx, y + 0.5 + dy, c[1] + dz); o.rotation.x = rx; };
    part(2.2, 0.15, 2.2, "#e8a33d", 0, 1.7, -1);
    part(2.4, 0.12, 2.4, "#c8483c", 0, 3.1, -1);
    for (const [dx, dz] of [[-1, -2], [1, -2], [-1, 0], [1, 0]]) part(0.14, 3.1, 0.14, "#5b6b73", dx, 1.55, dz);
    part(0.9, 0.1, 3.3, "#3f86c6", 0, 0.95, 1.6, 0.52);
  }

  // ── 전체를 세우기 ──
  function clear() {
    group.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); if (o instanceof THREE.InstancedMesh) o.dispose(); } });
    scene.remove(group);
    group = new THREE.Group();
    pickable = [];
    labelBox.replaceChildren();
    marks = [];
  }

  function set(d: SceneData, keepView = false) {
    clear();
    data = d;
    seed = 7;
    scene.add(group);
    const { map, model } = d;
    lots = lotsOf(map, d.units, model);
    const [w, h] = [map.w / 10, map.h / 10];
    const levels = lots.map((l) => l.h);
    const hilly = Boolean(model.terrain) || levels.some((x) => x !== levels[0]);
    // 높이가 없는 단지는 땅이 길보다 한 뼘 올라오게만 해요
    const curb = hilly ? 0 : 0.25;
    const drop = model.terrain ? 0 : hilly ? 0.5 : 0;
    const land = model.land;
    const ground = (p: Point) => groundAt(lots, model.terrain, p) - drop;
    const topAt = (p: Point) => { const l = lots.find((x) => !x.common && inRing(largest(x.rings), p)); return l ? l.h + curb : ground(p); };

    // 바닥: 단지보다 넉넉한 네모
    const T = model.terrain;
    const pad = Math.max(w, h) * 0.09 + 6;
    const [x0, z0, x1, z1] = T ? [T.x, T.y, T.x + T.step * (T.cols - 1), T.y + T.step * (T.h.length / T.cols - 1)] : [-pad, -pad, w + pad, h + pad];
    const nx = T ? T.cols : Math.min(90, Math.ceil((x1 - x0) / 4) + 1);
    const nz = T ? T.h.length / T.cols : Math.min(90, Math.ceil((z1 - z0) / 4) + 1);
    const pos: number[] = [];
    const idx: number[] = [];
    let low = Infinity;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const p: Point = [x0 + ((x1 - x0) * i) / (nx - 1), z0 + ((z1 - z0) * j) / (nz - 1)];
      const l = lots.find((q) => !q.common && inRing(largest(q.rings), p));
      let y = l ? Math.min(ground(p), l.h - 0.4) : ground(p);
      // 땅을 그대로 적은 모형에서는 배치도와 어긋난 틈만 메우게, 둘레에서 가장 낮은 높이보다 더 아래에 깔아요
      if (land && T) for (const dx of [-1, 0, 1]) for (const dz of [-1, 0, 1]) y = Math.min(y, ground([p[0] + dx * T.step, p[1] + dz * T.step]) - 0.4);
      low = Math.min(low, y);
      pos.push(p[0], y, p[1]);
      if (i && j) idx.push((j - 1) * nx + i - 1, j * nx + i - 1, j * nx + i, (j - 1) * nx + i - 1, j * nx + i, (j - 1) * nx + i);
    }
    put(geoOf(pos, idx), mat(T ? "#a9b98a" : "#dfe5d6"), undefined, false);
    land?.forEach((m) => mesh(m, 0));
    if (!land) { // 받침의 옆면
      const edge = [...Array(nx).keys()].concat([...Array(nz).keys()].map((j) => j * nx + nx - 1), [...Array(nx).keys()].map((i) => nz * nx - 1 - i), [...Array(nz).keys()].map((j) => (nz - 1 - j) * nx));
      const s: number[] = [];
      for (let i = 1; i < edge.length; i++) { const [a, b] = [edge[i - 1] * 3, edge[i] * 3]; const f = low - 4; s.push(pos[a], f, pos[a + 2], pos[b], f, pos[b + 2], pos[b], pos[b + 1], pos[b + 2], pos[a], f, pos[a + 2], pos[b], pos[b + 1], pos[b + 2], pos[a], pos[a + 1], pos[a + 2]); }
      put(geoOf(s), mat("#d8d2c4"), undefined, false);
    }

    rim = [];
    for (const l of lots) {
      if (l.common && !l.house && land) {
        // 길은 land에 이미 있어요
      } else if (l.common && !l.house) {
        // 길과 공용 땅은 바닥을 따라 얇게
        const dense = l.rings.map((r) => r.flatMap((p, i) => { const q = r[(i + 1) % r.length]; const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 6)); return Array.from({ length: n }, (_, k): Point => [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]); }));
        const green = /놀이|공원|정원|녹지|화단/.test(l.name);
        put(topOf(hilly ? dense : l.rings, (p) => ground(p) + 0.08), mat(green ? "#8db56b" : "#d9d9d6"), l.i, false);
        if (/놀이/.test(l.name) && !model.things.some((t) => t.k === "play")) thing({ k: "play", pts: disc(l.mid, 5) }, ground, ground);
      } else {
        const y = l.h + curb;
        for (const r of l.rings) put(sideOf(r, (p) => Math.min(ground(p), y) - (land ? 6 : 0.6), y), CONCRETE, l.i);
        put(topOf(l.rings, y), mat(l.common ? "#cfcac0" : l.house ? "#9dbb78" : "#d3cfa9"), l.i);
        for (const p of l.house ?? []) building(p, y, l.i);
      }
      if (l.name || l.unitId) mark(l, l.h + curb + (l.house ? Math.max(...l.house.map((p) => p.f)) * FLOOR_M + 4 : 1.2));
      if (!l.common || l.name) for (const p of largest(l.rings)) rim.push(v3(p[0], l.h + (l.house ? 7 : 0), p[1]));
    }
    for (const t of model.things) thing(t, ground, topAt);
    trees(ground, curb);
    if (!rim.length) rim = [v3(0, 0, 0), v3(w, 0, h)];

    const b = new THREE.Box3().setFromPoints(rim);
    b.getCenter(mid);
    radius = Math.max(30, b.getSize(v3(0, 0, 0)).length() / 2);
    controls.maxDistance = radius * 9;
    scene.fog = T ? new THREE.Fog("#ffffff", radius * 6, radius * 14) : null;
    const s = radius * 1.15 + 15;
    Object.assign(light.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 10, far: radius * 8 });
    light.shadow.camera.updateProjectionMatrix();
    light.target.position.copy(mid);
    sun(now.month, now.hour);
    select(chosen !== null && lots[chosen] ? chosen : null);
    if (!keepView) view("all", true);
    dirty = true;
  }

  function mark(l: ModelLot, y: number) {
    const me = l.unitId && l.unitId === data?.mine;
    const el = document.createElement("span");
    el.textContent = me ? "우리 집" : l.name || "?";
    el.className = `absolute left-0 top-0 whitespace-nowrap rounded-full px-1.5 text-[11px] font-bold leading-[18px] pc:text-[13px] pc:leading-5 ${me ? "bg-point text-ink" : l.common ? "bg-[#2f6b4f] text-white" : l.house ? "bg-ink text-white" : "bg-white text-mute shadow-[inset_0_0_0_1px_#cfd1d5]"}`;
    labelBox.append(el);
    marks.push({ el, pos: v3(l.mid[0], y, l.mid[1]), lot: l.i });
  }

  function trees(ground: (p: Point) => number, curb: number) {
    const woods = data!.model.woods ?? [];
    const list: { x: number; y: number; z: number; s: number; kind: number }[] = [];
    for (const [x, z, s, kind = 0] of woods) {
      const l = lots.find((q) => !q.common && inRing(largest(q.rings), [x, z]));
      const parts = l?.house?.map(outline) ?? [];
      if (!parts.some((o) => inRing(o, [x, z]) || distToRing(o, [x, z]) < 0.8)) list.push({ x, z, y: l ? l.h + curb : ground([x, z]), s, kind });
    }
    const planted = woods.some((t) => t[3] === 2);
    for (const l of planted ? [] : lots) {
      if (l.common || !l.house) continue;
      const ring = largest(l.rings);
      const [xs, zs] = [ring.map((p) => p[0]), ring.map((p) => p[1])];
      for (let i = 0, n = 0; i < 40 && n < 3; i++) {
        const p: Point = [Math.min(...xs) + rand() * (Math.max(...xs) - Math.min(...xs)), Math.min(...zs) + rand() * (Math.max(...zs) - Math.min(...zs))];
        if (!inRing(ring, p) || distToRing(ring, p) < 1.2 || l.house.some((q) => { const o = outline(q); return inRing(o, p) || distToRing(o, p) < 1.5; })) continue;
        list.push({ x: p[0], z: p[1], y: l.h + curb, s: 0.8 + rand() * 0.4, kind: 2 });
        n++;
      }
    }
    if (!list.length) return;
    const crown = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), list.length);
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.2, 1, 5), mat("#7d654c"), list.length);
    const [m, q, col] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Color()];
    const [wood, yard] = [["#5f7f46", "#6d8d4e", "#7b9957", "#56753f", "#889f5c"], ["#7ea254", "#93b063", "#b06a4c", "#6d9450"]];
    list.forEach((t, i) => {
      const [r, hh] = ([[2.5, 4.2], [1.9, 3.6], [0.95, 1.3]] as const)[t.kind].map((v) => v * t.s);
      crown.setMatrixAt(i, m.compose(v3(t.x, t.y + hh, t.z), q.setFromEuler(new THREE.Euler(rand(), rand() * 6, 0)), v3(r, r * (t.kind ? 1.05 : 1.25), r)));
      trunk.setMatrixAt(i, m.compose(v3(t.x, t.y + hh / 2 - 0.2, t.z), q.identity(), v3(1, hh, 1)));
      const c = t.kind === 2 ? yard : wood;
      crown.setColorAt(i, col.set(c[Math.floor(rand() * c.length)]));
    });
    for (const o of [crown, trunk]) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; group.add(o); }
  }

  // ── 해 ──
  function sun(month: number, hour: number) {
    now = { month, hour };
    const s = sunAt(month, 21, hour, data ? placeOf(data.map) : { lng: 127.5, lat: 36.5 });
    const up = Math.max(0, (Math.asin(s.up) * 180) / Math.PI);
    light.position.copy(mid).add(v3(s.east, Math.max(s.up, 0.03), -s.north).multiplyScalar(radius * 4));
    light.intensity = 3.1 * Math.min(1, up / 12);
    hemi.intensity = 0.7 + 1.25 * Math.min(1, (up + 4) / 14);
    light.color.set("#ffb066").lerp(new THREE.Color("#fff6e8"), Math.min(1, up / 28));
    renderer.shadowMap.needsUpdate = true;
    dirty = true;
    return s.up > 0;
  }

  // ── 보는 자리 ──
  /** 단지가 화면에 꽉 차고 가운데 오는 자리 */
  function frameAll(dir: THREE.Vector3): { target: THREE.Vector3; from: THREE.Vector3; d: number } {
    const cam = camera.clone();
    cam.clearViewOffset();
    cam.aspect = (box.clientWidth - covered) / box.clientHeight || 1;
    cam.updateProjectionMatrix();
    const target = mid.clone();
    const p = v3(0, 0, 0);
    let d = radius;
    const look = () => {
      cam.position.copy(target).addScaledVector(dir, d);
      cam.lookAt(target);
      cam.updateMatrixWorld();
      return rim.map((q) => p.copy(q).project(cam).toArray());
    };
    for (let i = 0; i < 3; i++) {
      for (d = radius; d < radius * 8 && !look().every(([x, y]) => Math.abs(x) < 0.92 && Math.abs(y) < 0.86); d *= 1.03);
      const at = look();
      const [cx, cy] = [0, 1].map((k) => (Math.min(...at.map((q) => q[k])) + Math.max(...at.map((q) => q[k]))) / 2);
      const half = d * Math.tan((cam.fov * Math.PI) / 360);
      const [fx, fz] = [-dir.x, -dir.z].map((v) => v / (Math.hypot(dir.x, dir.z) || 1));
      const [right, ahead] = [cx * half * cam.aspect, (cy * half) / Math.max(0.3, dir.y)];
      target.add(v3(-fz * right + fx * ahead, 0, fx * right + fz * ahead));
    }
    return { target: target.clone(), from: target.clone().addScaledVector(dir, d), d };
  }
  function view(v: View | { lot: number }, jump = false) {
    // 세울 단지가 아직 없으면 자리를 셈할 수 없어요. 여기서 NaN이 나오면 OrbitControls가 그 뒤의 움직임을 모두 놓쳐요
    if (!rim.length) return;
    const tall = camera.aspect < 1;
    const home = typeof v === "object" ? lots[v.lot] : v === "home" ? lots.find((l) => l.unitId && l.unitId === data?.mine) : undefined;
    let target = mid.clone();
    let from: THREE.Vector3;
    if (home) {
      target = v3(home.mid[0], home.h + 2, home.mid[1]);
      from = target.clone().add(v3(-9, 28, 48).multiplyScalar((tall ? 1.35 : 1) * Math.max(0.9, Math.sqrt(home.m2 / 380))));
    } else {
      // 비스듬히 보는 두 자리 가운데 단지가 더 크게 보이는 쪽 (세로로 긴 휴대폰 화면에서 달라져요)
      const dirs = v === "top" ? [v3(0, 1, 0.004)] : tall ? [v3(0.3, 0.72, 0.93), v3(0.92, 0.95, 0.55)] : [v3(0.3, 0.72, 0.93)];
      const seen = dirs.map((d) => frameAll(d.normalize()));
      ({ target, from } = seen[1] && seen[1].d < seen[0].d * 0.88 ? seen[1] : seen[0]);
    }
    if (jump || still) {
      camera.position.copy(from);
      controls.target.copy(target);
      controls.update();
      fly = null;
      dirty = true;
    } else fly = { p0: camera.position.clone(), t0: controls.target.clone(), p1: from, t1: target, at: performance.now() };
  }

  function select(i: number | null) {
    chosen = i;
    const l = i === null ? undefined : lots[i];
    glow.visible = Boolean(l && !l.common);
    if (l && !l.common) {
      glow.geometry.dispose();
      glow.geometry = topOf(l.rings, l.h + 0.36);
    }
    marks.forEach((m) => { m.el.style.outline = m.lot === i ? "3px solid #ff5b2e" : ""; });
    dirty = true;
  }

  // ── 누르기 ──
  const ray = new THREE.Raycaster();
  let from: Point | null = null;
  const el = renderer.domElement;
  const down = (e: PointerEvent) => { from = e.isPrimary ? [e.clientX, e.clientY] : null; };
  // pointerup이 아니라 click에서 골라야, 새로 뜬 카드의 버튼을 같은 손가락이 누르지 않아요
  const click = (e: MouseEvent) => {
    if (!from || Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 7) return;
    const hit = showLabels ? marks.filter((m) => { const b = m.el.getBoundingClientRect(); return b.width && e.clientX > b.left - 4 && e.clientX < b.right + 4 && e.clientY > b.top - 4 && e.clientY < b.bottom + 4; }).sort((a, b) => Number(b.el.style.zIndex) - Number(a.el.style.zIndex))[0] : undefined;
    if (hit) return onPick(hit.lot);
    const r = el.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
    onPick(ray.intersectObjects(pickable, false)[0]?.object.userData.lot ?? null);
  };
  el.addEventListener("pointerdown", down);
  el.addEventListener("click", click);
  controls.addEventListener("start", () => { fly = null; });
  const ground = v3(0, 0, 0);
  controls.addEventListener("change", () => {
    dirty = true;
    // 옮기다가 단지를 화면 밖으로 잃어버리지 않게
    ground.copy(controls.target).sub(mid).setY(0);
    const over = ground.length() - radius * 1.1;
    if (fly || over <= 0) return;
    ground.setLength(over);
    controls.target.sub(ground);
    camera.position.sub(ground);
  });

  // 휠은 화면을 넘기게 두고, 크게 볼 때만 Ctrl(두 손가락 벌리기)로
  const wheel = (e: WheelEvent) => { if (inPage && !e.ctrlKey) e.stopPropagation(); };
  box.addEventListener("wheel", wheel, { capture: true, passive: true });
  if (inPage) el.style.touchAction = "pan-y";

  let sized = false;
  let covered = 0;
  let last: View | { lot: number } = "all";
  function fit() {
    const [w, h] = [box.clientWidth, box.clientHeight];
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = w < h ? 40 : 32;
    if (covered) camera.setViewOffset(w, h, covered / 2, 0, w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    if (!sized && data) view(last, true);
    sized = true;
    dirty = true;
  }
  const watch = new ResizeObserver(fit);
  watch.observe(box);
  fit();

  const p = v3(0, 0, 0);
  let raf = 0;
  function frame(t: number) {
    raf = requestAnimationFrame(frame);
    if (fly) {
      const k = Math.min(1, (t - fly.at) / 1000);
      const e = k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
      camera.position.lerpVectors(fly.p0, fly.p1, e);
      controls.target.lerpVectors(fly.t0, fly.t1, e);
      dirty = true;
      if (k >= 1) fly = null;
    }
    controls.update();
    if (!dirty) return;
    dirty = false;
    renderer.render(scene, camera);
    const [w, h] = [box.clientWidth, box.clientHeight];
    for (const m of marks) {
      p.copy(m.pos).project(camera);
      m.el.style.display = p.z > 1 ? "none" : "";
      m.el.style.transform = `translate(${(((p.x + 1) / 2) * w).toFixed(1)}px,${(((1 - p.y) / 2) * h).toFixed(1)}px) translate(-50%,-50%)`;
      m.el.style.zIndex = String(Math.round((1 - p.z) * 1e5));
    }
  }
  raf = requestAnimationFrame(frame);

  return {
    set,
    sun,
    view: (v) => {
      last = v;
      view(v, !sized);
    },
    select,
    labels: (on) => { showLabels = on; labelBox.style.display = on ? "" : "none"; dirty = true; },
    drag: (mode) => {
      const [main, other] = mode === "move" ? [THREE.MOUSE.PAN, THREE.MOUSE.ROTATE] : [THREE.MOUSE.ROTATE, THREE.MOUSE.PAN];
      controls.mouseButtons = { LEFT: main, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: other };
      controls.touches = mode === "move" ? { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE } : { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
      el.style.touchAction = inPage && mode === "turn" ? "pan-y" : "none";
      el.style.cursor = mode === "move" ? "move" : "grab";
    },
    cover: (px) => {
      if (px === covered) return;
      covered = px;
      fit();
      if (sized && data) view(last, true);
    },
    dispose: () => {
      cancelAnimationFrame(raf);
      watch.disconnect();
      box.removeEventListener("wheel", wheel, true);
      controls.dispose();
      clear();
      glow.geometry.dispose();
      mats.forEach((m) => m.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
      el.remove();
    },
  };
}

const disc = ([x, y]: Point, r: number): Point[] => Array.from({ length: 14 }, (_, i) => [x + r * Math.cos((i * Math.PI) / 7), y + r * Math.sin((i * Math.PI) / 7)]);
