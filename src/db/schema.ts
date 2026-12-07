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
  uniqueIndex,
} from "drizzle-orm/pg-core";

const bytea = customType<{ data: Buffer; driverData: Buffer | Uint8Array }>({
  dataType() {
    return "bytea";
  },
  fromDriver(value) {
    return Buffer.isBuffer(value) ? value : Buffer.from(value);
  },
});

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const createdAt = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();

// ── 계정 ────────────────────────────────────────────────
export const users = pgTable("users", {
  id: id(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  nickname: text("nickname").notNull(),
  createdAt: createdAt(),
});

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
    address: text("address").notNull(), // 도로명 주소 (이웃에게 비공개)
    sido: text("sido").notNull().default(""),
    sigungu: text("sigungu").notNull().default(""),
    village: text("village").notNull().default(""), // 법정동/리 이름 (공개)
    lat: doublePrecision("lat"),
    lng: doublePrecision("lng"),
    houseType: text("house_type").notNull(), // detached | rural | townhouse | hanok
    structure: text("structure").notNull().default("unknown"),
    builtYear: integer("built_year"),
    areaM2: doublePrecision("area_m2"),
    heating: text("heating"),
    complexName: text("complex_name"), // 단지 이름 (단지 모드)
    complexCode: text("complex_code"), // 단지 초대 코드
    createdAt: createdAt(),
  },
  (t) => [index("homes_owner_idx").on(t.ownerId), index("homes_sigungu_idx").on(t.sigungu)],
);

// ── 사진 (MVP: DB에 저장, 이후 오브젝트 스토리지로 이전) ───
export const images = pgTable("images", {
  id: id(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  mime: text("mime").notNull(),
  data: bytea("data").notNull(),
  createdAt: createdAt(),
});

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
    price: integer("price"),
    qty: text("qty"),
    purchasedAt: date("purchased_at"),
    memo: text("memo"),
    barcode: text("barcode"),
    imageUrl: text("image_url"), // 쇼핑몰 이미지 등 외부 URL
    imageIds: jsonb("image_ids").$type<string[]>().notNull().default([]),
    lendable: boolean("lendable").notNull().default(false),
    sourceProductId: text("source_product_id"), // 이웃 제품에서 담은 경우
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
    detail: text("detail"),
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
  note: text("note"),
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
    note: text("note"),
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
  memo: text("memo"),
  imageId: text("image_id"),
  createdAt: createdAt(),
});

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
    message: text("message"),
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
    body: text("body").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("rental_messages_idx").on(t.rentalId)],
);

// ── 기사님용 집 정보 카드 ────────────────────────────────
export const shareCards = pgTable("share_cards", {
  id: id(),
  token: text("token").notNull().unique(),
  homeId: text("home_id")
    .notNull()
    .references(() => homes.id, { onDelete: "cascade" }),
  productIds: jsonb("product_ids").$type<string[]>().notNull().default([]),
  showAddress: boolean("show_address").notNull().default(false),
  note: text("note"),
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
    title: text("title").notNull(),
    href: text("href"),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("notifications_user_idx").on(t.userId, t.createdAt)],
);
