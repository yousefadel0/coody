// Reads the export (.txt, or the .zip iPhone/Android give you), parses and computes the stats.
import { unzipSync } from "fflate";
import { computeStats, parseChat, type Stats } from "./parse";

export async function analyze(file: File): Promise<Stats & { order: string }> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let text: string;
  if (/\.zip$/i.test(file.name) || (bytes[0] === 0x50 && bytes[1] === 0x4b)) {
    // only inflate the chat text, never the media
    const files = unzipSync(bytes, { filter: (f) => /\.txt$/i.test(f.name) && !f.name.includes("__MACOSX") });
    const names = Object.keys(files);
    if (!names.length) throw new Error("no-chat");
    const pick = names.find((n) => /_chat\.txt$/i.test(n)) ?? names.sort((a, b) => files[b].length - files[a].length)[0];
    text = new TextDecoder().decode(files[pick]);
  } else text = new TextDecoder().decode(bytes);
  const chat = parseChat(text);
  if (!chat.messages.length) throw new Error("no-messages");
  return { ...computeStats(chat), order: chat.order };
}
