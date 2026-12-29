import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/account/supabase-server";
import { wcaIdentity } from "@/lib/account/wca";

const EMAIL_OTP_TYPES = new Set(["email", "magiclink", "signup", "invite", "recovery", "email_change"]);

export async function GET(request: NextRequest) {
  const { origin, searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  const flow = searchParams.get("flow");
  const linking = flow === "wca-link";
  const wca = linking || flow === "wca";
  const path = searchParams.get("next") === "/en/settings" ? "/en/settings" : "/settings";

  function redirect(result: string) {
    const destination = new URL(path, origin);
    destination.searchParams.set("auth", result);
    if (wca) destination.hash = "cloud";
    return NextResponse.redirect(destination, { headers: { "Cache-Control": "private, no-store" } });
  }

  const failure = linking ? "wca-link-error" : wca ? "wca-error" : "error";
  const errorCode = searchParams.get("error_code");
  if (wca && (errorCode || searchParams.has("error"))) {
    if (errorCode === "identity_already_exists") return redirect("wca-conflict");
    if (errorCode === "provider_email_needs_verification") return redirect("wca-unverified");
    if (errorCode === "email_not_confirmed") return redirect("wca-email");
    if (errorCode === "access_denied" || (!errorCode && searchParams.get("error") === "access_denied")) {
      return redirect("wca-cancelled");
    }
    return redirect(failure);
  }

  const success = redirect(linking ? "wca-linked" : "success");
  const supabase = createSupabaseServerClient(request, success);
  if (!supabase) return redirect(failure);

  try {
    if (code) {
      // Another tab may have signed in while WCA was asking for authorization.
      const original = wca ? (await supabase.auth.getUser()).data.user : null;
      if (linking && !original) return redirect(failure);
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (error || !data.user || (wca && !wcaIdentity(data.user))) return redirect(failure);
      if (original && data.user.id !== original.id) return redirect(failure);
      return success;
    }
    if (!wca && tokenHash && type && EMAIL_OTP_TYPES.has(type)) {
      const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
      if (!error) return success;
    }
  } catch {
    return redirect(failure);
  }
  return redirect(failure);
}
