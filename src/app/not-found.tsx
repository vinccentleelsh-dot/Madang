import Link from "next/link";
import { Art } from "@/components/art";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
      <Art name="map" size={88} />
      <p className="font-display text-[22px] font-extrabold">찾는 페이지가 없어요</p>
      <p className="text-[14px] text-mute">링크가 닫혔거나 지워진 기록일 수 있어요.</p>
      <Link href="/" className="btn-primary mt-2">처음으로</Link>
    </main>
  );
}
