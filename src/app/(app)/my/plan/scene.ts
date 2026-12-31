import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { areaOf, bounds, cutWalls, dist, freeEnds, inside, itemRect, labelAt, place, roofsOf, stack, toSegment, wallQuad, type CutWall, type HousePlan, type Item, type Level, type Opening, type Pt, type Roof } from "@/lib/housePlan";
import { bareZone, layoutGarden, type GardenPlant } from "@/lib/gardenPlan";
import { plantAll } from "./plants3d";

// 그림을 입체로. 그림의 1mm는 여기서 0.001이고, 그림의 y가 앞뒤(z), 높이가 위아래(y)예요.

const M = 0.001;
/** 한 층만 볼 때 벽을 자르는 높이 */
const CUT = 1250;

const mat = (color: string, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide, ...o });
const materials = () => ({
  wall: mat("#f7f6f2"), cap: mat("#2a2a2c"), roof: mat("#6f7276", { roughness: 0.55, metalness: 0.25 }), rib: mat("#5c5f63", { roughness: 0.5, metalness: 0.3 }),
  glass: mat("#6fa9c4", { transparent: true, opacity: 0.62, roughness: 0.1, metalness: 0.2 }), frame: mat("#3a3d40"), rail: mat("#a9d3e2", { transparent: true, opacity: 0.35, roughness: 0.1 }),
  concrete: mat("#cfcec9"), grass: mat("#bcd99b"), ground: mat("#eceeeb"), wood: mat("#ecd6b0"), tile: mat("#cfe4ec"), stone: mat("#dddad3"), deck: mat("#dcc9a8"), white: mat("#ffffff"), door: mat("#8a5a34"),
  dark: mat("#2b2b2d"), water: mat("#a9d6ea"), steel: mat("#cfd6d8"), stair: mat("#d9bd8c"), cloth: mat("#c9d3e6"), quilt: mat("#dfe6f2"), table: mat("#d9b98a"),
});
type Mats = ReturnType<typeof materials>;
type High = [number, number, number];

export type HouseScene = { show: (plan: HousePlan, view: string, plants?: GardenPlant[]) => void; dispose: () => void };

/** inPage: 다른 내용과 함께 있는 화면에 넣을 때. 위아래로 밀거나 휠을 굴리면 화면이 넘어가고, 옆으로 밀면 집이 돌아요 */
export function createScene(canvas: HTMLCanvasElement, labelBox: HTMLElement, { inPage = false } = {}): HouseScene {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#ffffff");
  const cam = new THREE.PerspectiveCamera(28, 1, 0.5, 600), ctl = new OrbitControls(cam, canvas);
  ctl.maxPolarAngle = 1.5;
  if (inPage) {
    ctl.enableZoom = ctl.enablePan = false;
    canvas.style.touchAction = "pan-y";
  }
  scene.add(new THREE.HemisphereLight("#ffffff", "#e4e4e2", 1.75));
  const sun = new THREE.DirectionalLight("#ffffff", 1.75);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);
  const m = materials(), extra: THREE.Material[] = [];
  let root = new THREE.Group(), labels: { el: HTMLElement; p: THREE.Vector3; wide: number }[] = [], frame = 0;
  scene.add(root);

  const clear = () => {
    root.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
      if (o instanceof THREE.InstancedMesh) o.dispose();
    });
    extra.splice(0).forEach((x) => x.dispose());
    scene.remove(root);
    root = new THREE.Group();
    scene.add(root);
  };
  const draw = () => {
    frame = 0;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    renderer.render(scene, cam);
    // 겹치는 이름은 넓은 방 것만 남겨요
    const put: [number, number, number][] = [];
    for (const l of labels) {
      const v = l.p.clone().project(cam), x = ((v.x + 1) / 2) * w, y = ((1 - v.y) / 2) * h, half = l.wide / 2, hide = put.some(([a, b, c]) => Math.abs(a - x) < c + half && Math.abs(b - y) < 22);
      if (!hide) put.push([x, y, half]);
      l.el.style.visibility = hide ? "hidden" : "visible";
      l.el.style.transform = `translate(-50%,-50%) translate(${x}px,${y}px)`;
    }
  };
  const later = () => {
    frame ||= requestAnimationFrame(draw);
  };
  ctl.addEventListener("change", later);
  const ro = new ResizeObserver(later);
  ro.observe(canvas);

  return {
    show(plan, view, plants = []) {
      clear();
      const built = build(root, plan, view, m, extra, plants);
      const { x0, y0, x1, y1 } = built.box, [lo, hi] = built.high;
      const mid = new THREE.Vector3((x0 + x1) / 2, (lo + hi) / 2, (y0 + y1) / 2).multiplyScalar(M), { x: cx, y: cy, z: cz } = mid;
      const size = Math.max(6, Math.hypot(x1 - x0, y1 - y0) * M), aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
      cam.fov = aspect < 1 ? 42 : 28;
      // 집을 담은 상자의 여덟 모서리가 모두 화면에 들어오는 가장 가까운 거리
      const dir = (view === "all" ? new THREE.Vector3(-0.42, 0.42, 1) : new THREE.Vector3(-0.2, 1.25, 1)).normalize();
      const right = new THREE.Vector3(0, 1, 0).cross(dir).normalize(), up = dir.clone().cross(right), tan = Math.tan((cam.fov * Math.PI) / 360);
      let far = 4;
      const fit = (c: THREE.Vector3) => {
        c.sub(mid);
        far = Math.max(far, c.dot(dir) + Math.max(Math.abs(c.dot(up)), Math.abs(c.dot(right)) / aspect) / tan);
      };
      if (inPage) {
        // 화면 한쪽에 작게 들어가니 상자가 아니라 집 모양에 바짝 맞춰요
        root.updateMatrixWorld(true);
        root.traverse((o) => {
          const at = o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && o.material !== m.ground && !(o.material instanceof THREE.ShadowMaterial) && o.geometry.attributes.position;
          if (at) for (let i = 0; i < at.count; i++) fit(new THREE.Vector3().fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld));
        });
        for (const p of built.green) fit(p.clone());
      } else for (const x of [x0, x1]) for (const y of [y0, y1]) for (const h of [lo, hi]) fit(new THREE.Vector3(x, h, y).multiplyScalar(M));
      ctl.target.copy(mid);
      cam.position.copy(mid).addScaledVector(dir, far * 1.06);
      ctl.minDistance = size * 0.2;
      ctl.maxDistance = size * 5;
      sun.position.set(cx + size * 0.45, cy + size * 1.1, cz + size * 0.95);
      sun.target.position.copy(ctl.target);
      Object.assign(sun.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 0.1, far: size * 4 });
      sun.shadow.camera.updateProjectionMatrix();
      labels = built.labels.map(({ name, at, z }) => {
        const el = document.createElement("span");
        el.textContent = name;
        return { el, wide: 0, p: new THREE.Vector3(at[0] * M, z * M + 0.1, at[1] * M) };
      });
      labelBox.replaceChildren(...labels.map((l) => l.el));
      for (const l of labels) l.wide = l.el.offsetWidth;
      ctl.update();
      later();
    },
    dispose() {
      cancelAnimationFrame(frame);
      ro.disconnect();
      ctl.dispose();
      clear();
      Object.values(m).forEach((x) => x.dispose());
      renderer.dispose();
      labelBox.replaceChildren();
    },
  };
}

type Built = { box: ReturnType<typeof bounds>; /** 화면에 담을 아래와 위 */ high: [number, number]; labels: { name: string; at: Pt; z: number }[]; /** 나무와 꽃의 끝 */ green: THREE.Vector3[] };

/** view: "all"이면 지붕까지 전체, 아니면 그 층을 허리 높이에서 자른 모습 */
function build(root: THREE.Group, plan: HousePlan, view: string, m: Mats, extra: THREE.Material[], plants: GardenPlant[]): Built {
  const levels = stack(plan), at = levels.findIndex((l) => l.floor.id === view), here = at < 0 ? null : levels[at];
  const first = levels.find((l) => !l.floor.under) ?? levels[0];
  const seen = <T extends { on: string[] }>(x: T) => x.on.includes(here ? view : "all");

  const add = (geo: THREE.BufferGeometry, mt: THREE.Material | THREE.Material[]) => {
    const x = new THREE.Mesh(geo, mt);
    x.castShadow = mt !== m.glass && mt !== m.rail;
    x.receiveShadow = true;
    root.add(x);
  };
  const flat = (p: Pt[]) => p.map(([x, y]) => new THREE.Vector2(x * M, y * M));
  const prism = (p: Pt[], z0: number, z1: number, mt: THREE.Material, holes: Pt[][] = [], side?: THREE.Material) => {
    if (z1 - z0 < 1) return;
    const s = new THREE.Shape(flat(p));
    s.holes.push(...holes.map((h) => new THREE.Path(flat(h))));
    const g = new THREE.ExtrudeGeometry(s, { depth: (z1 - z0) * M, bevelEnabled: false });
    g.rotateX(Math.PI / 2);
    g.translate(0, z1 * M, 0);
    add(g, side ? [mt, side] : mt);
  };
  /** 볼록한 면 두 장 사이를 채운 덩어리 (지붕, 박공벽). 점은 [x, y, 높이] */
  const loft = (A: High[], B: High[], mt: THREE.Material) => {
    const V = ([x, y, z]: High) => new THREE.Vector3(x * M, z * M, y * M), all = [...A, ...B].map(V), mid = all.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(all.length);
    const out: THREE.Vector3[] = [];
    const tri = (a: High, b: High, c: High) => {
      const [p, q, r] = [V(a), V(b), V(c)], n = q.clone().sub(p).cross(r.clone().sub(p));
      out.push(p, ...(n.dot(p.clone().sub(mid)) >= 0 ? [q, r] : [r, q]));
    };
    for (let i = 1; i < A.length - 1; i++) {
      tri(A[0], A[i], A[i + 1]);
      tri(B[0], B[i], B[i + 1]);
    }
    A.forEach((a, i) => {
      const j = (i + 1) % A.length;
      tri(a, B[i], A[j]);
      tri(A[j], B[i], B[j]);
    });
    const g = new THREE.BufferGeometry().setFromPoints(out);
    g.computeVertexNormals();
    add(g, mt);
  };

  function walls(l: Level, cut: number) {
    const { walls: list, joints, free } = cutWalls(l.floor), body = l.floor.under ? m.concrete : m.wall, end = Math.min(l.top, cut);
    for (const j of joints) {
      if (!list.some((w) => !w.gone && toSegment(j.at, w.a, w.b).d < 20)) continue;
      const g = new THREE.CylinderGeometry(j.r * M, j.r * M, (end - l.bottom) * M, 20);
      g.translate(j.at[0] * M, ((end + l.bottom) / 2) * M, j.at[1] * M);
      add(g, body);
    }
    for (const w of list) {
      if (w.glass) {
        prism(wallQuad({ ...w, t: 30 }, 0, w.len), l.z, Math.min(l.z + (w.top ?? 2000), cut), m.rail);
        continue;
      }
      if (w.gone) {
        // 벽을 모두 튼 자리도 층 사이 바닥은 이어져요
        prism(wallQuad(w, 0, w.len), l.bottom, l.z, body);
        continue;
      }
      wall(l, w, Math.min(w.top === undefined ? l.top : l.z + w.top, cut), cut, body);
    }
    for (const o of free) {
      const [a, b] = freeEnds(o), n: Pt = [-(b[1] - a[1]) / o.w, (b[0] - a[0]) / o.w], q = (d: number, p: Pt): Pt => [p[0] + n[0] * d, p[1] + n[1] * d];
      prism([q(-20, a), q(-20, b), q(20, b), q(20, a)], l.z + o.sill, Math.min(l.z + o.top, cut), o.glass ? m.rail : m.door);
    }
  }
  function wall(l: Level, w: CutWall, top: number, cut: number, body: THREE.Material) {
    const solid = (s0: number, s1: number, lo: number, hi: number) => {
      const h = Math.min(hi, top);
      if (s1 - s0 < 9 || h <= lo) return;
      prism(wallQuad(w, s0, s1), lo, h, body);
      if (h === cut) prism(wallQuad(w, s0, s1), h, h + 12, m.cap);
    };
    let from = -w.pa;
    for (const { o, s0, s1 } of w.holes) {
      const lo = l.z + o.sill, hi = l.z + o.top, h = Math.min(hi, top);
      solid(from, s0, l.bottom, top);
      from = s1;
      solid(s0, s1, l.bottom, o.kind === "win" ? lo : Math.min(lo, l.z));
      solid(s0, s1, hi, top);
      if (h <= lo) continue;
      if (o.kind === "win") pane(w, o, s0, s1, lo, h, h === hi);
      else if ((o.kind === "door" || o.kind === "slide") && cut === Infinity) prism(wallQuad(w, s0, s1, -0.12, 0.12), lo, h, o.glass ? m.glass : m.door);
    }
    solid(from, w.len + w.pb, l.bottom, top);
  }
  function pane(w: CutWall, _o: Opening, s0: number, s1: number, lo: number, hi: number, whole: boolean) {
    const e = 50, bar = (a: number, b: number, z0: number, z1: number) => prism(wallQuad(w, a, b, -0.12, 0.12), z0, z1, m.frame);
    prism(wallQuad(w, s0, s1, -0.05, 0.05), lo, hi, m.glass);
    bar(s0, s0 + e, lo, hi);
    bar(s1 - e, s1, lo, hi);
    bar(s0, s1, lo, lo + e);
    if (whole) bar(s0, s1, hi - e, hi);
  }

  function rooms(l: Level) {
    const above = levels[levels.indexOf(l) + 1];
    for (const r of l.floor.rooms) {
      const top = m[r.floor], c = labelAt(r.poly);
      if (r.out) {
        // 직접 그린 바깥 모습이 있으면 그쪽에 이미 있어요
        if (!plan.solids) prism(r.poly, l.bottom, l === first ? l.bottom + (r.floor === "grass" ? 30 : Math.max(60, l.z - l.bottom - 60)) : l.z - 10, top, [], m.concrete);
        continue;
      }
      if (!r.open) prism(r.poly, l.bottom, l.z, top, [], m.wall);
      // 위에 방이 없는 곳은 평평하게 덮어요
      if (l !== here && !plan.solids && !above?.floor.rooms.some((x) => !x.out && inside(c, x.poly))) prism(r.poly, l.top - 120, l.top - 1, m.wall);
    }
  }

  function item(x: Item, z: number, cut: number) {
    const top = Math.min(z + x.h, cut), all = itemRect(x);
    const part = (x0: number, x1: number, y0: number, y1: number) => ([[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as Pt[]).map(([a, b]) => place([(a - 0.5) * x.w, (b - 0.5) * x.d], x.at, x.rot));
    switch (x.kind) {
      case "stairs": {
        const n = x.n ?? 1, rise = x.rise ?? 170, z0 = z + (x.z ?? 0);
        for (let i = 0; i < n; i++) {
          const h = z0 + rise * (i + 1);
          if (h > cut) break;
          prism(part(0, 1, 1 - (i + 1) / n, 1 - i / n), h - Math.abs(rise), h, m.stair);
        }
        return;
      }
      case "car": {
        const paint = mat(x.color ?? "#8fa3b0", { roughness: 0.4 });
        extra.push(paint);
        prism(part(0.05, 0.95, 0, 1), z + 250, z + 850, paint);
        prism(part(0.11, 0.89, 0.24, 0.86), z + 850, z + 1400, m.frame);
        for (const y of [0.13, 0.75]) prism(part(0.03, 0.97, y, y + 0.12), z, z + 560, m.dark);
        return;
      }
      case "cook":
      case "sink":
      case "dish":
        if (x.kind !== "dish") prism(all, z + x.h - 40, z + x.h + 8, x.kind === "cook" ? m.dark : m.water);
        return;
      case "bed":
        prism(all, z, top, m.white);
        prism(part(0, 1, 0.34, 1), top, top + 40, m.quilt);
        prism(part(0.08, 0.92, 0.05, 0.26), top, top + 90, m.white);
        return;
      case "sofa":
        prism(all, z, top, m.quilt);
        prism(part(0, 1, 0, 0.28), z, Math.min(z + x.h * 1.9, cut), m.cloth);
        for (const a of [0, 0.92]) prism(part(a, a + 0.08, 0.28, 1), z, z + x.h * 1.4, m.cloth);
        return;
      case "table":
        prism(all, top - 40, top, m.table);
        for (const a of [0.03, 0.92]) for (const b of [0.05, 0.86]) prism(part(a, a + 0.05, b, b + 0.09), z, top - 40, m.table);
        return;
      case "toilet":
        prism(part(0, 1, 0, 0.28), z, z + x.h * 1.8, m.white);
        prism(part(0.08, 0.92, 0.28, 0.98), z, top, m.white);
        prism(part(0.22, 0.78, 0.4, 0.86), top, top + 6, m.water);
        return;
      default: {
        prism(all, z, top, x.kind === "fridge" ? m.steel : m.white);
        const lid = { tub: [110, m.water], basin: [70, m.water], wash: [170, m.steel], cab: [30, m.stone] } as Partial<Record<Item["kind"], [number, THREE.Material]>>;
        const on = lid[x.kind];
        if (on && Math.min(x.w, x.d) > on[0] * 2.5 && (x.kind !== "cab" || cut < Infinity)) prism(itemRect(x, on[0]), top, top + 6, on[1]);
      }
    }
  }

  function roof({ rect: [a, b, , d], eave, ridge }: Roof) {
    const T = 130, up = (p: Pt, z: number): High => [p[0], p[1], z], half = (p: Pt, q: Pt): Pt => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const r0 = half(a, d), l = dist(a, b), u = toSegment(a, a, b).u, w = dist(a, d) / 2, drop = ((ridge - eave) / w) * 200;
    const slip = (p: Pt, s: number): Pt => [p[0] + u[0] * s, p[1] + u[1] * s];
    for (const [e0, r] of [[a, r0], [d, r0]] as [Pt, Pt][]) {
      // 처마는 벽보다 조금 나와요
      const v = toSegment(r, r, e0).u, out: Pt = [e0[0] + v[0] * 200, e0[1] + v[1] * 200];
      const face = (s: number, lift: number, t: number): High[] => [up(slip(out, s), eave - drop + lift), up(slip(r, s), ridge + lift), up(slip(r, s), ridge + lift + t), up(slip(out, s), eave - drop + lift + t)];
      loft(face(-150, 1, T), face(l + 150, 1, T), m.roof);
      for (let s = 0; s <= l; s += 500) loft(face(s - 12, T, 45), face(s + 12, T, 45), m.rib);
    }
    for (const s of [0, l - 250]) loft([up(slip(a, s), eave - 1), up(slip(d, s), eave - 1), up(slip(r0, s), ridge)], [up(slip(a, s + 250), eave - 1), up(slip(d, s + 250), eave - 1), up(slip(r0, s + 250), ridge)], m.wall);
  }

  // ── 쌓기 ──
  const solids = (plan.solids ?? []).filter(seen);
  for (const s of solids) prism(s.poly, s.z0, s.z1, m[s.m as keyof Mats] ?? m.white, s.holes, s.side ? (m[s.side as keyof Mats] ?? m.white) : undefined);
  for (const l of levels) {
    if (here && l.z > here.z) continue;
    // 땅속은 그 층을 볼 때와, 땅 모양까지 그려 둔 집에서만 보여요
    if (l.floor.under && l !== here && !plan.solids && !here?.floor.under) continue;
    const cut = l === here ? l.z + CUT : Infinity;
    rooms(l);
    walls(l, cut);
    for (const x of l.floor.items) item(x, l.z, cut);
  }
  const roofs = roofsOf(plan).filter(seen);
  roofs.forEach(roof);
  // 땅에 심은 것은 지하를 볼 때만 빼고, 옥상에 둔 것은 그 층부터 위에서
  const garden = layoutGarden(plan, here?.floor.under ? [] : plants);
  for (const z of garden.zones) if (bareZone(plan, z)) prism(z.poly, first.bottom - 5, first.bottom + 20, m.grass);
  const green = plantAll(root, garden.placed.filter((x) => !here || !x.zone.floor || levels.find((l) => l.floor.id === x.zone.floor)!.z <= here.z), extra);

  const drawn = levels.flatMap((l) => l.floor.rooms.filter((r) => !r.out).flatMap((r) => r.poly));
  const inner = here?.floor.rooms.filter((r) => !r.out).flatMap((r) => r.poly) ?? [];
  const shown = inner.length ? inner : [...drawn, ...solids.flatMap((s) => s.poly)], box = bounds([...(shown.length ? shown : ([[-3000, -3000], [3000, 3000]] as Pt[])), ...(here ? [] : green.map((p): Pt => [p.x / M, p.z / M]))]);
  const low = Math.min(...levels.filter((l) => !here || l.z <= here.z).map((l) => l.bottom), ...solids.map((s) => s.z0));
  if (!plan.solids) {
    const g = new THREE.CircleGeometry(Math.max(20_000, dist([box.x0, box.y0], [box.x1, box.y1]) * 1.5) * M, 64);
    g.rotateX(-Math.PI / 2);
    g.translate(((box.x0 + box.x1) / 2) * M, ((here?.floor.under ? low : first.bottom) - 8) * M, ((box.y0 + box.y1) / 2) * M);
    add(g, m.ground);
  } else {
    const g = new THREE.CircleGeometry(60, 64), shade = new THREE.ShadowMaterial({ opacity: 0.16 });
    extra.push(shade);
    g.rotateX(-Math.PI / 2);
    g.translate(0, (low - 10) * M, 0);
    add(g, shade);
  }
  return {
    box,
    high: here ? [here.z, here.z + CUT] : [solids.length ? low : first.bottom, Math.max(levels[levels.length - 1].top, ...roofs.map((r) => r.ridge), ...green.map((p) => p.y / M))],
    green,
    labels: here ? here.floor.rooms.filter((r) => r.name && !r.out).sort((a, b) => areaOf(b.poly) - areaOf(a.poly)).map((r) => ({ name: r.name, at: r.at ?? labelAt(r.poly), z: here.z })) : [],
  };
}
