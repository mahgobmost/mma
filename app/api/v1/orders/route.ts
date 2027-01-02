// أوردرات المساحة، قراية بس، بحد أقصى ٢٠٠ صف في النداء.
import { readResource } from "@/lib/gateway/key-read";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return readResource(request, "orders");
}
