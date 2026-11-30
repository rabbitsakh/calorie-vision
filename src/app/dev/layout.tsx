import type { ReactNode } from "react";
import { PreviewLayout } from "./preview-layout";

export const dynamic = "force-dynamic";

export default function DevLayout({ children }: { children: ReactNode }) {
  return <PreviewLayout>{children}</PreviewLayout>;
}
