import { cn } from "../../lib/utils";

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-bold tracking-tight", className)}>
      <svg viewBox="0 0 28 28" className="size-[1.35em]" aria-hidden="true">
        <circle cx="13" cy="15" r="8.5" fill="none" stroke="currentColor" strokeWidth="3" />
        <circle cx="22" cy="6" r="3" className="fill-primary" />
      </svg>
      <span className="text-[1.15em] leading-none">orbitly</span>
    </span>
  );
}
