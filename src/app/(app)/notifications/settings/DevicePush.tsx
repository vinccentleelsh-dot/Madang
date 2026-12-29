"use client";

import { useEffect, useState } from "react";
import { Art } from "@/components/art";
import { currentSubscription, detectSupport, resume, turnOff, turnOn } from "@/lib/pushClient";
import { isIos, type PushSupport } from "@/lib/pushText";
import { sendTestPush } from "../actions";

type State = "checking" | "off" | "on" | "denied" | Exclude<PushSupport, "ok">;

/** 이 기기에서 알림 켜기·끄기. 켤 수 없는 브라우저면 무엇을 하면 되는지 알려 줘요 */
export function DevicePush({ userId }: { userId: string }) {
  const [state, setState] = useState<State>("checking");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);

  useEffect(() => {
    (async () => {
      const support = detectSupport();
      if (support !== "ok") return setState(support);
      if (Notification.permission === "denied") return setState("denied");
      setState((await resume(userId)) ? "on" : "off");
    })().catch(() => setState("off"));
  }, [userId]);

  const run = (work: () => Promise<void>) => async () => {
    setBusy(true);
    setNote(null);
    try {
      await work();
    } catch {
      setNote({ text: "알림 서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.", bad: true });
    }
    setBusy(false);
  };

  const on = run(async () => {
    const r = await turnOn(userId);
    if (r === "on" || r === "denied") setState(r);
    if (r === "on") setNote({ text: "켰어요. 시험 알림을 보내 잘 오는지 확인해 보세요." });
    if (r === "dismissed") setNote({ text: "허용을 눌러야 켜져요. 다시 눌러 주세요.", bad: true });
    if (r === "failed") setNote({ text: "이 브라우저로는 알림을 보낼 수 없어요. 크롬이나 사파리로 열어 주세요.", bad: true });
  });
  const off = run(async () => {
    await turnOff();
    setState("off");
  });
  const test = run(async () => {
    const sub = await currentSubscription();
    if (sub && (await sendTestPush(sub.endpoint))) setNote({ text: "보냈어요. 몇 초 안에 와요. 오지 않으면 휴대폰이나 PC 설정에서 이 브라우저(아이폰은 마당)의 알림이 켜져 있는지, 방해 금지 모드인지 확인해 주세요." });
    else {
      setState("off");
      setNote({ text: "이 기기의 연결이 끊겨 있어요. 알림을 다시 켜 주세요.", bad: true });
    }
  });

  return (
    <section className="card p-5" aria-busy={state === "checking" || busy}>
      <div className="flex items-center gap-4">
        <Art name="mega" size={52} />
        <div className="flex-1">
          <h2 className="font-display text-[18px] font-extrabold">{state === "on" ? "이 기기로 알림을 받고 있어요" : "이 기기로 알림 받기"}</h2>
          <p className="mt-0.5 text-[14px] text-mute">{state === "on" ? "마당을 닫아 두어도 와요. 로그아웃하면 멈춰요." : "마당을 닫아 두어도 휴대폰이나 PC에 알림이 떠요."}</p>
        </div>
      </div>

      {(state === "checking" || state === "off") && (
        <button type="button" className="btn-primary mt-4 w-full" disabled={busy || state === "checking"} onClick={on}>
          {busy ? "켜는 중…" : "알림 켜기"}
        </button>
      )}

      {state === "on" && (
        <div className="mt-4 flex gap-2">
          <button type="button" className="btn-soft flex-1" disabled={busy} onClick={test}>시험 알림 보내기</button>
          <button type="button" className="btn-ghost" disabled={busy} onClick={off}>끄기</button>
        </div>
      )}

      {state === "ios-install" && (
        <Steps
          lead="아이폰과 아이패드는 마당을 홈 화면에 추가한 뒤에 켤 수 있어요. 한 번만 하면 돼요."
          steps={[
            "사파리에서 공유 단추(네모 위로 화살표)를 눌러요. 안 보이면 주소창 옆 점 세 개(…)를 먼저 눌러요.",
            "아래로 내려 ‘홈 화면에 추가’를 누르고, ‘추가’를 눌러요. ‘웹 앱으로 열기’가 보이면 켜 둔 채로 두세요.",
            "홈 화면에 생긴 마당을 열어요. 로그인 화면이 나오면 다시 로그인해요.",
            "‘내 집’ 아래쪽의 ‘알림 설정’에서 ‘알림 켜기’를 눌러요.",
          ]}
        />
      )}
      {state === "ios-old" && <Hint>아이폰·아이패드 소프트웨어가 16.4보다 오래되어 알림을 받을 수 없어요. 설정, 일반, 소프트웨어 업데이트에서 올린 뒤 다시 열어 주세요.</Hint>}
      {state === "kakao" && (
        <>
          <Hint>카카오톡 안에서 연 화면에서는 알림을 켤 수 없어요. 크롬이나 사파리로 열어 로그인한 뒤 켜 주세요.</Hint>
          <button type="button" className="btn-primary mt-3 w-full" onClick={() => (location.href = `kakaotalk://web/openExternal?url=${encodeURIComponent(location.href)}`)}>
            다른 브라우저로 열기
          </button>
        </>
      )}
      {state === "inapp" && <Hint>다른 앱 안에서 연 화면에서는 알림을 켤 수 없어요. 크롬이나 사파리에서 마당을 열어 로그인한 뒤 켜 주세요.</Hint>}
      {state === "none" && <Hint>이 브라우저는 알림을 지원하지 않아요. 크롬, 엣지, 사파리, 삼성 인터넷에서 열어 주세요. 비공개(시크릿) 창에서도 켤 수 없어요.</Hint>}
      {state === "denied" && (
        <Steps
          lead="이 기기에서 마당의 알림이 막혀 있어요. 설정에서 풀어 주세요."
          steps={[
            isIos(navigator.userAgent, navigator.maxTouchPoints)
              ? "설정 앱에서 알림, 마당을 차례로 누르고 ‘알림 허용’을 켜요."
              : "주소창 왼쪽의 아이콘을 누르고 권한이나 사이트 설정에서 알림을 ‘허용’으로 바꿔요.",
            "마당을 닫았다가 다시 열어 ‘알림 켜기’를 눌러요.",
          ]}
        />
      )}

      {note && <p role="status" className={`mt-3 text-[14px] ${note.bad ? "text-warn" : "text-ink"}`}>{note.text}</p>}
    </section>
  );
}

const Hint = ({ children }: { children: React.ReactNode }) => <p className="mt-4 rounded-2xl bg-sand px-4 py-3.5 text-[14px]">{children}</p>;

function Steps({ lead, steps }: { lead: string; steps: string[] }) {
  return (
    <div className="mt-4 rounded-2xl bg-sand px-4 py-4 text-[14px]">
      <p className="font-bold">{lead}</p>
      <ol className="mt-3 space-y-2.5">
        {steps.map((s, i) => (
          <li key={s} className="flex gap-2.5">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-ink text-[12px] font-bold text-white">{i + 1}</span>
            <span className="pt-0.5">{s}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
