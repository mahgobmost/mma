// The editor lives on the pages screen now: a page is edited where the pages are.
//
// Old links to /studio still exist — in bookmarks, in messages, in the rail of an older build — so this
// path keeps working by sending them to the pages screen instead of answering 404.
import { redirect } from "next/navigation";

export default function StudioPage() {
  redirect("/pages");
}
