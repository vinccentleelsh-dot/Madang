"use server";

import { revalidatePath } from "next/cache";
import { disconnect } from "@/lib/aiConnect";
import { requireUser } from "@/lib/auth";

export async function disconnectAi(id: string) {
  const user = await requireUser();
  await disconnect(user.id, id);
  revalidatePath("/my/ai");
}
