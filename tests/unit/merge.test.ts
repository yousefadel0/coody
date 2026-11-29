import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { coerce, decodeText, parseCsv, tidy } from "../../src/tools/merge/table";
import { merge, type MergeLabels } from "../../src/tools/merge/engine";

const L: MergeLabels = {
  sourceCol: "جاي منين",
  sheetMerged: "الدمج",
  sheetSummary: "ملخص",
  summaryFile: "الملف",
  summaryRows: "عدد الصفوف",
  emptyCol: "عمود {n}",
  badType: "نوع مش مدعوم",
  badRead: "مقدرتش أقراه",
};

describe("CSV", () => {
  it("decodes old Arabic Excel CSV (Windows-1256)", () => {
    // "اسم,العمر\nسمر,30" in cp1256
    const bytes = new Uint8Array([0xc7, 0xd3, 0xe3, 0x2c, 0xc7, 0xe1, 0xda, 0xe3, 0xd1, 0x0a, 0xd3, 0xe3, 0xd1, 0x2c, 0x33, 0x30]);
    const text = decodeText(bytes);
    expect(text).toBe("اسم,العمر\nسمر,30");
    expect(parseCsv(text)).toEqual([
      ["اسم", "العمر"],
      ["سمر", 30],
    ]);
  });
  it("sniffs ; delimiters and keeps phone numbers as text", () => {
    expect(parseCsv('name;phone;total\n"Ali; Jr";01012345678;"1,250"\n')).toEqual([
      ["name", "phone", "total"],
      ["Ali; Jr", "01012345678", 1250],
    ]);
  });
  it("turns ISO dates into dates", () => {
    expect(coerce("2026-11-29")).toEqual(new Date(Date.UTC(2026, 10, 29)));
    expect(coerce("29/11/2026")).toBe("29/11/2026"); // ambiguous: left alone
  });
});

describe("header detection", () => {
  it("skips title rows above the table and cleans column names", () => {
    const t = tidy([["تقرير مبيعات نوفمبر"], [null], ["  الاسم ", "المبلغ ", null], ["أحمد", 100, null], ["منى", 250, null]]);
    expect(t?.header).toEqual(["الاسم", "المبلغ"]);
    expect(t?.data).toEqual([
      ["أحمد", 100],
      ["منى", 250],
    ]);
    expect(t?.headerRow).toBe(2);
  });
});

function xlsxFile(name: string, sheets: Record<string, unknown[][]>, dateCells: string[] = []) {
  const wb = XLSX.utils.book_new();
  for (const [sn, rows] of Object.entries(sheets)) {
    const ws = XLSX.utils.aoa_to_sheet(rows);
    for (const ref of dateCells) if (ws[ref]) ws[ref].z = "yyyy-mm-dd";
    XLSX.utils.book_append_sheet(wb, ws, sn);
  }
  const buf = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  return new File([buf], name);
}

describe("merge (end to end)", () => {
  it("merges files with title rows, matches columns, keeps dates, reports partial columns", async () => {
    const jan = xlsxFile("يناير.xlsx", { Sheet1: [["مبيعات يناير"], ["الاسم", "التاريخ", "المبلغ"], ["أحمد", 46023, 100], ["منى", 46024, 200]] }, ["B3", "B4"]);
    const feb = new File([new TextEncoder().encode("الاسم ,المبلغ,الفرع\nأحمد,300,مدينة نصر\nأحمد,300,مدينة نصر\n")], "فبراير.csv", { type: "text/csv" });

    const res = await merge([jan, feb], { source: true, allSheets: true, dedupe: true }, L, () => {});
    expect(res.parts).toEqual([
      ["يناير.xlsx", 2],
      ["فبراير.csv", 2],
    ]);
    expect(res.removed).toBe(1);
    expect(res.rows).toBe(3);
    expect(res.preview.header).toEqual(["جاي منين", "الاسم", "التاريخ", "المبلغ", "الفرع"]);
    expect(res.partial.sort()).toEqual(["التاريخ", "الفرع"].sort());
    expect(res.preview.rows[0]).toEqual(["يناير.xlsx", "أحمد", "2026-01-01", "100", ""]);

    // the file we produce opens in a real spreadsheet reader, dates still dates, RTL on
    const wb = XLSX.read(new Uint8Array(await res.blob.arrayBuffer()), { type: "array", cellDates: false, cellNF: true });
    expect(wb.SheetNames).toEqual(["الدمج", "ملخص"]);
    const ws = wb.Sheets["الدمج"];
    expect(ws["C2"].v).toBe(46023);
    expect(XLSX.SSF.is_date(ws["C2"].z as string)).toBe(true);
    expect(ws["E4"].v).toBe("مدينة نصر");
  });

  it("reports unreadable files instead of crashing", async () => {
    const junk = new File([new Uint8Array([1, 2, 3])], "broken.xlsx");
    const res = await merge([junk], { source: false, allSheets: false, dedupe: false }, L, () => {});
    expect(res.parts.length).toBe(0);
    expect(res.bad[0]).toContain("broken.xlsx");
  });
});
