"use client";

import { useFormStatus } from "react-dom";
import { cn } from "@/lib/util";

export function SubmitButton({ children, className, pendingText = "저장 중…", ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={cn(className ?? "btn-primary w-full")} {...rest}>
      {pending ? pendingText : children}
    </button>
  );
}
