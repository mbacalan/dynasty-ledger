import { describe, expect, it } from "vite-plus/test";
import { fillText, plainVariants, quoted } from "./text.ts";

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

describe("quoted", () => {
  it("doesn't double the marks of a line that is all speech", () => {
    expect(quoted('"I have news of your lord."', 80)).toBe("“I have news of your lord.”");
  });

  it("turns marks inside a line single", () => {
    expect(quoted('She nods. "Good." A pause. "Go."', 80)).toBe(
      "“She nods. 'Good.' A pause. 'Go.'”",
    );
    expect(quoted('"Go." A pause. "Now."', 80)).toBe("“'Go.' A pause. 'Now.'”");
  });

  it("cuts a long line, without a space before the dots", () => {
    expect(quoted("She pulls herself together.", 11)).toBe("“She pulls…”");
  });
});
