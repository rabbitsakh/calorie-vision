import localFont from "next/font/local";

/**
 * Свои переменные шрифты: на сервере сборки fonts.googleapis.com часто
 * отдаёт пустой CSS, и next/font/google падает.
 * Файлы урезаны до кириллицы, латиницы и знаков препинания. Ось веса
 * сохранена: отдельные начертания выходили тяжелее одного вариативного файла.
 */
export const bodyFont = localFont({
  src: "../fonts/Manrope-Variable.woff2",
  variable: "--font-body",
  display: "swap",
  weight: "200 800",
});

export const displayFont = localFont({
  src: "../fonts/Unbounded-Variable.woff2",
  variable: "--font-display",
  display: "swap",
  weight: "200 900",
});
