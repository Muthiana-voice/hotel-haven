import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

type Row = {
  id: string;
  name: string;
  city: string;
  province: string | null;
  image_url: string | null;
  hero_featured: boolean;
  hero_order: number | null;
};

export const HERO_MAX = 10;
export const HERO_MIN_RECOMMENDED = 5;

// As colunas hero_featured e hero_order ainda não estão nos tipos gerados do Supabase.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const hotelsTable = () => (supabase as any).from("hotels");

// Escolha das fotos do cartão de destaque da página inicial (apenas super_admin; a base de dados valida).
export function HeroPhotosPanel({ id }: { id?: string }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    const { data, error } = await hotelsTable()
      .select("id,name,city,province,image_url,hero_featured,hero_order")
      .eq("approved", true)
      .eq("paused", false)
      .not("image_url", "is", null)
      .order("name");
    if (error) throw new Error(error.message);
    setRows((data ?? []) as Row[]);
  }, []);

  useEffect(() => {
    load()
      .catch((e) => toast.error(e instanceof Error ? e.message : "Não foi possível carregar as fotos de destaque."))
      .finally(() => setLoading(false));
  }, [load]);

  const selected = useMemo(
    () => rows.filter((r) => r.hero_featured).sort((a, b) => (a.hero_order ?? 999) - (b.hero_order ?? 999)),
    [rows],
  );

  async function save(ops: { id: string; hero_featured: boolean; hero_order: number | null }[]) {
    for (const op of ops) {
      const { error } = await hotelsTable().update({ hero_featured: op.hero_featured, hero_order: op.hero_order }).eq("id", op.id);
      if (error) throw new Error(error.message);
    }
    await load();
  }

  async function toggle(row: Row) {
    if (!row.hero_featured && selected.length >= HERO_MAX) {
      toast.error("O máximo é " + HERO_MAX + " fotos no cartão de destaque.");
      return;
    }
    setBusy(row.id);
    try {
      if (row.hero_featured) {
        const rest = selected.filter((s) => s.id !== row.id);
        await save([
          { id: row.id, hero_featured: false, hero_order: null },
          ...rest.map((s, index) => ({ id: s.id, hero_featured: true, hero_order: index + 1 })),
        ]);
      } else {
        await save([{ id: row.id, hero_featured: true, hero_order: selected.length + 1 }]);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível guardar.");
    } finally {
      setBusy("");
    }
  }

  async function move(row: Row, direction: -1 | 1) {
    const index = selected.findIndex((s) => s.id === row.id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= selected.length) return;
    const next = [...selected];
    [next[index], next[target]] = [next[target]!, next[index]!];
    setBusy(row.id);
    try {
      await save(next.map((s, i) => ({ id: s.id, hero_featured: true, hero_order: i + 1 })));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível reordenar.");
    } finally {
      setBusy("");
    }
  }

  return (
    <section id={id} className="scroll-mt-24 rounded-3xl border bg-card p-5 shadow-soft sm:p-7">
      <p className="text-xs font-bold uppercase tracking-wider text-primary">Página inicial</p>
      <h2 className="mt-1 text-xl font-extrabold">Fotos do cartão de destaque</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Escolha os hotéis cujas fotos aparecem no cartão principal (recomendado: pelo menos {HERO_MIN_RECOMMENDED}, no máximo {HERO_MAX}). Sem escolha, o site usa as fotos de alguns hotéis automaticamente.
      </p>

      {loading ? (
        <div className="grid place-items-center py-10"><Loader2 className="animate-spin" /></div>
      ) : (
        <>
          <div className="mt-4 rounded-2xl border bg-muted/30 p-3">
            <h3 className="text-sm font-semibold">
              Escolhidas ({selected.length}/{HERO_MAX})
              {selected.length > 0 && selected.length < HERO_MIN_RECOMMENDED ? " · faltam " + (HERO_MIN_RECOMMENDED - selected.length) + " para o recomendado" : ""}
            </h3>
            {selected.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">Nenhuma foto escolhida: o cartão usa a seleção automática.</p>
            ) : (
              <ol className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {selected.map((row, index) => (
                  <li key={row.id} className="flex items-center gap-2 rounded-xl border bg-card p-2">
                    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{index + 1}</span>
                    <img src={row.image_url ?? ""} alt="" className="size-12 shrink-0 rounded-lg object-cover" />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{row.name}</span>
                    <button type="button" aria-label="Subir" disabled={busy === row.id || index === 0} onClick={() => void move(row, -1)} className="grid size-8 place-items-center rounded-full border hover:bg-muted disabled:opacity-30"><ArrowUp className="size-4" /></button>
                    <button type="button" aria-label="Descer" disabled={busy === row.id || index === selected.length - 1} onClick={() => void move(row, 1)} className="grid size-8 place-items-center rounded-full border hover:bg-muted disabled:opacity-30"><ArrowDown className="size-4" /></button>
                  </li>
                ))}
              </ol>
            )}
          </div>

          <h3 className="mt-5 text-sm font-semibold">Hotéis disponíveis</h3>
          <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {rows.map((row) => (
              <button
                key={row.id}
                type="button"
                aria-pressed={row.hero_featured}
                disabled={busy === row.id}
                onClick={() => void toggle(row)}
                className={cn("group relative overflow-hidden rounded-2xl border text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", row.hero_featured ? "border-primary ring-2 ring-primary" : "hover:border-primary/40")}
              >
                <img src={row.image_url ?? ""} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />
                {row.hero_featured && <span className="absolute right-2 top-2 grid size-7 place-items-center rounded-full bg-primary text-primary-foreground shadow"><Check className="size-4" /></span>}
                <span className="block p-2">
                  <span className="block truncate text-sm font-semibold">{row.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{[row.province, row.city].filter(Boolean).join(" · ")}</span>
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
