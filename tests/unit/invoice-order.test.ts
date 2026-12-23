import { describe, expect, it } from "vitest";
import { findCustomers, parseCatalog, parseOrder } from "../../src/tools/invoice/order";
import { emptyBook, parseBook, products, type Invoice } from "../../src/tools/invoice/model";

const shop = [
  { name: "شنطة كروس", price: 420 },
  { name: "طرحة شيفون", price: 150 },
  { name: "محفظة جلد", price: 260 },
  { name: "فستان", price: 700 },
];
const order = (t: string, list = shop) => parseOrder(t, list);
const got = (t: string, list = shop) => Object.fromEntries(order(t, list).lines.map((l) => [l.name, l.qty]));
const inv = (o: Partial<Invoice>): Invoice => ({ id: "a", no: 1, at: 1, customer: "منة علي", phone: "01012345678", lines: [], shipping: 0, discount: 0, paid: 0, note: "", theme: "classic", ...o });

describe("reading a customer's message", () => {
  it("the everyday one: items, dual, name and number", () => {
    const o = order("مساء الخير، عايزة شنطة كروس وطرحتين شيفون\nمنة 01012345678");
    expect(o.lines).toEqual([{ name: "شنطة كروس", price: 420, qty: 1 }, { name: "طرحة شيفون", price: 150, qty: 2 }]);
    expect(o).toMatchObject({ customer: "منة", phone: "01012345678", ask: [] });
  });
  it("counts written every way people write them", () => {
    expect(got("عايز 3 طرح و محفظه")).toEqual({ "طرحة شيفون": 3, "محفظة جلد": 1 });
    expect(got("طرحة شيفون ×٢ ، المحفظة 4")).toEqual({ "طرحة شيفون": 2, "محفظة جلد": 4 });
    expect(got("تلات طرح شيفون واتنين فستان")).toEqual({ "طرحة شيفون": 3, فستان: 2 });
    expect(got("شنطة 2 طرحة")).toEqual({ "شنطة كروس": 1, "طرحة شيفون": 2 });
    expect(got("فستانين لو سمحت")).toEqual({ فستان: 2 });
  });
  it("prices, sizes and house numbers are not quantities", () => {
    expect(got("الشنطة 420؟ العنوان 15 شارع النصر شقة 7")).toEqual({ "شنطة كروس": 1 });
  });
  it("asked about twice is still one; refused is none", () => {
    expect(got("عايزة الشنطة. الشنطة دي بكام؟")).toEqual({ "شنطة كروس": 1 });
    expect(got("مش عايزة شنطة، عايزة طرحة")).toEqual({ "طرحة شيفون": 1 });
  });
  it("two kinds of the same thing: asks instead of guessing", () => {
    const two = [...shop, { name: "شنطة ضهر", price: 550 }];
    const o = order("عايزة شنطتين وطرحة", two);
    expect(o.lines.map((l) => l.name)).toEqual(["طرحة شيفون"]);
    expect(o.ask).toHaveLength(1);
    expect(o.ask[0].qty).toBe(2);
    expect(o.ask[0].options.map((p) => p.name)).toEqual(["شنطة كروس", "شنطة ضهر"]);
    expect(got("شنطة ضهر", two)).toEqual({ "شنطة ضهر": 1 });
  });
  it("a name ending in ين is not a pair", () => {
    expect(got("عايز ياسمين", [{ name: "ياسمين", price: 20 }])).toEqual({ ياسمين: 1 });
  });
  it("names: said, WhatsApp's own prefix, a known number; never an address or a greeting", () => {
    expect(order("الاسم: سارة أحمد\nرقمي ٠١١١٢٣٤٥٦٧٨").customer).toBe("سارة أحمد");
    expect(order("[23/12, 1:05 PM] كريم: عايز محفظة").customer).toBe("كريم");
    expect(order("[23/12, 1:05 PM] +20 101 234 5678: عايز محفظة")).toMatchObject({ customer: "", phone: "01012345678" });
    expect(parseOrder("عايزة طرحة 01012345678", shop, [inv({})]).customer).toBe("منة علي");
    expect(order("السلام عليكم\n01012345678\nشارع النصر").customer).toBe("");
  });
  it("real-life messy messages", () => {
    const list = [...shop, { name: "تيشيرت", price: 200 }, { name: "كوتشي أبيض", price: 600 }, { name: "مج", price: 90 }, { name: "كيكة شوكولاتة", price: 300 }];
    expect(got("لو سمحتي عايزة التيشيرت الاسود ٣ قطع والكوتشي مقاس ٤١", list)).toEqual({ تيشيرت: 3, "كوتشي أبيض": 1 });
    expect(got("هاي بكام الكيكة؟ عايزة اتنين يوم الجمعة", list)).toEqual({ "كيكة شوكولاتة": 2 });
    expect(got("عايزة 5 كيكات ليوم الخميس الساعة 7", list)).toEqual({ "كيكة شوكولاتة": 5 });
    expect(got("طرحتين و 3 مجات", list)).toEqual({ "طرحة شيفون": 2, مج: 3 });
    expect(order("ممكن شنطه وطرحه\nمحمد علي\n+201012345678").customer).toBe("محمد علي");
    expect(order("هاخد الشنطة\nمريم\nالمعادي شارع ٩\n01098765432").customer).toBe("مريم");
    expect(order("عايز شنطة كلمني على 01098765432").customer).toBe("");
  });
  it("junk in, nothing out", () => {
    for (const t of ["", "😂😂", "12345", "a".repeat(5000)]) expect(order(t)).toEqual({ customer: "", phone: "", lines: [], ask: [] });
  });
});

describe("price list", () => {
  it("reads it however it was written, and says which lines it couldn't", () => {
    const { items, bad } = parseCatalog("شنطة كروس 420\n• طرحة شيفون - ١٥٠ جنيه\nمحفظة: 1,250 ج.م\n99.5 = سلسلة\nفستان\n\nشنطة كروس 450");
    expect(items).toEqual([{ name: "شنطة كروس", price: 450 }, { name: "طرحة شيفون", price: 150 }, { name: "محفظة", price: 1250 }, { name: "سلسلة", price: 99.5 }]);
    expect(bad).toEqual(["فستان"]);
  });
  it("the list's price beats the old invoice's; books saved before this feature still open", () => {
    const old = parseBook(JSON.stringify({ shop: { name: "نور" }, seq: 1, invoices: [inv({ lines: [{ id: "1", name: "شنطة", price: 400, qty: 1 }] })] }))!;
    expect(old.catalog).toEqual([]);
    expect(products({ ...old, catalog: [{ name: "طرحة", price: 150 }, { name: "شنطة", price: 420 }] })).toEqual([{ name: "شنطة", price: 420 }, { name: "طرحة", price: 150 }]);
    expect(products(emptyBook())).toEqual([]);
  });
});

it("old customers by first letters, spelling-proof, one row each", () => {
  const past = [inv({}), inv({ id: "b" }), inv({ id: "c", customer: "أحمد", phone: "" })];
  expect(findCustomers(past, "من")).toHaveLength(1);
  expect(findCustomers(past, "احم")[0].name).toBe("أحمد");
  expect(findCustomers(past, "علي")[0].name).toBe("منة علي");
  expect(findCustomers(past, "")).toEqual([]);
});
