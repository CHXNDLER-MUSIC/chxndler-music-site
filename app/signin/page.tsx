"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";
import { isAdminEmail, isAdminSiteEmail } from "@/lib/adminAccess";

export default function SignInPage() {
  const router = useRouter();
  const params = useSearchParams();
  const requestedNext = params.get("next") || "/dashboard";
  const next = requestedNext.startsWith("/") && !requestedNext.startsWith("//") ? requestedNext : "/dashboard";
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const codeInputRef = useRef<HTMLInputElement | null>(null);
  const codeDigits = useMemo(() => code.replace(/\D/g, "").slice(0, 6), [code]);

  async function sendCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    const normalizedEmail = email.trim().toLowerCase();
    const { error: authError } = await supabaseBrowser.auth.signInWithOtp({
      email: normalizedEmail,
      options: { shouldCreateUser: false },
    });
    if (authError) {
      setError(authError.message || "We couldn’t send a sign-in code. Try again.");
      setLoading(false);
      return;
    }
    setEmail(normalizedEmail);
    setSent(true);
    setTimeout(() => codeInputRef.current?.focus(), 0);
    setLoading(false);
  }

  async function verifyCode(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (codeDigits.length !== 6 || loading) return;
    setLoading(true);
    setError(null);
    const { data, error: authError } = await supabaseBrowser.auth.verifyOtp({
      email: email.trim().toLowerCase(),
      token: codeDigits,
      type: "email",
    });
    if (authError || !data.user) {
      setError(authError?.message || "That code is invalid or expired. Request a new one.");
      setLoading(false);
      return;
    }

    try { void new Audio("/audio/warp.mp3").play().catch(() => {}); } catch {}

    if (next.startsWith("/admin") && !isAdminSiteEmail(data.user.email)) {
      await supabaseBrowser.auth.signOut();
      setError("Only the authorized admin account can sign in to the admin site.");
      setLoading(false);
      return;
    }
    window.localStorage.removeItem("chx_auth_intent");

    let destination = next;
    if (!isAdminEmail(data.user.email) && destination === "/dashboard") {
      try {
        const { error: profileError } = await supabaseBrowser.rpc("ensure_profile");
        if (profileError) {
          await supabaseBrowser.from("profiles").upsert(
            { id: data.user.id, email: data.user.email },
            { onConflict: "id", ignoreDuplicates: true },
          );
        }
        const { data: profile } = await supabaseBrowser.from("profiles").select("profile_complete").maybeSingle();
        if (!profile?.profile_complete) destination = "/onboarding?entry=start";
      } catch {
        destination = "/onboarding?entry=start";
      }
    }
    // The shared Supabase browser client persists this session in auth cookies
    // and refreshes it automatically, so the user stays signed in across visits.
    router.replace(destination);
    router.refresh();
  }

  useEffect(() => {
    if (sent && codeDigits.length === 6 && !loading) void verifyCode();
    // verify when a complete code is entered; avoid restarting for unrelated renders
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sent, codeDigits]);

  // Use native WebOTP support when available, while the input's
  // autocomplete="one-time-code" handles Safari's system code suggestions.
  useEffect(() => {
    if (!sent || typeof window === "undefined" || !("OTPCredential" in window)) return;
    const credentials = navigator.credentials as CredentialsContainer & {
      get(options?: CredentialRequestOptions & { otp?: { transport: string[] } }): Promise<Credential | null>;
    };
    if (!credentials?.get) return;
    const controller = new AbortController();
    void credentials.get({ otp: { transport: ["email"] }, signal: controller.signal } as CredentialRequestOptions)
      .then((credential: any) => {
        const digits = String(credential?.code || credential?.otp || "").replace(/\D/g, "").slice(0, 6);
        if (digits.length === 6) setCode(digits);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [sent]);

  return (
    <main className="relative isolate flex min-h-screen items-center justify-center overflow-hidden bg-[#08080b] px-5 py-10 text-white">
      <div aria-hidden="true" className="fixed inset-0 z-[-1] bg-cover bg-center" style={{ backgroundImage: "linear-gradient(rgba(5,7,12,.48),rgba(5,7,12,.72)), url('/elements/chxndler-studio-background.png')" }} />
      <section className="relative z-10 w-full max-w-md rounded-3xl border border-[#ff3ea5]/35 bg-[#101014]/95 p-7 shadow-[0_0_70px_rgba(255,62,165,.12)] sm:p-9">
        <p className="text-center text-[0.68rem] font-black uppercase tracking-[0.35em] text-[#ff3ea5]">CHXNDLER</p>
        {sent && <p className="mt-2 text-center text-sm text-white/55">Enter the six-digit code sent to {email}.</p>}
        <form onSubmit={sent ? verifyCode : sendCode} className="mt-8 space-y-5">
          {!sent ? (
            <label className="block text-xs font-bold uppercase tracking-[0.16em] text-[#ff86c5]" htmlFor="email">
              Email address
              <input id="email" name="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" className="mt-2 block w-full rounded-xl border border-white/15 bg-black/60 px-4 py-3.5 text-base normal-case tracking-normal text-white outline-none placeholder:text-white/30 focus:border-[#ff3ea5]" />
            </label>
          ) : (
            <label className="block text-xs font-bold uppercase tracking-[0.16em] text-[#ff86c5]" htmlFor="code">
              Six-digit email code
              <input ref={codeInputRef} id="code" name="one-time-code" type="text" inputMode="numeric" autoComplete="one-time-code" enterKeyHint="done" pattern="[0-9]*" maxLength={6} required value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} onPaste={(event) => { const digits = event.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6); if (digits.length === 6) { event.preventDefault(); setCode(digits); } }} placeholder="123456" className="mt-2 block w-full rounded-xl border border-white/15 bg-black/60 px-4 py-3.5 text-center text-xl tracking-[0.5em] text-white outline-none placeholder:text-white/30 focus:border-[#ff3ea5]" />
            </label>
          )}
          {error && <p role="alert" className="rounded-xl border border-red-400/35 bg-red-950/40 px-4 py-3 text-sm text-red-200">{error}</p>}
          <button type="submit" disabled={loading || (sent && codeDigits.length !== 6)} className="w-full rounded-xl bg-[#ff3ea5] px-5 py-4 text-sm font-black uppercase tracking-[0.14em] text-black disabled:cursor-wait disabled:opacity-55">
            {loading ? "Please wait…" : sent ? "Verify code" : "Sign in"}
          </button>
          {sent && <button type="button" onClick={() => { setSent(false); setCode(""); setError(null); }} className="w-full text-center text-xs font-bold uppercase tracking-[0.12em] text-white/55 underline underline-offset-4 hover:text-white">Use a different email</button>}
        </form>
      </section>
    </main>
  );
}
