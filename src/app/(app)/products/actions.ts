"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { fetchLinkInfo, shopFromUrl, type LinkInfo } from "@/lib/linkPreview";
import { PRODUCT_CATEGORIES } from "@/lib/constants";
import { MAX_IMPORT } from "@/lib/productImport";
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
    .where(and(eq(schema.products.barcode, clean), eq(schema.products.shared, true)))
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
    purchasedAt: optStr(fd, "purchasedAt"),
    memo: optStr(fd, "memo"),
    barcode: optStr(fd, "barcode")?.replace(/[^\dA-Za-z]/g, "") || null,
    imageUrl: optStr(fd, "imageUrl"),
    imageIds: fd.getAll("imageIds").map(String).filter(Boolean).slice(0, 6),
  };
}

export async function createProduct(_: { error?: string } | undefined, fd: FormData) {
  const { user, home } = await requireHome();
  const f = fields(fd);
  if (!f.name) return { error: "제품 이름을 적어 주세요" };
  f.purchasedAt ??= todayKST();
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
  if (!f.name) return { error: "제품 이름을 적어 주세요" };
  await db.update(schema.products).set(f).where(eq(schema.products.id, id));
  await db
    .update(schema.timeline)
    .set({ title: f.name, date: f.purchasedAt ?? undefined })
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

/** 이웃 제품 찾기에 보이기 토글 */
export async function toggleShared(id: string) {
  const { db, p } = await ownProduct(id);
  await db.update(schema.products).set({ shared: !p.shared }).where(eq(schema.products.id, id));
  revalidatePath(`/products/${id}`);
}

/** 이웃 제품을 내 집에 담기 */
export async function addFromNeighbor(sourceId: string) {
  const { user, home } = await requireHome();
  const db = await getDb();
  const [s] = await db.select().from(schema.products).where(and(eq(schema.products.id, sourceId), eq(schema.products.shared, true))).limit(1);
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


const text = (max: number) => z.string().trim().max(max).nullable().transform((v) => v || null);
const importSchema = z.object({
  shared: z.boolean(),
  items: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(200),
        place: text(60),
        category: z.string().transform((v) => (PRODUCT_CATEGORIES.some((c) => c.value === v) ? v : "etc")),
        brand: text(100),
        model: text(100),
        spec: text(200),
        shop: text(100),
        qty: text(50),
        price: z.number().int().min(0).max(2_000_000_000).nullable(),
        purchasedAt: z.iso.date().nullable(),
        url: z.string().regex(/^https?:\/\//).max(2000).nullable(),
        memo: text(2000),
      }),
    )
    .min(1)
    .max(MAX_IMPORT),
});

/** 엑셀에서 고른 제품을 한꺼번에 등록합니다. 파일은 브라우저에서 읽고, 여기에는 고른 줄만 옵니다. */
export async function importProducts(input: z.input<typeof importSchema>): Promise<{ id: string } | { error: string }> {
  const { user, home } = await requireHome();
  const parsed = importSchema.safeParse(input);
  if (!parsed.success) return { error: "등록하지 못한 줄이 있어요. 제품명과 날짜를 확인해 주세요." };
  const { items, shared } = parsed.data;
  const importId = crypto.randomUUID();
  // 타임라인에는 제품마다 한 줄씩 쌓지 않고, 산 날짜별로 한 줄만 남깁니다.
  const byDate = new Map<string, string[]>();
  for (const it of items) if (it.purchasedAt) byDate.set(it.purchasedAt, [...(byDate.get(it.purchasedAt) ?? []), it.name]);
  // 목록은 최근에 등록한 순서라, 표의 첫 줄이 위에 오도록 등록 시각을 1ms씩 어긋나게 넣습니다.
  const now = Date.now();
  const rows = items.map((it, i) => ({ ...it, shared, importId, homeId: home.id, userId: user.id, createdAt: new Date(now - i) }));
  const db = await getDb();
  await db.transaction(async (tx) => {
    for (let i = 0; i < rows.length; i += 200) await tx.insert(schema.products).values(rows.slice(i, i + 200));
    if (byDate.size)
      await tx.insert(schema.timeline).values(
        [...byDate].map(([date, names]) => ({
          homeId: home.id,
          kind: "purchase",
          title: names.length > 1 ? `${names[0]} 외 ${names.length - 1}개` : names[0],
          detail: "엑셀로 한꺼번에 등록",
          refId: importId,
          date,
        })),
      );
  });
  revalidatePath("/products");
  return { id: importId };
}

/** 엑셀로 등록한 묶음을 통째로 지웁니다. */
export async function undoImport(importId: string) {
  const { home } = await requireHome();
  const db = await getDb();
  await db.transaction(async (tx) => {
    await tx.delete(schema.timeline).where(and(eq(schema.timeline.homeId, home.id), eq(schema.timeline.refId, importId), eq(schema.timeline.kind, "purchase")));
    await tx.delete(schema.products).where(and(eq(schema.products.homeId, home.id), eq(schema.products.importId, importId)));
  });
  revalidatePath("/products");
  redirect("/products/import?undone=1");
}
