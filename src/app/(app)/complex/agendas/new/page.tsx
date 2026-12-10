import { requireMember } from "@/lib/complex";
import { Header, Notice } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { createAgenda } from "../../actions";
import { BudgetFields } from "../BudgetFields";

export default async function NewAgendaPage() {
  const { complex } = await requireMember();
  return (
    <>
      <Header title="안건 올리기" back="/complex/agendas" />
      <main className="p-4">
        <form action={createAgenda} className="space-y-4">
          <Notice>안건마다 금액, 어느 돈에서 쓰는지, 세대당 얼마인지가 함께 보여요. 결정 전에 이 세 가지를 모두가 같이 봐요.</Notice>
          <div>
            <label className="label">무엇을</label>
            <input name="title" className="input" required maxLength={120} placeholder="예: 크린넷 가림막 설치" />
          </div>
          <div>
            <label className="label">왜, 어떻게</label>
            <textarea name="body" className="input min-h-32" placeholder="불편한 점, 원하는 방식, 참고 사진 설명" />
          </div>
          <BudgetFields funds={complex.funds} />
          <SubmitButton>안건 올리기</SubmitButton>
        </form>
      </main>
    </>
  );
}
