import { describe, expect, it } from "vitest";
import { formatMZN, formatMZNCompact } from "./format";

describe("formatMZN", () => {
  it("formata valores em meticais com agrupamento e até duas casas decimais", () => {
    expect(formatMZN(6500)).toBe("MZN\u00a06.500");
    expect(formatMZN(1250.5)).toBe("MZN\u00a01.250,5");
    expect(formatMZN(12.34)).toBe("MZN\u00a012,34");
  });

  it("representa valores ausentes ou não finitos com travessão", () => {
    expect(formatMZN(null)).toBe("—");
    expect(formatMZN(undefined)).toBe("—");
    expect(formatMZN(Number.NaN)).toBe("—");
    expect(formatMZN(Number.POSITIVE_INFINITY)).toBe("—");
  });
});

describe("formatMZNCompact", () => {
  it("mantém valores abaixo de mil sem abreviar", () => {
    expect(formatMZNCompact(850)).toBe("MZN\u00a0850");
  });

  it("abrevia milhares e arredonda a uma casa decimal", () => {
    expect(formatMZNCompact(6500)).toBe("MZN\u00a06.5k");
    expect(formatMZNCompact(6000)).toBe("MZN\u00a06k");
  });

  it("representa valores ausentes ou não finitos com travessão", () => {
    expect(formatMZNCompact(null)).toBe("—");
    expect(formatMZNCompact(Number.NaN)).toBe("—");
  });
});
