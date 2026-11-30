import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("welcome");

export default function WelcomeLayout({ children }: { children: React.ReactNode }) {
  return children;
}
