import type { Metadata } from "next";
import { ReportForm } from "@/components/report-form";

export const metadata: Metadata = {
  title: "Laporkan Kerusakan Jalan",
  description:
    "Kirim laporan bahaya jalan secara anonim dengan foto dan lokasi—tanpa perlu registrasi atau masuk.",
};

export default function ReportPage() {
  return (
    <div className="app-shell max-w-7xl">
      <div className="shrink-0 flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="eyebrow text-[#ff8a8d]">
            Tanpa akun · pengiriman anonim
          </p>
          <h1 className="display-font text-2xl sm:text-3xl tracking-tight text-white leading-tight">
            Laporkan Kerusakan Jalan
          </h1>
        </div>
        <p className="hidden md:block max-w-md text-right text-xs text-slate-400">
          Ambil foto, tandai lokasi di OpenStreetMap, dan langsung terima ID
          Insiden &amp; Kode Akses Privat Anda.
        </p>
      </div>

      <ReportForm />
    </div>
  );
}
