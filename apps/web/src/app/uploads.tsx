"use client";
import Status from "./status";
import Icon from "./icons";
import { useCallback, useEffect, useState } from "react";

type Doc = { id: string; fileName: string; status: string; createdAt: string; error: string | null; extractedText: string | null; type: string | null; extractions: { data: { fields: Record<string, unknown>; warnings: string[] } }[]; uploadedBy: { email: string } };
type Item = { name: string; percent: number; note?: string };

export default function Uploads() {
  const [docs, setDocs] = useState<Doc[]>();
  const [items, setItems] = useState<Item[]>([]);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState({ q: "", type: "", status: "", from: "", to: "", sort: "newest" });
  const query = new URLSearchParams(filters).toString();
  const filtered = Object.entries(filters).some(([key, value]) => key !== "sort" && value);
  const filter = (key: string) => ({
    value: filters[key as keyof typeof filters],
    className: "rounded-md border border-slate-blue/30 bg-white px-2 py-1.5",
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setFilters((f) => ({ ...f, [key]: e.target.value })),
  });

  const load = useCallback(async () => {
    const res = await fetch(`/api/documents?${query}`).catch(() => null);
    if (res?.ok) setDocs(await res.json());
    setError(res?.ok ? "" : "Couldn’t load your documents. Refresh to try again.");
  }, [query]);
  useEffect(() => { load(); }, [load]);

  const pending = docs?.some((d) => d.status === "PROCESSING" || d.status === "UPLOADED");
  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(load, 3000);
    return () => clearInterval(timer);
  }, [pending, load]);

  async function retry(id: string) {
    await fetch(`/api/documents/${id}/retry`, { method: "POST" });
    load();
  }

  const [deleting, setDeleting] = useState("");
  async function remove(id: string) {
    const res = await fetch(`/api/documents/${id}`, { method: "DELETE" });
    setDeleting("");
    if (res.ok) return load();
    setError((await res.json().catch(() => ({}))).message ?? "Couldn’t delete it.");
  }

  function send(file: File, index: number) {
    const update = (change: Partial<Item>) => setItems((all) => all.map((it, i) => (i === index ? { ...it, ...change } : it)));
    if (file.size > 10 * 1024 * 1024) return update({ note: "Larger than 10 MB. Choose a smaller file." });
    const body = new FormData();
    body.append("file", file);
    const xhr = new XMLHttpRequest();
    xhr.upload.onprogress = (e) => update({ percent: Math.round((e.loaded / e.total) * 100) });
    xhr.onload = () => {
      let data: { message?: string; duplicate?: boolean } = {};
      try { data = JSON.parse(xhr.responseText); } catch {}
      if (xhr.status !== 201) return update({ note: data.message ?? "Upload failed. Try again." });
      update({ percent: 100, note: data.duplicate ? "Uploaded. This exact file was already uploaded before." : "Uploaded" });
      load();
    };
    xhr.onerror = () => update({ note: "Upload failed. Check your connection." });
    xhr.open("POST", "/api/documents");
    xhr.send(body);
  }

  function add(list: FileList | null) {
    const files = Array.from(list ?? []);
    const start = items.length;
    setItems((all) => [...all, ...files.map((f) => ({ name: f.name, percent: 0 }))]);
    files.forEach((file, i) => send(file, start + i));
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div><h1 className="text-3xl font-bold">Documents</h1><p className="text-slate-blue">Upload, find and review your files.</p></div>
      <label
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); add(e.dataTransfer.files); }}
        className="block cursor-pointer rounded-2xl border-2 border-dashed border-slate-blue/30 bg-sage/60 p-8 hover:border-slate-blue hover:bg-sage text-center focus-within:outline-2"
      >
        <span className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-navy text-lime"><Icon name="upload" size={26} /></span>
        <span className="block text-lg font-semibold">Drop documents here or click to choose</span>
        <span className="text-slate-blue">PDF, JPG or PNG, up to 10 MB each</span>
        <input type="file" multiple accept=".pdf,.jpg,.jpeg,.png" className="sr-only" onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
      </label>

      <ul aria-live="polite" className="space-y-2">
        {items.map((it, i) => (
          <li key={i} className="break-all">
            {it.name}: {it.note ?? `${it.percent}%`}
            {!it.note && <progress className="ml-2 accent-lime" max={100} value={it.percent} />}
          </li>
        ))}
      </ul>

      <section>
        <h2 className="mb-2 text-xl font-bold">Your documents</h2>
        <div className="card mb-3 flex flex-wrap items-center gap-2 p-3">
          <input aria-label="Search" placeholder="Search name, number or vendor" {...filter("q")} />
          <select aria-label="Type" {...filter("type")}>
            <option value="">All types</option><option value="INVOICE">Invoices</option><option value="RECEIPT">Receipts</option><option value="PURCHASE_ORDER">Purchase orders</option>
          </select>
          <select aria-label="Status" {...filter("status")}>
            <option value="">All statuses</option>
            {["UPLOADED", "PROCESSING", "NEEDS_REVIEW", "APPROVED", "REJECTED", "FAILED"].map((s) => <option key={s} value={s}>{s.replace("_", " ").toLowerCase()}</option>)}
          </select>
          <label className="text-sm">From <input type="date" {...filter("from")} /></label>
          <label className="text-sm">To <input type="date" {...filter("to")} /></label>
          <select aria-label="Sort" {...filter("sort")}>
            <option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="name">Name A to Z</option>
          </select>
        </div>
        {error && <p role="alert" className="text-red-700">{error}</p>}
        {docs?.length === 0 && <p>{filtered ? "No documents match these filters." : "No documents yet. Upload your first invoice, receipt or purchase order."}</p>}
        <ul className="card divide-y divide-sage overflow-hidden empty:hidden">
          {docs?.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-soft">
              <span className="grid h-11 w-11 shrink-0 place-items-center self-start rounded-xl bg-sage"><Icon name="file" /></span>
              <div className="min-w-0 flex-1">
                <a href={`/api/documents/${d.id}/file`} target="_blank" className="break-all font-semibold underline">{d.fileName}</a>
                <p className="text-sm text-slate-blue">{new Date(d.createdAt).toLocaleString()} by {d.uploadedBy.email}</p>
                {d.error && (
                  <p className="text-sm text-red-700">{d.error} <button onClick={() => retry(d.id)} className="underline">Retry</button></p>
                )}
                {d.extractions[0] && (
                  <a href={`/review/${d.id}`} className="mr-3 text-sm font-semibold underline">Open details</a>
                )}
                {d.extractedText && (
                  <details className="text-sm">
                    <summary className="cursor-pointer">View extracted text</summary>
                    <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded bg-soft p-3">{d.extractedText}</pre>
                  </details>
                )}
              </div>
              {deleting === d.id ? (
                <span className="text-sm">Delete for good?{" "}
                  <button onClick={() => remove(d.id)} className="font-semibold text-red-700 underline">Yes, delete</button>{" "}
                  <button onClick={() => setDeleting("")} className="underline">Cancel</button>
                </span>
              ) : (
                <button onClick={() => setDeleting(d.id)} className="text-sm text-red-700 underline">Delete</button>
              )}
              <Status value={d.status === "UPLOADED" && d.extractedText ? "PROCESSING" : d.status} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
