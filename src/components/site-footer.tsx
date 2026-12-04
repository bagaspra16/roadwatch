import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="relative mt-20 border-t border-white/10 bg-white/[0.025] text-slate-300 backdrop-blur-xl">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-12 grid gap-8 md:grid-cols-3">
        <div>
          <p className="eyebrow">Platform Sipil MataJalan</p>
          <p className="mt-3 text-sm text-slate-300 leading-relaxed">
            MataJalan adalah registri akuntabilitas publik dan bahaya jalan yang
            independen. Platform ini melengkapi—dan tidak menggantikan—saluran
            resmi pemerintah seperti{" "}
            <a
              href="https://www.lapor.go.id/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-white underline decoration-white/30 underline-offset-4 hover:text-[#7dd3a7]"
            >
              SP4N-LAPOR!
            </a>
            .
          </p>
        </div>

        <div>
          <p className="eyebrow">Privasi & pelaporan anonim</p>
          <p className="mt-3 text-sm text-slate-300 leading-relaxed">
            Warga tidak perlu membuat akun atau menyerahkan data identitas
            pribadi untuk melaporkan bahaya. Foto dan koordinat GPS yang
            dikirim hanya dipublikasikan untuk mendokumentasikan kerusakan
            jalan. Mohon hindari mengambil wajah, pelat nomor kendaraan, atau
            bagian dalam rumah pribadi.
          </p>
        </div>

        <div>
          <p className="eyebrow">Navigasi</p>
          <ul className="mt-3 space-y-2 text-sm">
            <li>
              <Link
                href="/report"
                className="text-slate-300 transition-colors hover:text-white underline-offset-4 hover:underline"
              >
                Laporkan Kerusakan Jalan (Tanpa Login)
              </Link>
            </li>
            <li>
              <Link
                href="/map"
                className="text-slate-300 transition-colors hover:text-white underline-offset-4 hover:underline"
              >
                Jelajahi Peta Bahaya Publik
              </Link>
            </li>
            <li>
              <Link
                href="/track"
                className="text-slate-300 transition-colors hover:text-white underline-offset-4 hover:underline"
              >
                Lacak Laporan dengan Kode Akses
              </Link>
            </li>
            <li>
              <Link
                href="/admin"
                className="text-slate-300 transition-colors hover:text-white underline-offset-4 hover:underline"
              >
                Konsol Administrator Berwenang
              </Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10 px-4 sm:px-6 py-5 text-center text-xs text-slate-400">
        Triase visual AI dan pemantauan kondisi 30/60/90 hari adalah catatan
        publik yang bersifat bantuan, bukan inspeksi teknik sipil tersertifikasi
        atau jaminan menurut undang-undang.
      </div>
    </footer>
  );
}
