import { ImageIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { optimizeImageUrl } from "@/lib/images";

/**
 * `width` é a largura (em píxeis) de que o ecrã precisa; as fotos do Unsplash são pedidas
 * já nesse tamanho. `eager` serve para a foto grande no topo da página (não carrega "à preguiça").
 */
export function ImagePlaceholder({ src, alt, className, width = 800, eager = false }: { src?: string | null | undefined; alt: string; className?: string; width?: number; eager?: boolean }) {
  const optimized = optimizeImageUrl(src, width);
  if (optimized) return <img src={optimized} alt={alt} loading={eager ? "eager" : "lazy"} decoding="async" className={cn("object-cover", className)} />;
  return (
    <div className={cn("grid place-items-center bg-muted text-muted-foreground", className)} aria-label={alt}>
      <ImageIcon className="size-8" />
    </div>
  );
}
