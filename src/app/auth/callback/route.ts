import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/account/supabase-server";
import { isProvider, matchesMethod, oauthError } from "@/lib/account/oauth";

const EMAIL_OTP_TYPES = new Set(["email", "magiclink", "signup", "invite", "recovery", "email_change"]);

export async function GET(request: NextRequest) {
  const { origin, searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  const flow = searchParams.get("flow");
  const provider = flow && isProvider(flow) ? flow : null;
  const link = provider ? request.cookies.get("lifang-link")?.value : undefined;
  const path = searchParams.get("next") === "/en/settings" ? "/en/settings" : "/settings";

  function redirect(result: string) {
    const destination = new URL(path, origin);
    destination.searchParams.set("auth", result);
    if (flow) destination.hash = "cloud";
    const response = NextResponse.redirect(destination, { headers: { "Cache-Control": "private, no-store" } });
    if (link) response.cookies.set("lifang-link", "", { path: "/auth/callback", maxAge: 0 });
    return response;
  }

  const failure = provider ? provider + "-error" : "error";
  const conflict = provider ? provider + "-conflict" : "conflict";
  // Retired linking URLs must never fall through to an email exchange.
  if (flow !== null && (!provider || searchParams.getAll("flow").length !== 1)) return redirect("conflict");
  if (searchParams.has("error_code") || searchParams.has("error")) {
    const reason = oauthError(searchParams.get("error_code") || searchParams.get("error"));
    return redirect(provider ? provider + "-" + reason : failure);
  }
  if (code && tokenHash) return redirect(failure);
  if (!code && (provider || !tokenHash || !type || !EMAIL_OTP_TYPES.has(type))) return redirect(failure);

  // Only this response receives session cookies. All rejected flows return
  // a separate response, leaving any session in another tab untouched.
  const success = redirect("success");
  const supabase = createSupabaseServerClient(request, success);
  if (!supabase) return redirect(failure);

  try {
    const original = await supabase.auth.getUser();
    if (original.error && original.error.name !== "AuthSessionMissingError") return redirect(failure);
    if (link && (!original.data.user || !/^[a-f0-9-]{36}$/.test(link))) return redirect(conflict);
    const { data, error } = code
      ? await supabase.auth.exchangeCodeForSession(code)
      : await supabase.auth.verifyOtp({ token_hash: tokenHash!, type: type! });
    if (error?.message.includes("lifang_login_method_mismatch")) return redirect(conflict);
    if (error || !data.user || !data.session || data.session.user.id !== data.user.id) return redirect(failure);
    if (link && provider && original.data.user) {
      // The second session is used only to prove ownership. Its cookies stay
      // on the discarded response, even if verification or sign-out fails.
      if (original.data.user.id === data.user.id) return redirect(conflict);
      try {
        if (!matchesMethod(data.user, provider)) return redirect(conflict);
        const proof = await supabase.rpc("lifang_prove_link", {
          p_ticket: link, p_initiator: original.data.user.id,
        });
        return redirect(proof.error ? conflict : "linked-proof");
      } finally {
        await supabase.auth.signOut({ scope: "local" });
      }
    }
    if (original.data.user && data.user.id !== original.data.user.id) return redirect(failure);
    if (!matchesMethod(data.user, provider ?? "email")) return redirect(conflict);
    return success;
  } catch {
    return redirect(failure);
  }
}
