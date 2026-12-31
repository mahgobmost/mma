// What a form says before it sends anything.
//
// The browser's own bubble is English («Please include an '@' in the email address») and it appears
// outside the page, so a person filling an Arabic form is corrected in another language by a tool they
// did not ask. These checks run first, in Arabic, under the field they belong to.
//
// They are shape checks, not truth checks: an address that looks right can still be wrong, and the
// server stays the only thing that decides. A wrong password keeps one general answer — «الإيميل أو
// كلمة السر غير صحيحة» — because telling a stranger which half was wrong is how accounts are found.

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const PASSWORD_MIN = 8;

/** Arabic, under the email field, or null when the address can be sent. */
export function emailProblem(value: string): string | null {
  const email = value.trim();
  if (!email) return "اكتب الإيميل";
  if (!EMAIL.test(email)) return "الإيميل ده مش صحيح";
  return null;
}

/**
 * A password, checked by shape only. `signIn` asks that it was typed and that it is long enough to be a
 * real password; `create` asks the same plus the minimum the product promises.
 */
export function passwordProblem(value: string, mode: "signIn" | "create" = "create"): string | null {
  if (!value) return "اكتب كلمة السر";
  if (value.length < PASSWORD_MIN) return `كلمة السر ${PASSWORD_MIN} حروف على الأقل`;
  return null;
}

/** The second box on a password change: the two have to be the same word. */
export function confirmProblem(password: string, confirm: string): string | null {
  if (!confirm) return "اكتب كلمة السر تاني";
  if (password !== confirm) return "الكلمتين مش زي بعض";
  return null;
}
