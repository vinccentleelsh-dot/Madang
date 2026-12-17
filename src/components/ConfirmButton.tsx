"use client";

import { useFormStatus } from "react-dom";

/**
 * 지우기처럼 되돌릴 수 없는 버튼. 누르면 무엇이 사라지는지 한 번 묻고, '취소'를 고르면 폼을 보내지 않아요.
 * message 예: "이 공지를 지울까요?\n읽음 기록도 함께 사라지고 되돌릴 수 없어요."
 */
export function ConfirmButton({
  message,
  children,
  className = "text-[13px] text-mute underline",
  pendingText = "지우는 중…",
}: {
  message: string;
  children: React.ReactNode;
  className?: string;
  pendingText?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={className}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {pending ? pendingText : children}
    </button>
  );
}
