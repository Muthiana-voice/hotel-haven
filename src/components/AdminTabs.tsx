import { useEffect, useRef } from "react";
import { ADMIN_TABS, adminPanelId, adminTabId, nextAdminTab, type AdminTab } from "@/lib/admin-tabs";

type AdminTabsProps = { active: AdminTab; onChange: (tab: AdminTab) => void; badges?: Partial<Record<AdminTab, number>> };

/** Barra de abas que fica colada ao topo e desliza na horizontal em telemóvel. Os painéis de administração não têm o cabeçalho público do site, por isso não há desvio no topo. */
export function AdminTabs({ active, onChange, badges = {} }: AdminTabsProps) {
  const listRef = useRef<HTMLDivElement>(null);

  // Em telemóvel, a aba activa fica sempre visível na barra.
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>("[aria-selected='true']")?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [active]);

  return (
    <div className="sticky top-0 z-30 -mx-4 border-b bg-background/95 px-4 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
      <div
        ref={listRef}
        role="tablist"
        aria-label="Secções da administração"
        className="flex gap-2 overflow-x-auto py-2.5"
        onKeyDown={(event) => {
          const next = nextAdminTab(active, event.key);
          if (!next) return;
          event.preventDefault();
          onChange(next);
          requestAnimationFrame(() => document.getElementById(adminTabId(next))?.focus());
        }}
      >
        {ADMIN_TABS.map((tab) => {
          const selected = tab.id === active;
          const badge = badges[tab.id];
          return (
            <button
              key={tab.id}
              id={adminTabId(tab.id)}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={adminPanelId(tab.id)}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(tab.id)}
              className={
                "inline-flex h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 " +
                (selected ? "border-primary bg-primary text-primary-foreground shadow-soft" : "bg-card text-muted-foreground hover:border-primary/40 hover:text-primary")
              }
            >
              {tab.label}
              {badge ? <span className={"grid min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-extrabold " + (selected ? "bg-white/25" : "bg-primary/10 text-primary")}>{badge}</span> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
