// Reusable "Ceylon Sanctuary" Editorial Page Masthead Banner.
// Creates cohesive visual continuity from the Home Page's Sigiriya Lion Gate across all inner pages.
import Image from "next/image";

export function PageHero({
  eyebrow,
  sinhalaTag,
  title,
  subtitle,
  backgroundImage,
  stats,
  actions,
}: {
  eyebrow: string;
  sinhalaTag?: string;
  title: string;
  subtitle: string;
  backgroundImage?: string;
  stats?: string[];
  actions?: React.ReactNode;
}) {
  return (
    <section className="relative overflow-hidden border-b border-border/60 bg-gradient-to-br from-[#0c2419] via-[#133d2a] to-[#0a1d14] text-white">
      {/* Subtle atmospheric photography backdrop (when provided) */}
      {backgroundImage && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <Image
            src={backgroundImage}
            alt=""
            fill
            sizes="100vw"
            quality={75}
            className="object-cover opacity-30 mix-blend-luminosity"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#091c13]/95 via-[#0e2d1f]/80 to-[#091c13]/65" />
        </div>
      )}

      {/* Subtle antique-gold radial ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full opacity-25 blur-3xl"
        style={{ background: "radial-gradient(circle, #fbbf24 0%, transparent 70%)" }}
      />

      <div className="relative mx-auto max-w-6xl px-4 py-11 sm:px-6 sm:py-14">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl space-y-3">
            <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-semibold uppercase tracking-[0.22em] text-amber-200/95">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400" aria-hidden="true" />
              <span>{eyebrow}</span>
              {sinhalaTag && (
                <>
                  <span className="text-white/35" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-xs font-medium tracking-normal text-amber-100/85 normal-case">
                    {sinhalaTag}
                  </span>
                </>
              )}
            </div>

            <h1 className="font-display text-3xl font-semibold leading-[1.08] tracking-tight text-white sm:text-4xl lg:text-[2.75rem]">
              {title}
            </h1>

            <p className="text-sm leading-relaxed text-emerald-50/80 sm:text-base">{subtitle}</p>

            {stats && stats.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1.5">
                {stats.map((stat) => (
                  <span
                    key={stat}
                    className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-white/90 backdrop-blur-sm"
                  >
                    {stat}
                  </span>
                ))}
              </div>
            )}
          </div>

          {actions && <div className="shrink-0">{actions}</div>}
        </div>
      </div>
    </section>
  );
}
