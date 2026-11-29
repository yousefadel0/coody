import { describe, expect, it } from "vitest";
import { zipSync, strToU8 } from "fflate";
import { computeStats, maskPhone, parseChat } from "../../src/tools/whatsapp/parse";
import { analyze } from "../../src/tools/whatsapp/engine";
import { android12us, android24, arabic, ios } from "../fixtures/whatsapp";

const by = (stats: ReturnType<typeof computeStats>, name: string) => stats.people.find((p) => p.name === name)!;

describe("WhatsApp parser", () => {
  it("Android 24h: senders, multi-line, media, deleted, system events", () => {
    const chat = parseChat(android24);
    expect(chat.order).toBe("DMY");
    expect(chat.messages.map((m) => m.who)).toEqual(["Ahmed", "Sara", "Sara", "Sara", "Ahmed", "Ahmed"]);
    expect(chat.messages[1].text).toBe("Hi!\nhow are you all?");
    expect(chat.messages[2].kind).toBe("media");
    expect(chat.messages[4].kind).toBe("deleted");
    expect(chat.messages[0].t).toEqual(new Date(2026, 10, 29, 14, 35));
    const kinds = chat.events.map((e) => e.kind);
    expect(kinds).toEqual(["other", "other", "added", "joined", "left", "other"]);
    expect(chat.events[2].targets).toEqual(["Sara", "Mona", "Karim"]);
    expect(chat.events[3].actor).toBe("Omar"); // "~ Omar" cleaned
  });

  it("Android 12h US: month-first dates and AM/PM", () => {
    const chat = parseChat(android12us);
    expect(chat.order).toBe("MDY");
    expect(chat.messages[1].t).toEqual(new Date(2026, 10, 29, 23, 5));
    expect(chat.messages[2].t).toEqual(new Date(2026, 11, 13, 0, 10));
    expect(chat.messages[3].t.getHours()).toBe(12);
  });

  it("iPhone: brackets, LRM system lines, media, multi-line", () => {
    const chat = parseChat(ios);
    expect(chat.messages.map((m) => [m.who, m.kind])).toEqual([
      ["Ahmed", "text"],
      ["Sara", "media"],
      ["Sara", "text"],
      ["Ahmed", "deleted"],
    ]);
    expect(chat.messages[2].text).toBe("late night\nmessage continues here");
    expect(chat.messages[2].t).toEqual(new Date(2026, 10, 30, 0, 10, 0));
    expect(chat.events.find((e) => e.kind === "added")?.targets).toEqual(["Sara", "Karim"]);
  });

  it("Arabic locale: Arabic digits, ص/م, Arabic system & media lines", () => {
    const chat = parseChat(arabic);
    expect(chat.messages.map((m) => [m.who, m.kind])).toEqual([
      ["أحمد", "text"],
      ["سارة", "media"],
      ["سارة", "text"],
      ["أحمد", "deleted"],
      ["سارة", "media"],
    ]);
    expect(chat.messages[0].t).toEqual(new Date(2026, 10, 29, 14, 32));
    expect(chat.messages[2].t).toEqual(new Date(2026, 10, 30, 1, 0));
    expect(chat.messages[4].t.getHours()).toBe(12);
    expect(chat.events.map((e) => e.kind)).toEqual(["added", "joined"]);
    expect(chat.events[0].targets).toEqual(["منى"]);
    expect(chat.events[1].actor).toBe("+20 10 1234 5678");
  });
});

describe("WhatsApp stats", () => {
  it("awards: talker, ghosts (joined but silent), owl, photographer, deleter, emoji", () => {
    const s = computeStats(parseChat(android24));
    expect(s.total).toBe(6);
    expect(s.ghosts.sort()).toEqual(["Karim", "Omar"]); // Mona left, so she's not a ghost
    const award = (id: string) => s.awards.find((a) => a.id === id);
    expect(award("talker")).toMatchObject({ value: 3, extra: "50%" });
    expect(award("owl")).toMatchObject({ name: "Sara", value: 2 });
    expect(award("photographer")).toMatchObject({ name: "Sara", value: 1 });
    expect(award("deleter")).toMatchObject({ name: "Ahmed", value: 1 });
    expect(award("emoji")?.extra).toContain("😂");
    expect(by(s, "Sara").night).toBe(2);
    expect(s.silent).toEqual({ name: "Sara", days: 14 }); // last spoke 30/11, chat ends 14/12
    expect(s.hours[14]).toBe(2);
  });

  it("masks phone numbers but leaves names alone", () => {
    expect(maskPhone("+20 10 1234 5678")).toBe("+20 10 •••• 5678");
    expect(maskPhone("+201012345678")).toBe("+2010 •••• 5678");
    expect(maskPhone("أحمد")).toBe("أحمد");
    expect(maskPhone("Sara 2")).toBe("Sara 2");
  });

  it("reads the iPhone zip (_chat.txt) and rejects files with no chat", async () => {
    const zip = zipSync({ "_chat.txt": strToU8(ios), "IMG-001.jpg": new Uint8Array([1, 2, 3]) });
    const res = await analyze(new File([zip], "WhatsApp Chat - Shella.zip"));
    expect(res.total).toBe(4);
    await expect(analyze(new File(["just some notes"], "notes.txt"))).rejects.toThrow("no-messages");
  });
});
