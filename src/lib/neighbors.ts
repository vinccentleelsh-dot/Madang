import "server-only";
import { and, between, eq, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Home } from "@/lib/auth";
import { NEIGHBOR_RADIUS_KM } from "@/lib/constants";
import { distanceKm } from "@/lib/util";

export type Near = { homeId: string; ownerId: string; village: string; km: number | null; complexCode: string | null };

/** 내 집 반경 안(좌표 없으면 같은 시·군·구)의 이웃 집 목록. 내 집 포함. */
export async function nearbyHomes(home: Home, radiusKm = NEIGHBOR_RADIUS_KM): Promise<Near[]> {
  const db = await getDb();
  const cols = {
    id: schema.homes.id, ownerId: schema.homes.ownerId, village: schema.homes.village,
    lat: schema.homes.lat, lng: schema.homes.lng, sigungu: schema.homes.sigungu, complexCode: schema.homes.complexCode,
  };
  let rows;
  if (home.lat != null && home.lng != null) {
    const dLat = radiusKm / 111;
    const dLng = radiusKm / (111 * Math.cos((home.lat * Math.PI) / 180));
    rows = await db
      .select(cols)
      .from(schema.homes)
      .where(
        or(
          and(between(schema.homes.lat, home.lat - dLat, home.lat + dLat), between(schema.homes.lng, home.lng - dLng, home.lng + dLng)),
          eq(schema.homes.id, home.id),
          home.complexCode ? eq(schema.homes.complexCode, home.complexCode) : undefined,
        ),
      );
  } else {
    rows = await db.select(cols).from(schema.homes).where(and(eq(schema.homes.sido, home.sido), eq(schema.homes.sigungu, home.sigungu)));
  }
  return rows
    .map((r) => ({ homeId: r.id, ownerId: r.ownerId, village: r.village, complexCode: r.complexCode, km: r.id === home.id ? 0 : distanceKm(home, r) }))
    .filter((r) => r.km == null || r.km <= radiusKm || (home.complexCode && r.complexCode === home.complexCode));
}

export async function neighborCount(home: Home) {
  return (await nearbyHomes(home)).filter((n) => n.homeId !== home.id).length;
}

