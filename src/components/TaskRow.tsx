import Link from "next/link";
import { toggleTask } from "@/app/(app)/care/actions";
import type { TaskItem } from "@/lib/tasks";
import { cn, shortDate } from "@/lib/util";

const AREA_ICON: Record<string, string> = { exterior: "🧱", water: "🚰", heat: "🔥", garden: "🌿", safety: "⚠️", interior: "🪟", roof: "🏠", etc: "📝" };

export function TaskRow({ t, today }: { t: TaskItem; today: string }) {
  const overdue = !t.done && t.due < today;
  return (
    <form action={toggleTask.bind(null, t.key, t.title, t.area)} className="flex gap-3 px-4 py-3">
      <button
        className={cn("mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border-2 text-[13px] text-white", t.done ? "border-moss-600 bg-moss-600" : "border-moss-300 bg-white")}
        aria-label={t.done ? "완료 취소" : "완료"}
      >
        {t.done && "✓"}
      </button>
      <div className={cn("min-w-0 flex-1", t.done && "opacity-50")}>
        <p className={cn("font-semibold", t.done && "line-through")}>
          <span className="mr-1">{AREA_ICON[t.area] ?? "📝"}</span>
          {t.title}
        </p>
        <p className="text-[13px] leading-snug text-mute">
          <span className={cn(overdue && "font-semibold text-warn")}>{shortDate(t.due)}까지</span> · {t.note}
        </p>
      </div>
      {t.href && !t.done && (
        <Link href={t.href} className="self-center shrink-0 rounded-lg bg-moss-50 px-2.5 py-1.5 text-[12px] font-semibold text-moss-700">
          📷 찍기
        </Link>
      )}
    </form>
  );
}
