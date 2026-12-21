import Link from "next/link";
import { Camera, Check } from "lucide-react";
import { AREA_ICON } from "@/components/icons";
import { toggleTask } from "@/app/(app)/care/actions";
import type { TaskItem } from "@/lib/tasks";
import { cn, shortDate } from "@/lib/util";

export function TaskRow({ t, today }: { t: TaskItem; today: string }) {
  const overdue = !t.done && t.due < today;
  const Icon = AREA_ICON[t.area] ?? AREA_ICON.etc;
  return (
    <form action={toggleTask.bind(null, t.key, t.title, t.area)} className="flex gap-3.5 px-5 py-4">
      <button
        className={cn("mt-0.5 grid size-[22px] shrink-0 place-items-center rounded-full text-white transition-[box-shadow,background] duration-200", t.done ? "lacquer" : "bg-white shadow-[inset_0_0_0_1.5px_rgb(40_36_28/0.2),inset_0_1px_2px_rgb(30_28_22/0.08)] hover:shadow-[inset_0_0_0_1.5px_var(--color-moss-500)]")}
        aria-label={t.done ? `'${t.title}' 다시 할 일로 돌리기` : `'${t.title}' 했어요`}
      >
        {t.done && <Check size={13} strokeWidth={3} aria-hidden />}
      </button>
      <div className={cn("min-w-0 flex-1", t.done && "opacity-50")}>
        <p className={cn("font-semibold", t.done && "line-through")}>
          <Icon size={15} strokeWidth={1.9} className="mr-1.5 inline-block -translate-y-px align-middle text-brass" aria-hidden />
          {t.title}
        </p>
        <p className="text-[13px] leading-snug text-mute">
          <span className={cn(overdue && "font-semibold text-warn")}>{overdue ? `${shortDate(t.due)}까지였어요` : `${shortDate(t.due)}까지`}</span> · {t.note}
        </p>
      </div>
      {t.href && !t.done && (
        <Link href={t.href} className="inline-flex items-center gap-1 self-center shrink-0 chip !px-3 !py-1.5 !text-[12px] font-semibold text-moss-700">
          <Camera size={14} strokeWidth={2} aria-hidden />찍기
        </Link>
      )}
    </form>
  );
}
