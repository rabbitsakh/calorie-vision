/** Учётка только для сценариев iPhone. Не используется в продукте. */
export const IPHONE_E2E_EMAIL = "e2e-iphone@calorie-vision.test";

/** Playwright storageState. Лежит вне репозитория, в git не попадает. */
export const IPHONE_STORAGE_PATH = process.env.CV_E2E_STORAGE ?? "/tmp/cv-iphone-storage.json";

/** Имя куки next-auth для http:// (не Secure). */
export const SESSION_COOKIE = "next-auth.session-token";
