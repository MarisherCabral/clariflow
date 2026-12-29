"use client";
import Link from "next/link";
import Status from "./status";
import Icon from "./icons";
import { useEffect, useState } from "react";

type Summary = {
  status: Record<string, number>; types: Record<string, number>; months: { month: string; count: number }[];
  recent: { id: string; fileName: string; status: string; createdAt: string }[];
};

export default function Dashboard() {
  const [data, setData] = useState<Summary>();
  const [error, setError] = useState("");
  useEffect(() => {
    fetch("/api/documents/summary").then(async (res) => (res.ok ? setData(await res.json()) : setError("Couldn’t load the dashboard.")));
  }, []);
  if (!data) return <p>{error || "Loading…"}</p>;

  const n = (s: string) => data.status[s] ?? 0;
  const total = Object.values(data.status).reduce((a, b) => a + b, 0);
  const cards = [
    ["Total uploaded", total, "file", "bg-sage text-navy"],
    ["Processed", n("NEEDS_REVIEW") + n("APPROVED") + n("REJECTED"), "check", "bg-lime text-navy"],
    ["Awaiting review", n("NEEDS_REVIEW"), "clock", "bg-amber-100 text-amber-800"],
    ["Failed", n("FAILED"), "alert", "bg-red-100 text-red-700"],
  ] as const;
  const types = [["Invoices", data.types.INVOICE ?? 0, "#172C45"], ["Receipts", data.types.RECEIPT ?? 0, "#B9DC69"], ["Purchase orders", data.types.PURCHASE_ORDER ?? 0, "#7C97AE"]] as const;
  const typed = types.reduce((a, t) => a + t[1], 0);
  let end = 0;
  const donut = types.map(([, count, color]) => `${color} ${end}% ${(end += (count / (typed || 1)) * 100)}%`).join(", ");
  const max = Math.max(1, ...data.months.map((m) => m.count));
  const approved = total ? Math.round((n("APPROVED") / total) * 100) : 0;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-5 rounded-2xl bg-navy p-6 text-white sm:p-8">
        <div>
          <h1 className="text-3xl font-bold">{n("NEEDS_REVIEW") ? `${n("NEEDS_REVIEW")} waiting for review` : "Nothing waiting for review"}</h1>
          <p className="mt-1 text-white/70">{approved}% of your documents are approved and verified.</p>
          <div className="mt-3 h-2 w-64 max-w-full rounded-full bg-white/15"><div className="h-2 rounded-full bg-lime" style={{ width: `${approved}%` }} /></div>
        </div>
        <Link href="/documents" className="flex items-center gap-2 rounded-xl bg-lime px-5 py-3 font-bold text-navy"><Icon name="upload" />Upload documents</Link>
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {cards.map(([name, value, icon, tone]) => (
          <div key={name} className="card p-5">
            <span className={`grid h-10 w-10 place-items-center rounded-xl ${tone}`}><Icon name={icon} /></span>
            <p className="mt-4 text-3xl font-bold">{value}</p><p className="text-sm text-slate-blue">{name}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-5">
        <section className="card p-5 lg:col-span-3">
          <h2 className="font-bold">Uploads, last 6 months</h2>
          <div className="mt-4 flex h-44 items-end gap-3">
            {data.months.map((m) => (
              <div key={m.month} className="flex h-full flex-1 flex-col items-center justify-end gap-1 text-xs">
                <span className="font-bold">{m.count}</span>
                <div className="w-full max-w-12 rounded-t-lg bg-slate-blue" style={{ height: `${(m.count / max) * 75}%`, minHeight: 4 }} />
                <span className="text-slate-blue">{new Date(`${m.month}-15`).toLocaleString("en", { month: "short" })}</span>
              </div>
            ))}
          </div>
        </section>
        <section className="card p-5 lg:col-span-2">
          <h2 className="font-bold">Document types</h2>
          <div className="mt-4 flex flex-wrap items-center gap-6">
            <div className="grid h-36 w-36 place-items-center rounded-full" style={{ background: typed ? `conic-gradient(${donut})` : "#EAF0E5" }}>
              <div className="grid h-24 w-24 place-items-center rounded-full bg-white text-center"><p className="text-2xl font-bold">{typed}<span className="block text-xs font-normal">classified</span></p></div>
            </div>
            <ul className="space-y-2 text-sm">
              {types.map(([name, count, color]) => <li key={name} className="flex items-center gap-2"><span className="h-3 w-3 rounded-full" style={{ background: color }} />{name}: <b>{count}</b></li>)}
            </ul>
          </div>
        </section>
      </div>
      <section className="card p-5">
        <div className="mb-2 flex justify-between"><h2 className="font-bold">Recent documents</h2><Link href="/documents" className="text-sm font-semibold underline">View all</Link></div>
        {!data.recent.length && <p>Nothing yet. <Link href="/documents" className="underline">Upload your first document</Link>.</p>}
        {data.recent.map((d) => (
          <Link key={d.id} href={`/review/${d.id}`} className="flex items-center gap-3 border-t border-sage py-3 hover:bg-soft">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-sage"><Icon name="file" /></span>
            <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{d.fileName}</span><span className="text-xs text-slate-blue">{new Date(d.createdAt).toLocaleDateString()}</span></span>
            <Status value={d.status} />
          </Link>
        ))}
      </section>
    </div>
  );
}
