"use client";

import { useEffect, useRef, useState } from "react";
import { Move, Rotate3d } from "lucide-react";
import type { Scene3d, SceneData, View } from "./scene";
import { cn } from "@/lib/util";

type Props = {
  data: SceneData;
  selected: number | null;
  onPick: (lot: number | null) => void;
  month: number;
  hour: number;
  labels: boolean;
  /** 값이 바뀔 때마다 그 자리로 옮겨 가요. n은 같은 버튼을 또 눌렀을 때 구분용 */
  look?: { to: View | { lot: number }; n: number };
  /** 오른쪽에서 단추판이 가리는 너비(px) */
  cover?: number;
  /** 글과 함께 있는 화면 속에 넣을 때: 휠과 세로로 미는 손가락은 화면을 넘겨요. 처음 값만 봐요 */
  inPage?: boolean;
  className?: string;
};

/** 3D 화면 한 칸. three.js는 이 칸이 보일 때 불러옵니다. */
export function Stage({ data, selected, onPick, month, hour, labels, look, cover = 0, inPage = false, className }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const names = useRef<HTMLDivElement>(null);
  const scene = useRef<Scene3d>(undefined);
  const pick = useRef(onPick);
  const latest = useRef({ data, selected, month, hour, labels, cover });
  const embedded = useRef(inPage);
  const drawn = useRef<SceneData>(undefined);
  const [drag, setDrag] = useState<"turn" | "move">("turn");
  const [state, setState] = useState<"wait" | "on" | "fail">("wait");

  useEffect(() => {
    pick.current = onPick;
    latest.current = { data, selected, month, hour, labels, cover };
  });

  useEffect(() => {
    let gone = false;
    import("./scene")
      .then(({ createScene }) => {
        if (gone || !box.current || !names.current) return;
        const s = createScene(box.current, names.current, (i) => pick.current(i), embedded.current);
        const now = latest.current;
        scene.current = s;
        drawn.current = now.data;
        s.set(now.data);
        s.cover(now.cover);
        s.sun(now.month, now.hour);
        s.labels(now.labels);
        s.select(now.selected);
        setState("on");
      })
      .catch(() => !gone && setState("fail"));
    return () => {
      gone = true;
      scene.current?.dispose();
      scene.current = undefined;
    };
  }, []);

  useEffect(() => {
    if (!scene.current || drawn.current === data) return;
    drawn.current = data;
    scene.current.set(data, true);
  }, [data]);
  useEffect(() => { scene.current?.sun(month, hour); }, [month, hour]);
  useEffect(() => { scene.current?.labels(labels); }, [labels]);
  useEffect(() => { scene.current?.select(selected); }, [selected]);
  useEffect(() => { scene.current?.drag(drag); }, [drag]);
  useEffect(() => { scene.current?.cover(cover); }, [cover]);
  useEffect(() => { if (look) scene.current?.view(look.to); }, [look]);

  return (
    <div ref={box} className={cn("relative isolate overflow-hidden rounded-[var(--radius-card)] bg-white shadow-[inset_0_0_0_1px_var(--color-line)]", className)} role="group" aria-label="단지 3D 모형. 화살표 키로 옮기고, 땅을 누르면 정보가 나와요.">
      <div ref={names} className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden />
      {state === "on" && (
        <div className="absolute bottom-3 left-3 flex gap-1 rounded-full bg-white p-1 shadow-[0_2px_12px_rgb(0_0_0/0.14)]" role="group" aria-label="끌 때">
          <button type="button" className={drag === "turn" ? "chip-on" : "chip"} aria-pressed={drag === "turn"} onClick={() => setDrag("turn")}><Rotate3d size={16} strokeWidth={2} aria-hidden />돌리기</button>
          <button type="button" className={drag === "move" ? "chip-on" : "chip"} aria-pressed={drag === "move"} onClick={() => setDrag("move")}><Move size={16} strokeWidth={2} aria-hidden />옮기기</button>
        </div>
      )}
      {state !== "on" && (
        <p className="absolute inset-0 grid place-items-center px-6 text-center text-[14px] text-mute" role="status">
          {state === "wait" ? "단지를 세우는 중이에요" : "3D 화면을 열지 못했어요. 새로고침하거나 다른 브라우저로 열어 보세요."}
        </p>
      )}
    </div>
  );
}
