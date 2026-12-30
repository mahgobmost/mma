// One width per kind of page, the same on every store.
//
// A store that draws «من نحن» as a narrow strip while «تتبع الطلب» is a wide card looks like two shops
// glued together. Two widths are enough: a column of words, and a column with a form in it. Both keep
// the theme's own page padding, so the header, the footer and the body line up on the same edges.
export const TEXT_PAGE_MAX = 680;
export const FORM_PAGE_MAX = 560;
