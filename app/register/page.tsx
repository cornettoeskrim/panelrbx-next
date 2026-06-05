import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { RegisterForm } from "./register-form";

export default async function RegisterPage() {
  const user = await getSessionUser();
  if (user) redirect("/dashboard");

  return (
    <main className="min-h-screen bg-[#070710] text-white">
      <div className="flex min-h-screen items-center justify-center px-5 py-10">
        <section className="grid w-full max-w-5xl overflow-hidden rounded-2xl border border-white/10 bg-[#0f0f1a] shadow-2xl shadow-black/40 md:grid-cols-[400px_1fr]">
          <aside className="hidden bg-[linear-gradient(135deg,#0d0d1f,#12102b_50%,#0d0d1f)] p-12 md:block">
            <div className="mb-2 bg-[linear-gradient(90deg,#00d4ff,#7a5cff)] bg-clip-text text-4xl font-bold tracking-wider text-transparent">
              SKYRBX
            </div>
            <p className="mb-12 text-sm text-slate-500">Panel Roblox Autopay</p>

            <div className="space-y-6">
              <Feature title="Daftar Cepat" text="Buat akun panel dan aktifkan paket dari dashboard." />
              <Feature title="Stock Aman" text="Cookie, proxy, dan proses memakai jalur yang konsisten." />
              <Feature title="Monitoring Rapi" text="Pantau order, queue, paket, dan riwayat transaksi." />
            </div>

            <div className="mt-14 flex gap-8 border-t border-white/10 pt-8">
              <Stat value="Auto" label="Queue" />
              <Stat value="Live" label="Balance" />
              <Stat value="Admin" label="Panel" />
            </div>
          </aside>

          <div className="flex items-center justify-center p-6 sm:p-10">
            <div className="w-full max-w-sm">
              <h1 className="mb-2 text-2xl font-bold">Daftar</h1>
              <p className="mb-7 text-sm text-slate-500">Buat akun SKYRBX baru</p>
              <RegisterForm />
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

function Feature({ title, text }: { title: string; text: string }) {
  return (
    <div>
      <h3 className="text-sm font-semibold text-slate-100">{title}</h3>
      <p className="mt-1 text-xs leading-5 text-slate-500">{text}</p>
    </div>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <div className="bg-[linear-gradient(90deg,#00d4ff,#7a5cff)] bg-clip-text text-xl font-bold text-transparent">
        {value}
      </div>
      <div className="text-xs text-slate-600">{label}</div>
    </div>
  );
}
