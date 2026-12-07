import { describe, expect, it } from "vitest";
import { optimizeImageUrl } from "./images";

describe("optimizeImageUrl", () => {
  it("adiciona parâmetros de optimização às imagens do Unsplash", () => {
    const result = optimizeImageUrl("https://images.unsplash.com/photo-123?fit=crop", 400);
    expect(result).toBeDefined();
    const url = new URL(result!);
    expect(url.searchParams.get("w")).toBe("400");
    expect(url.searchParams.get("auto")).toBe("format");
    expect(url.searchParams.get("q")).toBe("70");
  });

  it("usa a largura por omissão e limita larguras inferiores a 100", () => {
    const defaultWidth = new URL(optimizeImageUrl("https://images.unsplash.com/photo-123")!);
    expect(defaultWidth.searchParams.get("w")).toBe("800");

    const clampedWidth = new URL(
      optimizeImageUrl("https://images.unsplash.com/photo-123", 20)!,
    );
    expect(clampedWidth.searchParams.get("w")).toBe("100");
  });

  it("não altera URLs de outros domínios", () => {
    const url = "https://project.supabase.co/storage/v1/object/public/hotel-images/room.jpg";
    expect(optimizeImageUrl(url, 400)).toBe(url);
  });

  it("devolve o valor original quando a URL é inválida", () => {
    expect(optimizeImageUrl("não-é-um-url")).toBe("não-é-um-url");
  });

  it("devolve undefined quando não existe URL", () => {
    expect(optimizeImageUrl(null)).toBeUndefined();
    expect(optimizeImageUrl(undefined)).toBeUndefined();
    expect(optimizeImageUrl("")).toBeUndefined();
  });
});
