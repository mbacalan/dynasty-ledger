import { describe, expect, it } from "vite-plus/test";
import { dialogNames } from "./names.ts";

const named = (...paths: string[]) => {
  const names = dialogNames(
    paths.map((path, i) => ({ id: String(i), path, type: "Common", category: "dlc4" })),
    () => "DLC 4",
  );
  return paths.map((_, i) => names.get(String(i)));
};

describe("dialogNames", () => {
  it("drops area codes and names the place when one word is left", () => {
    expect(named("World/Dialogs/Ch1/LowerTunnels/LT_Beggars_dialogue")).toEqual([
      "Beggars (Lower Tunnels)",
    ]);
  });

  it("drops DLC 4's number, map and event codes", () => {
    expect(
      named(
        "DLC/DLC4/Narrative/ProcessionalMap_Prompts/Events/DLC4_PGM_EE_Idira/DLC4_PGM_EE_Idira_prompt",
        "DLC/DLC4/Narrative/InquisitorialShip_Prison/PR_AfterPrison_promt/PR_AfterPrison_promt",
      ),
    ).toEqual(["Idira prompt", "After Prison prompt"]);
  });

  it("looks past a folder named after the dialog for the place", () => {
    expect(
      named("DLC/DLC4/Narrative/ArkExtremis/AE_Lexmechanic_dialogue/AE_Lexmechanic_dialogue"),
    ).toEqual(["Lexmechanic (Ark Extremis)"]);
  });
});
