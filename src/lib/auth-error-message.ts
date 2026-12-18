type Locale = "ka" | "en" | "ru";

type AuthLikeError = { message?: string; status?: number; name?: string } | null | undefined;

type TextKey =
  | "network"
  | "credentials"
  | "rateLimit"
  | "linkOtherBrowser"
  | "linkExpired"
  | "samePassword"
  | "weakPassword";

const TEXT: Record<TextKey, Record<Locale, string>> = {
  linkOtherBrowser: {
    ka: "ბმული სხვა ბრაუზერში ან მოწყობილობაზე გაიხსნა. გახსენით იმავე ბრაუზერში, სადაც აღდგენა მოითხოვეთ, ან მოითხოვეთ ახალი ბმული.",
    en: "This link was opened in a different browser or device. Open it in the browser where you requested the reset, or request a new link.",
    ru: "Ссылка открыта в другом браузере или на другом устройстве. Откройте её в том браузере, где запросили сброс, или запросите новую ссылку.",
  },
  linkExpired: {
    ka: "ბმული არასწორია ან ვადაგასულია. მოითხოვეთ ახალი ბმული.",
    en: "This link is invalid or has expired. Please request a new one.",
    ru: "Ссылка недействительна или устарела. Запросите новую.",
  },
  samePassword: {
    ka: "ახალი პაროლი ძველისგან უნდა განსხვავდებოდეს.",
    en: "The new password must be different from the old one.",
    ru: "Новый пароль должен отличаться от старого.",
  },
  weakPassword: {
    ka: "პაროლი ძალიან სუსტია. გამოიყენეთ უფრო გრძელი პაროლი.",
    en: "This password is too weak. Please use a longer one.",
    ru: "Пароль слишком простой. Используйте более длинный.",
  },
  network: {
    ka: "ავტორიზაციის სერვერთან კავშირი ვერ დამყარდა. სცადეთ რამდენიმე წუთში.",
    en: "Could not reach the sign-in server. Please try again in a few minutes.",
    ru: "Не удалось связаться с сервером входа. Попробуйте через несколько минут.",
  },
  credentials: {
    ka: "ელფოსტა ან პაროლი არასწორია.",
    en: "Email or password is incorrect.",
    ru: "Неверный email или пароль.",
  },
  rateLimit: {
    ka: "ძალიან ბევრი მცდელობაა. სცადეთ ცოტა ხანში.",
    en: "Too many attempts. Please try again later.",
    ru: "Слишком много попыток. Попробуйте позже.",
  },
};

/**
 * Supabase auth errors are often empty ("{}") or raw English when the auth
 * server is unreachable (Cloudflare 5xx / "Failed to fetch"). Give the user a
 * readable reason instead of a blank or cryptic line.
 */
export function authErrorMessage(error: AuthLikeError, locale: string): string {
  const lang: Locale = locale === "en" || locale === "ru" ? locale : "ka";
  const message = String(error?.message ?? "").trim();
  const status = Number(error?.status ?? 0);
  if (
    error?.name === "AuthRetryableFetchError" ||
    status >= 500 ||
    /failed to fetch|fetch failed|network|load failed|^\{\}$/i.test(message) ||
    !message
  ) {
    return TEXT.network[lang];
  }
  if (status === 429 || /rate limit|too many/i.test(message)) return TEXT.rateLimit[lang];
  if (/invalid login credentials/i.test(message)) return TEXT.credentials[lang];
  if (/code verifier|pkce/i.test(message)) return TEXT.linkOtherBrowser[lang];
  if (/invalid or has expired|otp_expired|access_denied|flow state|auth code|token has expired|expired/i.test(message)) {
    return TEXT.linkExpired[lang];
  }
  if (/different from the old password|same_password/i.test(message)) return TEXT.samePassword[lang];
  if (/weak|should be at least|password should/i.test(message)) return TEXT.weakPassword[lang];
  return message;
}
