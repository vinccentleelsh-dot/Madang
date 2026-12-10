import { requireOfficer } from "@/lib/complex";
import { Header } from "@/components/ui";
import { NoticeForm } from "../NoticeForm";

export default async function NewNoticePage() {
  await requireOfficer();
  return (
    <>
      <Header title="공지 쓰기" back="/complex/notices" />
      <main className="p-4"><NoticeForm /></main>
    </>
  );
}
