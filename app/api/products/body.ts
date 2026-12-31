// What a JSON body has to be before a route reads a field off it.
//
// `request.json()` succeeds on `null`, on `[]`, on `"x"` and on `5` — they are all valid JSON. The routes
// then read `body.action`, and on `null` that throws: the handler never reaches its own error message and
// the caller gets a 500 with an empty body, which tells the screen nothing and looks like the server is
// down. A body that is not an object is a wrong request, so it gets the same 400 as a body that is not
// JSON at all.
export function isObjectBody(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The one sentence every route answers with, so the four routes cannot drift apart. */
export const NOT_AN_OBJECT = "الجسم لازم يكون كائن JSON — مش null ولا قائمة ولا رقم.";
