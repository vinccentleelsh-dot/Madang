"use client";

import { useState, useSyncExternalStore } from "react";
import { KeyRound, LockKeyhole } from "lucide-react";
import { CopyButton } from "@/components/CopyButton";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Notice } from "@/components/ui";
import { MIN_PASSPHRASE, changePassphrase, createVault, openVault, passphraseProblem, type Vault } from "@/lib/drawingCrypto";
import { openedFiles } from "@/lib/openedFiles";
import { cn } from "@/lib/util";
import { resetVault, savePassphrase, saveVault } from "./actions";

// 푼 열쇠와 도면은 이 탭의 메모리에만 둬요. 새로고침하거나 탭을 닫거나 한동안 안 쓰면 다시 잠겨요.
const IDLE_MS = 15 * 60_000;
let open: { homeId: string; key: CryptoKey } | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const files = openedFiles();
function setOpen(next: typeof open) {
  if (next?.homeId !== open?.homeId) files.clear(); // 잠그면 푼 도면도 함께 버려요
  open = next;
  touch();
  listeners.forEach((f) => f());
}
function touch() {
  clearTimeout(timer);
  if (open) timer = setTimeout(() => setOpen(null), IDLE_MS);
}
export const lockVault = () => setOpen(null);

/** 잠기기 전에 한 번 연 도면. 없으면 null */
export const openedFile = files.get;
/** 받는 사이에 잠겼으면 남기지 않아요 */
export function keepFile(key: CryptoKey, id: string, file: Uint8Array<ArrayBuffer>) {
  if (open?.key === key) files.keep(id, file);
}

/** 지금 풀려 있으면 도면 열쇠, 잠겼으면 null */
export function useVaultKey(homeId: string) {
  const cur = useSyncExternalStore(
    (f) => {
      listeners.add(f);
      const used = () => touch();
      window.addEventListener("pointerdown", used);
      window.addEventListener("keydown", used);
      return () => {
        listeners.delete(f);
        window.removeEventListener("pointerdown", used);
        window.removeEventListener("keydown", used);
      };
    },
    () => open,
    () => null,
  );
  return cur?.homeId === homeId ? cur.key : null;
}

/** 도면 암호를 정하거나 풀어야 안쪽이 보여요. */
export function VaultGate({ homeId, vault, children }: { homeId: string; vault: Vault | null; children: (key: CryptoKey) => React.ReactNode }) {
  const key = useVaultKey(homeId);
  const [made, setMade] = useState<{ key: CryptoKey; recoveryCode: string } | null>(null);
  if (made) return <RecoveryCode code={made.recoveryCode} onDone={() => { setOpen({ homeId, key: made.key }); setMade(null); }} />;
  if (!vault) return <Setup onMade={setMade} />;
  if (!key) return <Unlock homeId={homeId} vault={vault} />;
  return children(key);
}

function Card({ icon: Icon, title, children }: { icon: typeof KeyRound; title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-[480px] space-y-4">
      <div className="card space-y-4 p-5">
        <div className="flex items-center gap-3.5">
          <span className="icon-tile size-11"><Icon size={21} strokeWidth={1.8} aria-hidden /></span>
          <h2 className="font-display text-[18px] font-extrabold">{title}</h2>
        </div>
        {children}
      </div>
    </div>
  );
}

/** 비밀번호 관리 앱이 로그인 비밀번호와 섞지 않게 이름을 따로 붙여요 */
const AccountHint = () => <input type="text" name="username" autoComplete="username" value="마당 도면 보관함" readOnly hidden />;

function NewPassphrase({ busy, label, onSubmit }: { busy: boolean; label: string; onSubmit: (p: string) => Promise<string | null> }) {
  const [p, setP] = useState("");
  const [again, setAgain] = useState("");
  const [err, setErr] = useState("");
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const problem = passphraseProblem(p) ?? (p !== again ? "두 칸에 적은 암호가 서로 달라요." : null);
        setErr(problem ?? "");
        if (!problem) setErr((await onSubmit(p)) ?? "");
      }}
    >
      <AccountHint />
      <label className="block"><span className="label">새 도면 암호</span><input type="password" name="new" autoComplete="new-password" className="input" value={p} onChange={(e) => setP(e.target.value)} placeholder={`${MIN_PASSPHRASE}자 이상, 문장도 좋아요`} required /></label>
      <label className="block"><span className="label">한 번 더</span><input type="password" name="again" autoComplete="new-password" className="input" value={again} onChange={(e) => setAgain(e.target.value)} required /></label>
      {err && <p role="alert" className="text-[13px] text-warn">{err}</p>}
      <button className="btn-primary w-full" disabled={busy}>{busy ? "잠금을 만드는 중…" : label}</button>
    </form>
  );
}

function Setup({ onMade }: { onMade: (m: { key: CryptoKey; recoveryCode: string }) => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <Card icon={KeyRound} title="도면 암호 정하기">
      <p className="text-[14px] leading-relaxed text-mute">
        도면과 집 그림은 올리기 전에 이 기기에서 암호로 잠가요. 마당 서버에는 잠긴 채로만 남아서, 서버 자료가 유출돼도 이 암호 없이는 열 수 없어요. 로그인 비밀번호와 다르게 정해 주세요.
      </p>
      <NewPassphrase
        busy={busy}
        label="암호 정하기"
        onSubmit={async (p) => {
          setBusy(true);
          try {
            const { vault, key, recoveryCode } = await createVault(p);
            if (!(await saveVault(vault)).ok) return "이미 정한 도면 암호가 있어요. 화면을 새로 고쳐 주세요.";
            onMade({ key, recoveryCode });
            return null;
          } catch {
            return "암호를 정하지 못했어요. 잠시 뒤 다시 해 주세요.";
          } finally {
            setBusy(false);
          }
        }}
      />
      <Notice>암호는 저희도 몰라서 찾아 드릴 수 없어요. 다음 화면에서 드리는 복구 코드를 꼭 적어 두세요.</Notice>
    </Card>
  );
}

function RecoveryCode({ code, onDone }: { code: string; onDone: () => void }) {
  const [sure, setSure] = useState(false);
  return (
    <Card icon={KeyRound} title="복구 코드를 적어 두세요">
      <p className="text-[14px] leading-relaxed text-mute">도면 암호를 잊었을 때 쓰는 코드예요. 지금 한 번만 보여 드려요. 종이에 적거나 비밀번호 관리 앱에 넣어 두세요.</p>
      <p className="select-all break-words rounded-2xl bg-sand px-4 py-4 text-center font-mono text-[17px] font-semibold leading-relaxed tracking-wide" data-testid="recovery-code">{code}</p>
      <CopyButton text={code} label="코드 복사" className="btn-ghost w-full" />
      <label className="flex items-start gap-2 text-[14px]">
        <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} className="mt-1 size-4 accent-ink" />
        코드를 적어 뒀어요. 암호와 이 코드를 모두 잃으면 도면과 집 그림을 되살릴 수 없어요.
      </label>
      <button type="button" className="btn-primary w-full" disabled={!sure} onClick={onDone}>계속하기</button>
    </Card>
  );
}

/** 암호 칸과 열기. 내 집 화면에서는 한 줄로(inline) */
export function UnlockForm({ homeId, vault, inline = false }: { homeId: string; vault: Vault; inline?: boolean }) {
  const [p, setP] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr("");
        const key = await openVault(vault, p);
        setBusy(false);
        if (key) setOpen({ homeId, key });
        else setErr("암호가 맞지 않아요. 한/영과 대소문자를 확인해 주세요.");
      }}
    >
      <AccountHint />
      <div className={inline ? "flex gap-2" : "space-y-3"}>
        <input type="password" name="passphrase" autoComplete="current-password" aria-label="도면 암호" placeholder={inline ? "도면 암호" : undefined} className={cn("input", inline && "min-w-0 flex-1")} value={p} onChange={(e) => setP(e.target.value)} required autoFocus={!inline} />
        {err && !inline && <p role="alert" className="text-[13px] text-warn">{err}</p>}
        <button className={cn("btn-primary", inline ? "shrink-0" : "w-full")} disabled={busy}>{busy ? "여는 중…" : "열기"}</button>
      </div>
      {err && inline && <p role="alert" className="text-[13px] text-warn">{err}</p>}
    </form>
  );
}

function Unlock({ homeId, vault }: { homeId: string; vault: Vault }) {
  const [forgot, setForgot] = useState(false);
  if (forgot) return <Recover vault={vault} onOpen={(key) => setOpen({ homeId, key })} onBack={() => setForgot(false)} />;
  return (
    <Card icon={LockKeyhole} title="도면 암호로 열기">
      <UnlockForm homeId={homeId} vault={vault} />
      <button type="button" className="block w-full text-center text-[13px] text-mute underline" onClick={() => setForgot(true)}>암호를 잊었어요</button>
    </Card>
  );
}

function Recover({ vault, onOpen, onBack }: { vault: Vault; onOpen: (k: CryptoKey) => void; onBack: () => void }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Card icon={KeyRound} title="복구 코드로 새 암호 정하기">
      <label className="block"><span className="label">복구 코드</span><input className="input font-mono" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX" /></label>
      <NewPassphrase busy={busy} label="새 암호로 바꾸기" onSubmit={(p) => rewrap(vault, "recovery", code, p, setBusy, onOpen, "복구 코드가 맞지 않아요. 적어 둔 코드를 다시 확인해 주세요.")} />
      <button type="button" className="block w-full text-center text-[13px] text-mute underline" onClick={onBack}>암호로 열기</button>
      <details className="border-t border-line pt-3">
        <summary className="cursor-pointer text-[13px] font-semibold text-mute">복구 코드도 없어요</summary>
        <form action={resetVault} className="mt-2 space-y-2">
          <p className="text-[13px] text-mute">잠긴 도면과 집 그림은 누구도 열 수 없어요. 모두 지우고 처음부터 다시 시작할 수 있어요.</p>
          <ConfirmButton className="text-[13px] font-semibold text-warn" message={"보관한 도면과 집 그림을 모두 지울까요?\n되돌릴 수 없어요."}>도면을 모두 지우고 다시 시작</ConfirmButton>
        </form>
      </details>
    </Card>
  );
}

async function rewrap(vault: Vault, by: "passphrase" | "recovery", secret: string, next: string, setBusy: (b: boolean) => void, onOpen: (k: CryptoKey) => void, wrong: string) {
  setBusy(true);
  try {
    const r = await changePassphrase(vault, by, secret, next);
    if (!r) return wrong;
    await savePassphrase(r.byPassphrase);
    onOpen(r.key);
    return null;
  } catch {
    return "암호를 바꾸지 못했어요. 잠시 뒤 다시 해 주세요.";
  } finally {
    setBusy(false);
  }
}

/** 보관함 아래쪽: 잠그기, 암호 바꾸기 */
export function VaultSettings({ homeId, vault }: { homeId: string; vault: Vault }) {
  const [cur, setCur] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  return (
    <details className="card p-4">
      <summary className="cursor-pointer text-[14px] font-semibold">잠그기, 도면 암호 바꾸기</summary>
      <div className="mt-4 max-w-[480px] space-y-4">
        <button type="button" className="btn-ghost w-full" onClick={lockVault}><LockKeyhole size={16} strokeWidth={2} aria-hidden />지금 잠그기</button>
        <label className="block border-t border-line pt-4"><span className="label">지금 도면 암호</span><input type="password" autoComplete="current-password" className="input" value={cur} onChange={(e) => setCur(e.target.value)} /></label>
        <NewPassphrase
          busy={busy}
          label="암호 바꾸기"
          onSubmit={async (p) => {
            const err = await rewrap(vault, "passphrase", cur, p, setBusy, (key) => setOpen({ homeId, key }), "지금 도면 암호가 맞지 않아요.");
            setDone(!err);
            return err;
          }}
        />
        {done && <p role="status" className="text-[13px] font-semibold text-ink">암호를 바꿨어요. 복구 코드는 전에 적어 둔 것을 그대로 쓰면 돼요.</p>}
      </div>
    </details>
  );
}
