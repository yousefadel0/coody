import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { PDFDocument } from "pdf-lib";
import { buildPdf } from "../../src/tools/pdf/engine";

async function jpeg(w: number, h: number) {
  const buf = await sharp({ create: { width: w, height: h, channels: 3, background: "#f4efe4" } }).jpeg().toBuffer();
  return new Uint8Array(buf);
}

describe("hand-written PDF writer", () => {
  it("produces a valid PDF that a real parser can open, one page per photo", async () => {
    const a4 = { pw: 595.28, ph: 841.89, x: 18, y: 18, dw: 559.28, dh: 805.89 };
    const pages = [
      { jpg: await jpeg(300, 400), w: 300, h: 400, ...a4 },
      { jpg: await jpeg(400, 300), w: 400, h: 300, pw: 841.89, ph: 595.28, x: 18, y: 18, dw: 805.89, dh: 559.28 },
      { jpg: await jpeg(120, 160), w: 120, h: 160, ...a4 },
    ];
    const blob = buildPdf(pages);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect(new TextDecoder().decode(bytes.slice(0, 8))).toBe("%PDF-1.4");

    const doc = await PDFDocument.load(bytes, { throwOnInvalidObject: true });
    expect(doc.getPageCount()).toBe(3);
    const [p1, p2] = doc.getPages();
    expect(Math.round(p1.getWidth())).toBe(595); // A4 portrait
    expect(Math.round(p2.getWidth())).toBe(842); // A4 landscape for a wide photo
  });

  it("xref offsets point at the right objects", async () => {
    const blob = buildPdf([{ jpg: await jpeg(50, 50), w: 50, h: 50, pw: 100, ph: 100, x: 0, y: 0, dw: 100, dh: 100 }]);
    const text = new TextDecoder("latin1").decode(new Uint8Array(await blob.arrayBuffer()));
    const xrefAt = Number(text.match(/startxref\n(\d+)/)![1]);
    expect(text.slice(xrefAt, xrefAt + 4)).toBe("xref");
    const offsets = [...text.slice(xrefAt).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
    offsets.forEach((off, i) => expect(text.startsWith(`${i + 1} 0 obj\n`, off)).toBe(true));
  });
});
