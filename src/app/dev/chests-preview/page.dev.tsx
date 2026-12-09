import { Suspense } from "react";
import { ChestsPreview } from "./preview";

export const metadata = {
  title: "Сундуки",
  robots: { index: false, follow: false },
};

export default function ChestsPreviewPage() {
  return (
    <Suspense>
      <ChestsPreview />
    </Suspense>
  );
}
