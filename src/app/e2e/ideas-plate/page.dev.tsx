import type { Metadata } from "next";
import { IdeasPlatePreview } from "./preview";

export const metadata: Metadata = {
  title: "Тарелка и привычки",
  robots: { index: false, follow: false },
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

function one(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

/** Не в навигации. Нужна e2e и снимкам шкалы, тарелки, радуги и чипа. */
export default async function IdeasPlateE2EPage({ searchParams }: Props) {
  const params = await searchParams;
  const screen = one(params.screen) || "hunger";
  const theme = one(params.theme) === "dark" ? "dark" : "light";
  return <IdeasPlatePreview screen={screen} theme={theme} />;
}
