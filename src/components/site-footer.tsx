import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-zinc-200 bg-white text-zinc-600">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10 grid gap-8 md:grid-cols-3">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-zinc-500">
            ROADWATCH CIVIC PLATFORM
          </p>
          <p className="mt-2 text-sm text-zinc-700 leading-relaxed">
            ROADWATCH is an independent public accountability and road hazard
            registry. It complements—and does not replace—official government
            channels such as{" "}
            <a
              href="https://www.lapor.go.id/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[#111214] underline underline-offset-4 hover:text-[#e11d2e]"
            >
              SP4N-LAPOR!
            </a>
            .
          </p>
        </div>

        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-zinc-500">
            PRIVACY &amp; ANONYMOUS REPORTING
          </p>
          <p className="mt-2 text-sm text-zinc-700 leading-relaxed">
            Citizens never create accounts or submit personal identity data to
            report hazards. Submitted photographs and GPS coordinates are
            published solely to document road defects. Please avoid capturing
            faces, vehicle license plates, or private residential interiors.
          </p>
        </div>

        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-zinc-500">
            NAVIGATION
          </p>
          <ul className="mt-2 space-y-2 text-sm">
            <li>
              <Link href="/report" className="hover:text-[#111214] underline-offset-4 hover:underline">
                Report Road Damage (No Login)
              </Link>
            </li>
            <li>
              <Link href="/map" className="hover:text-[#111214] underline-offset-4 hover:underline">
                Explore Public Hazard Map
              </Link>
            </li>
            <li>
              <Link href="/track" className="hover:text-[#111214] underline-offset-4 hover:underline">
                Track Report with Access Code
              </Link>
            </li>
            <li>
              <Link href="/admin" className="hover:text-[#111214] underline-offset-4 hover:underline">
                Authorized Administrator Console
              </Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-zinc-200/80 px-4 sm:px-6 py-4 text-center text-xs text-zinc-500">
        AI visual triage and 30/60/90-day condition monitoring are assistive public
        records, not certified civil engineering inspections or statutory
        warranties.
      </div>
    </footer>
  );
}
