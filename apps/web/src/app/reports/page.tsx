"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import Shell from "../shell";

type Report = {
  successRate: number | null; processed: number; failed: number; invoices: Record<string, number>;
  vendors: { vendor: string; currency: string; count: number; total: number }[];
  pending: { id: string; fileName: string; createdAt: string }[];
};
const money = (n: number) => n.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function Content() {
  const [data, setData] = useState<Report>();
  const [error, setError] = useState("");
  useEffect(() => {
    fetch("/api/reports").then(async (r) => (r.ok ? setData(await r.json()) : setError(r.status === 403 ? "Reports are for Admins and Managers." : "Couldn’t load reports.")));
  }, []);
  if (!data) return <p>{error || "Loading…"}</p>;

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">Reports</h1>
        <a href="/api/reports/export" className="rounded-lg bg-navy px-4 py-2 font-semibold text-white">Export verified records (CSV)</a>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card p-5"><p className="text-3xl font-bold">{data.successRate === null ? "–" : `${data.successRate}%`}</p><p className="text-sm">Processing success</p></div>
        <div className="card p-5"><p className="text-3xl font-bold">{data.processed} / {data.failed}</p><p className="text-sm">Processed / failed</p></div>
        <div className="card p-5">
          {Object.entries(data.invoices).map(([c, v]) => <p key={c} className="text-2xl font-bold">{c} {money(v)}</p>)}
          {!Object.keys(data.invoices).length && <p className="text-3xl font-bold">–</p>}
          <p className="text-sm">Approved invoice total</p>
        </div>
      </div>
      <section className="card overflow-x-auto p-5">
        <h2 className="mb-2 font-bold">Vendors (approved records)</h2>
        {!data.vendors.length ? <p>Approve a document to see vendor totals.</p> : (
          <table className="w-full text-left text-sm">
            <thead><tr><th className="py-1">Vendor</th><th>Documents</th><th className="text-right">Total</th></tr></thead>
            <tbody>
              {data.vendors.map((v) => (
                <tr key={v.vendor + v.currency} className="border-t border-sage"><td className="py-2">{v.vendor}</td><td>{v.count}</td><td className="text-right">{v.currency} {money(v.total)}</td></tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="mt-2 text-xs text-slate-blue">Totals include invoices, receipts and purchase orders, so one purchase can appear more than once.</p>
      </section>
      <section className="card p-5">
        <h2 className="mb-2 font-bold">Pending review ({data.pending.length})</h2>
        {data.pending.map((d) => (
          <p key={d.id} className="border-t border-sage py-2"><Link href={`/review/${d.id}`} className="underline">{d.fileName}</Link> <span className="text-sm text-slate-blue">since {new Date(d.createdAt).toLocaleDateString()}</span></p>
        ))}
      </section>
    </div>
  );
}

export default function Reports() {
  return <Shell><Content /></Shell>;
}
