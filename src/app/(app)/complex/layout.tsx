import { Suspense } from "react";
import { getUser } from "@/lib/auth";
import { getMembership } from "@/lib/complex";
import { KeepComplex } from "./KeepComplex";

/** 단지 화면을 기다리게 하지 않도록, 지금 단지 확인은 따로 흘려보냅니다. */
export default function ComplexLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Suspense><Current /></Suspense>
      {children}
    </>
  );
}

async function Current() {
  const user = await getUser();
  const m = user && (await getMembership(user.id));
  return m ? <KeepComplex id={m.complex.id} /> : null;
}
