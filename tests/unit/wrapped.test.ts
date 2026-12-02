import { describe, expect, it } from "vitest";
import { parseChat } from "../../src/tools/whatsapp/parse";
import { computeWrapped, demoChatText, normWord } from "../../src/tools/wrapped/wrapped";

const chat = (lines: string[]) => parseChat(lines.join("\n"));

describe("جروبك رابد", () => {
  it("counts laughs however they're written, and never picks filler words", () => {
    expect(normWord("هههههههه")).toBe("هههه");
    expect(normWord("hahaha")).toBe("هههه");
    expect(normWord("أحلووووو")).toBe("احلوو");
    const w = computeWrapped(
      chat([
        "1/8/2026, 10:00 - أحمد: هههههه يا عم بجد",
        "1/8/2026, 10:01 - منة: ههههه في بجد 😂",
        "1/8/2026, 02:30 - كريم: بجد حد صاحي",
        "2/8/2026, 11:00 - أحمد: <Media omitted>",
      ]),
      new Date(2026, 11, 2),
    )!;
    expect(w.year).toBe(2026);
    expect(w.total).toBe(4);
    expect(w.topWords[0]).toEqual({ word: "بجد", count: 3 });
    expect(w.laughs).toBe(3); // two "ههه" words + one 😂
    expect(w.owl).toEqual({ name: "كريم", count: 1 });
    expect(w.busiestMonth?.month).toBe(7);
    expect(w.talker?.name).toBe("أحمد");
  });

  it("wraps the latest year the group talked in", () => {
    const w = computeWrapped(chat(["5/3/2025, 10:00 - أحمد: اهلا يا جماعة"]), new Date(2026, 11, 2))!;
    expect(w.year).toBe(2025);
  });

  it("demo group looks like a real, funny group", () => {
    const w = computeWrapped(parseChat(demoChatText(2026)), new Date(2026, 11, 2))!;
    expect(w.total).toBe(4200);
    expect(w.topWords[0].word).not.toBe("هههه");
    expect(w.laughs).toBeGreaterThan(1000);
    expect(w.busiestMonth?.month).toBe(7);
    expect(w.talker?.name).toBe("أحمد");
    expect(w.owl?.name).toBe("كريم");
    expect(w.personality).toBe("laugh");
  });
});
