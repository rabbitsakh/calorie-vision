import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { CapacitorSkipLanding } from "@/components/CapacitorSkipLanding";
import { DeepLinkCapture } from "@/components/DeepLinkCapture";
import { homeRedirectForQuery } from "@/lib/deep-links";
import { LandingPage } from "@/components/LandingPage";
import { ReferralCapture } from "@/components/ReferralCapture";
import { authOptions } from "@/lib/auth-options";
import { landingJsonLd, pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("home");

type HomeProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function HomePage({ searchParams }: HomeProps) {
  const session = await getServerSession(authOptions);
  const params = searchParams ? await searchParams : {};

  if (session?.user?.id) {
    redirect(homeRedirectForQuery(params));
  }

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: landingJsonLd() }} />
      <ReferralCapture />
      <DeepLinkCapture />
      {/* Capacitor shell: skip marketing → welcome or login */}
      <CapacitorSkipLanding />
      <div className="capacitor-web-only">
        <LandingPage />
      </div>
    </>
  );
}
