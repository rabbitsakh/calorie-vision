import type { Metadata } from "next";
import { IdeasCalmPreview } from "./preview";

export const metadata: Metadata = {
  title: "Спокойный ритм",
  robots: { index: false, follow: false },
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

function one(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

/** Не в навигации. Нужна e2e и снимкам паузы не касается: кольцо, зал, истории. */
export default async function IdeasCalmE2EPage({ searchParams }: Props) {
  const params = await searchParams;
  const screen = one(params.screen) || "ring";
  const theme = one(params.theme) === "dark" ? "dark" : "light";
  const hide = one(params.hide) === "1";
  const newbie = one(params.newbie) === "1";
  return <IdeasCalmPreview screen={screen} theme={theme} hide={hide} newbie={newbie} />;
}
