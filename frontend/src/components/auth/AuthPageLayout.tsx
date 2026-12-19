import React from 'react';
import { DbuLogo } from '@/components/ui/DbuLogo';

interface AuthPageLayoutProps {
  title: string;
  description: string;
  contentClassName?: string;
  children: React.ReactNode;
}

export function AuthPageLayout({
  title,
  description,
  contentClassName = 'max-w-[410px]',
  children,
}: AuthPageLayoutProps) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f1f5f9] p-3 font-sans sm:p-6 lg:p-8">
      <div className="mx-auto grid min-h-[min(760px,calc(100vh-4rem))] w-full max-w-[1440px] overflow-hidden border border-slate-200 bg-white shadow-[0_10px_30px_rgba(0,0,0,0.28)] lg:grid-cols-[1.06fr_0.94fr]">
        <aside className="relative hidden min-h-[640px] overflow-hidden bg-[#eaf3fa] text-[#10243b] lg:flex lg:flex-col lg:justify-between">
          <div
            className="absolute inset-0 bg-[radial-gradient(ellipse_at_68%_18%,rgba(59,130,246,0.12),transparent_35%),radial-gradient(ellipse_at_20%_75%,rgba(16,185,129,0.1),transparent_42%),linear-gradient(145deg,#f8fbff_0%,#edf5fb_55%,#e7f0f7_100%)]"
            aria-hidden="true"
          />
          <svg
            className="absolute inset-0 h-full w-full opacity-65"
            viewBox="0 0 760 900"
            preserveAspectRatio="xMidYMid slice"
            fill="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="auth-ribbon" x1="180" y1="120" x2="590" y2="760" gradientUnits="userSpaceOnUse">
                <stop stopColor="#2563eb" stopOpacity=".28" />
                <stop offset=".48" stopColor="#38bdf8" stopOpacity=".22" />
                <stop offset="1" stopColor="#0f766e" stopOpacity=".3" />
              </linearGradient>
              <linearGradient id="auth-glass" x1="320" y1="210" x2="505" y2="635" gradientUnits="userSpaceOnUse">
                <stop stopColor="#3b82f6" stopOpacity=".25" />
                <stop offset="1" stopColor="#7dd3fc" stopOpacity=".04" />
              </linearGradient>
            </defs>
            <circle cx="558" cy="214" r="172" stroke="#334155" strokeOpacity=".1" />
            <circle cx="558" cy="214" r="224" stroke="#334155" strokeOpacity=".07" />
            <path d="M-70 632C119 507 177 446 321 478c128 29 207 117 473 17" stroke="url(#auth-ribbon)" strokeWidth="2" />
            <path d="M-40 689C153 552 217 529 347 551c137 23 212 101 443 49" stroke="#334155" strokeOpacity=".13" />
            <path d="M354 180c-72 85-82 148-13 226 71 80 70 127 4 218-48 65-42 118 14 170" stroke="url(#auth-glass)" strokeWidth="24" strokeLinecap="round" />
            <path d="M416 184c72 86 82 149 13 226-70 80-69 127-3 218 48 65 42 118-14 170" stroke="url(#auth-ribbon)" strokeWidth="14" strokeLinecap="round" />
            <path d="M384 184c0 65-28 109-82 147-50 35-54 76-5 116 49 39 61 74 35 123-27 49-18 91 28 126 36 27 48 53 39 88" stroke="#334155" strokeOpacity=".23" strokeWidth="2" />
            <path d="M384 184c0 65 28 109 82 147 50 35 54 76 5 116-49 39-61 74-35 123 27 49 18 91-28 126-36 27-48 53-39 88" stroke="#334155" strokeOpacity=".16" strokeWidth="2" />
            <circle cx="300" cy="348" r="13" fill="#0f766e" fillOpacity=".6" />
            <circle cx="488" cy="397" r="8" fill="#2563eb" fillOpacity=".55" />
            <circle cx="454" cy="652" r="17" stroke="#2563eb" strokeOpacity=".35" strokeWidth="2" />
            <circle cx="454" cy="652" r="7" fill="#93c5fd" fillOpacity=".55" />
            <path d="m552 347 29 16v33l-29 17-29-17v-33l29-16Z" fill="#1e3a5f" fillOpacity=".06" stroke="#334155" strokeOpacity=".25" />
            <path d="m552 347 29 49-29 17v-66Z" fill="#3b82f6" fillOpacity=".16" />
            <circle cx="221" cy="278" r="3" fill="#334155" fillOpacity=".55" />
            <circle cx="601" cy="536" r="3" fill="#334155" fillOpacity=".45" />
            <circle cx="255" cy="714" r="2" fill="#334155" fillOpacity=".5" />
          </svg>
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#e6eef7]/70 via-transparent to-white/30"
            aria-hidden="true"
          />

          <div className="relative z-10 px-10 pt-10 xl:px-14 xl:pt-12">
            <DbuLogo className="h-[92px] w-[124px] object-contain" />
          </div>

          <div className="relative z-10 max-w-2xl px-10 pb-16 xl:px-14 xl:pb-20">
            <h2 className="font-sans text-5xl font-bold leading-[1.05] tracking-tight text-[#10243b] xl:text-6xl">
              Your voice.
              <br />
              <span className="font-bold not-italic text-[#2563eb]">Your progress.</span>
            </h2>
            <p className="mt-5 max-w-lg text-base leading-7 text-slate-600">
              {description}
            </p>
          </div>
        </aside>

        <section className="auth-panel flex items-center justify-center px-6 py-10 sm:px-12 lg:px-10 xl:px-16">
          <div className={`w-full ${contentClassName}`}>
            <div className="mb-8">
              <DbuLogo priority={false} className="mb-6 h-[68px] w-[92px] lg:hidden" />
              <h1 className="font-sans text-4xl font-bold tracking-tighter text-[#10243b] sm:text-[2.75rem]">
                {title}
              </h1>
            </div>
            {children}
          </div>
        </section>
      </div>
    </div>
  );
}
