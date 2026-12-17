"use server";

import { redirect } from "next/navigation";
import { destroySession, requireUser, verifyPassword } from "@/lib/auth";
import { deleteAccount } from "@/lib/deleteAccount";
import { isConfirmed } from "@/lib/leaving";

export type DeleteState = { error?: string } | undefined;

export async function deleteMyAccount(_: DeleteState, fd: FormData): Promise<DeleteState> {
  const user = await requireUser();
  if (!isConfirmed(String(fd.get("confirm") ?? ""))) return { error: "확인 칸에 '탈퇴'라고 적어 주세요" };
  if (user.passwordHash) {
    const pw = String(fd.get("password") ?? "");
    if (!pw || !(await verifyPassword(pw, user.passwordHash))) return { error: "비밀번호가 맞지 않아요" };
  }
  await deleteAccount(user.id);
  await destroySession();
  redirect("/?bye=1");
}
