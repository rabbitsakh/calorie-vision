import { appScreenMetadata } from "@/lib/app-robots";

export const metadata = appScreenMetadata();

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default function AuthSectionLayout({ children }: { children: React.ReactNode }) {
  return children;
}
