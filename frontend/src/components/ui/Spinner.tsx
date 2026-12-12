import { Loader2 } from "lucide-react";

export function Spinner({ size = 16 }: { size?: number }) {
  return <Loader2 size={size} className="animate-spin" aria-hidden="true" />;
}

export function FullPageLoader({ label = "Loading…" }: { label?: string }) {
  return (
    <div role="status" className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-slate-600">
      <Spinner size={28} />
      <span className="text-sm">{label}</span>
    </div>
  );
}