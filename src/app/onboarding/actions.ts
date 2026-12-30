"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { geocode } from "@/lib/geo";
import { HOUSE_TYPES, STRUCTURES } from "@/lib/constants";
import { optStr, roughPos, str } from "@/lib/util";
import { safeNext } from "@/lib/oauth";
import { fillRegion } from "@/lib/address";

export async function saveHome(_: { error?: string } | undefined, fd: FormData) {
  const user = await requireUser();
  const { address, sido, sigungu, village } = fillRegion({
    address: str(fd, "address"),
    sido: str(fd, "sido"),
    sigungu: str(fd, "sigungu"),
    village: str(fd, "village"),
  });
  const houseType = str(fd, "houseType");
  const structure = str(fd, "structure") || "unknown";
  if (!address || !sigungu) return { error: "주소를 골라 주세요" };
  if (!HOUSE_TYPES.some((h) => h.value === houseType)) return { error: "집 형태를 골라 주세요" };
  if (!STRUCTURES.some((s) => s.value === structure)) return { error: "구조를 다시 골라 주세요" };

  const found = await geocode(address, `${sido} ${sigungu}`, village);
  const pos = found && roughPos(found);
  const db = await getDb();
  const values = {
    ownerId: user.id,
    name: optStr(fd, "name") ?? (user.nickname.endsWith("네") ? `${user.nickname} 집` : `${user.nickname}네 집`),
    address,
    sido,
    sigungu,
    village,
    houseType,
    structure,
    lat: pos?.lat ?? null,
    lng: pos?.lng ?? null,
  };
  const [existing] = await db.select({ id: schema.homes.id }).from(schema.homes).where(eq(schema.homes.ownerId, user.id)).limit(1);
  if (existing) await db.update(schema.homes).set(values).where(eq(schema.homes.id, existing.id));
  else await db.insert(schema.homes).values(values);
  redirect(existing ? "/my" : (safeNext(str(fd, "next")) ?? "/onboarding/ready"));
}
