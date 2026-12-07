import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Building2, ShieldCheck } from "lucide-react";

type AdminSection = "general" | "hotel";

type AdminPageHeaderProps = {
  section: AdminSection;
  title: string;
  description: string;
  eyebrow?: string;
  showGeneral?: boolean;
  actions?: ReactNode;
};

const navClass = (active: boolean) =>
  "inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold transition " +
  (active
    ? "bg-primary text-primary-foreground shadow-soft"
    : "border border-border/70 bg-card/75 text-muted-foreground hover:bg-card hover:text-foreground");

export function AdminPageHeader({
  section,
  title,
  description,
  eyebrow = "LUV CONECT · Área de gestão",
  showGeneral = false,
  actions,
}: AdminPageHeaderProps) {
  return (
    <header className="relative isolate overflow-hidden rounded-[2rem] border bg-hero p-5 shadow-soft sm:p-7 lg:p-8">
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="max-w-2xl">
          <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-primary">{eyebrow}</p>
          <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
            {title}
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            {description}
          </p>
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
      </div>
      <nav aria-label="Navegação da administração" className="relative mt-6 flex flex-wrap gap-2 border-t border-border/70 pt-4">
        {showGeneral ? (
          <Link to="/admin/geral" className={navClass(section === "general")}>
            <ShieldCheck className="size-4" />
            Administração geral
          </Link>
        ) : null}
        <Link to="/admin/hotel" className={navClass(section === "hotel")}>
          <Building2 className="size-4" />
          Gestão de hotéis
        </Link>
      </nav>
    </header>
  );
}
