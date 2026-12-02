// كودي بلس: everything you might want to change lives here.
export const PLUS = {
  name: "كودي بلس",
  priceEGP: 20,
  instapayLink: "https://ipn.eg/S/yousefadel81/instapay/6dsi6v",
  instapayHandle: "yousefadel81@instapay",
  whatsapp: "201100543866", // international format, no +
  /** free uses per tool in any 7-day window */
  weeklyFree: 3,
  /** tools that count toward the weekly free uses */
  meteredTools: ["wrapped", "pdf", "photos", "merge", "whatsapp", "followback", "location"],
  /** size limits for guests (Plus has none) */
  sizes: { pdfPages: 20, photos: 300, mergeFiles: 5, jamaeyas: 1 },
  /** remind before the subscription ends */
  replyHours: 4, // the longest a subscriber waits for the activation link
  remindDays: 3,
};
