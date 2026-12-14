import { Mail, MapPin } from 'lucide-react';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

export function TopInfoBar() {
  return (
    <div className="bg-brand-header text-xs text-on-brand">
      <div className="mx-auto flex min-h-11 max-w-screen-2xl items-center justify-between gap-4 px-4 py-0 sm:px-6 lg:px-8">
        <span className="hidden text-[11px] font-semibold uppercase tracking-[0.14em] text-on-brand/70 sm:inline-flex">
          College of Computing
        </span>
        <div className="ml-auto flex items-center gap-2 text-[11px] font-medium sm:gap-4">
          <span className="hidden items-center gap-1.5 sm:inline-flex">
            <MapPin className="h-3.5 w-3.5 text-gold-500" aria-hidden="true" />
            Debre Berhan, Amhara, Ethiopia
          </span>
          <span className="hidden text-on-brand/30 sm:inline" aria-hidden="true">|</span>
          <span className="inline-flex items-center gap-1.5">
            <Mail className="h-3.5 w-3.5 text-gold-500" aria-hidden="true" />
            FPR@dbu.edu.et
          </span>
          <span className="text-on-brand/30" aria-hidden="true">|</span>
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/20 bg-white/10">
            <ThemeToggle />
          </div>
        </div>
      </div>
    </div>
  );
}
