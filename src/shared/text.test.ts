import { describe, expect, it } from "vite-plus/test";
import { fillText, plainVariants } from "./text.ts";

describe("plainVariants", () => {
  it("shows both wordings of a passage", () => {
    expect(plainVariants('Your words proved to be {nc|a lie!|true.} Why?"')).toBe(
      'Your words proved to be a lie! / true. Why?"',
    );
  });

  it("brackets a wording whose alternative is nothing", () => {
    expect(plainVariants("the Gateway{nc|, thanks to you|}.")).toBe(
      "the Gateway(, thanks to you).",
    );
    expect(plainVariants("{nc||Wait. }Listen.")).toBe("(Wait. )Listen.");
  });
});

describe("fillText", () => {
  it("fills in the Rogue Trader's name, under either of the game's marks", () => {
    expect(fillText("{name}, or Domin'{rt_name}", "Aldric")).toBe("Aldric, or Domin'Aldric");
  });

  it("picks pronouns by gender, and shows both when it's unknown", () => {
    expect(fillText("{mf|his|her} ship", "A", "Female")).toBe("her ship");
    expect(fillText("{mf|his|her} ship", "A")).toBe("his/her ship");
  });

  it("leaves no wording marks behind", () => {
    expect(fillText("{n}She nods{nc| slowly|}.{/n}", "A")).toBe("She nods( slowly).");
  });
});
