import {
  pgTable,
  text,
  integer,
  boolean,
  timestamp,
  doublePrecision,
  jsonb,
  date,
  customType,
  index,
  primaryKey,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type { Grant } from "../lib/aiGrants";
import type { WrappedKey } from "../lib/drawingCrypto";
import type { ComplexMap } from "../lib/parcels";
import type { ComplexModel } from "../lib/complexModel";
import type { PushKeys } from "../lib/pushText";
import type { Building } from "../lib/register";
import { seal, sealBytes, unseal, unsealBytes } from "../lib/seal";

// ── 열쇠로 잠가 저장하는 칸 ─────────────────────────────────
// 코드에서는 평문으로 다루고, DB에는 잠긴 글자가 들어갑니다 (src/lib/seal.ts).
// 잠긴 칸은 SQL의 eq·ilike·정렬·합계에 쓸 수 없습니다. 읽어 온 뒤 JS에서 비교하세요.
// 본인·단지 안에서만 보는 글, 금액, 주소, 사진에 씁니다. 칸을 더하면 src/lib/lockExisting.ts에도 넣으세요.
const encText = customType<{ data: string; driverData: string }>({
  dataType: () => "text",
  toDriver: (v) => seal(v),
  fromDriver: (v) => unseal(v),
});
const encInt = customType<{ data: number; driverData: string }>({
  dataType: () => "text",
  toDriver: (v) => seal(String(v)),
  fromDriver: (v) => Number(unseal(v)),
});
const encJson = <T,>(name: string) =>
  customType<{ data: T; driverData: string }>({
    dataType: () => "text",
    toDriver: (v) => seal(JSON.stringify(v)),
    fromDriver: (v) => JSON.parse(unseal(v)) as T,
  })(name);
const encBytes = customType<{ data: Buffer; driverData: Buffer | Uint8Array }>({
  dataType: () => "bytea",
  toDriver: (v) => sealBytes(v),
  fromDriver: (v) => unsealBytes(Buffer.isBuffer(v) ? v : Buffer.from(v)),
});

/** 서버 열쇠로 잠그지 않는 파일 칸. 브라우저가 이미 잠가서 보낸 것에만 쓰세요. */
const bytea = customType<{ data: Buffer; driverData: Buffer | Uint8Array }>({
  dataType: () => "bytea",
  fromDriver: (v) => (Buffer.isBuffer(v) ? v : Buffer.from(v)),
});

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const createdAt = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();

// ── 계정 ────────────────────────────────────────────────
export const users = pgTable("users", {
  id: id(),
  email: encText("email").unique(), // 소셜 가입은 이메일이 없을 수 있음. 찾을 때는 lib/userEmail.ts
  emailKey: text("email_key").unique(), // 잠근 이메일을 찾는 색인 값 (열쇠가 없으면 비어 있음)
  passwordHash: encText("password_hash"), // 소셜로만 가입하면 비어 있음
  nickname: text("nickname").notNull(),
  createdAt: createdAt(),
});

/** 구글·카카오 계정 연결. 한 사용자에 여러 개를 붙일 수 있습니다. */
export const oauthAccounts = pgTable(
  "oauth_accounts",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(), // google | kakao
    providerUserId: text("provider_user_id").notNull(),
    email: encText("email"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("oauth_accounts_provider_uid").on(t.provider, t.providerUserId),
    index("oauth_accounts_user_idx").on(t.userId),
  ],
);

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(), // sha256(token)
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

// ── 집 ─────────────────────────────────────────────────
export const homes = pgTable(
  "homes",
  {
    id: id(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    address: encText("address").notNull(), // 도로명 주소 (이웃에게 비공개)
    sido: text("sido").notNull().default(""),
    sigungu: text("sigungu").notNull().default(""),
    village: text("village").notNull().default(""), // 법정동/리 이름 (공개)
    // 좌표는 약 1km 단위로만 (lib/util.ts roughPos). 정확한 위치는 잠근 주소에만 있습니다.
    lat: doublePrecision("lat"),
    lng: doublePrecision("lng"),
    houseType: text("house_type").notNull(), // detached | rural | townhouse | hanok
    structure: text("structure").notNull().default("unknown"),
    builtYear: integer("built_year"),
    areaM2: doublePrecision("area_m2"),
    heating: text("heating"),
    building: encJson<Building>("building"), // 건축물대장에서 옮긴 값 (소유자 정보는 저장하지 않음)
    complexName: text("complex_name"), // 단지 이름 (단지 모드)
    complexCode: text("complex_code"), // 단지 초대 코드
    createdAt: createdAt(),
  },
  (t) => [index("homes_owner_idx").on(t.ownerId), index("homes_sigungu_idx").on(t.sigungu)],
);

// ── 사진 (MVP: DB에 저장, 이후 오브젝트 스토리지로 이전) ───
export const images = pgTable("images", {
  id: id(),
  // 탈퇴해도 단지 자료·영수증에 쓰인 사진은 남기므로 비울 수 있음 (나머지는 탈퇴 때 지움)
  userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
  mime: text("mime").notNull(),
  data: encBytes("data").notNull(),
  createdAt: createdAt(),
});

// ── AI 읽기 사용 기록 (하루 횟수 제한용. 보낸 내용이나 답은 남기지 않음) ───
export const aiUses = pgTable(
  "ai_uses",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(), // sheet | register
    ok: boolean("ok").notNull().default(true), // 실패하면 false. 사용자 횟수에서 빠져요
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    createdAt: createdAt(),
  },
  (t) => [index("ai_uses_user_idx").on(t.userId, t.createdAt), index("ai_uses_created_idx").on(t.createdAt)],
);

// ── 구매 제품·자재 기록 ─────────────────────────────────────
export const products = pgTable(
  "products",
  {
    id: id(),
    homeId: text("home_id")
      .notNull()
      .references(() => homes.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    brand: text("brand"),
    model: text("model"),
    spec: text("spec"),
    category: text("category").notNull().default("etc"),
    place: text("place"),
    shop: text("shop"),
    url: text("url"),
    price: encInt("price"),
    qty: text("qty"),
    purchasedAt: date("purchased_at"),
    memo: encText("memo"),
    barcode: text("barcode"),
    imageUrl: text("image_url"), // 쇼핑몰 이미지 등 외부 URL
    imageIds: jsonb("image_ids").$type<string[]>().notNull().default([]),
    lendable: boolean("lendable").notNull().default(false),
    sourceProductId: text("source_product_id"), // 이웃 제품에서 담은 경우
    shared: boolean("shared").notNull().default(true), // '이웃 제품에서 찾기'에 보일지
    importId: text("import_id"), // 엑셀로 한꺼번에 등록한 묶음 (되돌리기용)
    createdAt: createdAt(),
  },
  (t) => [
    index("products_home_idx").on(t.homeId),
    index("products_barcode_idx").on(t.barcode),
    index("products_url_idx").on(t.url),
  ],
);

// ── 집 기록 타임라인 ─────────────────────────────────────
export const timeline = pgTable(
  "timeline",
  {
    id: id(),
    homeId: text("home_id")
      .notNull()
      .references(() => homes.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(), // purchase | repair | construction | garden | task | note
    title: text("title").notNull(),
    detail: encText("detail"),
    refId: text("ref_id"),
    date: date("date").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("timeline_home_idx").on(t.homeId, t.date)],
);

// ── 할 일 (계절 캘린더·정원·직접 추가) ─────────────────────────
export const taskDone = pgTable(
  "task_done",
  {
    id: id(),
    homeId: text("home_id")
      .notNull()
      .references(() => homes.id, { onDelete: "cascade" }),
    taskKey: text("task_key").notNull(), // 예: season:m12-outdoor-faucet:2026, plant:<id>:prune:2026
    doneAt: timestamp("done_at", { withTimezone: true }).defaultNow().notNull(),
    skipped: boolean("skipped").notNull().default(false),
  },
  (t) => [uniqueIndex("task_done_uniq").on(t.homeId, t.taskKey)],
);

export const customTasks = pgTable("custom_tasks", {
  id: id(),
  homeId: text("home_id")
    .notNull()
    .references(() => homes.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  note: encText("note"),
  dueDate: date("due_date").notNull(),
  createdAt: createdAt(),
});

export const checkDone = pgTable(
  "check_done",
  {
    id: id(),
    homeId: text("home_id")
      .notNull()
      .references(() => homes.id, { onDelete: "cascade" }),
    itemKey: text("item_key").notNull(), // <season>-<year>:<item>
    ok: boolean("ok").notNull().default(true),
    note: encText("note"),
    doneAt: timestamp("done_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("check_done_uniq").on(t.homeId, t.itemKey)],
);

// ── 정원 식물 ───────────────────────────────────────────
export const plants = pgTable("plants", {
  id: id(),
  homeId: text("home_id")
    .notNull()
    .references(() => homes.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  speciesKey: text("species_key"),
  location: text("location"),
  memo: encText("memo"),
  imageId: text("image_id"),
  quantity: text("quantity"), // 예: 10주
  plantedOn: text("planted_on"), // 심은 때. 아는 만큼만: 2021 | 2021-04 | 2021-04-05
  createdAt: createdAt(),
});

// ── 식물별 기록장 (물주기·가지치기·비료·방제, 사진과 메모) ───────────────
export const plantLogs = pgTable(
  "plant_logs",
  {
    id: id(),
    plantId: text("plant_id")
      .notNull()
      .references(() => plants.id, { onDelete: "cascade" }),
    homeId: text("home_id")
      .notNull()
      .references(() => homes.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(), // src/lib/plantLog.ts의 LOG_KINDS
    date: date("date").notNull(),
    memo: encText("memo"),
    imageIds: jsonb("image_ids").$type<string[]>().notNull().default([]),
    taskKey: text("task_key"), // 이 기록으로 마친 할 일 (task_done.task_key)
    createdAt: createdAt(),
  },
  (t) => [index("plant_logs_plant_idx").on(t.plantId, t.date), uniqueIndex("plant_logs_task_uniq").on(t.homeId, t.taskKey)],
).enableRLS();

// ── 정원 사진 기록 (같은 자리를 해마다) ─────────────────────────
export const gardenSpots = pgTable(
  "garden_spots",
  {
    id: id(),
    homeId: text("home_id")
      .notNull()
      .references(() => homes.id, { onDelete: "cascade" }),
    name: text("name").notNull(), // 예: 앞마당, 단풍나무 앞
    memo: encText("memo"), // 찍는 자리 설명 (예: 현관 계단 두 번째 칸에서)
    createdAt: createdAt(),
  },
  (t) => [index("garden_spots_home_idx").on(t.homeId)],
);

export const gardenPhotos = pgTable(
  "garden_photos",
  {
    id: id(),
    spotId: text("spot_id")
      .notNull()
      .references(() => gardenSpots.id, { onDelete: "cascade" }),
    homeId: text("home_id")
      .notNull()
      .references(() => homes.id, { onDelete: "cascade" }),
    imageId: text("image_id").notNull(),
    takenOn: date("taken_on").notNull(),
    memo: encText("memo"),
    createdAt: createdAt(),
  },
  (t) => [index("garden_photos_spot_idx").on(t.spotId, t.takenOn), index("garden_photos_home_idx").on(t.homeId)],
);

// ── 우리 집 도면 ─────────────────────────────────────────
// DB가 통째로 유출돼도 읽을 수 없게, 파일·이름·메모를 사용자 브라우저에서 잠근 뒤에 받아요 (src/lib/drawingCrypto.ts).
// 서버가 아는 것은 크기와 올린 날뿐이에요.

/** 집마다 하나인 잠금: 도면 열쇠를 도면 암호와 복구 코드로 각각 감싼 것. 암호·코드 자체는 저장하지 않아요. */
export const drawingVaults = pgTable("drawing_vaults", {
  homeId: text("home_id")
    .primaryKey()
    .references(() => homes.id, { onDelete: "cascade" }),
  byPassphrase: jsonb("by_passphrase").$type<WrappedKey>().notNull(),
  byRecovery: jsonb("by_recovery").$type<WrappedKey>().notNull(),
  createdAt: createdAt(),
}).enableRLS();

export const drawings = pgTable(
  "drawings",
  {
    id: id(),
    homeId: text("home_id")
      .notNull()
      .references(() => homes.id, { onDelete: "cascade" }),
    size: integer("size").notNull(), // 잠그기 전 파일 크기
    info: text("info"), // 잠근 이름·종류·메모·파일 이름 (base64). 다 올라오기 전에는 비어 있음
    createdAt: createdAt(),
  },
  (t) => [index("drawings_home_idx").on(t.homeId)],
).enableRLS();

export const drawingParts = pgTable(
  "drawing_parts",
  {
    drawingId: text("drawing_id")
      .notNull()
      .references(() => drawings.id, { onDelete: "cascade" }),
    n: integer("n").notNull(),
    data: bytea("data").notNull(), // 잠근 조각
  },
  (t) => [primaryKey({ columns: [t.drawingId, t.n] })],
).enableRLS();

// ── 우리 집 그림 ────────────────────────────────────────
/** 도면과 같은 열쇠로 브라우저가 잠가 보낸 것. part는 plan(그림) 또는 trace-<층>(밑에 깐 도면 사진) */
export const housePlanParts = pgTable(
  "house_plan_parts",
  {
    homeId: text("home_id")
      .notNull()
      .references(() => homes.id, { onDelete: "cascade" }),
    part: text("part").notNull(),
    data: bytea("data").notNull(),
    rev: integer("rev").notNull().default(1), // 고칠 때마다 1씩. 다른 기기에서 고친 것을 덮어쓰지 않게
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.homeId, t.part] })],
).enableRLS();

// ── 커뮤니티 ────────────────────────────────────────────
export const posts = pgTable(
  "posts",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    homeId: text("home_id").references(() => homes.id, { onDelete: "set null" }),
    board: text("board").notNull(), // qa | local | brag | wanted
    topic: text("topic"), // garden | maintenance | construction | interior | bbq | etc
    title: text("title").notNull(),
    body: text("body").notNull(),
    imageIds: jsonb("image_ids").$type<string[]>().notNull().default([]),
    productIds: jsonb("product_ids").$type<string[]>().notNull().default([]),
    sigungu: text("sigungu").notNull().default(""),
    lat: doublePrecision("lat"),
    lng: doublePrecision("lng"),
    createdAt: createdAt(),
  },
  (t) => [index("posts_board_idx").on(t.board, t.createdAt), index("posts_sigungu_idx").on(t.sigungu)],
);

export const comments = pgTable(
  "comments",
  {
    id: id(),
    postId: text("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("comments_post_idx").on(t.postId)],
);

export const postLikes = pgTable(
  "post_likes",
  {
    postId: text("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (t) => [uniqueIndex("post_likes_uniq").on(t.postId, t.userId)],
);

// ── 공구·장비 나눔 ──────────────────────────────────────
export const tools = pgTable(
  "tools",
  {
    id: id(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    homeId: text("home_id")
      .notNull()
      .references(() => homes.id, { onDelete: "cascade" }),
    productId: text("product_id").references(() => products.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    kind: text("kind").notNull().default("etc"), // garden | power | ladder | clean | etc
    imageId: text("image_id"),
    conditions: text("conditions"),
    deposit: text("deposit"),
    supply: text("supply"),
    scope: text("scope").notNull().default("neighborhood"), // neighborhood | complex
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index("tools_home_idx").on(t.homeId)],
);

export const rentals = pgTable(
  "rentals",
  {
    id: id(),
    toolId: text("tool_id")
      .notNull()
      .references(() => tools.id, { onDelete: "cascade" }),
    borrowerId: text("borrower_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    startDate: date("start_date").notNull(),
    endDate: date("end_date").notNull(),
    message: encText("message"),
    // requested → accepted → active(건네받음) → returned(반납 사진) → completed(주인 확인)
    // declined | cancelled
    status: text("status").notNull().default("requested"),
    handoverImageId: text("handover_image_id"),
    handoverAt: timestamp("handover_at", { withTimezone: true }),
    returnImageId: text("return_image_id"),
    returnedAt: timestamp("returned_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    extended: boolean("extended").notNull().default(false),
    reviewTags: jsonb("review_tags").$type<string[]>(),
    reviewText: text("review_text"),
    thanks: text("thanks"),
    reported: boolean("reported").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("rentals_tool_idx").on(t.toolId), index("rentals_borrower_idx").on(t.borrowerId)],
);

export const rentalMessages = pgTable(
  "rental_messages",
  {
    id: id(),
    rentalId: text("rental_id")
      .notNull()
      .references(() => rentals.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    body: encText("body").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("rental_messages_idx").on(t.rentalId)],
);

// ── 기사님용 집 정보 카드 ────────────────────────────────
export const shareCards = pgTable("share_cards", {
  id: id(),
  token: encText("token").notNull().unique(), // 찾을 때는 tokenHash로
  tokenHash: text("token_hash").unique(),
  homeId: text("home_id")
    .notNull()
    .references(() => homes.id, { onDelete: "cascade" }),
  productIds: jsonb("product_ids").$type<string[]>().notNull().default([]),
  showAddress: boolean("show_address").notNull().default(false),
  note: encText("note"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
});

// ── 알림함 ─────────────────────────────────────────────
export const notifications = pgTable(
  "notifications",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    title: encText("title").notNull(),
    href: text("href"),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("notifications_user_idx").on(t.userId, t.createdAt)],
);

// ── 휴대폰·PC로 보내는 알림 (웹 푸시) ─────────────────────────

/** 알림을 켠 기기. 로그아웃하면(세션이 지워지면) 함께 지워져서, 같은 기기를 쓰는 다른 사람에게 가지 않아요. */
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    sessionId: text("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    endpointHash: text("endpoint_hash").notNull().unique(), // 잠근 주소를 찾는 값
    endpoint: encText("endpoint").notNull(), // 브라우저 회사가 준 받는 주소
    keys: encJson<PushKeys>("keys").notNull(), // 내용을 그 기기만 읽게 잠그는 열쇠
    createdAt: createdAt(),
  },
  (t) => [index("push_subscriptions_user_idx").on(t.userId)],
).enableRLS();

/** 받을 알림 고르기와, 날마다 보내는 알림을 마지막으로 보낸 날. 줄이 없으면 모두 켠 것으로 봐요. */
export const pushPrefs = pgTable("push_prefs", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  weather: boolean("weather").default(true).notNull(),
  tasks: boolean("tasks").default(true).notNull(),
  complex: boolean("complex").default(true).notNull(),
  neighbors: boolean("neighbors").default(true).notNull(),
  weatherOn: date("weather_on"), // 날씨 알림을 마지막으로 보낸 날
  coldOn: date("cold_on"), // 그중 한파 알림
  coldLevel: integer("cold_level"),
  tasksOn: date("tasks_on"), // 할 일 알림을 마지막으로 보낸 날
}).enableRLS();

/** 서버가 스스로 만들어 쓰는 열쇠 (웹 푸시 서명). 사람이 등록할 필요가 없게 처음 쓸 때 만들어요. */
export const serverKeys = pgTable("server_keys", {
  id: text("id").primaryKey(),
  value: encJson<{ publicKey: string; privateKey: string }>("value").notNull(),
  createdAt: createdAt(),
}).enableRLS();


// ── 잠깐 막기 (비밀번호 여러 번 틀림, AI 호출 횟수) ───────────────────
/** 정해진 시간 안의 횟수. 누구인지는 되돌릴 수 없는 값으로만 남기고, 시간이 지나면 지웁니다 (lib/rateLimit.ts) */
export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  n: integer("n").notNull(),
  until: timestamp("until", { withTimezone: true }).notNull(),
}).enableRLS();

// ── 개인 AI 연결 (Claude 등이 마당 기록을 찾고 남기는 통로) ─────────────
/** 이용자가 허락한 연결 하나. 지우면 그 AI는 바로 아무것도 볼 수 없습니다. */
export const aiConnections = pgTable(
  "ai_connections",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    clientId: text("client_id").notNull(),
    clientName: text("client_name").notNull(),
    grants: jsonb("grants").$type<Grant[]>().notNull(), // 허락한 종류 (lib/aiGrants.ts)
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("ai_connections_user_idx").on(t.userId)],
).enableRLS();

/** 허락 직후 한 번만 쓰는 교환 번호. 5분 뒤 못 쓰게 됩니다. */
export const aiCodes = pgTable("ai_codes", {
  hash: text("hash").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  clientId: text("client_id").notNull(),
  clientName: text("client_name").notNull(),
  redirectUri: text("redirect_uri").notNull(),
  challenge: text("challenge").notNull(),
  grants: jsonb("grants").$type<Grant[]>().notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  connectionId: text("connection_id").references(() => aiConnections.id, { onDelete: "set null" }),
}).enableRLS();

/** AI에게 준 출입증. 원래 값은 남기지 않고 해시만 저장합니다. */
export const aiTokens = pgTable(
  "ai_tokens",
  {
    hash: text("hash").primaryKey(),
    connectionId: text("connection_id")
      .notNull()
      .references(() => aiConnections.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(), // access | refresh
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }), // refresh를 새것으로 바꾼 때
  },
  (t) => [index("ai_tokens_connection_idx").on(t.connectionId)],
).enableRLS();

/** AI가 언제 무엇을 찾고 남겼는지. 이용자가 '내 집 > 내 AI 연결'에서 봅니다. */
export const aiCalls = pgTable(
  "ai_calls",
  {
    id: id(),
    connectionId: text("connection_id")
      .notNull()
      .references(() => aiConnections.id, { onDelete: "cascade" }),
    what: encText("what").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("ai_calls_connection_idx").on(t.connectionId, t.createdAt)],
).enableRLS();

// ── 단지 (가입 승인형 단지 공간) ───────────────────────────
export type ComplexAccount = { label: string; bank: string; number: string; holder: string; fund?: string };
export type ComplexFund = { key: string; name: string };

export const complexes = pgTable("complexes", {
  id: id(),
  code: text("code").notNull().unique(), // 초대 코드 (homes.complex_code와 같은 값)
  name: text("name").notNull(),
  status: text("status").notNull().default("open"), // requested(마당 운영자 확인 전) | open
  // 단지 안의 한 집 주소. 주소로 단지를 찾을 때 씁니다 (lib/complexFind.ts)
  address: encText("request_note"),
  area: text("area"), // 시·도와 시·군·구 (areaKey)
  village: text("village"),
  bcode: text("bcode"), // 법정동코드 10자리
  jibun: encText("jibun"),
  createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
  households: integer("households").notNull().default(0), // 입주 세대 수 (세대당 부담액 계산)
  lots: integer("lots").notNull().default(0), // 전체 필지 수
  funds: jsonb("funds")
    .$type<ComplexFund[]>()
    .notNull()
    .default([
      { key: "residents", name: "입주민 관리비" },
      { key: "union", name: "조합 관리비" },
    ]),
  feeGuide: encText("fee_guide"), // 관리비 납부 안내 (무엇을 언제 얼마)
  accounts: encJson<ComplexAccount[]>("accounts").notNull().$defaultFn(() => []),
  createdAt: createdAt(),
});

// 필지·세대: 번지·지번·도로명·별명 (미입주 필지 포함)
export const complexUnits = pgTable(
  "complex_units",
  {
    id: id(),
    complexId: text("complex_id")
      .notNull()
      .references(() => complexes.id, { onDelete: "cascade" }),
    lotNo: text("lot_no").notNull().default(""), // 필지 번호 (예: 33)
    jibun: encText("jibun").notNull().default(""), // 지번 (예: 499-15)
    road: encText("road").notNull().default(""), // 도로명 (예: 밀마루2길 6)
    alias: text("alias").notNull().default(""), // 별명 (예: 초록이네)
    occupied: boolean("occupied").notNull().default(true),
    contactKnown: boolean("contact_known").notNull().default(true),
    memo: encText("memo"),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }), // 그 집에 사는 회원이 도로명·입주 여부를 확인한 때
    createdAt: createdAt(),
  },
  (t) => [index("complex_units_idx").on(t.complexId)],
);

// 배치도: 필지 모양과 배경 지도를 맞출 위치. 단지마다 하나
export const complexMaps = pgTable("complex_maps", {
  id: id(),
  complexId: text("complex_id")
    .notNull()
    .unique()
    .references(() => complexes.id, { onDelete: "cascade" }),
  data: encJson<ComplexMap>("data").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}).enableRLS();

// 3D 모형: 집 모양과 땅 높이 (lib/complexModel.ts). 배치도를 다시 만들어도 남게 따로 둡니다
export const complexModels = pgTable("complex_models", {
  id: id(),
  complexId: text("complex_id")
    .notNull()
    .unique()
    .references(() => complexes.id, { onDelete: "cascade" }),
  data: encJson<ComplexModel>("data").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}).enableRLS();

export const complexMembers = pgTable(
  "complex_members",
  {
    id: id(),
    complexId: text("complex_id")
      .notNull()
      .references(() => complexes.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    homeId: text("home_id")
      .notNull()
      .references(() => homes.id, { onDelete: "cascade" }),
    unitId: text("unit_id").references(() => complexUnits.id, { onDelete: "set null" }),
    role: text("role").notNull().default("member"), // leader | officer | member
    title: text("title"), // 회장 · 총무 · 시설관리인 등
    resident: boolean("resident").notNull().default(true), // false = 미입주 필지 소유자
    status: text("status").notNull().default("pending"), // pending | approved
    note: encText("note"), // 가입 요청 때 남긴 말 (번지 등)
    createdAt: createdAt(),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("complex_members_uniq").on(t.complexId, t.userId), index("complex_members_user_idx").on(t.userId)],
);

export const complexNotices = pgTable(
  "complex_notices",
  {
    id: id(),
    complexId: text("complex_id")
      .notNull()
      .references(() => complexes.id, { onDelete: "cascade" }),
    authorId: text("author_id").references(() => users.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    body: encText("body").notNull(),
    audience: text("audience").notNull().default("all"), // all | residents
    pinned: boolean("pinned").notNull().default(false),
    forNewcomers: boolean("for_newcomers").notNull().default(false), // 새로 온 세대가 꼭 읽을 공지
    shareToken: encText("share_token").unique(), // 단톡방 공유 링크 (로그인 없이 이 공지만). 찾을 때는 shareTokenHash로
    shareTokenHash: text("share_token_hash").unique(),
    sourceDate: date("source_date"), // 카톡에서 가져온 경우 원래 날짜
    createdAt: createdAt(),
  },
  (t) => [index("complex_notices_idx").on(t.complexId, t.createdAt)],
);

export const complexNoticeReads = pgTable(
  "complex_notice_reads",
  {
    noticeId: text("notice_id")
      .notNull()
      .references(() => complexNotices.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    readAt: timestamp("read_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("complex_notice_reads_uniq").on(t.noticeId, t.userId)],
);

// 단지 백과·업체 수첩·공용 장비·자료실·할 일
export const complexItems = pgTable(
  "complex_items",
  {
    id: id(),
    complexId: text("complex_id")
      .notNull()
      .references(() => complexes.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(), // wiki | vendor | equipment | doc | todo
    title: text("title").notNull(),
    body: encText("body").notNull().default(""),
    fields: encJson<Record<string, string>>("fields").notNull().$defaultFn(() => ({})),
    status: text("status"), // todo: open|done · doc: have|missing|elsewhere|outdated · equipment: in|out
    dueDate: date("due_date"),
    imageIds: jsonb("image_ids").$type<string[]>().notNull().default([]),
    source: text("source").notNull().default("manual"), // manual | import
    sourceDate: date("source_date"),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("complex_items_idx").on(t.complexId, t.kind)],
);

// 안건: 제안 → 견적 → 투표 → 결정 → 진행 → 완료
export const complexAgendas = pgTable(
  "complex_agendas",
  {
    id: id(),
    complexId: text("complex_id")
      .notNull()
      .references(() => complexes.id, { onDelete: "cascade" }),
    authorId: text("author_id").references(() => users.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    body: encText("body").notNull().default(""),
    stage: text("stage").notNull().default("proposed"), // proposed | quotes | voting | decided | doing | done | rejected
    fundKey: text("fund_key"), // 어느 돈에서 쓰는지
    payers: text("payers").notNull().default("households"), // households(입주 세대) | lots(전체 필지)
    budget: integer("budget"), // 예상 비용
    decision: text("decision"),
    votesYes: integer("votes_yes"),
    votesNo: integer("votes_no"),
    decidedAt: date("decided_at"),
    finalAmount: integer("final_amount"),
    vendor: text("vendor"),
    warrantyUntil: date("warranty_until"),
    source: text("source").notNull().default("manual"),
    createdAt: createdAt(),
  },
  (t) => [index("complex_agendas_idx").on(t.complexId, t.createdAt)],
);

export const complexQuotes = pgTable(
  "complex_quotes",
  {
    id: id(),
    agendaId: text("agenda_id")
      .notNull()
      .references(() => complexAgendas.id, { onDelete: "cascade" }),
    vendor: text("vendor").notNull(),
    amount: integer("amount").notNull(),
    includes: text("includes").notNull().default(""), // 쉼표로 나눈 포함 항목
    note: text("note"),
    chosen: boolean("chosen").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("complex_quotes_idx").on(t.agendaId)],
);

// 세대당 한 표 (집 기준)
export const complexVotes = pgTable(
  "complex_votes",
  {
    id: id(),
    agendaId: text("agenda_id")
      .notNull()
      .references(() => complexAgendas.id, { onDelete: "cascade" }),
    homeId: text("home_id")
      .notNull()
      .references(() => homes.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    choice: text("choice").notNull(), // yes | no
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("complex_votes_uniq").on(t.agendaId, t.homeId)],
);

// 공개 장부: 앱은 돈을 보내거나 보관하지 않고 기록만 합니다.
export const complexLedger = pgTable(
  "complex_ledger",
  {
    id: id(),
    complexId: text("complex_id")
      .notNull()
      .references(() => complexes.id, { onDelete: "cascade" }),
    fundKey: text("fund_key").notNull(),
    date: date("date").notNull(),
    kind: text("kind").notNull(), // in | out
    amount: integer("amount").notNull(),
    title: text("title").notNull(),
    memo: encText("memo"),
    imageIds: jsonb("image_ids").$type<string[]>().notNull().default([]), // 영수증
    agendaId: text("agenda_id").references(() => complexAgendas.id, { onDelete: "set null" }),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("complex_ledger_idx").on(t.complexId, t.date)],
);

// 필지별 연 관리비 납부 (운영진만 표시, 본인은 자기 필지만, 나머지는 개수만)
export const complexDues = pgTable(
  "complex_dues",
  {
    id: id(),
    complexId: text("complex_id")
      .notNull()
      .references(() => complexes.id, { onDelete: "cascade" }),
    unitId: text("unit_id")
      .notNull()
      .references(() => complexUnits.id, { onDelete: "cascade" }),
    year: integer("year").notNull(),
    amount: integer("amount"),
    paidAt: date("paid_at"),
    memo: encText("memo"),
  },
  (t) => [uniqueIndex("complex_dues_uniq").on(t.unitId, t.year)],
);

// 카톡 대화 가져오기: 원문은 저장하지 않고 가린 후보만
export const complexImports = pgTable("complex_imports", {
  id: id(),
  complexId: text("complex_id")
    .notNull()
    .references(() => complexes.id, { onDelete: "cascade" }),
  userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
  label: text("label").notNull().default(""),
  stats: jsonb("stats").$type<Record<string, string | number>>().notNull().default({}),
  candidates: encJson<{ key: string; kind: string; title: string; body: string; date: string; amount?: number; due?: string; masked?: boolean; fields?: Record<string, string>; itemStatus?: string; status: "new" | "added" | "skipped" }[]>("candidates")
    .notNull()
    .$defaultFn(() => []),
  createdAt: createdAt(),
});
