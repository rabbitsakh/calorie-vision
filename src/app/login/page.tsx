import { Suspense } from "react";
import { pageMetadata } from "@/lib/seo";
import LoginPage from "./LoginForm";

export const metadata = pageMetadata("login");

export default function LoginPageWrapper() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto min-h-screen max-w-md px-4 py-12">
          <h1 className="sr-only">Вход в аккаунт</h1>
        </main>
      }
    >
      <LoginPage />
    </Suspense>
  );
}
