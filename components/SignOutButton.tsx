"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { LogOut } from "lucide-react";

/** Sign-out for every account on every page. Checks the session after load (pages stay static); hidden on the sign-in pages and on public kiosk screens. */
export default function SignOutButton() {
  const path = usePathname() ?? "";
  const [signedIn, setSignedIn] = useState(false), [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  const hidden = path.startsWith("/kiosk") || path === "/staff/login" || path.startsWith("/staff/login/");
  useEffect(() => {
    if (hidden) return;
    let live = true;
    fetch("/api/auth/session", { cache: "no-store" }).then((r) => r.json()).then((j) => { if (live) setSignedIn(j?.signedIn === true); }).catch(() => { if (live) setSignedIn(false); });
    return () => { live = false; };
  }, [path, hidden]);
  if (hidden || !signedIn) return null;
  async function out() {
    setBusy(true);
    let ok = false;
    try { ok = (await fetch("/api/auth/signout", { method: "POST", cache: "no-store" })).ok; } catch { /* handled below */ }
    // confirm with the server that the session is really gone before leaving the page
    let still = true;
    try { still = (await (await fetch("/api/auth/session", { cache: "no-store" })).json())?.signedIn === true; } catch { still = !ok; }
    if (still) { setBusy(false); setFailed(true); return; }
    window.location.replace("/");
  }
  return (
    <button onClick={out} disabled={busy} aria-label="تسجيل الخروج" className="fixed start-3 top-3 z-50 inline-flex min-h-10 items-center gap-1.5 rounded-xl border bg-background/95 px-3 text-sm font-semibold shadow-sm backdrop-blur active:bg-muted disabled:opacity-60 print:hidden">
      <LogOut className="size-4" aria-hidden />{busy ? "جارٍ الخروج…" : failed ? "لم يتم الخروج، أعد المحاولة" : "خروج"}
    </button>
  );
}
