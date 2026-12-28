import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { BOARDS, TOPICS, labelOf } from "@/lib/constants";
import { PRODUCT_ART } from "@/components/art";
import { Header, Thumb, PC_COL, PC_SPLIT } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { ago, cn, distLabel, distanceKm, imgSrc } from "@/lib/util";
import { addFromNeighbor } from "@/app/(app)/products/actions";
import { addComment, deleteComment, deletePost, toggleLike } from "../../actions";
import { ConfirmButton } from "@/components/ConfirmButton";
import { ThumbsUp } from "lucide-react";

export default async function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const { user, home } = await requireHome();
  const { id } = await params;
  const db = await getDb();
  const [row] = await db
    .select({ post: schema.posts, nickname: schema.users.nickname, village: schema.homes.village })
    .from(schema.posts)
    .innerJoin(schema.users, eq(schema.users.id, schema.posts.userId))
    .leftJoin(schema.homes, eq(schema.homes.id, schema.posts.homeId))
    .where(eq(schema.posts.id, id))
    .limit(1);
  if (!row) notFound();
  const { post } = row;
  const cmts = await db
    .select({ c: schema.comments, nickname: schema.users.nickname })
    .from(schema.comments)
    .innerJoin(schema.users, eq(schema.users.id, schema.comments.userId))
    .where(eq(schema.comments.postId, id))
    .orderBy(asc(schema.comments.createdAt));
  const [{ likes, liked }] = await db
    .select({
      likes: sql<number>`count(*)::int`,
      liked: sql<boolean>`coalesce(bool_or(${schema.postLikes.userId} = ${user.id}), false)`,
    })
    .from(schema.postLikes)
    .where(eq(schema.postLikes.postId, id));
  const products = post.productIds.length
    ? await db.select().from(schema.products).where(and(inArray(schema.products.id, post.productIds)))
    : [];
  const tag = post.board === "wanted" ? "찾아요" : labelOf(BOARDS, post.board);

  return (
    <>
      <Header title={tag} back={post.board === "wanted" ? "/neighbors?tab=tools" : "/neighbors"} />
      <main className={PC_SPLIT}>
        <article className={cn(PC_COL, "space-y-3")}>
          <p className="text-[12px] font-semibold text-mute">{tag}{post.topic && ` · ${labelOf(TOPICS, post.topic)}`}</p>
          <h2 className="text-[21px] font-display font-extrabold leading-snug">{post.title}</h2>
          <p className="text-[13px] text-mute">{row.nickname} · {distLabel(distanceKm(home, post))} · {row.village} · {ago(post.createdAt)}</p>
          <p className="whitespace-pre-wrap text-[16px] leading-relaxed">{post.body}</p>
          {post.imageIds.map((i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={i} src={imgSrc(i)!} alt="" className="w-full rounded-2xl" />
          ))}
          {products.length > 0 && (
            <div className="space-y-2">
              <p className="label">글쓴이가 쓴 제품</p>
              {products.map((p) => (
                <div key={p.id} className="card flex items-center gap-3 p-3">
                  <Thumb src={imgSrc(p.imageIds[0]) ?? p.imageUrl} className="size-12" art={PRODUCT_ART[p.category] ?? PRODUCT_ART.etc} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{p.name}</p>
                    <p className="truncate text-[12px] text-mute">{[p.spec, p.shop].filter(Boolean).join(" · ")}</p>
                  </div>
                  {p.homeId !== home.id && (
                    <form action={addFromNeighbor.bind(null, p.id)}>
                      <SubmitButton className="btn-soft !px-3 !py-2 text-[13px]" pendingText="…">내 집에 담기</SubmitButton>
                    </form>
                  )}
                </div>
              ))}
            </div>
          )}
          <div className="flex items-center gap-3">
            <form action={toggleLike.bind(null, id)}>
              <button className={liked ? "chip-on" : "chip"}><ThumbsUp size={15} strokeWidth={1.9} aria-hidden />도움돼요 {likes}</button>
            </form>
            {post.userId === user.id && (
              <form action={deletePost.bind(null, id)} className="ml-auto">
                <ConfirmButton message={"이 글을 지울까요?\n달린 댓글도 함께 사라지고 되돌릴 수 없어요."}>글 지우기</ConfirmButton>
              </form>
            )}
          </div>
        </article>

        <section className="space-y-2 border-t border-line pt-4 pc:border-t-0 pc:pt-0">
          <h3 className="font-bold">댓글 {cmts.length}</h3>
          {cmts.map(({ c, nickname }) => (
            <div key={c.id} className="card p-3">
              <p className="text-[12px] text-mute">{nickname} · {ago(c.createdAt)}
                {c.userId === user.id && (
                  <form action={deleteComment.bind(null, c.id, id)} className="inline">
                    <ConfirmButton className="ml-2 underline" message="이 댓글을 지울까요? 되돌릴 수 없어요.">지우기</ConfirmButton>
                  </form>
                )}
              </p>
              <p className="mt-1 whitespace-pre-wrap text-[15px]">{c.body}</p>
            </div>
          ))}
          <form action={addComment.bind(null, id)} className="flex gap-2">
            <input name="body" className="input" placeholder={post.board === "wanted" ? "가지고 있어요, 빌려드릴게요" : "댓글 남기기"} required />
            <SubmitButton className="btn-primary shrink-0" pendingText="…">등록</SubmitButton>
          </form>
          {post.board === "wanted" && (
            <Link href="/neighbors/tools/new" className="block text-center text-[13px] text-ink underline">가지고 있다면 빌려주기 등록하기</Link>
          )}
        </section>
      </main>
    </>
  );
}
