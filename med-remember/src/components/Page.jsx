import { useRouter } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";

export default function Page({ title, subtitle, back, actions, children }) {
  const router = useRouter();
  return (
    <main className="mx-auto w-full max-w-2xl px-4 pb-28 pt-4">
      <header className="mb-4 flex items-start gap-2">
        {back && (
          <button type="button" onClick={() => router.history.back()} className="-ml-2 flex h-12 w-12 items-center justify-center rounded-full hover:bg-secondary" aria-label="返回">
            <ChevronLeft className="h-7 w-7" />
          </button>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold leading-tight text-foreground">{title}</h1>
          {subtitle && <p className="mt-1 text-base text-muted-foreground">{subtitle}</p>}
        </div>
        {actions}
      </header>
      {children}
    </main>
  );
}

export function Card({ className = "", children, ...rest }) {
  return <section className={`rounded-2xl border border-border/80 bg-card p-5 shadow-card ${className}`} {...rest}>{children}</section>;
}
