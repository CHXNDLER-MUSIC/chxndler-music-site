"use client";

import { useEffect } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

/** Handles recovery links that Supabase redirects to the site root instead of the configured callback. */
export default function AuthRecoveryLandingHandler() {
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    if (query.get("type") === "recovery" && query.get("token_hash")) {
      const callback = new URL("/api/auth/callback", window.location.origin);
      callback.searchParams.set("type", "recovery");
      callback.searchParams.set("token_hash", query.get("token_hash")!);
      callback.searchParams.set("next", "/auth/reset-password?recovery=1");
      window.location.replace(callback.toString());
      return;
    }
    if (fragment.get("type") !== "recovery") return;
    const access_token = fragment.get("access_token");
    const refresh_token = fragment.get("refresh_token");
    if (!access_token || !refresh_token) return;

    let cancelled = false;
    void (async () => {
      const { error } = await supabaseBrowser.auth.setSession({ access_token, refresh_token });
      if (cancelled) return;
      if (error) {
        window.location.replace("/auth/reset-password?error=link_expired");
        return;
      }
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      window.location.replace("/auth/reset-password?recovery=1");
    })();

    return () => { cancelled = true; };
  }, []);

  return null;
}
