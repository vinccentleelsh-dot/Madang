import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Look, Placed } from "@/lib/gardenPlan";

// 나무와 꽃을 입체로. 한 종류를 한 번 빚어 여러 자리에 세워요. 길이는 m, 밑동이 0이에요.

const M = 0.001;
const MIX = ["#ef6f86", "#f3c63c", "#b48ad8", "#fbf3ec", "#f0883a"];
const WOOD = "#8f7355", POT = "#c58a68", SOIL = "#8a705a";

/** 0~1. 같은 자리면 늘 같은 값이라 다시 그려도 모양이 그대로예요 */
const rnd = (n: number) => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};
/** 둥글게 다듬은 잎 뭉치. 면이 조금씩 울퉁불퉁해요 */
function blob(r: number, x: number, y: number, z: number, flat = 1, seed = 1, detail = 2) {
  const g = new THREE.IcosahedronGeometry(r, detail), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [a, b, c] = [p.getX(i), p.getY(i), p.getZ(i)], k = 1 + (rnd(Math.round(a * 1000) * 3.1 + Math.round(b * 1000) * 7.3 + Math.round(c * 1000) * 1.7 + seed) - 0.5) * 0.2;
    p.setXYZ(i, a * k, b * k * flat, c * k);
  }
  g.translate(x, y, z);
  g.computeVertexNormals();
  return g;
}
const stick = (x0: number, z0: number, x1: number, y1: number, z1: number, r0: number, r1: number, y0 = 0) => {
  const a = new THREE.Vector3(x0, y0, z0), b = new THREE.Vector3(x1, y1, z1), g = new THREE.CylinderGeometry(r1, r0, a.distanceTo(b), 6).toNonIndexed();
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return g;
};

type Part = { color: string; geo: THREE.BufferGeometry[] };
/** 잎 뭉치들의 겉에 꽃이나 열매를 뿌려요 */
function dots(balls: [number, number, number, number, number][], n: number, r: number) {
  const out: THREE.BufferGeometry[] = [];
  for (let i = 0; i < n; i++) {
    const [R, x, y, z, flat] = balls[i % balls.length], t = i * 2.39996, up = 0.95 - rnd(i + 5) * 1.25, w = Math.sqrt(Math.max(0, 1 - up * up));
    out.push(new THREE.IcosahedronGeometry(r * (0.8 + rnd(i) * 0.5), 0).translate(x + Math.cos(t) * w * R * 1.02, y + up * R * flat * 1.02, z + Math.sin(t) * w * R * 1.02));
  }
  return out;
}

function shape(look: Look): Part[] {
  const r = look.r * M, h = look.h * M, leaf: THREE.BufferGeometry[] = [], wood: THREE.BufferGeometry[] = [], parts: Part[] = [{ color: look.leaf, geo: leaf }, { color: WOOD, geo: wood }];
  const balls: [number, number, number, number, number][] = [];
  const ball = (R: number, x: number, y: number, z: number, flat = 1) => {
    leaf.push(blob(R, x, y, z, flat, balls.length + 1));
    balls.push([R, x, y, z, flat]);
  };
  const bloom = (n: number, size: number) => {
    if (look.bloom) parts.push({ color: look.bloom, geo: dots(balls, n, size) });
  };
  switch (look.form) {
    case "tree": {
      const crown = Math.min(r * 1.7, h * 0.66), base = h - crown, y = base + crown * 0.45;
      wood.push(stick(0, 0, 0, y, 0, 0.035 + h * 0.016, 0.02 + h * 0.008));
      ball(r * 0.68, 0, base + crown * 0.62, 0, (crown * 0.38) / (r * 0.68));
      for (let i = 0; i < 5; i++) {
        const t = i * 1.2566 + 0.4, d = r * 0.5;
        ball(r * (0.46 + rnd(i) * 0.08), Math.cos(t) * d, y + (rnd(i + 9) - 0.35) * crown * 0.2, Math.sin(t) * d, 0.85);
        wood.push(stick(0, 0, Math.cos(t) * d * 0.7, y, Math.sin(t) * d * 0.7, 0.02 + h * 0.006, 0.015, base * 0.85));
      }
      bloom(70, r * 0.085);
      break;
    }
    case "conifer": {
      wood.push(stick(0, 0, 0, h * 0.3, 0, 0.05 + h * 0.012, 0.05));
      for (let i = 0; i < 4; i++) {
        const w = r * (1 - i * 0.22), g = new THREE.ConeGeometry(w, h * 0.36, 9).toNonIndexed();
        leaf.push(g.translate(0, h * (0.32 + i * 0.167), 0));
      }
      break;
    }
    case "shrub": {
      const f = (h * 0.55) / (r * 0.8);
      ball(r * 0.8, 0, h * 0.5, 0, Math.min(1.8, f));
      for (let i = 0; i < 3; i++) ball(r * 0.52, Math.cos(i * 2.1) * r * 0.48, h * 0.4, Math.sin(i * 2.1) * r * 0.48, Math.min(1.5, f));
      bloom(look.h > 800 ? 26 : 44, look.h > 800 ? r * 0.2 : r * 0.13);
      break;
    }
    case "stems": {
      for (let i = 0; i < 6; i++) {
        const t = i * 1.047 + rnd(i), d = r * (i ? 0.55 : 0), x = Math.cos(t) * d, z = Math.sin(t) * d, y = h * (0.66 + rnd(i + 3) * 0.16);
        wood.push(stick(x * 0.25, z * 0.25, x, y, z, 0.016, 0.01));
        ball(r * 0.44, x, y, z, 0.95);
        if (i % 2) ball(r * 0.36, x * 0.8, h * 0.4, z * 0.8, 0.9);
      }
      bloom(34, r * 0.13);
      break;
    }
    case "flowers": {
      const colors = look.bloom === "mix" ? MIX : [look.bloom ?? MIX[0]], heads = colors.map((color): Part => ({ color, geo: [] }));
      for (let i = 0; i < 16; i++) {
        const t = i * 2.4, d = r * Math.sqrt((i + 0.5) / 16) * 0.92, x = Math.cos(t) * d, z = Math.sin(t) * d, y = h * (0.75 + rnd(i) * 0.25);
        leaf.push(stick(x, z, x, y, z, 0.012, 0.01), new THREE.ConeGeometry(0.05, y * 0.7, 4).toNonIndexed().translate(x + 0.03, y * 0.35, z));
        heads[i % heads.length].geo.push(blob(0.055, x, y, z, 1.25, i, 1));
      }
      return [parts[0], ...heads];
    }
    case "crop":
      for (let i = 0; i < 4; i++) {
        const x = (i % 2 ? 1 : -1) * r * 0.48, z = (i < 2 ? 1 : -1) * r * 0.48;
        ball(r * 0.4, x, h * 0.42, z, (h * 0.55) / (r * 0.4));
      }
  }
  return parts.filter((p) => p.geo.length);
}

/** 심어 둔 것을 모두 세워요. 돌려주는 것은 화면에 담을 점들 */
export function plantAll(root: THREE.Group, placed: Placed[], extra: THREE.Material[]): THREE.Vector3[] {
  const paint = new Map<string, THREE.MeshStandardMaterial>(), corners: THREE.Vector3[] = [];
  const mat = (color: string) => {
    let m = paint.get(color);
    if (!m) {
      paint.set(color, (m = new THREE.MeshStandardMaterial({ color, roughness: 0.95, flatShading: true })));
      extra.push(m);
    }
    return m;
  };
  const stand = (parts: Part[], at: THREE.Matrix4[]) => {
    if (!at.length) return;
    for (const p of parts) {
      const list = p.geo.map((g) => {
        const x = g.index ? g.toNonIndexed() : g;
        x.deleteAttribute("uv");
        return x;
      });
      const geo = mergeGeometries(list), mesh = new THREE.InstancedMesh(geo, mat(p.color), at.length);
      list.forEach((g) => g.dispose());
      at.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      root.add(mesh);
    }
  };
  const pots: THREE.Matrix4[] = [];
  for (const { look, s, spots } of placed) {
    stand(shape(look), spots.map(({ at: [x, y], z, pot }, i) => {
      const seed = x * 0.013 + y * 0.007 + i, k = s * (0.92 + rnd(seed) * 0.16), lift = pot ? 0.36 : 0;
      if (pot) pots.push(new THREE.Matrix4().makeTranslation(x * M, z * M, y * M));
      const r = look.r * M * k, top = z * M + lift + look.h * M * k;
      corners.push(new THREE.Vector3(x * M - r, top, y * M - r), new THREE.Vector3(x * M + r, top, y * M + r), new THREE.Vector3(x * M, z * M, y * M));
      return new THREE.Matrix4().compose(new THREE.Vector3(x * M, z * M + lift, y * M), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd(seed + 3) * 6.28), new THREE.Vector3(k, k, k));
    }));
  }
  stand([{ color: POT, geo: [new THREE.CylinderGeometry(0.27, 0.2, 0.4, 14).translate(0, 0.2, 0)] }, { color: SOIL, geo: [new THREE.CylinderGeometry(0.24, 0.24, 0.02, 14).translate(0, 0.4, 0)] }], pots);
  return corners;
}
