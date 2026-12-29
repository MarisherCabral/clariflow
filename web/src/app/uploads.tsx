"use client";
import { useCallback, useEffect, useState } from "react";

type Doc = { id: string; fileName: string; status: string; createdAt: string; error: string | null; extractedText: string | null; type: string | null; extractions: { data: { fields: Record<string, unknown>; warnings: string[] } }[]; uploadedBy: { email: string } };
type Item = { name: string; percent: number; note?: string };

const label = (name: string) => name.replace(/([A-Z])/g, " $1").toLowerCase();

export default function Uploads() {
  const [docs, setDocs] = useState<Doc[]>();
  const [items, setItems] = useState<Item[]>([]);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/documents").catch(() => null);
    if (res?.ok) setDocs(await res.json());
    setError(res?.ok ? "" : "Couldn’t load your documents. Refresh to try again.");
  }, []);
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
    <div className="mx-auto max-w-4xl space-y-6">
      <label
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); add(e.dataTransfer.files); }}
        className="block cursor-pointer rounded-lg border-2 border-dashed border-slate-blue/40 bg-sage p-10 text-center focus-within:outline-2"
      >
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
        <h2 className="mb-2 text-xl font-bold">Upload history</h2>
        {error && <p role="alert" className="text-red-700">{error}</p>}
        {docs?.length === 0 && <p>No documents yet. Upload your first invoice, receipt or purchase order.</p>}
        <ul className="divide-y divide-sage rounded-lg bg-white">
          {docs?.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
              <div className="min-w-0">
                <a href={`/api/documents/${d.id}/file`} target="_blank" className="break-all font-semibold underline">{d.fileName}</a>
                <p className="text-sm text-slate-blue">{new Date(d.createdAt).toLocaleString()} by {d.uploadedBy.email}</p>
                {d.error && (
                  <p className="text-sm text-red-700">{d.error} <button onClick={() => retry(d.id)} className="underline">Retry</button></p>
                )}
                {d.extractions[0] && (
                  <details className="text-sm">
                    <summary className="cursor-pointer">AI results, not yet verified ({d.type?.replace("_", " ").toLowerCase()})</summary>
                    <dl className="mt-2 space-y-1 rounded bg-sage p-3">
                      {Object.entries(d.extractions[0].data.fields).map(([name, value]) => (
                        <div key={name} className="flex flex-wrap gap-x-2">
                          <dt className="font-semibold">{label(name)}:</dt>
                          <dd>{Array.isArray(value)
                            ? value.map((it, i) => <div key={i}>{it.description ?? "?"}: {it.quantity ?? "?"} × {it.unitPrice ?? "?"} = {it.amount ?? "?"}</div>)
                            : String(value ?? "not found")}</dd>
                        </div>
                      ))}
                    </dl>
                    {d.extractions[0].data.warnings.map((w) => <p key={w} className="text-amber-800">Check: {w}</p>)}
                  </details>
                )}
                {d.extractedText && (
                  <details className="text-sm">
                    <summary className="cursor-pointer">View extracted text</summary>
                    <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded bg-soft p-3">{d.extractedText}</pre>
                  </details>
                )}
              </div>
              <span className="rounded-full bg-sage px-3 py-1 text-sm">{d.status === "UPLOADED" && d.extractedText ? "waiting for AI" : d.status.replace("_", " ").toLowerCase()}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
