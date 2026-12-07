type AdminSectionNavProps = {
  items: { id: string; label: string }[];
};

export function AdminSectionNav({ items }: AdminSectionNavProps) {
  return (
    <nav
      aria-label="Navegação rápida do painel"
      className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1"
    >
      {items.map((item) => (
        <a
          key={item.id}
          href={"#" + item.id}
          className="inline-flex h-10 shrink-0 items-center rounded-full border bg-card/80 px-4 text-xs font-bold text-muted-foreground shadow-sm transition hover:border-primary/40 hover:bg-primary/5 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
        >
          {item.label}
        </a>
      ))}
    </nav>
  );
}
