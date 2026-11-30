import type { Metadata } from "next";
import { GoLanding } from "@/components/GoLanding";
import { pageMetadata } from "@/lib/seo";
import { parseSignupAttribution } from "@/lib/signup-attribution";

const seo = pageMetadata("go");

export const metadata: Metadata = {
  ...seo,
  openGraph: seo.openGraph,
  twitter: seo.twitter,
};

type Props = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function GoPage({ searchParams }: Props) {
  const params = searchParams ? await searchParams : {};
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string") query.set(key, value);
  }
  return <GoLanding initial={parseSignupAttribution(query)} />;
}
