import { describe, expect, it } from "vitest";
import { safeNext } from "../safe-next";

describe("safeNext", () => {
  it("يقبل المسارات الداخلية", () => {
    expect(safeNext("/teachers")).toBe("/teachers");
    expect(safeNext("/loads?stage=1")).toBe("/loads?stage=1");
  });
  it("يرفض إعادة التوجيه إلى موقع خارجي", () => {
    for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com", "evil.com", "", undefined, null]) expect(safeNext(bad)).toBe("/");
  });
});
