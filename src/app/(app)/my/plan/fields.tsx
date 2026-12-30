"use client";

import { cn } from "@/lib/util";

/** 숫자 칸. 다 적고 나가거나 엔터를 누르면 그림에 반영돼요. 저장은 mm, 화면은 cm */
export function Num({ label, mm, min = 1, max = 5000, onSet }: { label: string; mm: number; min?: number; max?: number; onSet: (mm: number) => void }) {
  const cm = Math.round(mm) / 10;
  const take = (el: HTMLInputElement) => {
    const v = Number(el.value);
    if (el.value.trim() && Number.isFinite(v) && v >= min && v <= max) {
      if (v !== cm) onSet(Math.round(v * 10));
    } else el.value = String(cm);
  };
  return (
    <label className="block min-w-0 flex-1">
      <span className="mb-1 block text-[13px] font-semibold text-mute">{label} (cm)</span>
      <input key={cm} type="number" inputMode="decimal" step="any" defaultValue={cm} className="input py-2.5" onBlur={(e) => take(e.currentTarget)} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
    </label>
  );
}

export function Pick<T extends string | number | undefined>({ label, value, options, onPick }: { label?: string; value: T; options: readonly { value: T; label: string }[]; onPick: (v: T) => void }) {
  return (
    <div role="group" aria-label={label}>
      {label && <p className="mb-1.5 text-[13px] font-semibold text-mute">{label}</p>}
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => <button key={String(o.value)} type="button" aria-pressed={o.value === value} className={cn(o.value === value ? "chip-on" : "chip")} onClick={() => onPick(o.value)}>{o.label}</button>)}
      </div>
    </div>
  );
}

export function Check({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="flex items-start gap-2 text-[14px]">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 size-4 accent-ink" />
      <span>{children}</span>
    </label>
  );
}
