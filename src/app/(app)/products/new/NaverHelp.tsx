"use client";

import { useSyncExternalStore } from "react";
import { bookmarklet } from "@/lib/sharedText";

const never = () => () => {};

/** 네이버는 상품 화면을 다른 서비스에 보여 주지 않아서, 이용자의 기기에서 넘겨받는 방법을 안내해요 */
export function NaverHelp() {
  const origin = useSyncExternalStore(never, () => location.origin, () => "");
  return (
    <details className="rounded-2xl bg-sand px-4 py-3 text-[14px]">
      <summary className="cursor-pointer font-semibold">네이버 쇼핑에서 담는 방법</summary>
      <div className="mt-3 space-y-4 leading-relaxed">
        <p className="text-mute">네이버는 링크만으로 상품 내용을 볼 수 없게 막아 두었어요. 대신 이렇게 하면 이름이 따라와요.</p>
        <div>
          <p className="font-bold">안드로이드 휴대폰</p>
          <p className="text-mute">상품 화면에서 공유를 누르고 앱 목록에서 &lsquo;마당&rsquo;을 고르세요. 마당이 안 보이면, 크롬 메뉴의 &lsquo;홈 화면에 추가&rsquo;로 마당을 설치한 뒤 다시 해 보세요. 가격은 직접 적어요.</p>
        </div>
        <div>
          <p className="font-bold">아이폰</p>
          <p className="text-mute">상품 이름을 길게 눌러 복사해서 위 칸에 링크와 함께 붙여 넣으세요.</p>
        </div>
        <div className="max-pc:hidden">
          <p className="font-bold">PC</p>
          <p className="text-mute">아래 단추를 브라우저의 즐겨찾기 줄로 끌어다 놓으세요. 상품 화면에서 그 즐겨찾기를 누르면 이름, 가격, 사진이 채워진 채로 마당이 열려요.</p>
          {/* React는 javascript: 주소를 막아서 직접 넣어요 */}
          <a ref={(el) => el?.setAttribute("href", origin ? bookmarklet(origin) : "#")} onClick={(e) => e.preventDefault()} className="btn-ghost mt-2 cursor-grab" data-testid="bookmarklet">마당에 담기</a>
        </div>
      </div>
    </details>
  );
}
