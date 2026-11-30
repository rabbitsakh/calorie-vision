import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";

const login = pageMetadata("login");

/**
 * Колбэк /login/telegram наследует заголовок и noindex.
 * Canonical на /login/ задаёт только сама страница входа, иначе колбэк склеится с ней.
 */
export const metadata: Metadata = {
  title: login.title,
  description: login.description,
  robots: login.robots,
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
