"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { BOARDS, TOPICS } from "@/lib/constants";
import { notify } from "@/lib/notify";
import { str } from "@/lib/util";

export async function createPost(_: { error?: string } | undefined, fd: FormData) {
  const { user, home } = await requireHome();
  const board = str(fd, "board");
  const topic = str(fd, "topic");
  const title = str(fd, "title");
  const body = str(fd, "body");
  if (!BOARDS.some((b) => b.value === board) && board !== "wanted") return { error: "게시판을 골라 주세요" };
  if (!title) return { error: "제목을 적어 주세요" };
  if (!body) return { error: "내용을 적어 주세요" };
  const db = await getDb();
  const productIds = fd.getAll("productIds").map(String).slice(0, 5);
  const own = productIds.length
    ? (await db.select({ id: schema.products.id }).from(schema.products).where(and(inArray(schema.products.id, productIds), eq(schema.products.homeId, home.id)))).map((r) => r.id)
    : [];
  const [p] = await db
    .insert(schema.posts)
    .values({
      userId: user.id,
      homeId: home.id,
      board,
      topic: TOPICS.some((t) => t.value === topic) ? topic : null,
      title: title.slice(0, 120),
      body: body.slice(0, 5000),
      imageIds: fd.getAll("imageIds").map(String).slice(0, 6),
      productIds: own,
      sigungu: home.sigungu,
      lat: home.lat,
      lng: home.lng,
    })
    .returning();
  revalidatePath("/neighbors");
  redirect(`/neighbors/posts/${p.id}`);
}

export async function deletePost(id: string) {
  const { user } = await requireHome();
  const db = await getDb();
  await db.delete(schema.posts).where(and(eq(schema.posts.id, id), eq(schema.posts.userId, user.id)));
  revalidatePath("/neighbors");
  redirect("/neighbors");
}

export async function addComment(postId: string, fd: FormData) {
  const { user } = await requireHome();
  const body = str(fd, "body");
  if (!body) return;
  const db = await getDb();
  const [post] = await db.select().from(schema.posts).where(eq(schema.posts.id, postId)).limit(1);
  if (!post) return;
  await db.insert(schema.comments).values({ postId, userId: user.id, body: body.slice(0, 2000) });
  if (post.userId !== user.id) await notify(post.userId, "comment", `${user.nickname}님이 '${post.title.slice(0, 20)}'에 댓글을 남겼어요`, `/neighbors/posts/${postId}`);
  revalidatePath(`/neighbors/posts/${postId}`);
}

export async function toggleLike(postId: string) {
  const { user } = await requireHome();
  const db = await getDb();
  const cond = and(eq(schema.postLikes.postId, postId), eq(schema.postLikes.userId, user.id));
  const [row] = await db.select().from(schema.postLikes).where(cond).limit(1);
  if (row) await db.delete(schema.postLikes).where(cond);
  else await db.insert(schema.postLikes).values({ postId, userId: user.id });
  revalidatePath(`/neighbors/posts/${postId}`);
}

export async function deleteComment(id: string, postId: string) {
  const { user } = await requireHome();
  const db = await getDb();
  await db.delete(schema.comments).where(and(eq(schema.comments.id, id), eq(schema.comments.userId, user.id)));
  revalidatePath(`/neighbors/posts/${postId}`);
}

