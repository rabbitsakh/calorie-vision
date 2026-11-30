import type { ReactNode } from "react";
import { PreviewLayout } from "../dev/preview-layout";

export const dynamic = "force-dynamic";

export default function E2eLayout({ children }: { children: ReactNode }) {
  return <PreviewLayout>{children}</PreviewLayout>;
}
