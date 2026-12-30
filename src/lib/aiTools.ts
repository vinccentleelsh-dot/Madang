import "server-only";
import { McpServer } from "@modelcontextprotocol/server";
import { and, desc, eq, gt, gte, inArray, lte } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { noteCall, type AiCaller } from "@/lib/aiConnect";
import { filterText, monthOfKey } from "@/lib/aiToolText";
import { getMemberships } from "@/lib/complex";
import { isUsable } from "@/lib/complexChoice";
import { PRODUCT_CATEGORIES, TIMELINE_KINDS, labelOf } from "@/lib/constants";
import { shopFromUrl } from "@/lib/linkPreview";
import { hit } from "@/lib/rateLimit";
import { finishTask, insertProduct, insertRecord, insertTask } from "@/lib/records";
import { tasksForMonth } from "@/lib/tasks";
import { nowKST, siteBase, todayKST } from "@/lib/util";
import { getWeather } from "@/lib/weather";

const MINUTE = 60_000;
const CALLS_PER_MIN = 60;
const WRITES_PER_DAY = 100;

const categories = PRODUCT_CATEGORIES.map((c) => c.value) as [string, ...string[]];
const categoryHint = PRODUCT_CATEGORIES.map((c) => `${c.value}=${c.label}`).join(", ");
const KINDS = ["repair", "construction", "note"] as const;
const kindLabel = (k: string) => TIMELINE_KINDS[k]?.label ?? k;

const text = (max: number) => z.string().trim().min(1).max(max);
const day = z.iso.date();
const cut = (s: string | null | undefined, n: number) => (s && s.length > n ? `${s.slice(0, n)}…` : (s ?? undefined));

type Result = { content: { type: "text"; text: string }[]; isError?: boolean };
const say = (v: unknown): Result => ({ content: [{ type: "text", text: typeof v === "string" ? v : JSON.stringify(v) }] });
const fail = (s: string): Result => ({ content: [{ type: "text", text: s }], isError: true });

const READ = { readOnlyHint: true, openWorldHint: false } as const;
// 기록을 남기는 도구. 되돌리려면 마당에서 직접 지워야 해서, AI 앱이 실행 전에 물어보게 합니다.
const WRITE = { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false } as const;

/** 허락한 것만 도구로 내놓습니다. 도면, 집 주소, 이메일, 세대 명단, 장부, 이웃 글은 어떤 허락으로도 볼 수 없습니다. */
export function buildServer(me: AiCaller): McpServer {
  const server = new McpServer({ name: "madang", title: "마당", version: "1.0.0" });
  const { home } = me;
  const can = (g: AiCaller["grants"][number]) => me.grants.includes(g);
  const url = (path: string) => `${siteBase()}${path}`;

  /** 횟수를 세고, 한 일을 남기고, 오류의 자세한 내용은 밖으로 내보내지 않습니다. */
  const run = async (what: string, write: boolean, job: () => Promise<Result>): Promise<Result> => {
    try {
      if (!(await hit(`ai:${me.connectionId}`, CALLS_PER_MIN, MINUTE))) return fail("요청이 너무 잦아요. 1분 뒤에 다시 할 수 있어요.");
      if (write && !(await hit(`ai-write:${me.user.id}`, WRITES_PER_DAY, 24 * 60 * MINUTE))) return fail(`AI로는 하루에 ${WRITES_PER_DAY}개까지 기록할 수 있어요.`);
      const r = await job();
      await noteCall(me.connectionId, r.isError ? `${what} (하지 못함)` : what);
      return r;
    } catch (e) {
      console.error("[ai]", e instanceof Error ? e.message : e);
      return fail("마당에서 처리하지 못했어요. 잠시 뒤 다시 할 수 있어요.");
    }
  };

  if (can("products"))
    server.registerTool(
      "search_products",
      {
        title: "제품·자재 찾기",
        description: `우리 집에 기록해 둔 제품과 자재를 찾습니다. 이름, 브랜드, 모델, 규격, 둔 곳, 산 곳, 메모에서 찾고 최근에 산 것부터 돌려줍니다. 분류: ${categoryHint}`,
        inputSchema: z.object({
          query: z.string().trim().max(100).optional().describe("찾을 낱말. 비우면 전체. 여러 낱말은 모두 들어 있는 것만"),
          category: z.enum(categories).optional(),
          limit: z.number().int().min(1).max(50).default(20),
        }),
        annotations: READ,
      },
      ({ query, category, limit }) =>
        run(`제품 찾기${query ? `: ${query}` : ""}`, false, async () => {
          const db = await getDb();
          const p = schema.products;
          const rows = await db.select().from(p).where(and(eq(p.homeId, home.id), category ? eq(p.category, category) : undefined));
          const found = rows
            .filter((r) => filterText(query, r.name, r.brand, r.model, r.spec, r.place, r.shop, r.memo, labelOf(PRODUCT_CATEGORIES, r.category)))
            .sort((a, b) => (b.purchasedAt ?? "").localeCompare(a.purchasedAt ?? "") || b.createdAt.getTime() - a.createdAt.getTime());
          return say({
            total: found.length,
            products: found.slice(0, limit).map((r) => ({
              name: r.name,
              brand: r.brand ?? undefined,
              model: r.model ?? undefined,
              spec: r.spec ?? undefined,
              category: labelOf(PRODUCT_CATEGORIES, r.category),
              place: r.place ?? undefined,
              qty: r.qty ?? undefined,
              purchasedAt: r.purchasedAt ?? undefined,
              shop: r.shop ?? undefined,
              shopUrl: r.url ?? undefined,
              price: can("price") ? (r.price ?? undefined) : undefined,
              memo: cut(r.memo, 300),
              link: url(`/products/${r.id}`),
            })),
          });
        }),
    );

  if (can("tasks"))
    server.registerTool(
      "list_tasks",
      {
        title: "할 일과 정원 식물 보기",
        description: "그 달의 집 관리와 정원 할 일, 심어 둔 식물을 돌려줍니다. 이번 달을 볼 때는 우리 동네 날씨도 함께 옵니다. 할 일마다 있는 key는 마친 일을 표시할 때 씁니다.",
        inputSchema: z.object({ month: z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/).optional().describe("YYYY-MM. 비우면 이번 달") }),
        annotations: READ,
      },
      ({ month }) =>
        run(`할 일 보기${month ? `: ${month}` : ""}`, false, async () => {
          const now = nowKST();
          const [y, m] = month ? month.split("-").map(Number) : [now.year, now.month];
          const current = y === now.year && m === now.month;
          const db = await getDb();
          const tasks = await tasksForMonth(home, y, m);
          const plants = await db.select().from(schema.plants).where(eq(schema.plants.homeId, home.id));
          const w = current ? await getWeather(home.lat, home.lng) : null;
          return say({
            today: todayKST(),
            tasks: tasks.map((t) => ({ key: t.key, title: t.title, note: cut(t.note, 200), due: t.due, done: t.done })),
            plants: plants.slice(0, 100).map((p) => ({ name: p.name, location: p.location ?? undefined, memo: cut(p.memo, 200) })),
            weather: w ? { ...w, alerts: w.alerts.map((a) => a.text) } : undefined,
          });
        }),
    );

  if (can("history"))
    server.registerTool(
      "search_home_history",
      {
        title: "집 기록 찾기",
        description: "수리, 공사, 메모, 마친 할 일처럼 날짜별로 남긴 집 기록을 최근 것부터 찾습니다.",
        inputSchema: z.object({
          query: z.string().trim().max(100).optional().describe("찾을 낱말. 비우면 전체"),
          from: day.optional().describe("이 날부터 (YYYY-MM-DD)"),
          to: day.optional().describe("이 날까지 (YYYY-MM-DD)"),
          limit: z.number().int().min(1).max(50).default(20),
        }),
        annotations: READ,
      },
      ({ query, from, to, limit }) =>
        run(`집 기록 찾기${query ? `: ${query}` : ""}`, false, async () => {
          const db = await getDb();
          const t = schema.timeline;
          const rows = await db
            .select()
            .from(t)
            .where(and(eq(t.homeId, home.id), from ? gte(t.date, from) : undefined, to ? lte(t.date, to) : undefined))
            .orderBy(desc(t.date), desc(t.createdAt));
          // 제품을 보지 못하게 했으면 '구매' 기록도 빼고 보여 줍니다
          const found = rows.filter((r) => (can("products") || r.kind !== "purchase") && filterText(query, r.title, r.detail, kindLabel(r.kind)));
          return say({
            total: found.length,
            records: found.slice(0, limit).map((r) => ({ date: r.date, kind: kindLabel(r.kind), title: r.title, detail: cut(r.detail, 500) })),
          });
        }),
    );

  if (can("notices"))
    server.registerTool(
      "list_complex_notices",
      {
        title: "단지 공지 찾기",
        description: "내가 들어가 있는 단지의 공지를 고정된 것과 최근 것부터 찾습니다. 단지 운영진이 쓴 글입니다.",
        inputSchema: z.object({
          query: z.string().trim().max(100).optional().describe("찾을 낱말. 비우면 최근 공지"),
          limit: z.number().int().min(1).max(20).default(10),
        }),
        annotations: READ,
      },
      ({ query, limit }) =>
        run(`단지 공지 찾기${query ? `: ${query}` : ""}`, false, async () => {
          const db = await getDb();
          const n = schema.complexNotices;
          const mine = (await getMemberships(me.user.id)).filter(isUsable);
          const all: { complex: string; row: typeof n.$inferSelect }[] = [];
          for (const { complex, member } of mine) {
            const rows = await db
              .select()
              .from(n)
              .where(and(eq(n.complexId, complex.id), inArray(n.audience, member.resident ? ["all", "residents"] : ["all"])))
              .orderBy(desc(n.createdAt))
              .limit(500);
            all.push(...rows.map((row) => ({ complex: complex.name, row })));
          }
          const dateOf = (r: typeof n.$inferSelect) => r.sourceDate ?? todayKST(r.createdAt);
          const found = all
            .filter(({ row }) => filterText(query, row.title, row.body))
            .sort((a, b) => Number(b.row.pinned) - Number(a.row.pinned) || dateOf(b.row).localeCompare(dateOf(a.row)));
          return say({
            total: found.length,
            notices: found.slice(0, limit).map(({ complex, row }) => ({
              complex,
              date: dateOf(row),
              pinned: row.pinned,
              title: row.title,
              body: cut(row.body, 1500),
              link: url(`/complex/notices/${row.id}`),
            })),
          });
        }),
    );

  if (!can("write")) return server;

  // AI 앱이 응답을 못 받고 다시 보내도 같은 기록이 두 번 남지 않게, 2분 안의 똑같은 기록은 이미 한 것으로 봅니다
  const justNow = () => new Date(Date.now() - 2 * MINUTE);

  if (can("products"))
    server.registerTool(
      "add_product",
      {
        title: "산 제품 기록하기",
        description: `산 제품이나 자재를 우리 집 기록에 더합니다. 이웃에게는 보이지 않게 저장합니다. 분류: ${categoryHint}`,
        inputSchema: z.object({
          name: text(200).describe("제품 이름"),
          category: z.enum(categories).default("etc"),
          brand: text(100).optional(),
          model: text(100).optional(),
          spec: text(200).optional().describe("규격, 색상, 크기"),
          place: text(50).optional().describe("집에서 쓰는 곳. 예: 거실, 데크"),
          shop: text(100).optional().describe("산 곳"),
          url: z.url({ protocol: /^https?$/ }).max(2000).optional().describe("쇼핑몰 주소"),
          price: z.number().int().min(0).max(1_000_000_000).optional().describe("금액(원)"),
          qty: text(50).optional().describe("수량. 예: 2개"),
          purchasedAt: day.optional().describe("산 날 (YYYY-MM-DD). 비우면 오늘"),
          memo: text(1000).optional(),
        }),
        annotations: WRITE,
      },
      (v) =>
        run(`제품 기록: ${v.name}`, true, async () => {
          const db = await getDb();
          const p = schema.products;
          const [same] = await db.select({ id: p.id }).from(p).where(and(eq(p.homeId, home.id), eq(p.name, v.name), gt(p.createdAt, justNow()))).limit(1);
          if (same) return say({ saved: true, alreadySaved: true, link: url(`/products/${same.id}`) });
          const row = await insertProduct(home, { ...v, shop: v.shop ?? (v.url ? shopFromUrl(v.url) : null), shared: false });
          return say({ saved: true, name: row.name, purchasedAt: row.purchasedAt, link: url(`/products/${row.id}`) });
        }),
    );

  if (can("history"))
    server.registerTool(
      "add_home_record",
      {
        title: "집 기록 남기기",
        description: "수리, 공사, 메모를 날짜와 함께 집 기록에 남깁니다. kind: repair=수리, construction=공사, note=메모",
        inputSchema: z.object({
          kind: z.enum(KINDS),
          title: text(120).describe("무엇을 했는지"),
          detail: text(1000).optional().describe("비용, 업체, 연락처 같은 메모"),
          date: day.optional().describe("한 날 (YYYY-MM-DD). 비우면 오늘"),
        }),
        annotations: WRITE,
      },
      (v) =>
        run(`집 기록 남기기: ${v.title}`, true, async () => {
          const db = await getDb();
          const t = schema.timeline;
          const date = v.date ?? todayKST();
          const [same] = await db
            .select({ id: t.id })
            .from(t)
            .where(and(eq(t.homeId, home.id), eq(t.kind, v.kind), eq(t.title, v.title), eq(t.date, date), gt(t.createdAt, justNow())))
            .limit(1);
          if (!same) await insertRecord(home, { kind: v.kind, title: v.title, detail: v.detail ?? null, date });
          return say({ saved: true, alreadySaved: same ? true : undefined, date, link: url("/my/timeline") });
        }),
    );

  if (can("tasks")) {
    server.registerTool(
      "add_task",
      {
        title: "할 일 더하기",
        description: "집 관리 할 일을 날짜와 함께 더합니다.",
        inputSchema: z.object({
          title: text(100),
          note: text(500).optional(),
          dueDate: day.optional().describe("할 날 (YYYY-MM-DD). 비우면 오늘"),
        }),
        annotations: WRITE,
      },
      (v) =>
        run(`할 일 더하기: ${v.title}`, true, async () => {
          const db = await getDb();
          const t = schema.customTasks;
          const dueDate = v.dueDate ?? todayKST();
          const [same] = await db.select({ id: t.id }).from(t).where(and(eq(t.homeId, home.id), eq(t.title, v.title), eq(t.dueDate, dueDate), gt(t.createdAt, justNow()))).limit(1);
          const id = same?.id ?? (await insertTask(home, { title: v.title, note: v.note ?? null, dueDate })).id;
          return say({ saved: true, alreadySaved: same ? true : undefined, key: `c:${id}`, dueDate, link: url("/care") });
        }),
    );

    server.registerTool(
      "complete_task",
      {
        title: "할 일 마치기",
        description: "할 일을 마친 것으로 표시하고 집 기록에 남깁니다. key는 할 일 목록에 있는 값입니다.",
        inputSchema: z.object({ key: text(200) }),
        annotations: { ...WRITE, idempotentHint: true },
      },
      ({ key }) =>
        run("할 일 마치기", true, async () => {
          const month = monthOfKey(key) ?? (await customMonth(home.id, key));
          const task = month && (await tasksForMonth(home, month[0], month[1])).find((t) => t.key === key);
          if (!task) return fail("그 할 일을 찾지 못했어요. 할 일 목록에서 key를 다시 확인해야 해요.");
          const fresh = !task.done && (await finishTask(home, task));
          return say({ done: true, title: task.title, alreadyDone: fresh ? undefined : true });
        }),
    );
  }

  return server;
}

/** 직접 더한 할 일(c:번호)이 있는 달 */
async function customMonth(homeId: string, key: string): Promise<[number, number] | null> {
  if (!key.startsWith("c:")) return null;
  const db = await getDb();
  const [t] = await db.select({ due: schema.customTasks.dueDate }).from(schema.customTasks).where(and(eq(schema.customTasks.id, key.slice(2)), eq(schema.customTasks.homeId, homeId))).limit(1);
  return t ? [Number(t.due.slice(0, 4)), Number(t.due.slice(5, 7))] : null;
}
