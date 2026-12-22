import { cn } from "cn";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-7 shrink-0", className)} aria-hidden="true">
      <rect width="32" height="32" rx="7" fill="#17392e" />
      <rect x="0.5" y="0.5" width="31" height="31" rx="6.5" fill="none" stroke="#ffffff" strokeOpacity="0.14" />
      <path d="M7 9.5h11M7 16h18M7 22.5h7" stroke="#eef6f2" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="23.5" cy="9.5" r="1.9" fill="#f3b63f" />
      <circle cx="19.5" cy="22.5" r="1.9" fill="#f3b63f" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 text-[1.05rem] font-semibold tracking-tight", className)}>
      <LogoMark />
      StockDesk
    </span>
  );
}
