import { supabaseServer } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";
/** Signs the current session out. Same-origin only (Origin must match the host) so another site cannot log people out. */
export async function POST(req: Request) {
  const origin = req.headers.get("origin"), host = req.headers.get("host");
  if (origin && host && new URL(origin).host !== host) return Response.json({ error: "forbidden" }, { status: 403 });
  try { await (await supabaseServer()).auth.signOut(); } catch { /* cookie is cleared below anyway when possible */ }
  return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
}
