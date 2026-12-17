type Locale = "ka" | "en" | "ru";

type AuthLikeError = { message?: string; status?: number; name?: string } | null | undefined;

const TEXT: Record<"network" | "credentials" | "rateLimit", Record<Locale, string>> = {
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
  return message;
}
