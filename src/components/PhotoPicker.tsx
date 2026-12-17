"use client";

import { useRef, useState } from "react";
import { Camera } from "lucide-react";

async function resize(file: File, max = 1280): Promise<Blob> {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) return file;
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((res) => canvas.toBlob((b) => res(b ?? file), "image/jpeg", 0.82));
}

export async function uploadImage(file: File): Promise<string> {
  const blob = await resize(file);
  const fd = new FormData();
  fd.append("file", new File([blob], "photo.jpg", { type: blob.type || "image/jpeg" }));
  const r = await fetch("/api/images", { method: "POST", body: fd });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error ?? "업로드 실패");
  return j.id as string;
}

/** 사진을 줄여 올리고, 그 id들을 hidden input(name)으로 폼에 넣습니다. */
export function PhotoPicker({
  name,
  max = 4,
  label = "사진 추가",
  required = false,
  capture = false,
  initial = [],
  onChange,
}: {
  name: string;
  max?: number;
  label?: string;
  required?: boolean;
  capture?: boolean;
  initial?: string[];
  onChange?: (ids: string[]) => void;
}) {
  const [ids, setIds] = useState<string[]>(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const ref = useRef<HTMLInputElement>(null);

  async function pick(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    setErr("");
    try {
      const next = [...ids];
      for (const f of Array.from(files).slice(0, max - ids.length)) next.push(await uploadImage(f));
      setIds(next);
      onChange?.(next);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "업로드 실패");
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = "";
    }
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {ids.map((id) => (
          <div key={id} className="relative size-20 overflow-hidden rounded-xl border border-line bg-sand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/images/${id}`} alt="" className="size-full object-cover" />
            <button
              type="button"
              onClick={() => {
                const next = ids.filter((x) => x !== id);
                setIds(next);
                onChange?.(next);
              }}
              className="absolute right-1 top-1 grid size-5 place-items-center rounded-full bg-black/60 text-xs text-white"
              aria-label="사진 빼기"
            >
              ×
            </button>
          </div>
        ))}
        {ids.length < max && (
          <button
            type="button"
            onClick={() => ref.current?.click()}
            disabled={busy}
            className="grid size-20 place-items-center rounded-xl border border-dashed border-moss-300 bg-moss-50 text-center text-[12px] font-medium text-moss-700"
          >
            {busy ? "올리는 중…" : <span className="flex flex-col items-center gap-1.5"><Camera size={24} strokeWidth={1.6} aria-hidden />{label}</span>}
          </button>
        )}
      </div>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        multiple={max > 1}
        {...(capture ? { capture: "environment" as const } : {})}
        className="hidden"
        onChange={(e) => pick(e.target.files)}
      />
      {ids.map((id) => (
        <input key={id} type="hidden" name={name} value={id} />
      ))}
      {required && ids.length === 0 && <input type="text" required className="sr-only" tabIndex={-1} aria-hidden onChange={() => {}} value="" />}
      {err && <p className="mt-1 text-[13px] text-warn">{err}</p>}
    </div>
  );
}
