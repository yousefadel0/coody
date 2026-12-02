// Reads the export and builds the year in review (runs in a Web Worker).
import { readChatText } from "../whatsapp/engine";
import { parseChat } from "../whatsapp/parse";
import { computeWrapped, demoChatText, type Wrapped } from "./wrapped";

export async function wrapFile(file: File): Promise<Wrapped> {
  const w = computeWrapped(parseChat(await readChatText(file)));
  if (!w) throw new Error("no-messages");
  return w;
}
export async function wrapDemo(): Promise<Wrapped> {
  return computeWrapped(parseChat(demoChatText()))!;
}
