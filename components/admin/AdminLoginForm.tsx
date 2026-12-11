"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";
import { isAdminSiteEmail } from "@/lib/adminAccess";

function accountEmail(value: string) {
  const normalized = value.trim().toLowerCase();
  if (normalized === "alien") return "alien@chxndler.world";
  return normalized;
}

export default function AdminLoginForm({ signedInEmail = "" }: { signedInEmail?: string }) {
  const router = useRouter();
  const [username, setUsername] = useState("alien");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { data, error: authError } = await supabaseBrowser.auth.signInWithPassword({
        email: accountEmail(username),
        password,
      });
      if (authError || !data.user) {
        setError("That username or password wasn’t accepted. Check it and try again.");
        return;
      }
      if (!isAdminSiteEmail(data.user.email)) {
        await supabaseBrowser.auth.signOut();
        setError("This account isn’t authorized to access the admin site.");
        router.refresh();
        return;
      }
      window.localStorage.removeItem("chx_auth_intent");
      router.replace("/admin");
      router.refresh();
    } catch {
      setError("Couldn’t reach the sign-in service. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    await supabaseBrowser.auth.signOut();
    router.refresh();
    setBusy(false);
  }

  const field = "mt-2 block w-full rounded-xl border border-white/15 bg-black/50 px-4 py-3.5 text-base text-white outline-none placeholder:text-white/30 focus:border-[#ff3ea5] focus:ring-2 focus:ring-[#ff3ea5]/20";
  return <main className="grid min-h-[100svh] place-items-center bg-[#09090c] px-4 py-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] text-white"><section className="w-full max-w-md rounded-3xl border border-[#ff3ea5]/30 bg-[#101014] p-5 shadow-[0_0_60px_rgba(255,62,165,.1)] sm:p-9">
    <p className="text-center text-xs font-black uppercase tracking-[.3em] text-[#ff3ea5]">CHXNDLER · PRIVATE</p>
    <h1 className="mt-3 text-center text-3xl font-black">Admin sign-in</h1>
    <p className="mt-2 text-center text-sm leading-6 text-white/55">Sign in with the authorized admin username and password.{signedInEmail ? ` You’re currently signed in as ${signedInEmail}.` : ""}</p>
    {signedInEmail && !isAdminSiteEmail(signedInEmail) ? <button type="button" disabled={busy} onClick={() => void signOut()} className="mt-6 w-full rounded-xl border border-white/15 px-5 py-3 text-sm font-bold text-white/75 hover:bg-white/[.05] disabled:opacity-50">{busy ? "Signing out…" : "Sign out and use the admin account"}</button> : <form onSubmit={event => void submit(event)} className="mt-6 space-y-4">
      <label className="block text-xs font-bold uppercase tracking-[.14em] text-white/60">Username or email<input required autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="username" value={username} onChange={event => setUsername(event.target.value)} className={field} placeholder="alien or alien@chxndler.world" /></label>
      <label className="block text-xs font-bold uppercase tracking-[.14em] text-white/60">Password<input required type="password" autoComplete="current-password" enterKeyHint="go" value={password} onChange={event => setPassword(event.target.value)} className={field} placeholder="Password" /></label>
      {error && <p className="rounded-xl border border-red-300/25 bg-red-300/5 p-3 text-sm text-red-200" role="alert">{error}</p>}
      <button disabled={busy} className="w-full rounded-xl bg-[#ff3ea5] px-5 py-4 text-sm font-black uppercase tracking-widest text-black disabled:opacity-50">{busy ? "Signing in…" : "Sign in"}</button>
      <a href={`/auth/reset-password?email=${encodeURIComponent(accountEmail(username))}&next=%2Fadmin`} className="block text-center text-xs text-white/45 underline underline-offset-4 hover:text-white">Set or reset password</a>
    </form>}
    {error && signedInEmail && <p className="mt-4 rounded-xl border border-red-300/25 bg-red-300/5 p-3 text-sm text-red-200" role="alert">{error}</p>}
  </section></main>;
}
