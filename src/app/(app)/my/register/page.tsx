import { Header } from "@/components/ui";
import { aiEnabled } from "@/lib/ai";
import { requireHome } from "@/lib/auth";
import { STRUCTURES, labelOf } from "@/lib/constants";
import { draftOf } from "@/lib/register";
import { RegisterForm } from "./RegisterForm";

// 대장 여러 장을 읽는 데 걸리는 시간
export const maxDuration = 300;

export default async function RegisterPage() {
  const { home } = await requireHome();
  return (
    <>
      <Header title="건축물대장" back="/my" />
      <main className="reveal space-y-5 p-4">
        <RegisterForm
          canScan={aiEnabled()}
          saved={home.building ? draftOf(home.building) : null}
          home={{ builtYear: home.builtYear, areaM2: home.areaM2, structure: home.structure, structureLabel: labelOf(STRUCTURES, home.structure) }}
        />
      </main>
    </>
  );
}
