import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { unzipSync, zipSync } from "fflate";
import { folderFor, nameDate, uniquer } from "../../src/tools/photos/dates";
import { organize } from "../../src/tools/photos/engine";

describe("dates from file names", () => {
  it("reads camera, WhatsApp, Pixel and screenshot names", () => {
    expect(nameDate("IMG_20261105_143201.jpg")).toEqual(new Date(2026, 10, 5, 14, 32, 1));
    expect(nameDate("IMG-20261105-WA0012.jpg")).toEqual(new Date(2026, 10, 5));
    expect(nameDate("PXL_20250210_081530123.jpg")).toEqual(new Date(2025, 1, 10, 8, 15, 30));
    expect(nameDate("Screenshot_2024-03-07-22-10-05.png")).toEqual(new Date(2024, 2, 7, 22, 10, 5));
    expect(nameDate("VID_20231231_235959.mp4")).toEqual(new Date(2023, 11, 31, 23, 59, 59));
  });
  it("ignores things that only look like dates", () => {
    expect(nameDate("IMG_1234.jpg")).toBeNull();
    expect(nameDate("photo_20261340.jpg")).toBeNull(); // month 13
    expect(nameDate("IMG_20260231_000000.jpg")).toBeNull(); // Feb 31
    expect(nameDate("IMG_20991105_120000.jpg")).toBeNull(); // future
  });
});

describe("folders and names", () => {
  const d = new Date(2026, 10, 29, 14, 32, 5);
  it("builds Arabic month folders", () => {
    expect(folderFor(d, "month")).toBe("2026/11 نوفمبر");
    expect(folderFor(d, "year")).toBe("2026");
    expect(folderFor(d, "day")).toBe("2026/11 نوفمبر/2026-11-29");
    expect(folderFor(null, "month")).toBe("من غير تاريخ");
  });
  it("never overwrites two photos taken the same second", () => {
    const u = uniquer();
    expect(u("2026", "a", ".jpg")).toBe("2026/a.jpg");
    expect(u("2026", "a", ".jpg")).toBe("2026/a (2).jpg");
    expect(u("2026", "A", ".JPG".toLowerCase())).toBe("2026/A (3).jpg");
  });
});

async function jpeg(color: string, exifDate?: string) {
  let img = sharp({ create: { width: 40, height: 30, channels: 3, background: color } }).jpeg();
  if (exifDate) img = img.withExif({ IFD2: { DateTimeOriginal: exifDate } });
  return new Uint8Array(await img.toBuffer());
}

describe("organize (end to end, streaming zip in and out)", () => {
  it("sorts by EXIF, then file name, removes duplicates and junk", async () => {
    const withExif = await jpeg("#ff0000", "2025:03:14 09:26:53");
    const zip = zipSync({
      "trip/random-name.jpg": withExif,
      "trip/copy-of-same.jpg": withExif, // exact duplicate
      "trip/IMG_20261105_143201.jpg": await jpeg("#00ff00"),
      "__MACOSX/trip/._random-name.jpg": new Uint8Array([1, 2, 3]),
      "trip/notes.txt": new TextEncoder().encode("hello"),
    });
    const direct = new File([await jpeg("#0000ff")], "IMG-20240101-WA0001.jpg", { type: "image/jpeg", lastModified: Date.now() });
    const zipFile = new File([zip], "photos.zip", { type: "application/zip" });

    const res = await organize([zipFile, direct], { split: "month", dedupe: true, videos: true }, () => {});
    expect(res.photos).toBe(3);
    expect(res.dupes).toBe(1);
    expect(res.noDate).toBe(0);

    const out = unzipSync(new Uint8Array(await res.blob.arrayBuffer()));
    const names = Object.keys(out).sort();
    expect(names).toEqual(["2024/01 يناير/2024-01-01 00.00.00.jpg", "2025/03 مارس/2025-03-14 09.26.53.jpg", "2026/11 نوفمبر/2026-11-05 14.32.01.jpg"]);
    expect(res.folders.map(([f]) => f)).toEqual(["2024/01 يناير", "2025/03 مارس", "2026/11 نوفمبر"]);
  });
});
