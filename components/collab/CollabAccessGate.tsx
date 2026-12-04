"use client";

import { FormEvent, useState } from "react";

export default function CollabAccessGate({ returnTo = "/collab" }: { returnTo?: string }) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function enter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/collab/name-entry", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ artistName: name }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "We couldn't verify your collaboration access.");
      window.location.assign(returnTo);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "We couldn't verify your collaboration access.");
    } finally {
      setLoading(false);
    }
  }

  return <main style={{ background: "#050505" }} className="grid min-h-[100svh] place-items-center px-5 py-12 text-center text-white">
    <section className="w-full max-w-md">
      <img src="/elements/about.webp" alt="" className="mx-auto mb-6 h-20 w-20 object-contain [filter:drop-shadow(0_0_14px_rgba(253,82,175,.4))]" />
      <p className="text-xs font-bold tracking-[.24em] text-[#FD52AF]">CHXNDLER</p>
      <h1 className="mt-4 text-3xl font-bold">Let&apos;s make something together.</h1>
      <p className="mt-3 text-sm leading-6 text-white/55">Here&apos;s a collection of unreleased songs and demos I&apos;ve been working on. If something speaks to you, I&apos;d love for you to bring your own magic to it.</p>
      <form onSubmit={enter} className="mt-7 space-y-4 text-left">
        <label className="block text-sm font-bold tracking-[.12em] text-white [text-shadow:0_0_7px_rgba(253,82,175,.85)]">YOUR NAME<input autoComplete="name" autoCapitalize="words" maxLength={120} value={name} onChange={(event) => setName(event.target.value)} placeholder="Artist name or full name" className="mt-2 w-full rounded-xl border border-white/15 bg-black px-3 py-3 tracking-[.02em] text-white placeholder:text-white/45 outline-none transition focus:border-[#FD52AF] focus:shadow-[0_0_14px_rgba(253,82,175,.45)]" /></label>
        {error && <p role="alert" className="rounded-lg border border-red-400/25 bg-red-400/10 p-3 text-sm text-red-200">{error}</p>}
        <button disabled={loading} className="w-full rounded-xl bg-[#FD52AF] px-4 py-3 font-bold text-black transition hover:brightness-110 disabled:opacity-60">{loading ? "Checking access…" : "EXPLORE THE MUSIC →"}</button>
      </form>
    </section>
  </main>;
}
