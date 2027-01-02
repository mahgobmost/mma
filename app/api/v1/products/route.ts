// منتجات المساحة، قراية بس.
import { readResource } from "@/lib/gateway/key-read";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return readResource(request, "products");
}
