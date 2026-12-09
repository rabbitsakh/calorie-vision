import type { Metadata } from "next";
import { RedesignD3Preview } from "./preview";

export const metadata: Metadata = {
  title: "Редизайн D3",
  robots: { index: false, follow: false },
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function RedesignD3Page({ searchParams }: Props) {
  const params = await searchParams;
  const raw = params.screen;
  const screen = typeof raw === "string" ? raw : "diary";
  return <RedesignD3Preview screen={screen} />;
}
