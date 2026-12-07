"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { fetchLinkInfo, shopFromUrl, type LinkInfo } from "@/lib/linkPreview";
import { PRODUCT_CATEGORIES } from "@/lib/constants";
import { optInt, optStr, str, todayKST } from "@/lib/util";

export async function previewLink(text: string): Promise<LinkInfo> {
  await requireHome();
  return fetchLinkInfo(text.slice(0, 2000));
}

/** 같은 바코드를 기록한 이웃 제품이 있으면 정보를 가져옵니다. */
export async function lookupBarcode(code: string) {
  await requireHome();
  const clean = code.replace(/[^\dA-Za-z]/g, "").slice(0, 32);
  if (!clean) return null;
  const db = await getDb();
  const [p] = await db
    .select()
    .from(schema.products)
    .where(eq(schema.products.barcode, clean))
    .orderBy(desc(schema.products.createdAt))
    .limit(1);
  return p ? { name: p.name, brand: p.brand, model: p.model, spec: p.spec, category: p.category, url: p.url, shop: p.shop, imageUrl: p.imageUrl } : null;
}

function fields(fd: FormData) {
  const category = str(fd, "category");
  const url = optStr(fd, "url");
  return {
    name: str(fd, "name").slice(0, 200),
    brand: optStr(fd, "brand"),
    model: optStr(fd, "model"),
    spec: optStr(fd, "spec"),
    category: PRODUCT_CATEGORIES.some((c) => c.value === category) ? category : "etc",
    place: optStr(fd, "place"),
    shop: optStr(fd, "shop") ?? (url ? shopFromUrl(url) : null),
    url: url && /^https?:\/\//.test(url) ? url : null,
    price: optInt(fd, "price"),
    qty: optStr(fd, "qty"),
    purchasedAt: optStr(fd, "purchasedAt") ?? todayKST(),
    memo: optStr(fd, "memo"),
    barcode: optStr(fd, "barcode")?.replace(/[^\dA-Za-z]/g, "") || null,
    imageUrl: optStr(fd, "imageUrl"),
    imageIds: fd.getAll("imageIds").map(String).filter(Boolean).slice(0, 6),
  };
}

export async function createProduct(_: { error?: string } | undefined, fd: FormData) {
  const { user, home } = await requireHome();
  const f = fields(fd);
  if (!f.name) return { error: "제품명은 꼭 적어 주세요" };
  const db = await getDb();
  const [p] = await db.insert(schema.products).values({ ...f, homeId: home.id, userId: user.id }).returning();
  await db.insert(schema.timeline).values({
    homeId: home.id,
    kind: "purchase",
    title: p.name,
    detail: [p.place, p.shop].filter(Boolean).join(" · ") || null,
    refId: p.id,
    date: p.purchasedAt ?? todayKST(),
  });
  revalidatePath("/products");
  redirect(`/products/${p.id}?saved=1`);
}

async function ownProduct(id: string) {
  const { user, home } = await requireHome();
  const db = await getDb();
  const [p] = await db.select().from(schema.products).where(and(eq(schema.products.id, id), eq(schema.products.homeId, home.id))).limit(1);
  if (!p) throw new Error("제품을 찾을 수 없어요");
  return { user, home, db, p };
}

export async function updateProduct(id: string, _: { error?: string } | undefined, fd: FormData) {
  const { db } = await ownProduct(id);
  const f = fields(fd);
  if (!f.name) return { error: "제품명은 꼭 적어 주세요" };
  await db.update(schema.products).set(f).where(eq(schema.products.id, id));
  await db
    .update(schema.timeline)
    .set({ title: f.name, date: f.purchasedAt })
    .where(and(eq(schema.timeline.refId, id), eq(schema.timeline.kind, "purchase")));
  revalidatePath(`/products/${id}`);
  redirect(`/products/${id}`);
}

export async function deleteProduct(id: string) {
  const { db } = await ownProduct(id);
  await db.delete(schema.timeline).where(and(eq(schema.timeline.refId, id), eq(schema.timeline.kind, "purchase")));
  await db.delete(schema.products).where(eq(schema.products.id, id));
  revalidatePath("/products");
  redirect("/products");
}

export async function setPlace(id: string, fd: FormData) {
  const { db } = await ownProduct(id);
  await db.update(schema.products).set({ place: optStr(fd, "place") }).where(eq(schema.products.id, id));
  revalidatePath(`/products/${id}`);
}

/** '이웃에게 빌려줄 수 있음' 토글: 켜면 공구 나눔에 자동 등록 */
export async function toggleLendable(id: string) {
  const { db, p, user, home } = await ownProduct(id);
  const on = !p.lendable;
  await db.update(schema.products).set({ lendable: on }).where(eq(schema.products.id, id));
  const [tool] = await db.select().from(schema.tools).where(eq(schema.tools.productId, id)).limit(1);
  if (tool) await db.update(schema.tools).set({ active: on }).where(eq(schema.tools.id, tool.id));
  else if (on)
    await db.insert(schema.tools).values({
      ownerId: user.id,
      homeId: home.id,
      productId: id,
      name: p.name,
      kind: p.category === "garden" ? "garden" : p.category === "tool" ? "power" : p.category === "bbq" ? "bbq" : "etc",
      imageId: p.imageIds[0] ?? null,
      conditions: p.spec,
    });
  revalidatePath(`/products/${id}`);
  revalidatePath("/neighbors");
}

/** 이웃 제품을 내 집에 담기 */
export async function addFromNeighbor(sourceId: string) {
  const { user, home } = await requireHome();
  const db = await getDb();
  const [s] = await db.select().from(schema.products).where(eq(schema.products.id, sourceId)).limit(1);
  if (!s) throw new Error("제품을 찾을 수 없어요");
  const [p] = await db
    .insert(schema.products)
    .values({
      homeId: home.id,
      userId: user.id,
      name: s.name,
      brand: s.brand,
      model: s.model,
      spec: s.spec,
      category: s.category,
      shop: s.shop,
      url: s.url,
      barcode: s.barcode,
      imageUrl: s.imageUrl ?? null,
      imageIds: s.imageIds.slice(0, 1),
      purchasedAt: todayKST(),
      sourceProductId: s.sourceProductId ?? s.id,
    })
    .returning();
  await db.insert(schema.timeline).values({ homeId: home.id, kind: "purchase", title: p.name, detail: "이웃 제품에서 담음", refId: p.id, date: todayKST() });
  revalidatePath("/products");
  redirect(`/products/${p.id}?saved=1&ask=place`);
}

