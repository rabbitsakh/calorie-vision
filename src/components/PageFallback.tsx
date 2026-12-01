import { SceneSkeleton } from "@/components/SceneSkeleton";

/** Запасной экран корня. Не импортирует стили приложения, чтобы их не тянула главная. */
export function PageFallback() {
  return (
    <main className="app-shell mx-auto flex min-h-screen w-full max-w-6xl flex-col gap-3 px-3 py-3 md:gap-6 md:px-4 md:py-8">
      <header className="app-chrome">
        <div className="skeleton-line w-40" />
        <div className="mt-3 skeleton-line w-24" />
      </header>
      <SceneSkeleton label="Загрузка экрана…" />
    </main>
  );
}
