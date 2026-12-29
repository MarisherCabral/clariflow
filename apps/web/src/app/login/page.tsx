"use client";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";

const field = "mt-1 w-full rounded-md border border-slate-blue/30 bg-white px-3 py-2 focus:outline-2 focus:outline-slate-blue";

export default function Login() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function signIn(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.fromEntries(new FormData(e.currentTarget))),
    }).catch(() => null);
    if (res?.ok) return router.replace("/");
    setError(res?.status === 401 ? "Email or password is incorrect." : res?.status === 429 ? "Too many attempts. Try again in 15 minutes." : "Can’t reach the server. Check that the API is running.");
    setBusy(false);
  }

  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="hidden flex-col justify-center bg-navy p-16 text-white lg:flex">
        <Image src="/brand/icon.png" alt="" width={120} height={120} className="-ml-5" />
        <h2 className="mt-6 text-5xl font-bold leading-tight">Know More.<br /><span className="text-lime">Sort Less.</span></h2>
        <p className="mt-5 max-w-md text-lg text-white/70">Turn invoices, receipts and purchase orders into searchable records that a person has checked.</p>
      </section>
      <div className="grid place-items-center bg-sage p-4">
      <form onSubmit={signIn} className="card w-full max-w-md space-y-5 p-8">
        <Image src="/brand/logo.png" alt="ClariFlow" width={280} height={110} priority className="mx-auto h-auto w-64" />
        <div className="text-center"><h1 className="text-2xl font-bold">Welcome back</h1><p className="text-slate-blue">Sign in to your workspace.</p></div>
        <label className="block">Email<input className={field} name="email" type="email" autoComplete="username" required /></label>
        <label className="block">Password<input className={field} name="password" type="password" autoComplete="current-password" required /></label>
        {error && <p role="alert" className="text-red-700">{error}</p>}
        <button disabled={busy} className="w-full rounded-md bg-navy py-2.5 font-semibold text-white hover:bg-slate-blue disabled:opacity-60">
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
      </div>
    </main>
  );
}
