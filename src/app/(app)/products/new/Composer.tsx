"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { ProductForm, type ProductInit } from "@/components/ProductForm";
import { BarcodeScanner } from "@/components/BarcodeScanner";
import { createProduct, lookupBarcode, previewLink } from "../actions";
import { readShared } from "@/lib/sharedText";
import { cn } from "@/lib/util";
import { NaverHelp } from "./NaverHelp";
import { Camera, ChevronRight, ClipboardPaste, FileSpreadsheet, Link2, PencilLine, ScanBarcode, Users } from "lucide-react";

type Mode = "link" | "barcode" | "quick";
const MODE_ICON = { link: Link2, barcode: ScanBarcode, quick: PencilLine } as const;

/** 즐겨찾기 단추가 상품 화면에서 읽어 온 값 */
type Seen = { price: number | null; imageUrl: string | null; brand: string | null };

/** place: 집 그림에서 방을 누르고 왔을 때 미리 채울 공간. shared: 다른 앱이나 즐겨찾기 단추에서 가져온 상품 */
export function Composer({ initialMode = "link", place, shared }: { initialMode?: Mode; place?: string; shared?: { text: string; seen?: Seen } }) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [text, setText] = useState(shared?.text ?? "");
  const [filled, setFilled] = useState<{ init: ProductInit; note: string } | null>(null);
  const [pending, start] = useTransition();
  const [code, setCode] = useState("");
  const [scanning, setScanning] = useState(false);

  function fromLink(t = text, seen?: Seen) {
    if (!t.trim()) return;
    start(async () => {
      const got = await previewLink(t);
      const info = seen ? { ...got, name: readShared(t).name ?? got.name, price: seen.price ?? got.price, imageUrl: seen.imageUrl ?? got.imageUrl, brand: seen.brand ?? got.brand } : got;
      setFilled({
        init: { name: info.name, brand: info.brand, model: info.model, price: info.price, imageUrl: info.imageUrl, shop: info.shop, url: info.url },
        note: info.ok || (info.name && info.price)
          ? "자동으로 채웠어요 · 고칠 수 있어요"
          : info.name ? "이름을 채웠어요. 가격은 이 쇼핑몰이 알려 주지 않아서 필요하면 적어 주세요." : "이 쇼핑몰은 링크만으로 내용을 읽을 수 없어요. 이름을 적거나, 뒤로 가서 다른 방법을 써 보세요.",
      });
    });
  }

  const first = useRef(() => shared && fromLink(shared.text, shared.seen));
  useEffect(() => void first.current(), []);

  async function paste() {
    try {
      const t = await navigator.clipboard.readText();
      setText(t);
      fromLink(t);
    } catch {
      /* 권한 없으면 직접 붙여넣기 */
    }
  }

  const onCode = useCallback((c: string) => {
    setScanning(false);
    setCode(c);
    start(async () => {
      const hit = await lookupBarcode(c);
      setFilled({
        init: { ...(hit ?? {}), barcode: c },
        note: hit ? "이웃이 기록한 같은 바코드 제품이에요" : `바코드 ${c} · 처음 기록되는 제품이에요. 이름을 적어 주면 다음 이웃은 바로 채워져요.`,
      });
    });
  }, []);

  if (filled) {
    return (
      <div className="space-y-3">
        <button className="text-[14px] text-mute" onClick={() => setFilled(null)}>‹ 다른 방법으로</button>
        <ProductForm init={{ ...filled.init, place: place ?? filled.init.place }} action={createProduct} filledNote={filled.note} compact />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-1 rounded-2xl bg-sand p-1 text-[14px]">
        {([
          ["link", "링크"],
          ["barcode", "바코드"],
          ["quick", "빠른 입력"],
        ] as [Mode, string][]).map(([m, l]) => (
          <button key={m} onClick={() => setMode(m)} className={cn("flex items-center justify-center gap-1.5 rounded-xl py-2.5 font-semibold transition-[background-color,color,box-shadow] duration-200", mode === m ? "bg-white text-ink shadow-[0_0_0_1px_var(--color-line)]" : "text-mute")}>{(() => { const Icon = MODE_ICON[m]; return <Icon size={16} strokeWidth={1.9} aria-hidden />; })()}{l}</button>
        ))}
      </div>

      {mode === "link" && (
        <div className="card space-y-3 p-4">
          <p className="font-bold">쇼핑 링크 붙여넣기</p>
          <p className="text-[14px] text-mute">산 곳의 상품 링크만 넣으면 제품명·가격·구매처가 채워져요. 앱의 &lsquo;공유 → 링크 복사&rsquo; 그대로 붙여도 돼요.</p>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} className="input" placeholder="https://..." />
          <div className="flex gap-2">
            <button type="button" className="btn-ghost" onClick={paste}><ClipboardPaste size={17} strokeWidth={1.9} aria-hidden />붙여넣기</button>
            <button type="button" className="btn-primary flex-1" disabled={!text.trim() || pending} onClick={() => fromLink()}>
              {pending ? "읽는 중…" : "제품 정보 가져오기"}
            </button>
          </div>
          <NaverHelp />
        </div>
      )}

      {mode === "barcode" && (
        <div className="card space-y-3 p-4">
          <p className="font-bold">바코드 찍기</p>
          {scanning ? (
            <BarcodeScanner onCode={onCode} />
          ) : (
            <button className="btn-primary w-full" onClick={() => setScanning(true)}><Camera size={18} strokeWidth={1.9} aria-hidden />카메라 켜기</button>
          )}
          <div className="flex gap-2">
            <input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" className="input" placeholder="또는 바코드 숫자 입력" />
            <button className="btn-ghost" disabled={!code || pending} onClick={() => onCode(code)}>확인</button>
          </div>
        </div>
      )}

      {mode === "quick" && (
        <div className="card p-4">
          <ProductForm init={{ place }} action={createProduct} compact />
        </div>
      )}

      <Link href="/products/import" className="card tap flex items-center gap-3.5 p-4">
        <span className="icon-tile size-11"><FileSpreadsheet size={21} strokeWidth={1.8} aria-hidden /></span>
        <span className="flex-1">
          <span className="block font-bold">엑셀 표로 한꺼번에 등록</span>
          <span className="text-[13px] text-mute">정리해 둔 표가 있으면 공간별로 한 번에 들어가요.</span>
        </span>
        <ChevronRight size={18} className="shrink-0 text-faint" aria-hidden />
      </Link>

      <Link href="/products/neighbors" className="card tap flex items-center gap-3.5 p-4">
        <span className="icon-tile size-11"><Users size={21} strokeWidth={1.8} aria-hidden /></span>
        <span className="flex-1">
          <span className="block font-bold">이웃이 기록한 제품에서 찾기</span>
          <span className="text-[13px] text-mute">근처 단독주택에서 많이 쓰는 제품이에요. 담으면 내 기록이 돼요.</span>
        </span>
        <ChevronRight size={18} className="shrink-0 text-faint" aria-hidden />
      </Link>
    </div>
  );
}
