"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Shell from "../../shell";
import Status from "../../status";

type Row = Record<string, string | number | null>;
type Data = Record<string, string | number | null | Row[]>;
type Doc = {
  duplicates: { id: string; fileName: string; status: string; reason: string }[]; problems: string[]; confidence: Record<string, string>;
  fileName: string; status: string; type: string | null; spec: Record<string, string>; canReview: boolean;
  ai: { fields: Data; warnings: string[] } | null; verified: Data | null;
  history: { action: string; at: string; by?: string; details?: { reason?: string; changes?: { field: string; from: unknown; to: unknown }[] } }[];
};

const label = (name: string) => name.replace(/([A-Z])/g, " $1").toLowerCase().replace(/^./, (c) => c.toUpperCase()).replace("Po ", "PO ");
const input = "w-full rounded-md border border-slate-blue/30 bg-white px-2 py-1.5 disabled:bg-sage";
const columns = ["description", "quantity", "unitPrice", "amount"];

export default function ReviewPage() {
  return <Shell><Review /></Shell>;
}

function Review() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [doc, setDoc] = useState<Doc>();
  const [data, setData] = useState<Data>({});
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    const res = await fetch(`/api/documents/${id}`);
    if (res.status === 401) return router.replace("/login");
    if (!res.ok) return setError("Couldn’t open this document.");
    const next: Doc = await res.json();
    setDoc(next);
    setData(next.verified ?? next.ai?.fields ?? {});
  }
  useEffect(() => { load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function decide(action: "approve" | "reject") {
    setBusy(true);
    setError("");
    const res = await fetch(`/api/documents/${id}/${action}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(action === "approve" ? { data } : { reason }),
    });
    if (res.ok) await load();
    else setError((await res.json().catch(() => ({}))).message ?? "Something went wrong. Try again.");
    setBusy(false);
  }

  if (!doc) return <p className="p-6">{error || "Loading…"}</p>;
  const rows = (data.lineItems as Row[]) ?? [];
  const setRows = (next: Row[]) => setData({ ...data, lineItems: next });
  const warnings = doc.ai?.warnings ?? [];

  return (
    <div className="mx-auto max-w-7xl">
      <Link href="/documents" className="underline">← All documents</Link>
      <h1 className="my-2 break-all text-2xl font-bold">{doc.fileName}</h1>
      <p className="mb-4"><Status value={doc.status} /></p>
      <div className="grid gap-6 lg:grid-cols-2">
        <iframe title="Original document" src={`/api/documents/${id}/file`} className="h-[70vh] w-full rounded-lg border border-sage bg-white" />
        <section className="card space-y-3 p-5">
          {doc.duplicates.length > 0 && (
            <div className="rounded-lg border border-amber-600 bg-amber-50 p-3 text-sm">
              <p className="font-bold">Possible duplicate. Compare before approving.</p>
              {doc.duplicates.map((d) => (
                <p key={d.id}><a href={`/review/${d.id}`} target="_blank" className="underline">{d.fileName}</a>: {d.reason} ({d.status.replace("_", " ").toLowerCase()})</p>
              ))}
            </div>
          )}
          {doc.problems.map((p) => <p key={p} className="rounded bg-red-50 px-3 py-1 text-red-800">{p}</p>)}
          {!doc.verified && warnings.map((w) => <p key={w} className="rounded bg-amber-100 px-3 py-1 text-amber-900">Check: {w}</p>)}
          <fieldset disabled={!doc.canReview} className="space-y-3">
            {Object.entries(doc.spec).filter(([, kind]) => kind !== "items").map(([name, kind]) => (
              <label key={name} className="block">
                <span className="text-sm font-semibold">{label(name)}</span>
                {doc.confidence[name] && (
                  <span className={`ml-2 rounded-full px-2 text-xs ${doc.confidence[name] === "high" ? "bg-lime" : doc.confidence[name] === "check" ? "bg-amber-100 text-amber-900" : "bg-red-100 text-red-800"}`}>
                    {doc.confidence[name] === "high" ? "found in document" : doc.confidence[name] === "check" ? "please check" : "missing"}
                  </span>
                )}
                <input
                  className={`${input} ${!doc.verified && warnings.some((w) => w.startsWith(`${name} `)) ? "border-amber-600" : ""}`}
                  value={String(data[name] ?? "")} placeholder={kind === "date" ? "YYYY-MM-DD" : "Not found"}
                  onChange={(e) => setData({ ...data, [name]: e.target.value })}
                />
              </label>
            ))}
            {doc.spec.lineItems && (
              <div className="overflow-x-auto">
                <p className="text-sm font-semibold">Line items</p>
                <table className="w-full min-w-[28rem]">
                  <thead><tr>{columns.map((c) => <th key={c} className="text-left text-xs">{label(c)}</th>)}<th /></tr></thead>
                  <tbody>
                    {rows.map((row, i) => (
                      <tr key={i}>
                        {columns.map((c) => (
                          <td key={c} className={c === "description" ? "w-2/5" : ""}>
                            <input aria-label={`Item ${i + 1} ${label(c)}`} className={input} value={String(row[c] ?? "")}
                              onChange={(e) => setRows(rows.map((r, n) => (n === i ? { ...r, [c]: e.target.value } : r)))} />
                          </td>
                        ))}
                        <td>{doc.canReview && <button onClick={() => setRows(rows.filter((_, n) => n !== i))} aria-label={`Remove item ${i + 1}`} className="px-2">✕</button>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {doc.canReview && <button onClick={() => setRows([...rows, {}])} className="mt-1 underline">Add item</button>}
              </div>
            )}
          </fieldset>
          {error && <p role="alert" className="text-red-700">{error}</p>}
          {doc.canReview ? (
            <div className="space-y-2">
              <button disabled={busy} onClick={() => decide("approve")} className="w-full rounded-md bg-navy py-2 font-semibold text-white disabled:opacity-60">Approve</button>
              <div className="flex gap-2">
                <input aria-label="Reason for rejecting" placeholder="Reason for rejecting" className={input} value={reason} onChange={(e) => setReason(e.target.value)} />
                <button disabled={busy} onClick={() => decide("reject")} className="rounded-md border border-red-700 px-4 text-red-700">Reject</button>
              </div>
            </div>
          ) : (
            doc.status === "NEEDS_REVIEW" && <p>Waiting for a Reviewer or Admin to check it.</p>
          )}
          <h2 className="pt-3 font-bold">History</h2>
          <ul className="space-y-1 text-sm">
            {doc.history.map((h, i) => (
              <li key={i}>
                {new Date(h.at).toLocaleString()}: {h.action.replace("document.", "")} by {h.by ?? "system"}
                {h.details?.reason && `. Reason: ${h.details.reason}`}
                {h.details?.changes?.map((c) => (
                  <p key={c.field} className="ml-4 break-all">{label(c.field)} corrected{c.field !== "lineItems" && `: ${c.from ?? "empty"} → ${c.to ?? "empty"}`}</p>
                ))}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
