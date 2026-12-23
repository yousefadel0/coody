// كودي بلس: everything you might want to change lives here.
export const PLUS = {
  name: "كودي بلس",
  /** one month. Anyone who joined at 20 can keep 20: type the amount in /admin and confirm. */
  priceEGP: 39,
  plans: [
    { months: 3, price: 99, best: true },
    { months: 1, price: 39, best: false },
  ],
  instapayLink: "https://ipn.eg/S/yousefadel81/instapay/6dsi6v",
  instapayHandle: "yousefadel81@instapay",
  whatsapp: "201100543866", // international format, no +
  /** free uses per tool in any 7-day window */
  weeklyFree: 3,
  /** daily tools count by calendar month instead: enough to build the habit first */
  monthlyFree: { invoice: 15 } as Record<string, number>,
  /** tools that count toward the weekly free uses */
  meteredTools: ["wrapped", "pdf", "photos", "merge", "whatsapp", "followback", "location"],
  /** size limits for guests (Plus has none) */
  sizes: { pdfPages: 20, photos: 300, mergeFiles: 5, jamaeyas: 1 },
  /** remind before the subscription ends */
  replyHours: 4, // the longest a subscriber waits for the activation link
  remindDays: 3,
};

/** What N months cost: the bundle price if there is one, else month by month. */
export const planPrice = (months: number) => PLUS.plans.find((p) => p.months === months)?.price ?? months * PLUS.priceEGP;
