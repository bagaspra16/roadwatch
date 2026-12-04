import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="relative mt-20 border-t border-white/10 bg-white/[0.025] text-slate-300 backdrop-blur-xl">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-12 grid gap-8 md:grid-cols-3">
        <div>
          <p className="eyebrow">Roadwatch Civic Platform</p>
          <p className="mt-3 text-sm text-slate-300 leading-relaxed">
            ROADWATCH is an independent public accountability and road hazard
            registry. It complements—and does not replace—official government
            channels such as{" "}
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
          <p className="eyebrow">Privacy & anonymous reporting</p>
          <p className="mt-3 text-sm text-slate-300 leading-relaxed">
            Citizens never create accounts or submit personal identity data to
            report hazards. Submitted photographs and GPS coordinates are
            published solely to document road defects. Please avoid capturing
            faces, vehicle license plates, or private residential interiors.
          </p>
        </div>

        <div>
          <p className="eyebrow">Navigation</p>
          <ul className="mt-3 space-y-2 text-sm">
            <li>
              <Link
                href="/report"
                className="text-slate-300 transition-colors hover:text-white underline-offset-4 hover:underline"
              >
                Report Road Damage (No Login)
              </Link>
            </li>
            <li>
              <Link
                href="/map"
                className="text-slate-300 transition-colors hover:text-white underline-offset-4 hover:underline"
              >
                Explore Public Hazard Map
              </Link>
            </li>
            <li>
              <Link
                href="/track"
                className="text-slate-300 transition-colors hover:text-white underline-offset-4 hover:underline"
              >
                Track Report with Access Code
              </Link>
            </li>
            <li>
              <Link
                href="/admin"
                className="text-slate-300 transition-colors hover:text-white underline-offset-4 hover:underline"
              >
                Authorized Administrator Console
              </Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10 px-4 sm:px-6 py-5 text-center text-xs text-slate-400">
        AI visual triage and 30/60/90-day condition monitoring are assistive
        public records, not certified civil engineering inspections or statutory
        warranties.
      </div>
    </footer>
  );
}
