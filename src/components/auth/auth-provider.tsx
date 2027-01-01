"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { createSupabaseBrowserClient, SUPABASE_CONFIGURED } from "@/lib/account/supabase-client";
import { avatarBody, avatarPhoto, cacheAvatar, cachedAvatar } from "@/lib/account/avatar";
import type { LoginMethod } from "@/lib/account/oauth";

export type LiFangAccount = {
  userId: string;
  accountId: string;
  avatarVersion: string | null;
  photo?: string;
  recent: boolean;
  members: { membershipId: string; method: LoginMethod; label: string; owner: boolean; current: boolean }[];
  pending: { ticket: string; method: LoginMethod; label: string } | null;
};

type AuthContextValue = {
  account: LiFangAccount | null | undefined;
  refreshAccount: () => void;
  saveAvatar: (account: LiFangAccount, photo?: string) => Promise<void>;
  configured: boolean;
  loading: boolean;
  user: User | null;
  supabase: SupabaseClient | null;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [supabase] = useState(() => createSupabaseBrowserClient());
  const [user, setUser] = useState<User | null>(null);
  const [membership, setMembership] = useState<{ uid: string; account: LiFangAccount | null }>();
  const [loading, setLoading] = useState(Boolean(supabase));
  const activeProfile = useRef<{ uid: string; writes: number } | null>(null);

  useEffect(() => {
    if (!supabase) return;

    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setUser(data.session?.user ?? null);
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        setMembership(undefined);
        if (_event === "SIGNED_OUT") cacheAvatar("", null);
      }
      setUser(session?.user ?? null);
      setLoading(false);
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [supabase]);

  const [revision, setRevision] = useState(0);
  const refreshAccount = useCallback(() => setRevision(n => n + 1), []);
  const uid = user?.id;
  useEffect(() => {
    if (!supabase || !uid) return;
    const request = { uid, writes: 0 };
    activeProfile.current = request;
    const requestedAt = Date.now();
    // Rapid tab switches during practice shouldn't issue one RPC per switch.
    const onFocus = () => {
      if (Date.now() - requestedAt >= 60_000) refreshAccount();
    };
    async function refresh(client: SupabaseClient, id: string) {
      const cache = cachedAvatar();
      const { data, error } = await client.rpc("lifang_profile", { p_avatar_version: cache?.version ?? null });
      if (activeProfile.current !== request || request.writes) return;
      if (error || data?.userId !== id || !data.accountId) {
        setMembership({ uid: id, account: null });
        return;
      }
      const photo = avatarPhoto(data, cache);
      if (data.avatar || (cache && !photo)) cacheAvatar(data.accountId, data.avatarVersion, photo);
      setMembership({ uid: id, account: { ...data, avatar: undefined, photo } });
    }
    void refresh(supabase, uid);
    window.addEventListener("focus", onFocus);
    return () => {
      activeProfile.current = null;
      window.removeEventListener("focus", onFocus);
    };
  }, [supabase, uid, revision, refreshAccount]);
  const account = membership && membership.uid === uid ? membership.account : undefined;
  const saveAvatar = useCallback(async (previous: LiFangAccount, photo?: string) => {
    if (!supabase || previous.userId !== uid ||
        (await supabase.auth.getUser()).data.user?.id !== uid) throw new Error("Account changed");
    const { data: avatarVersion, error } = await supabase.rpc("lifang_save_avatar", {
      p_account_id: previous.accountId, p_expected: previous.avatarVersion, p_jpeg: avatarBody(photo),
    });
    if (error || !avatarVersion) {
      if (error?.code === "PT409" || error?.code === "42501") refreshAccount();
      throw error ?? new Error("Save failed");
    }
    if (activeProfile.current?.uid !== uid) return;
    activeProfile.current.writes++;
    cacheAvatar(previous.accountId, avatarVersion, photo);
    setMembership(current => current?.uid === uid && current.account?.accountId === previous.accountId
      ? { uid, account: { ...current.account, avatarVersion, photo } } : current);
  }, [supabase, uid, refreshAccount]);

  const value = useMemo<AuthContextValue>(
    () => ({
      account, refreshAccount, saveAvatar, configured: SUPABASE_CONFIGURED,
      loading,
      user,
      supabase,
    }),
    [loading, supabase, user, account, refreshAccount, saveAvatar],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}
