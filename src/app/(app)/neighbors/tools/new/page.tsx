import { and, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { Header } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { ToolForm } from "./ToolForm";
import { enableFromProducts } from "../actions";

export default async function NewToolPage() {
  const { home } = await requireHome();
  const db = await getDb();
  const candidates = await db
    .select()
    .from(schema.products)
    .where(and(eq(schema.products.homeId, home.id), eq(schema.products.lendable, false), inArray(schema.products.category, ["tool", "garden", "bbq"])))
    .limit(20);
  return (
    <>
      <Header title="빌려줄 장비 등록" back="/neighbors?tab=tools" />
      <main className="reveal space-y-5 p-4">
        <p className="text-[15px] text-mute">사진 1장과 이름만 있으면 돼요. 30초면 끝나요.</p>
        {candidates.length > 0 && (
          <form action={enableFromProducts} className="card space-y-2 p-4">
            <p className="font-bold">내 제품 기록에서 바로 켜기</p>
            <p className="text-[13px] text-mute">이미 기록한 장비는 고르기만 하면 올라가요.</p>
            {candidates.map((c) => (
              <label key={c.id} className="flex items-center gap-2 text-[15px]">
                <input type="checkbox" name="productIds" value={c.id} className="size-4 accent-moss-600" /> {c.name}
              </label>
            ))}
            <SubmitButton className="btn-soft w-full" pendingText="올리는 중…">고른 장비 올리기</SubmitButton>
          </form>
        )}
        <ToolForm hasComplex={Boolean(home.complexCode)} complexName={home.complexName} />
      </main>
    </>
  );
}
