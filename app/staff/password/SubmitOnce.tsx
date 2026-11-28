"use client";
import { useFormStatus } from "react-dom";
/** Disables itself while the server action runs, so a double-click can never submit the form twice. */
export default function SubmitOnce({ children, className }: { children: React.ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return <button disabled={pending} aria-busy={pending} className={`${className ?? ""} disabled:opacity-60`}>{pending ? "جارٍ الحفظ…" : children}</button>;
}
