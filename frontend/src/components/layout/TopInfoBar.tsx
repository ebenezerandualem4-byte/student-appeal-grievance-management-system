import { Mail, MapPin } from 'lucide-react';

export function TopInfoBar() {
  return (
    <div className="bg-brand-header text-xs text-on-brand">
      <div className="flex min-h-11 w-full items-center justify-between gap-4 px-4 py-0 sm:px-6 lg:px-8">
        <span className="hidden self-stretch items-center text-xs font-semibold uppercase tracking-[0.14em] text-on-brand/70 sm:inline-flex">
          College of Computing
        </span>
        <div className="ml-auto flex items-center justify-end gap-2 self-stretch text-xs font-medium sm:gap-4">
          <span className="hidden items-center gap-1.5 sm:inline-flex">
            <MapPin className="h-3.5 w-3.5 text-gold-500" aria-hidden="true" />
            Debre Berhan, Amhara, Ethiopia
          </span>
          <span className="hidden text-on-brand/30 sm:inline" aria-hidden="true">|</span>
          <span className="inline-flex items-center gap-1.5">
            <Mail className="h-3.5 w-3.5 text-gold-500" aria-hidden="true" />
            FPR@dbu.edu.et
          </span>
        </div>
      </div>
    </div>
  );
}
