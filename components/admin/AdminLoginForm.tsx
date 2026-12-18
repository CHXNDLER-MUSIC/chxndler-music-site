"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";
import { isAdminSiteEmail } from "@/lib/adminAccess";

export default function AdminLoginForm({ signedInEmail = "" }: { signedInEmail?: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const codeInputRef = useRef<HTMLInputElement>(null);
  const verifyingRef = useRef(false);

  async function sendCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const { error: authError } = await supabaseBrowser.auth.signInWithOtp({
        email: normalizedEmail,
        options: { shouldCreateUser: false },
      });
      if (authError) {
        setError(authError.message || "Couldn’t send your sign-in code. Try again.");
        return;
      }
      setEmail(normalizedEmail);
      setCodeSent(true);
      window.setTimeout(() => codeInputRef.current?.focus(), 0);
    } catch {
      setError("Couldn’t reach the sign-in service. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyToken(token: string) {
    if (token.length !== 6 || verifyingRef.current) return;
    verifyingRef.current = true;
    setBusy(true);
    setError("");
    try {
      const { data, error: authError } = await supabaseBrowser.auth.verifyOtp({
        email: email.trim().toLowerCase(),
        token,
        type: "email",
      });
      if (authError || !data.user) {
        setError(authError?.message || "That code is invalid or expired. Request a new one.");
        return;
      }
      if (!isAdminSiteEmail(data.user.email)) {
        await supabaseBrowser.auth.signOut();
        setError("This account isn’t authorized to access the admin site.");
        router.refresh();
        return;
      }
      window.localStorage.removeItem("chx_auth_intent");
      // Re-issue the current session as server-set cookies so mobile Safari
      // keeps the admin login beyond its seven-day script-cookie limit.
      try {
        await fetch("/api/auth/persist", { method: "POST", credentials: "same-origin" });
      } catch {}
      router.replace("/admin");
      router.refresh();
    } catch {
      setError("Couldn’t verify your code. Check your connection and try again.");
    } finally {
      verifyingRef.current = false;
      setBusy(false);
    }
  }

  function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const token = code.replace(/\D/g, "").slice(0, 6);
    void verifyToken(token);
  }

  // Submit as soon as the code is typed, pasted, or filled by the browser.
  useEffect(() => {
    if (!codeSent || code.length !== 6) return;
    const timer = window.setTimeout(() => void verifyToken(code), 100);
    return () => window.clearTimeout(timer);
    // Keep this tied to code changes so a rejected code does not retry in a loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [codeSent, code]);

  // WebOTP can read email codes on supported browsers. On iOS Safari, the
  // autocomplete="one-time-code" field provides the system's email suggestion.
  useEffect(() => {
    if (!codeSent || typeof window === "undefined" || !("OTPCredential" in window)) return;
    const credentials = navigator.credentials as CredentialsContainer & {
      get(options?: CredentialRequestOptions & { otp?: { transport: string[] } }): Promise<Credential | null>;
    };
    if (!credentials?.get) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 90_000);
    void credentials.get({ otp: { transport: ["email"] }, signal: controller.signal } as CredentialRequestOptions)
      .then((credential: any) => {
        const digits = String(credential?.code || credential?.otp || "").replace(/\D/g, "").slice(0, 6);
        if (digits.length === 6) setCode(digits);
      })
      .catch(() => {})
      .finally(() => window.clearTimeout(timeout));
    return () => { window.clearTimeout(timeout); controller.abort(); };
  }, [codeSent]);

  async function signOut() {
    setBusy(true);
    try {
      await supabaseBrowser.auth.signOut();
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const field = "mt-2 block w-full rounded-xl border border-white/15 bg-black/50 px-4 py-3.5 text-base text-white outline-none placeholder:text-white/30 focus:border-[#ff3ea5] focus:ring-2 focus:ring-[#ff3ea5]/20";
  return <main style={{ background: "#08080b url('/elements/chxndler-studio-background.webp') center top / cover no-repeat", backgroundAttachment: "fixed" }} className="relative grid min-h-[100svh] place-items-center px-4 py-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] text-white"><section className="relative z-[2147483647] w-full max-w-md rounded-3xl border border-[#ff3ea5]/30 bg-[#101014]/95 p-5 shadow-[0_0_60px_rgba(255,62,165,.1)] backdrop-blur-sm sm:p-9">
    <img src="/email/logo.webp" alt="CHXNDLER neon heart logo" className="mx-auto h-16 w-16 object-contain drop-shadow-[0_0_12px_rgba(255,62,165,.45)]" />
    {codeSent && <p className="mt-3 text-center text-sm leading-6 text-white/55">Enter the six-digit code sent to {email}.</p>}
    {signedInEmail && !isAdminSiteEmail(signedInEmail) ? <button type="button" disabled={busy} onClick={() => void signOut()} className="mt-6 w-full rounded-xl border border-white/15 px-5 py-3 text-sm font-bold text-white/75 hover:bg-white/[.05] disabled:opacity-50">{busy ? "Signing out…" : "Sign out and use the admin account"}</button> : <form onSubmit={event => void (codeSent ? verifyCode(event) : sendCode(event))} className="mt-6 space-y-4">
      {!codeSent ? <label className="block text-xs font-bold uppercase tracking-[.14em] text-white/60">Email<input required type="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} className={field} placeholder="you@example.com" /></label> : <label className="block text-xs font-bold uppercase tracking-[.14em] text-white/60">Six-digit code<input ref={codeInputRef} required type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={event => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} className={`${field} text-center text-2xl tracking-[.4em]`} placeholder="000000" /></label>}
      {error && <p className="rounded-xl border border-red-300/25 bg-red-300/5 p-3 text-sm text-red-200" role="alert">{error}</p>}
      <button disabled={busy || (codeSent && code.length !== 6)} className="w-full rounded-xl bg-[#ff3ea5] px-5 py-4 text-sm font-black uppercase tracking-widest text-black disabled:opacity-50">{busy ? (codeSent ? "Verifying…" : "Sending code…") : (codeSent ? "Verify code" : "Email me a code")}</button>
      {codeSent && <button type="button" disabled={busy} onClick={() => { setCodeSent(false); setCode(""); setError(""); }} className="block w-full text-center text-xs text-white/45 underline underline-offset-4 hover:text-white">Use a different email or request another code</button>}
    </form>}
  </section></main>;
}
