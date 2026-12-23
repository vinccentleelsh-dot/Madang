"use client";

import { useState } from "react";
import { CopyButton } from "@/components/CopyButton";

/** src/lib/seal.ts의 keyCheck와 같은 계산 */
async function checkOf(secret: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`madang-key:${secret}`));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 8);
}

export function KeyMaker() {
  const [key, setKey] = useState("");
  const [check, setCheck] = useState("");
  const [saved, setSaved] = useState("");
  const [savedCheck, setSavedCheck] = useState("");

  async function make() {
    const k = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
    setKey(k);
    setCheck(await checkOf(k));
  }

  return (
    <>
      <section className="card space-y-3 p-4">
        <h2 className="font-bold">1. 새 열쇠 만들기</h2>
        {key ? (
          <>
            <p className="break-all rounded-xl bg-sand px-3 py-3 font-mono text-[14px]">{key}</p>
            <CopyButton text={key} label="열쇠 복사" />
            <p>확인 번호 <b className="font-mono">{check}</b></p>
            <p className="text-[13px] text-mute">이 화면을 닫으면 열쇠를 다시 볼 수 없어요. 먼저 안전한 곳 두 군데에 저장해 주세요.</p>
          </>
        ) : (
          <button type="button" className="btn-primary w-full" onClick={make}>열쇠 만들기</button>
        )}
      </section>
      <section className="card space-y-3 p-4">
        <h2 className="font-bold">2. 저장한 열쇠 확인하기</h2>
        <p className="text-[13px] text-mute">저장해 둔 열쇠를 붙여 넣어 확인 번호가 같은지 보세요.</p>
        <input
          className="input font-mono"
          aria-label="저장한 열쇠"
          placeholder="저장한 열쇠 붙여넣기"
          autoComplete="off"
          spellCheck={false}
          value={saved}
          onChange={async (e) => {
            const v = e.target.value.trim();
            setSaved(v);
            setSavedCheck(v.length >= 32 ? await checkOf(v) : "");
          }}
        />
        {savedCheck && (
          <p role="status">
            확인 번호 <b className="font-mono">{savedCheck}</b>
            {check && (savedCheck === check ? " · 위 열쇠와 같아요" : " · 위 열쇠와 달라요")}
          </p>
        )}
      </section>
    </>
  );
}
