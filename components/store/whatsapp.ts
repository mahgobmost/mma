// The number a WhatsApp button may use, and whether it may be drawn at all.
//
// A cash-on-delivery shop answers questions before the order — «بتوصلوا فين؟»، «إمتى هيوصل؟» — and WhatsApp
// is where those questions go. The number belongs to the merchant, so it arrives as a prop; a shop that has
// not set one gets no button, not a button that opens nothing.
export function whatsappHref(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  // Every way a number is written: «+20 106 129 9836», «0020…», «0106…» with the local zero.
  const digits = raw.replace(/[^\d]/g, "").replace(/^00/, "");
  if (!digits) return null;
  // «0106…» is how an Egyptian writes his own number, so the leading zero becomes the country code.
  // Anything else is taken as already international: the merchant may keep a number from anywhere, and a
  // check that quietly refuses a real number is the same defect as a button that opens nothing.
  const international = digits.startsWith("0") ? `20${digits.slice(1)}` : digits;
  // Shortest real subscriber number is 10 digits after the country code, longest is 15 in total (E.164).
  if (!/^\d{11,15}$/.test(international)) return null;
  return `https://wa.me/${international}`;
}

// The mark itself, not a phone handset standing in for one: a shopper looking for WhatsApp looks for this
// shape. Filled, not stroked, so it reads at 20px next to the bag and the search glass.
export const WHATSAPP_GLYPH =
  "M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2Zm0 18.15a8.2 8.2 0 0 1-4.19-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24 2.2 0 4.27.86 5.83 2.42a8.19 8.19 0 0 1 2.41 5.83c0 4.54-3.7 8.23-8.24 8.23Zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.12-.16.25-.64.81-.79.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.01-.38.11-.5.11-.11.25-.29.37-.43.12-.14.16-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.4-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.22.25-.86.85-.86 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.68-1.18.21-.58.21-1.07.14-1.18-.06-.11-.22-.17-.47-.29Z";
