import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireOfficer } from "@/lib/complex";
import { rowKeys, unitId, type SheetKind } from "@/lib/complexSheet";
import { nowKST } from "@/lib/util";
import { Header } from "@/components/ui";
import { SheetImport } from "./SheetImport";

export default async function ComplexSheetPage() {
  const { complex } = await requireOfficer();
  const db = await getDb();
  const [units, dues, ledger, items, agendas, notices] = await Promise.all([
    db.select({ id: schema.complexUnits.id, lotNo: schema.complexUnits.lotNo, jibun: schema.complexUnits.jibun, road: schema.complexUnits.road, alias: schema.complexUnits.alias }).from(schema.complexUnits).where(eq(schema.complexUnits.complexId, complex.id)),
    db.select({ unitId: schema.complexDues.unitId, year: schema.complexDues.year }).from(schema.complexDues).where(eq(schema.complexDues.complexId, complex.id)),
    db.select({ fund: schema.complexLedger.fundKey, date: schema.complexLedger.date, status: schema.complexLedger.kind, amount: schema.complexLedger.amount, title: schema.complexLedger.title }).from(schema.complexLedger).where(eq(schema.complexLedger.complexId, complex.id)),
    db.select({ kind: schema.complexItems.kind, title: schema.complexItems.title }).from(schema.complexItems).where(eq(schema.complexItems.complexId, complex.id)),
    db.select({ title: schema.complexAgendas.title, date: schema.complexAgendas.decidedAt }).from(schema.complexAgendas).where(eq(schema.complexAgendas.complexId, complex.id)),
    db.select({ title: schema.complexNotices.title, date: schema.complexNotices.sourceDate }).from(schema.complexNotices).where(eq(schema.complexNotices.complexId, complex.id)),
  ]);

  // 이미 있는 것과 겹치는 줄을 화면에서 알려 주려고, 견줄 값만 보냅니다.
  const none = { date: null, amount: null, status: null, fields: {} };
  const unitById = new Map(units.map((u) => [u.id, u]));
  const known = [
    ...units.flatMap((u) => rowKeys({ ...none, kind: "unit", title: "", fields: { lotNo: u.lotNo, jibun: u.jibun } })),
    ...dues.flatMap((d) => (unitById.has(d.unitId) ? [`due:${unitId(unitById.get(d.unitId)!)}:${d.year}`] : [])),
    ...ledger.flatMap(({ fund, ...r }) => rowKeys({ ...r, kind: "ledger", fields: { fund } })),
    ...items.flatMap((r) => rowKeys({ ...none, kind: r.kind as SheetKind, title: r.title })),
    ...agendas.flatMap((r) => rowKeys({ ...none, kind: "decision", ...r })),
    ...notices.flatMap((r) => rowKeys({ ...none, kind: "notice", ...r })),
  ];

  return (
    <>
      <Header title="엑셀로 한꺼번에 넣기" back="/complex/import" />
      <main className="reveal p-4">
        <SheetImport known={known} units={units.map(({ lotNo, jibun, road, alias }) => ({ lotNo, jibun, road, alias }))} funds={complex.funds} thisYear={nowKST().year} />
      </main>
    </>
  );
}
