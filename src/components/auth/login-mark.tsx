import { Box, Mail } from "lucide-react";
import type { LoginMethod } from "@/lib/account/oauth";

export function LoginMark({ method }: { method: LoginMethod }) {
  if (method === "wca") return <Box size={20} aria-hidden />;
  if (method === "email") return <Mail size={20} aria-hidden />;
  return <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.57c2.08-1.92 3.27-4.74 3.27-8.09z" />
    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.76c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
    <path fill="#FBBC05" d="M5.84 14.1C5.62 13.44 5.5 12.74 5.5 12s.13-1.44.34-2.1V7.06H2.18A10.92 10.92 0 0 0 1 12c0 1.78.43 3.46 1.18 4.94z" />
    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06L5.84 9.9C6.71 7.3 9.14 5.38 12 5.38z" />
  </svg>;
}
