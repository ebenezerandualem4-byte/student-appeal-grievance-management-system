import { Mail, MapPin } from 'lucide-react';

export function TopInfoBar() {
  return (
    <div className="bg-brand-header text-xs text-on-brand">
      <div className="mx-auto flex max-w-screen-2xl flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-2 sm:px-6 lg:px-8">
        <span className="inline-flex items-center gap-1.5">
          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
          Debre Berhan, Amhara, Ethiopia
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Mail className="h-3.5 w-3.5" aria-hidden="true" />
          FPR@dbu.edu.et
        </span>
      </div>
    </div>
  );
}
