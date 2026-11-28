import { supabaseServer } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";
/** Is anyone signed in? Used only to show the sign-out button; pages stay static. No user data is returned. */
export async function GET() {
  let signedIn = false;
  try { const { data: { user } } = await (await supabaseServer()).auth.getUser(); signedIn = !!user; } catch { /* not signed in */ }
  return Response.json({ signedIn }, { headers: { "cache-control": "no-store" } });
}
