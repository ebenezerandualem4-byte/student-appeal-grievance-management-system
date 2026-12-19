import Link from 'next/link';
import { ChevronRight } from 'lucide-react';

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export function Breadcrumbs({ items }: { items: BreadcrumbItem[] }) {
  if (items.length === 0) return null;

  return (
    <nav aria-label="Breadcrumb" className="mb-5 min-w-0 overflow-x-auto">
      <ol className="flex min-w-0 flex-wrap items-center gap-x-1 gap-y-2 text-sm text-slate-600">
        {items.map((item, index) => {
          const isCurrent = index === items.length - 1;
          return (
            <li key={`${item.label}-${index}`} className="flex min-w-0 max-w-full items-center gap-1">
              {index > 0 && <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />}
              {isCurrent || !item.href ? (
                <span
                  className="max-w-[min(65vw,24rem)] truncate font-medium text-slate-900"
                  aria-current={isCurrent ? 'page' : undefined}
                  title={item.label}
                >
                  {item.label}
                </span>
              ) : (
                <Link href={item.href} className="max-w-[min(30vw,12rem)] truncate rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 hover:text-brand-700" title={item.label}>
                  {item.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
