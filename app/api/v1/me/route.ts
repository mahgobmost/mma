// من أنا من ناحية المفتاح ده: المنظمة، والمساحة، وأرقامها.
import { readResource } from "@/lib/gateway/key-read";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return readResource(request, "me");
}
