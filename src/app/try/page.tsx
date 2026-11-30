import { GuestTryClient } from "@/components/GuestTryClient";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("try");

export default function TryPage() {
  return <GuestTryClient />;
}
