import type { ReactNode } from "react";
import { appScreenMetadata } from "@/lib/app-robots";

export const metadata = appScreenMetadata();

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
