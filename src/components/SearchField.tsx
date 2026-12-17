import { Search } from "lucide-react";

/** 돋보기 아이콘이 들어간 검색칸 (form 안에 넣어 쓰세요) */
export function SearchField(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="relative">
      <Search size={18} strokeWidth={1.9} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-faint" aria-hidden />
      <input type="search" name="q" {...props} className="input pl-10" />
    </div>
  );
}
