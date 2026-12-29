"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import Shell from "../shell";

type Entry = { id: string; at: string; action: string; by: string; documentId: string | null; fileName: string };

function Content() {
  const [entries, setEntries] = useState<Entry[]>();
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    fetch("/api/audit").then(async (r) => (r.ok ? setEntries(await r.json()) : setError(r.status === 403 ? "The audit log is for Admins." : "Couldn’t load the audit log.")));
  }, []);
  if (!entries) return <p>{error || "Loading…"}</p>;
  const shown = entries.filter((e) => `${e.action} ${e.by} ${e.fileName}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <h1 className="text-3xl font-bold">Audit log</h1>
      <input aria-label="Search the log" placeholder="Search action, person or file" value={q} onChange={(e) => setQ(e.target.value)}
        className="w-full max-w-sm rounded-md border border-slate-blue/30 bg-white px-3 py-2" />
      <div className="card overflow-x-auto p-5">
        <table className="w-full text-left text-sm">
          <thead><tr><th className="py-1">When</th><th>Action</th><th>By</th><th>Document</th></tr></thead>
          <tbody>
            {shown.map((e) => (
              <tr key={e.id} className="border-t border-sage">
                <td className="whitespace-nowrap py-2 pr-3">{new Date(e.at).toLocaleString()}</td>
                <td className="pr-3 capitalize">{e.action}</td>
                <td className="pr-3">{e.by}</td>
                <td>{e.documentId ? <Link href={`/review/${e.documentId}`} className="underline">{e.fileName}</Link> : e.fileName}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!shown.length && <p>No matching entries.</p>}
      </div>
    </div>
  );
}

export default function Audit() {
  return <Shell><Content /></Shell>;
}
