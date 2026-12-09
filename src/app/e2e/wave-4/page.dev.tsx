import type { Metadata } from "next";
import { Wave4Preview } from "./preview";

export const metadata: Metadata = {
  title: "Волна 4",
  robots: { index: false, follow: false },
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Wave4E2EPage({ searchParams }: Props) {
  const params = await searchParams;
  const raw = params.screen;
  const screen = typeof raw === "string" ? raw : "mine";
  const tour = typeof params.tour === "string" ? params.tour : null;
  return <Wave4Preview screen={screen} tour={tour} />;
}
