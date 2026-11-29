// WhatsApp export fixtures. Invisible characters are written as escapes so they're visible in review:
// ‎ = LRM (iOS system/media lines), ‏ = RLM (Arabic exports),   = narrow no-break space (iOS before AM/PM).

/** Android, English, 24h, day-first. Multi-line message, media, deleted, joined-but-silent members. */
export const android24 = [
  "29/11/2026, 14:32 - Messages and calls are end-to-end encrypted. No one outside of this chat, not even WhatsApp, can read or listen to them. Tap to learn more.",
  '29/11/2026, 14:32 - Ahmed created group "Shella"',
  "29/11/2026, 14:33 - Ahmed added Sara, Mona and Karim",
  "29/11/2026, 14:35 - Ahmed: Hello everyone 😂😂",
  "29/11/2026, 14:36 - Sara: Hi!",
  "how are you all?",
  "30/11/2026, 01:15 - Sara: <Media omitted>",
  "30/11/2026, 02:40 - Sara: who's awake 🦉",
  "01/12/2026, 09:00 - Ahmed: This message was deleted",
  "13/12/2026, 18:20 - ~ Omar joined using this group's invite link",
  "14/12/2026, 10:00 - Ahmed: ok see you all tomorrow then, I will bring the tea ☕",
  "15/12/2026, 10:00 - Mona left",
  '15/12/2026, 10:05 - Ahmed changed the subject from "Shella" to "Shella: 2026"',
].join("\n");

/** Android, English (US), 12h, month-first, 2-digit year. */
export const android12us = [
  "11/29/26, 2:32 PM - Ahmed: hi",
  "11/29/26, 11:05 PM - Sara: night owl here",
  "12/13/26, 12:10 AM - Sara: still up",
  "12/13/26, 12:30 PM - Ahmed: lunch?",
].join("\n");

/** iPhone: brackets, seconds, narrow space before PM, LRM-marked system and media lines. */
export const ios = [
  "[29/11/2026, 2:32:05 PM] Shella: ‎Messages and calls are end-to-end encrypted. No one outside of this chat, not even WhatsApp, can read or listen to them.",
  "[29/11/2026, 2:32:05 PM] Shella: ‎Ahmed added Sara and Karim",
  "[29/11/2026, 2:33:10 PM] Ahmed: Hey",
  "[29/11/2026, 2:34:00 PM] Sara: ‎image omitted",
  "[30/11/2026, 12:10:00 AM] Sara: late night",
  "message continues here",
  "[30/11/2026, 9:00:00 AM] Ahmed: ‎This message was deleted.",
].join("\n");

/** Arabic locale: Arabic-Indic digits, ص/م, Arabic comma, RLM marks, Arabic system + media lines. */
export const arabic = [
  "‏٢٩‏/١١‏/٢٠٢٦، ٢:٣٢ م - أحمد: أهلا يا جماعة 😂",
  "‏٢٩‏/١١‏/٢٠٢٦، ١١:٠٥ م - سارة: <تم استبعاد الوسائط>",
  "‏٣٠‏/١١‏/٢٠٢٦، ١:٠٠ ص - سارة: صاحية حد؟",
  "‏٣٠‏/١١‏/٢٠٢٦، ٩:٠٠ ص - أحمد أضاف منى",
  "‏٣٠‏/١١‏/٢٠٢٦، ٩:١٠ ص - أحمد: تم حذف هذه الرسالة",
  "‏٣٠‏/١١‏/٢٠٢٦، ٩:١٢ ص - ‪+20 10 1234 5678‬ انضم باستخدام رابط الدعوة",
  "‏٠١‏/١٢‏/٢٠٢٦، ١٢:٠٠ م - سارة: الصورة محذوفة",
].join("\n");
