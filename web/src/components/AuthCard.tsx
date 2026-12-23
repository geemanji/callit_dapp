import type { ReactNode } from "react";

export const authField =
  "w-full rounded-lg border border-white/10 bg-[#05070b] px-4 py-2.5 text-base text-white placeholder:text-slate-400 outline-none focus:border-[#eef20a] focus:ring-2 focus:ring-[#eef20a]/15";

export const authSubmit =
  "min-h-11 rounded-lg bg-[#eef20a] py-2 font-bold text-black transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50";

export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="flex flex-1 items-center justify-center bg-[#05070b] px-4 py-10 text-white">
      <div className="w-full max-w-sm rounded-xl border border-white/5 bg-[#10141b] p-6 shadow-xl sm:p-8">
        <img src="/logo.png" alt="Callit" width={88} height={88} className="mb-5 rounded-3xl" />
        <h1 className="mb-6 text-xl font-bold text-[#eef20a]">{title}</h1>
        {children}
      </div>
    </main>
  );
}
