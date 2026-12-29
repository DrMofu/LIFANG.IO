import type { SupabaseClient, User } from "@supabase/supabase-js";

const WCA_PROVIDER = "custom:wca";

export function wcaIdentity(user: User | null) {
  return user?.identities?.find(identity => identity.provider === WCA_PROVIDER);
}

export async function startWcaAuth(supabase: SupabaseClient, user: User | null, english: boolean) {
  const redirectTo = new URL("/auth/callback", window.location.origin);
  redirectTo.searchParams.set("flow", user ? "wca-link" : "wca");
  if (english) redirectTo.searchParams.set("next", "/en/settings");
  const credentials = {
    provider: WCA_PROVIDER,
    // WCA omits email_verified. Use its OIDC subject with email_optional enabled
    // on custom:wca, without requesting an unverified email for account linking.
    options: { redirectTo: redirectTo.href, scopes: "public openid profile" },
  } as const;

  if (user) {
    // A different tab may have changed the session since the settings card rendered.
    const { data, error } = await supabase.auth.getUser();
    if (error || data.user?.id !== user.id || wcaIdentity(data.user)) return false;
    const result = await supabase.auth.linkIdentity(credentials);
    return !result.error && Boolean(result.data.url);
  }

  const result = await supabase.auth.signInWithOAuth(credentials);
  return !result.error && Boolean(result.data.url);
}
