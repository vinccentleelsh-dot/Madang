import { z } from "zod";
import { COLORS, MAX_PARTS } from "./complexModel";
import { MAX_LOTS } from "./parcels";

// 단지 하나는 몇백 미터라 이보다 먼 값은 잘못된 파일이에요
const m = z.number().min(-1500).max(3000);
const h = z.number().min(-100).max(2000);
const point = z.tuple([m, m]);
const ring = z.array(point).min(3).max(400);
const size = z.number().min(0.2).max(3);
const look = { f: z.number().min(0.5).max(5), c: z.number().int().min(0).max(COLORS.length - 1) };

const mesh = (max: number) =>
  z
    .object({
      c: z.string().regex(/^#[0-9a-f]{6}$/),
      m: z.enum(["g", "r", "p", "t"]).optional(),
      s: z.literal(1).optional(),
      n: z.literal(1).optional(),
      p: z.array(h.or(m)).min(9).max(max),
      i: z.array(z.number().int().min(0)).min(3).max(max),
    })
    .refine((x) => x.p.length % 3 === 0 && x.i.length % 3 === 0 && x.i.every((n) => n < x.p.length / 3));

const part = z.discriminatedUnion("k", [
  z.object({ k: z.enum(["g", "f", "d"]), x: m, y: m, l: z.number().min(0.5).max(80), w: z.number().min(0.5).max(80), a: z.number().min(-360).max(720), s: z.enum(["L", "R", "S"]).optional(), ...look }),
  z.object({ k: z.literal("p"), pts: z.array(point).min(3).max(40), ...look }),
  z.object({ k: z.literal("m"), pts: z.array(point).min(3).max(60), mesh: z.array(mesh(9000)).min(1).max(12), ...look }),
]);

const shape = {
  v: z.literal(1),
  houses: z.array(z.array(part).min(1).max(MAX_PARTS)).max(MAX_LOTS),
  levels: z.array(z.tuple([m, m, h])).max(MAX_LOTS),
  bare: z.array(point).max(MAX_LOTS),
  things: z
    .array(
      z.discriminatedUnion("k", [
        z.object({ k: z.literal("play"), pts: ring }),
        z.object({ k: z.literal("court"), pts: ring }),
        z.object({ k: z.literal("road"), rings: z.array(ring).min(1).max(60) }),
        z.object({ k: z.literal("stairs"), a: point, b: point }),
      ]),
    )
    .max(40),
  terrain: z
    .object({ x: m, y: m, step: z.number().min(1).max(50), cols: z.number().int().min(2).max(200), h: z.array(h).min(4).max(12_000) })
    .refine((t) => t.h.length % t.cols === 0 && t.h.length / t.cols >= 2)
    .optional(),
  land: z.array(mesh(60_000)).max(40).optional(),
  woods: z
    .array(z.union([z.tuple([m, m, size]), z.tuple([m, m, size, z.number().int().min(0).max(2)])]))
    .max(1200)
    .optional(),
};

export const modelSchema = z.object({ ...shape, at: z.object({ lng: z.number().min(124).max(132), lat: z.number().min(33).max(39) }).optional() });
export const modelFileSchema = z.object({ ...shape, lots: z.array(z.object({ name: z.string().max(20), mid: point })).min(3).max(MAX_LOTS) });
