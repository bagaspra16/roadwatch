import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-[70vh] flex-1 flex-col items-center justify-center gap-4 px-5 py-16 text-center">
      <p className="eyebrow">Halaman Tidak Ditemukan</p>
      <h1 className="display-font text-3xl tracking-tight text-white">
        Halaman yang Anda cari belum tersedia.
      </h1>
      <p className="max-w-md text-sm text-slate-300">
        Mungkin tautan- tautannya salah, atau halaman yang Anda tunggu telah
        dipindahkan.
      </p>
      <Link
        href="/"
        className="mt-2 inline-flex min-h-[44px] items-center rounded-full bg-[#7dd3a7] px-6 text-sm font-semibold text-[#07100c]"
      >
        Kembali ke Beranda
      </Link>
    </main>
  );
}
