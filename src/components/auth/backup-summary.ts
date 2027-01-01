"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/components/i18n/language-provider";
import { loadCloudSnapshotMetadata } from "@/lib/account/cloud-sync";
import { useAccount } from "./account-entry";
import { useAuth } from "./auth-provider";

export function backupTime(timestamp: string | null, en: boolean) {
  if (!timestamp || !Number.isFinite(Date.parse(timestamp))) return "—";
  const date = new Date(timestamp);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const day = date.toDateString() === today.toDateString() ? (en ? "Today" : "今天")
    : date.toDateString() === yesterday.toDateString() ? (en ? "Yesterday" : "昨天")
    : date.toLocaleDateString(en ? "en-GB" : "zh-CN", { month: "short", day: "numeric",
      year: today.getFullYear() === date.getFullYear() ? undefined : "numeric" });
  return day + " " + date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

export function useBackupSummary() {
  const { supabase, user } = useAuth();
  const { revision } = useAccount();
  const en = useLanguage().locale === "en";
  const userId = user?.id;
  const [result, setResult] = useState<{ userId: string; revision: number; label: string }>();
  useEffect(() => {
    if (!supabase || !userId) return;
    let stale = false;
    function show(label: string) {
      if (!stale && userId) setResult({ userId, revision, label });
    }
    loadCloudSnapshotMetadata(supabase, userId).then(
      data => show(data ? backupTime(data.updatedAt, en) : en ? "No backup" : "尚未备份"),
      () => show(en ? "Unavailable" : "读取失败"),
    );
    return () => { stale = true; };
  }, [userId, supabase, revision, en]);
  return userId && result?.userId === userId && result.revision === revision ? result.label : "…";
}
