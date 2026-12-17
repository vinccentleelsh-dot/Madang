"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { uploadImage } from "@/components/PhotoPicker";
import { exifDate } from "@/lib/gardenPhoto";
import { cn } from "@/lib/util";
import { addSpotPhoto } from "../../actions";
import { Camera, Image as ImageIcon } from "lucide-react";

type Ref = { id: string; imageId: string; takenOn: string };

const label = (d: string) => `${d.slice(0, 4)}년 ${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`;

/** 3분할 격자 */
function Grid() {
  return (
    <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
      {Array.from({ length: 9 }).map((_, i) => (
        <div key={i} className="border border-white/25" />
      ))}
    </div>
  );
}

export function ShootForm({ spotId, refs, defaultRefId, today }: { spotId: string; refs: Ref[]; defaultRefId: string | null; today: string }) {
  const [state, action, pending] = useActionState(addSpotPhoto.bind(null, spotId), undefined);
  const [mode, setMode] = useState<"start" | "camera" | "review">("start");
  const [refId, setRefId] = useState(defaultRefId);
  const [opacity, setOpacity] = useState(0.4);
  const [aspect, setAspect] = useState(3 / 4);
  const [preview, setPreview] = useState<string | null>(null);
  const [imageId, setImageId] = useState("");
  const [takenOn, setTakenOn] = useState(today);
  const [dateNote, setDateNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const ref = refs.find((r) => r.id === refId) ?? null;

  function stopCam() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }
  useEffect(() => stopCam, []);

  useEffect(() => {
    if (mode === "camera" && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [mode]);

  async function startCam() {
    setErr("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setErr("이 브라우저에선 카메라 화면을 열 수 없어요. '앨범에서 고르기'나 휴대폰 카메라로 찍어 올려 주세요.");
      return;
    }
    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1440 } },
        audio: false,
      });
      setMode("camera");
    } catch {
      setErr("카메라를 열 수 없어요. 브라우저 주소창 옆에서 카메라 권한을 허용하거나, '앨범에서 고르기'를 써 주세요.");
    }
  }

  async function finish(blob: Blob) {
    setBusy(true);
    setErr("");
    try {
      setPreview(URL.createObjectURL(blob));
      setMode("review");
      const id = await uploadImage(new File([blob], "garden.jpg", { type: blob.type || "image/jpeg" }));
      setImageId(id);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "사진을 올리지 못했어요");
      setImageId("");
    } finally {
      setBusy(false);
    }
  }

  function capture() {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const vw = v.videoWidth;
    const vh = v.videoHeight;
    // 화면에 보인 그대로(가운데 맞춰 자른 모양) 저장
    let [sx, sy, sw, sh] = [0, 0, vw, vh];
    if (vw / vh > aspect) {
      sw = vh * aspect;
      sx = (vw - sw) / 2;
    } else {
      sh = vw / aspect;
      sy = (vh - sh) / 2;
    }
    const scale = Math.min(1, 1600 / Math.max(sw, sh));
    const c = document.createElement("canvas");
    c.width = Math.round(sw * scale);
    c.height = Math.round(sh * scale);
    c.getContext("2d")!.drawImage(v, sx, sy, sw, sh, 0, 0, c.width, c.height);
    stopCam();
    setTakenOn(today);
    setDateNote("");
    c.toBlob((b) => b && finish(b), "image/jpeg", 0.9);
  }

  async function pickFile(f: File | undefined) {
    if (!f) return;
    stopCam();
    const d = exifDate(await f.slice(0, 256 * 1024).arrayBuffer());
    if (d && d <= today) {
      setTakenOn(d);
      setDateNote("사진에 남은 찍은 날짜를 넣었어요.");
    } else {
      setTakenOn(today);
      setDateNote(refs.length ? "찍은 날짜를 사진에서 못 읽었어요. 예전 사진이면 날짜를 고쳐 주세요." : "");
    }
    await finish(f);
    if (fileRef.current) fileRef.current.value = "";
  }

  function retake() {
    if (preview) URL.revokeObjectURL(preview);
    setPreview(null);
    setImageId("");
    setMode("start");
  }

  const frameStyle = { aspectRatio: String(aspect) };

  return (
    <div className="space-y-4">
      {refs.length > 0 && (
        <div>
          <p className="label">겹쳐 볼 지난 사진</p>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
            {refs.map((r) => (
              <button
                type="button"
                key={r.id}
                onClick={() => setRefId(r.id)}
                className={cn("shrink-0 overflow-hidden rounded-xl border-2", r.id === refId ? "border-moss-600" : "border-transparent opacity-70")}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/images/${r.imageId}`} alt="" className="h-16 w-20 object-cover" />
                <span className="block bg-white px-1 py-0.5 text-[11px]">{r.takenOn.slice(0, 7).replace("-", ".")}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 기준 사진 비율 읽기 */}
      {ref && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/api/images/${ref.imageId}`}
          alt=""
          className="hidden"
          onLoad={(e) => {
            const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
            if (w && h) setAspect(w / h);
          }}
        />
      )}

      {mode === "start" && (
        <div className="relative overflow-hidden rounded-2xl bg-sand" style={frameStyle}>
          {ref ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/images/${ref.imageId}`} alt="" className="size-full object-cover opacity-80" />
          ) : (
            <div className="grid size-full place-items-center px-8 text-center text-[14px] text-mute">
              첫 사진이에요. 내년에 같은 자리를 찾기 쉽게, 기둥·대문·지붕선처럼 잘 안 바뀌는 것이 함께 나오게 찍어 주세요.
            </div>
          )}
          {ref && (
            <span className="absolute left-2 top-2 rounded-lg bg-black/55 px-2 py-1 text-[12px] font-semibold text-white">{label(ref.takenOn)}</span>
          )}
        </div>
      )}

      {mode === "camera" && (
        <div className="relative overflow-hidden rounded-2xl bg-black" style={frameStyle}>
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className="absolute inset-0 size-full object-cover"
            onLoadedMetadata={(e) => {
              const { videoWidth: w, videoHeight: h } = e.currentTarget;
              if (!ref && w && h) setAspect(w / h);
            }}
          />
          {ref && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/images/${ref.imageId}`} alt="" className="pointer-events-none absolute inset-0 size-full object-cover" style={{ opacity }} />
          )}
          <Grid />
        </div>
      )}

      {mode === "review" && preview && (
        <div className="relative overflow-hidden rounded-2xl bg-sand" style={frameStyle}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt="올릴 사진" className="absolute inset-0 size-full object-cover" />
          {ref && opacity > 0 && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/images/${ref.imageId}`} alt="" className="pointer-events-none absolute inset-0 size-full object-cover" style={{ opacity }} />
          )}
          {busy && <span className="absolute bottom-2 right-2 rounded-lg bg-black/55 px-2 py-1 text-[12px] text-white">올리는 중…</span>}
        </div>
      )}

      {ref && mode !== "start" && (
        <label className="flex items-center gap-3 text-[13px] text-mute">
          <span className="shrink-0">지난 사진 겹치기</span>
          <input type="range" min={0} max={0.8} step={0.05} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} className="flex-1 accent-moss-600" />
        </label>
      )}

      {mode === "start" && (
        <div className="grid gap-2">
          <button type="button" onClick={startCam} className="btn-primary w-full">
            <Camera size={18} strokeWidth={1.9} aria-hidden />카메라로 찍기{ref ? " (지난 사진 겹쳐 보기)" : ""}
          </button>
          <button type="button" onClick={() => fileRef.current?.click()} className="btn-ghost w-full">
            <ImageIcon size={18} strokeWidth={1.9} aria-hidden />앨범에서 고르기 (예전 사진도 돼요)
          </button>
        </div>
      )}

      {mode === "camera" && (
        <div className="space-y-2">
          {ref && <p className="text-center text-[13px] text-mute">기둥·지붕선 같은 곳이 지난 사진과 겹치게 맞춘 뒤 찍어 주세요.</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => { stopCam(); setMode("start"); }} className="btn-ghost flex-1">취소</button>
            <button type="button" onClick={capture} className="btn-primary flex-[2]">찍기</button>
          </div>
        </div>
      )}

      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => pickFile(e.target.files?.[0])} />

      {err && <p className="text-[14px] text-warn">{err}</p>}

      {mode === "review" && (
        <form action={action} className="card space-y-3 p-4">
          <input type="hidden" name="imageId" value={imageId} />
          <div>
            <label className="label" htmlFor="takenOn">찍은 날짜</label>
            <input id="takenOn" name="takenOn" type="date" className="input" value={takenOn} max={today} onChange={(e) => { setTakenOn(e.target.value); setDateNote(""); }} required />
            {dateNote && <p className="mt-1 text-[12px] text-mute">{dateNote}</p>}
          </div>
          <input name="memo" className="input" placeholder="한 줄 메모 (선택, 예: 배롱나무 첫 꽃)" maxLength={200} />
          {state?.error && <p className="text-[14px] text-warn">{state.error}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={retake} className="btn-ghost flex-1" disabled={pending}>다시</button>
            <button className="btn-primary flex-[2]" disabled={pending || busy || !imageId}>
              {pending ? "저장 중…" : busy ? "올리는 중…" : `${takenOn.slice(0, 4)}년 기록으로 저장`}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
