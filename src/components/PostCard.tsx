import Link from "next/link";
import type { FeedPost } from "@/lib/feed";
import { BOARDS, TOPICS, labelOf } from "@/lib/constants";
import { Thumb } from "@/components/ui";
import { ago, distLabel, imgSrc } from "@/lib/util";

export function PostCard({ r }: { r: FeedPost }) {
  const { post } = r;
  const tag = post.board === "wanted" ? "찾아요" : labelOf(BOARDS, post.board);
  const where = r.near ? `${distLabel(r.km)} · ${r.village}` : r.sigungu;
  return (
    <Link href={`/neighbors/posts/${post.id}`} className="card flex gap-3 p-4 hover:border-moss-300">
      <div className="min-w-0 flex-1">
        <p className="text-[12px] font-semibold text-moss-600">
          {tag}
          {post.topic && ` · ${labelOf(TOPICS, post.topic)}`}
        </p>
        <p className="mt-0.5 line-clamp-1 font-bold">{post.title}</p>
        <p className="line-clamp-2 text-[14px] text-mute">{post.body}</p>
        <p className="mt-1.5 text-[12px] text-mute">
          {r.nickname} · {where} · {ago(post.createdAt)} · 댓글 {r.comments}
          {r.likes > 0 && ` · 👍 ${r.likes}`}
        </p>
      </div>
      {post.imageIds[0] && <Thumb src={imgSrc(post.imageIds[0])} className="size-20" />}
    </Link>
  );
}
