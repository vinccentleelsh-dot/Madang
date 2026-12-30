"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { findSpecies, SPECIES } from "@/content/plants";
import { optStr, str, todayKST } from "@/lib/util";

function refresh() {
  for (const p of ["/my/garden/plants", "/my/garden", "/my", "/care", "/home"]) revalidatePath(p);
}

export async function addPlant(fd: FormData) {
  const { home } = await requireHome();
  const name = str(fd, "name");
  if (!name) return;
  const picked = str(fd, "speciesKey");
  const sp = SPECIES.find((s) => s.key === picked) ?? findSpecies(name);
  const db = await getDb();
  await db.insert(schema.plants).values({
    homeId: home.id,
    name: name.slice(0, 40),
    speciesKey: sp?.key ?? null,
    location: optStr(fd, "location"),
    imageId: optStr(fd, "imageId"),
  });
  await db.insert(schema.timeline).values({ homeId: home.id, kind: "garden", title: `${name} 등록`, date: todayKST() });
  refresh();
}

export async function removePlant(id: string) {
  const { home } = await requireHome();
  const db = await getDb();
  await db.delete(schema.plants).where(and(eq(schema.plants.id, id), eq(schema.plants.homeId, home.id)));
  refresh();
}
