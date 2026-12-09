import { Suspense } from "react";
import { RedesignD2Preview } from "./preview";

export const metadata = {
  title: "Редизайн D2",
  robots: { index: false, follow: false },
};

/** Стенд главного экрана «Сочный» без входа. В дневник ничего не пишет. */
export default function RedesignD2PreviewPage() {
  return (
    <Suspense>
      <RedesignD2Preview />
    </Suspense>
  );
}
