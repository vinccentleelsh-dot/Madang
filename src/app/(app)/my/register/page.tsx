import { Header } from "@/components/ui";
import { aiEnabled } from "@/lib/ai";
import { requireHome } from "@/lib/auth";
import { canLookup } from "@/lib/buildingRegister";
import { STRUCTURES, labelOf } from "@/lib/constants";
import { draftOf } from "@/lib/register";
import { RegisterForm } from "./RegisterForm";

// 대장 여러 장을 읽는 데 걸리는 시간
export const maxDuration = 300;

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ load?: string }> }) {
  const { home } = await requireHome();
  const { load } = await searchParams;
  return (
    <>
      <Header title="건축물대장" back="/my" />
      <main className="reveal space-y-5 p-4">
        <RegisterForm
          canScan={aiEnabled()}
          canLoad={canLookup()}
          autoLoad={load === "1"}
          address={home.address}
          saved={home.building ? draftOf(home.building) : null}
          home={{ builtYear: home.builtYear, areaM2: home.areaM2, structure: home.structure, structureLabel: labelOf(STRUCTURES, home.structure) }}
        />
      </main>
    </>
  );
}
