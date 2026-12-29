"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

type Note = { id: string; documentId: string; text: string; at: string };

export default function Bell({ user }: { user: string }) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [seen, setSeen] = useState("");
  const [open, setOpen] = useState(false);
  const key = `seen:${user}`;

  useEffect(() => {
    try { setSeen(localStorage.getItem(key) ?? ""); } catch {}
    const load = () => fetch("/api/notifications").then(async (r) => r.ok && setNotes(await r.json())).catch(() => {});
    load();
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, [key]);

  const unread = notes.filter((n) => n.at > seen).length;
  function toggle() {
    if (open && notes[0]) {
      setSeen(notes[0].at);
      try { localStorage.setItem(key, notes[0].at); } catch {}
    }
    setOpen(!open);
  }

  return (
    <div>
      <button onClick={toggle} aria-expanded={open} className="flex w-full items-center justify-between gap-3 rounded-xl px-4 py-2.5 font-semibold text-white/75 hover:bg-white/5">
        Notifications
        {unread > 0 && <span className="rounded-full bg-lime px-2 text-xs font-bold text-navy">{unread}</span>}
      </button>
      {open && (
        <ul className="mt-1 max-h-64 overflow-y-auto rounded-xl bg-white p-2 text-sm text-navy">
          {!notes.length && <li className="p-2">No notifications yet.</li>}
          {notes.map((n) => (
            <li key={n.id}>
              <Link href={`/review/${n.documentId}`} className={`block break-words rounded-lg p-2 hover:bg-sage ${n.at > seen ? "font-bold" : ""}`}>
                {n.text}<span className="block text-xs font-normal text-slate-blue">{new Date(n.at).toLocaleString()}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
