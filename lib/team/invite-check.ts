// Whether an address can be invited, decided before the row is written.
//
// The bug this exists for: the invite box took anything. `abc` produced «اتعملت دعوة لـ abc» — a row
// nobody can accept, because there is no address to send it to and no way to tell her it went nowhere.
// Her own address was accepted too, so the team screen offered her a seat she already had. The only
// thing the database refused was a duplicate, because that is the only rule it had.
export type InviteContext = {
  /** The caller's own address, from the session. Null when the session does not carry one. */
  selfEmail: string | null;
  members: { email: string }[];
  pending: { email: string }[];
};

export type InviteCheck =
  | { ok: true; email: string }
  | { ok: false; code: "empty" | "not_email" | "self" | "member" | "pending"; message: string };

// One address, one @, a dot in the domain. Deliberately not the RFC grammar: a box that accepts
// `"a b"@x` is a box that promises delivery it cannot make.
const EMAIL = /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i;

export function checkInvite(raw: string, context: InviteContext): InviteCheck {
  // Spaces around an address are the person's, not part of it; case never changes who it is.
  const email = raw.trim().toLowerCase();
  if (!email) return { ok: false, code: "empty", message: "اكتبي إيميل الأول." };
  if (email.length > 254 || !EMAIL.test(email) || email.includes("..")) {
    return { ok: false, code: "not_email", message: `«${email}» مش إيميل — اكتبيه بالشكل name@example.com.` };
  }
  const self = (context.selfEmail ?? "").trim().toLowerCase();
  if (self && email === self) {
    return { ok: false, code: "self", message: "ده إيميلك إنت، وإنت عضو في المساحة خلاص — دعوة نفسك مش بتعمل حاجة." };
  }
  if (context.members.some((member) => (member.email ?? "").trim().toLowerCase() === email)) {
    return { ok: false, code: "member", message: `«${email}» عضو في المساحة خلاص — مش محتاج دعوة. غيّر دوره من القايمة تحت.` };
  }
  if (context.pending.some((invite) => (invite.email ?? "").trim().toLowerCase() === email)) {
    return { ok: false, code: "pending", message: `فيه دعوة مفتوحة لـ «${email}» خلاص — اللينك بتاعها تحت، أو الغيها وجرّبي تاني.` };
  }
  return { ok: true, email };
}
