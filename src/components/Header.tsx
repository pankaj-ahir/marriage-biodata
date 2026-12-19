import Link from "next/link";

const NAV = [
  ["/templates", "Templates"],
  ["/#how-to", "How it works"],
  ["/#faq", "FAQ"],
] as const;

export default function Header() {
  return (
    <header className="sticky top-0 z-50 w-full border-b border-stone-200/80 bg-[#faf8f5]/95 backdrop-blur-md">
      <div className="mx-auto flex h-20 w-full max-w-[1400px] items-center justify-between gap-2 px-3 sm:h-28 sm:gap-3 sm:px-6 lg:px-10">
        <Link
          href="/"
          className="flex h-full min-w-0 flex-1 items-center py-1 text-[#1c1917] sm:py-2"
          aria-label="Marriage Biodata – FreeBiodataMaker home"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo-transparent.png"
            alt="Marriage Biodata"
            width={320}
            height={100}
            fetchPriority="high"
            decoding="async"
            className="site-logo-new h-full w-auto max-h-[68px] object-contain object-left sm:max-h-[100px]"
          />
        </Link>

        <nav className="hidden items-center gap-1 text-sm md:flex" aria-label="Main">
          {NAV.map(([href, label]) => (
            <a
              key={href}
              href={href}
              className="rounded-md px-3 py-2 text-stone-600 transition hover:bg-[#f0ebe3] hover:text-[#1c1917]"
            >
              {label}
            </a>
          ))}
        </nav>
      </div>
    </header>
  );
}
