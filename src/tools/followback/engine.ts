import { unzipSync } from "fflate";
import { BrokenFile, classify, collect, compare, type Comparison, type IgData } from "./parse";

export type FollowResult = { data: IgData; cmp: Comparison };

/** Accepts the Instagram ZIP and/or loose JSON/HTML files. Only the follow files are ever inflated. */
export async function analyzeFollow(files: File[]): Promise<FollowResult> {
  const texts: { path: string; text: string }[] = [];
  const dec = new TextDecoder();
  for (const f of files) {
    const bytes = new Uint8Array(await f.arrayBuffer());
    if (/\.zip$/i.test(f.name) || (bytes[0] === 0x50 && bytes[1] === 0x4b)) {
      let entries: Record<string, Uint8Array>;
      try {
        entries = unzipSync(bytes, { filter: (e) => classify(e.name) !== null });
      } catch {
        throw new Error("broken");
      }
      for (const [path, data] of Object.entries(entries)) texts.push({ path, text: dec.decode(data) });
    } else texts.push({ path: f.name, text: dec.decode(bytes) });
  }
  let data: IgData;
  try {
    data = collect(texts);
  } catch (e) {
    if (e instanceof BrokenFile) throw new Error("broken");
    throw e;
  }
  if (!data.followers.length && !data.following.length) throw new Error("none");
  return { data, cmp: compare(data) };
}
