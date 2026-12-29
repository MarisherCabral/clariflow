"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Bell from "./bell";
import Icon from "./icons";

export default function Shell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [user, setUser] = useState<{ email: string; role: string }>();

  useEffect(() => {
    fetch("/api/auth/me").then(async (res) => (res.ok ? setUser(await res.json()) : router.replace("/login")));
  }, [router]);

  if (!user) return <p className="p-6">Loading…</p>;

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
  }

  return (
    <div className="min-h-screen md:flex">
      <aside className="flex flex-wrap items-center gap-4 bg-navy p-4 text-white md:sticky md:top-0 md:h-screen md:w-64 md:shrink-0 md:flex-col md:items-stretch">
        <div className="flex items-center gap-2">
          <Image src="/brand/icon.png" alt="" width={48} height={48} />
          <div><p className="text-xl font-bold leading-tight">ClariFlow</p><p className="text-xs text-white/60">Know More. Sort Less.</p></div>
        </div>
        <nav className="flex gap-1 md:mt-8 md:flex-col">
          {([["/", "Dashboard", "grid"], ["/documents", "Documents", "file"], ...(["ADMIN", "MANAGER"].includes(user.role) ? [["/reports", "Reports", "check"] as const] : []), ...(user.role === "ADMIN" ? [["/audit", "Audit log", "clock"] as const] : [])] as const).map(([href, name, icon]) => {
            const active = href === "/" ? path === "/" : path.startsWith(href) || path.startsWith("/review");
            return (
              <Link key={href} href={href} aria-current={active ? "page" : undefined}
                className={`flex items-center gap-3 rounded-xl px-4 py-2.5 font-semibold ${active ? "bg-white/10 text-lime" : "text-white/75 hover:bg-white/5"}`}>
                <Icon name={icon} />{name}
              </Link>
            );
          })}
        </nav>
        <Bell user={user.email} />
        <div className="ml-auto rounded-xl bg-white/5 p-3 text-sm md:ml-0 md:mt-auto">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-lime font-bold uppercase text-navy">{user.email[0]}</span>
            <div className="min-w-0"><p className="font-semibold capitalize">{user.role.toLowerCase()}</p><p className="truncate text-xs text-white/60">{user.email}</p></div>
          </div>
          <button onClick={signOut} className="mt-3 w-full rounded-lg border border-white/20 px-3 py-1.5 hover:bg-white/10">Sign out</button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-4 sm:p-8">{children}</main>
    </div>
  );
}
