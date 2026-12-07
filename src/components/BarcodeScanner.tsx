"use client";

import { useEffect, useRef, useState } from "react";

type Detector = { detect: (src: HTMLVideoElement) => Promise<{ rawValue: string }[]> };

/** 카메라로 바코드를 읽습니다. 브라우저 내장 BarcodeDetector를 먼저 쓰고, 없으면 ZXing으로 대신합니다. */
export function BarcodeScanner({ onCode }: { onCode: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState("");
  const done = useRef(false);

  useEffect(() => {
    let stop = () => {};
    let cancelled = false;
    const hit = (c: string) => {
      if (done.current) return;
      done.current = true;
      if (navigator.vibrate) navigator.vibrate(60);
      onCode(c);
    };
    (async () => {
      try {
        const BD = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
        if (BD) {
          const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
          if (cancelled) return stream.getTracks().forEach((t) => t.stop());
          video.current!.srcObject = stream;
          await video.current!.play();
          const det = new BD({ formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "qr_code"] });
          let raf = 0;
          const tick = async () => {
            try {
              const r = await det.detect(video.current!);
              if (r[0]?.rawValue) return hit(r[0].rawValue);
            } catch {}
            raf = requestAnimationFrame(tick);
          };
          tick();
          stop = () => {
            cancelAnimationFrame(raf);
            stream.getTracks().forEach((t) => t.stop());
          };
        } else {
          const { BrowserMultiFormatReader } = await import("@zxing/browser");
          const reader = new BrowserMultiFormatReader();
          const controls = await reader.decodeFromVideoDevice(undefined, video.current!, (res) => {
            if (res) hit(res.getText());
          });
          stop = () => controls.stop();
          if (cancelled) stop();
        }
      } catch {
        setErr("카메라를 쓸 수 없어요. 바코드 아래 숫자를 직접 적어 주세요.");
      }
    })();
    return () => {
      cancelled = true;
      stop();
    };
  }, [onCode]);

  return (
    <div>
      <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-black">
        <video ref={video} className="size-full object-cover" muted playsInline />
        <div className="pointer-events-none absolute inset-x-8 top-1/2 h-24 -translate-y-1/2 rounded-xl border-2 border-white/80" />
      </div>
      {err && <p className="mt-2 text-[13px] text-warn">{err}</p>}
    </div>
  );
}
