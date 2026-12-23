import { Header } from "@/components/ui";

/** 단지 탭을 누르면 바로 보이는 화면. 내용이 오면 바뀝니다. */
export default function Loading() {
  return (
    <>
      <Header title="우리 단지" />
      <main className="space-y-4 p-4" aria-busy="true">
        <p className="text-[14px] text-mute" role="status">단지 소식을 불러오는 중이에요</p>
        {[0, 1, 2].map((i) => (
          <div key={i} className="card h-24 animate-pulse bg-black/[0.03]" />
        ))}
      </main>
    </>
  );
}
