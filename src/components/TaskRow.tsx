import Link from "next/link";
import { Camera, Check } from "lucide-react";
import { AREA_ART, ArtTile } from "@/components/art";
import { toggleTask } from "@/app/(app)/care/actions";
import { dueTag } from "@/lib/headline";
import type { TaskItem } from "@/lib/tasks";
import { parsePlantTask } from "@/lib/plantLog";
import { cn, shortDate } from "@/lib/util";

/** 할 일 한 줄: 분야 그림, 내용, 기한, 했어요 단추. 좌우 여백은 감싼 곳에서 정해요 */
export function TaskRow({ t, today }: { t: TaskItem; today: string }) {
  const tag = t.done ? null : dueTag(t.due, today);
  const plant = t.done ? parsePlantTask(t.key) : null;
  return (
    <form action={toggleTask.bind(null, t.key, t.title, t.area)} className="flex items-center gap-3.5 py-3">
      <ArtTile name={AREA_ART[t.area] ?? "nail"} className={cn("size-12", t.done && "opacity-40")} size={30} />
      <div className={cn("min-w-0 flex-1", t.done && "opacity-50")}>
        <p className={cn("font-bold", t.done && "line-through")}>{t.title}</p>
        <p className="text-[13px] leading-snug text-mute">
          {shortDate(t.due)}까지 · {t.note}
        </p>
      </div>
      {plant && <Link href={`/my/garden/plants/${plant.plantId}`} className="shrink-0 text-[12px] font-semibold text-ink">기록장 ›</Link>}
      {t.href && !t.done && (
        <Link href={t.href} className="chip shrink-0 !px-3 !py-1.5 !text-[12px]">
          <Camera size={14} strokeWidth={2} aria-hidden />찍기
        </Link>
      )}
      {tag && <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[12px] font-bold", tag.urgent ? "bg-[#ffebe4] text-warn" : "bg-sand text-mute")}>{tag.text}</span>}
      <button
        className={cn("grid size-7 shrink-0 place-items-center rounded-full transition-[box-shadow,background] duration-200", t.done ? "solid" : "bg-white text-faint shadow-[inset_0_0_0_1.5px_#c9ced7] hover:text-ink hover:shadow-[inset_0_0_0_2px_var(--color-ink)]")}
        aria-label={t.done ? `'${t.title}' 다시 할 일로 돌리기` : `'${t.title}' 했어요`}
      >
        <Check size={15} strokeWidth={3} aria-hidden />
      </button>
    </form>
  );
}
