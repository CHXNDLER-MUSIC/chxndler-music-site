"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";

type AuthStatus =
  | { state: "idle" }
  | { state: "processing"; message?: string }
  | { state: "success" }
  | { state: "error"; message: string };

function parseHashParams(hash: string) {
  // hash like: #access_token=...&refresh_token=...&type=recovery
  const out = new URLSearchParams(hash.startsWith("#") ? hash.slice(1) : hash);
  const access_token = out.get("access_token");
  const refresh_token = out.get("refresh_token");
  const type = out.get("type");
  return { access_token, refresh_token, type };
}

async function resolveDestination(session: any, defaultPath: string): Promise<string> {
  try {
    await supabaseBrowser.rpc('ensure_profile');
    const { data } = await supabaseBrowser.from('profiles').select('profile_complete').maybeSingle();
    if (!data?.profile_complete) {
      // Pass tokens so onboarding page can auth without two-client split
      if (session?.access_token && session?.refresh_token) {
        try { sessionStorage.setItem('chx_at', session.access_token); } catch {}
        try { sessionStorage.setItem('chx_rt', session.refresh_token); } catch {}
      }
      return '/onboarding?entry=start';
    }
    return defaultPath;
  } catch {
    return defaultPath;
  }
}

export default function AuthCallbackPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<AuthStatus>({ state: "idle" });

  const nextPath = useMemo(() => {
    // Prefer explicit next param; fallback to dashboard
    return searchParams.get("next") || "/dashboard";
  }, [searchParams]);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      try {
        setStatus({ state: "processing", message: "Finalizing sign-in..." });

        // 1) If the URL contains hash tokens (implicit), consume them purely on client
        const { access_token, refresh_token, type: hashType } = parseHashParams(window.location.hash || "");
        const isPasswordRecovery = hashType === "recovery" || searchParams.get("type") === "recovery" || window.localStorage.getItem("chx_auth_intent") === "password_recovery" || searchParams.get("next")?.startsWith("/auth/reset-password");
        if (access_token && refresh_token) {
          // Let the reset page consume recovery tokens. Keeping the fragment
          // intact avoids a second session exchange in this generic callback.
          if (isPasswordRecovery) {
            window.location.replace(`/auth/reset-password?recovery=1${window.location.hash}`);
            return;
          }
          const { data, error } = await supabaseBrowser.auth.setSession({
            access_token,
            refresh_token,
          });
          if (error) throw error;
          if (!data?.session) throw new Error("No session returned after setSession");
          // Clean the URL to remove the fragment
          if (!cancelled) {
            window.history.replaceState(null, "", window.location.pathname + window.location.search);
          }
          if (!cancelled) setStatus({ state: "success" });
          if (!cancelled) {
            try { sessionStorage.setItem('chx_login_warp', '1'); } catch {}
            const dest = await resolveDestination(data.session, nextPath || "/");
            if (!cancelled) router.replace(dest);
          }
          return;
        }

        // 2) Otherwise, handle the PKCE code flow from query string
        const code = searchParams.get("code");
        if (code) {
          // Recovery links use the server callback so the verifier cookie is
          // read from the same request that exchanges the PKCE code.
          const recoveryIntent = window.localStorage.getItem("chx_auth_intent") === "password_recovery";
          const isRecoveryLink = searchParams.get("next")?.startsWith("/auth/reset-password")
            || searchParams.get("type") === "recovery"
            || recoveryIntent;
          if (isRecoveryLink) {
            const callbackUrl = new URL("/api/auth/callback", window.location.origin);
            searchParams.forEach((value, key) => callbackUrl.searchParams.set(key, value));
            if (!callbackUrl.searchParams.get("next")?.startsWith("/auth/reset-password")) {
              callbackUrl.searchParams.set("next", "/auth/reset-password?recovery=1");
            }
            window.location.replace(callbackUrl.toString());
            return;
          }
          const { data, error } = await supabaseBrowser.auth.exchangeCodeForSession(code);
          if (error) throw error;
          if (!data?.session) throw new Error("No session returned after code exchange");
          if (!cancelled) setStatus({ state: "success" });
          if (!cancelled) {
            if (isPasswordRecovery) {
              router.replace("/auth/reset-password?recovery=1");
              return;
            }
            try { sessionStorage.setItem('chx_login_warp', '1'); } catch {}
            const dest = await resolveDestination(data.session, nextPath || "/");
            if (!cancelled) router.replace(dest);
          }
          return;
        }

        // 3) Nothing to process
        setStatus({ state: "error", message: "Missing auth parameters in URL." });
      } catch (e: any) {
        const msg = e?.message || "Authentication failed";
        setStatus({ state: "error", message: msg });
      }
    }
    run();
    return () => {
      cancelled = true;
    };
  }, [router, searchParams, nextPath]);

  return (
    <main className="mx-auto max-w-md p-6">
      <div className="relative rounded-2xl p-6 backdrop-blur-md border border-white/20 bg-white/5">
        <h1 className="text-xl font-semibold text-white mb-2">Signing you in…</h1>
        {status.state === "processing" && (
          <p className="text-white/80 text-sm">{status.message || "Please wait a moment."}</p>
        )}
        {status.state === "success" && (
          <p className="text-green-300 text-sm">Success! Redirecting…</p>
        )}
        {status.state === "error" && (
          <div className="text-red-300 text-sm">
            <p className="mb-2">{status.message}</p>
            <p>
              You can return to <a href="/login" className="underline">/login</a> and try again.
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
