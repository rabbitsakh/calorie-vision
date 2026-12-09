import { Suspense } from "react";
import { TodayZonesPreview } from "./TodayZonesPreview";

export const metadata = {
  title: "Зоны «Сегодня»",
  robots: { index: false, follow: false },
};

export default function TodayZonesPreviewPage() {
  return (
    <Suspense>
      <TodayZonesPreview />
    </Suspense>
  );
}
