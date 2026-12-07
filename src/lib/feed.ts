import "server-only";
import { and, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Home } from "@/lib/auth";
import { nearbyHomes } from "@/lib/neighbors";
import { distanceKm } from "@/lib/util";

export type FeedPost = Awaited<ReturnType<typeof getFeed>>[number];

/** 동네·찾아요 글은 이웃 범위 안에서만, 질문·자랑은 전체에서 보여요. */
export async function getFeed(home: Home, opts: { board?: string; q?: string; limit?: number } = {}) {
  const db = await getDb();
  const near = (await nearbyHomes(home)).map((n) => n.homeId);
  const local = and(inArray(schema.posts.board, ["local", "wanted"]), inArray(schema.posts.homeId, near));
  const wide = inArray(schema.posts.board, ["qa", "brag"]);
  const conds: (SQL | undefined)[] = [];
  if (opts.board === "local" || opts.board === "wanted") conds.push(and(eq(schema.posts.board, opts.board), inArray(schema.posts.homeId, near)));
  else if (opts.board) conds.push(eq(schema.posts.board, opts.board));
  else conds.push(or(local, wide));
  if (opts.q) conds.push(or(ilike(schema.posts.title, `%${opts.q}%`), ilike(schema.posts.body, `%${opts.q}%`)));
  const rows = await db
    .select({
      post: schema.posts,
      nickname: schema.users.nickname,
      village: schema.homes.village,
      sigungu: schema.homes.sigungu,
      comments: sql<number>`(select count(*)::int from ${schema.comments} c where c.post_id = ${schema.posts.id})`,
      likes: sql<number>`(select count(*)::int from ${schema.postLikes} l where l.post_id = ${schema.posts.id})`,
    })
    .from(schema.posts)
    .innerJoin(schema.users, eq(schema.users.id, schema.posts.userId))
    .leftJoin(schema.homes, eq(schema.homes.id, schema.posts.homeId))
    .where(and(...conds))
    .orderBy(desc(schema.posts.createdAt))
    .limit(opts.limit ?? 50);
  return rows.map((r) => ({ ...r, km: distanceKm(home, r.post), near: near.includes(r.post.homeId ?? "") }));
}
