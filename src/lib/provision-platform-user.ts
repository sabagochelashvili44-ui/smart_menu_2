import "server-only";

import { adminLoginUrl, getPublicAppUrl } from "@/lib/app-url";
import { normalizeStaffEmail } from "@/lib/staff-role-shared";
import { createSupabaseAdminClient } from "@/lib/supabaseAdmin";
import { Resend } from "resend";

const PASSWORD_CHARS =
  "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

export function generateTempPassword() {
  const bytes = new Uint8Array(14);
  crypto.getRandomValues(bytes);
  let token = "";
  for (const byte of bytes) {
    token += PASSWORD_CHARS[byte % PASSWORD_CHARS.length];
  }
  return `Altatab-${token}`;
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function findAuthUserIdByEmail(email: string) {
  const normalized = normalizeStaffEmail(email);
  if (!normalized) return null;
  const supabase = createSupabaseAdminClient();
  for (let page = 1; page <= 20; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({
      page,
      perPage: 200,
    });
    if (error) throw new Error(error.message);
    const match = (data.users ?? []).find(
      (user) => normalizeStaffEmail(user.email) === normalized,
    );
    if (match?.id) return match.id;
    if ((data.users ?? []).length < 200) return null;
  }
  return null;
}

function passwordBoxHtml(password: string) {
  return `<p style="margin:16px 0;padding:14px 16px;background:#f4f1ea;border:1px solid #d9d1c4;border-radius:10px;font-family:Consolas,Monaco,monospace;font-size:18px;letter-spacing:0.04em;text-align:center;">
  <span style="display:block;font-family:Arial,Helvetica,sans-serif;font-size:12px;letter-spacing:0;color:#5c564e;margin-bottom:6px;">დროებითი პაროლი</span>
  <b>${escapeHtml(password)}</b>
</p>`;
}

function newAccountHtml(input: {
  email: string;
  password: string;
  restaurantName: string;
  loginUrl: string;
}) {
  return `<!doctype html>
<html lang="ka">
  <body style="margin:0;padding:0;background:#f4f1ea;font-family:Arial,Helvetica,sans-serif;color:#1f1b16;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="560" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border-radius:16px;padding:32px;">
            <tr>
              <td>
                <p style="margin:0 0 16px;font-size:16px;line-height:1.6;">
                  გამარჯობა, თქვენ დაგემატათ Altatab ანგარიში რესტორან
                  <b>${escapeHtml(input.restaurantName)}</b>-ისთვის.
                </p>
                <p style="margin:0 0 8px;font-size:16px;line-height:1.6;">
                  ელფოსტა: <b>${escapeHtml(input.email)}</b>
                </p>
                ${passwordBoxHtml(input.password)}
                <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#5c564e;">
                  შედით სისტემაში ამ მონაცემებით. სურვილის შემთხვევაში პაროლი შეგიძლიათ შეცვალოთ
                  „პაროლის აღდგენის“ გვერდიდან.
                </p>
                <p style="margin:0;">
                  <a href="${escapeHtml(input.loginUrl)}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:700;">
                    პლატფორმაზე შესვლა
                  </a>
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function existingAccountHtml(input: {
  email: string;
  restaurantName: string;
  loginUrl: string;
  resetUrl: string;
}) {
  return `<!doctype html>
<html lang="ka">
  <body style="margin:0;padding:0;background:#f4f1ea;font-family:Arial,Helvetica,sans-serif;color:#1f1b16;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="560" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border-radius:16px;padding:32px;">
            <tr>
              <td>
                <p style="margin:0 0 16px;font-size:16px;line-height:1.6;">
                  გამარჯობა, თქვენი Altatab ანგარიში
                  (<b>${escapeHtml(input.email)}</b>) უკვე არსებობს და დაკავშირებულია რესტორან
                  <b>${escapeHtml(input.restaurantName)}</b>-თან.
                </p>
                <p style="margin:0 0 16px;padding:12px 14px;background:#fff7ed;border:1px solid #fed7aa;border-radius:10px;font-size:14px;line-height:1.6;color:#9a3412;">
                  ამ მეილში ახალი პაროლი არ არის — ანგარიში უკვე არსებობდა.
                  თუ პაროლი არ გახსოვთ, ქვემოთ დააჭირეთ „პაროლის აღდგენას“.
                </p>
                <p style="margin:0 0 12px;">
                  <a href="${escapeHtml(input.loginUrl)}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:700;">
                    შესვლა
                  </a>
                </p>
                <p style="margin:0;">
                  <a href="${escapeHtml(input.resetUrl)}" style="display:inline-block;background:#6d0808;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:700;">
                    პაროლის აღდგენა
                  </a>
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

async function sendProvisionEmail(input: {
  to: string;
  subject: string;
  html: string;
}) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return { error: "RESEND_API_KEY is not set on the server." };
  const fromEmail =
    process.env.RESEND_FROM_EMAIL?.trim() || "Altatab <menu@altatab.com>";
  const resend = new Resend(apiKey);
  const { error } = await resend.emails.send({
    from: fromEmail,
    to: input.to,
    subject: input.subject,
    html: input.html,
  });
  if (error) return { error: error.message };
  return { error: null as string | null };
}

async function setTempPassword(userId: string, password: string) {
  const supabase = createSupabaseAdminClient();
  const { error } = await supabase.auth.admin.updateUserById(userId, {
    password,
    email_confirm: true,
  });
  return error?.message ?? null;
}

/**
 * Creates an Auth user with a temp password when needed, then emails login details.
 * By default never overwrites an existing user's password.
 * Pass resetTempPassword to force a new temp password (SA resend).
 */
export async function provisionPlatformUser(input: {
  email: string;
  restaurantName: string;
  restaurantSlug?: string | null;
  forceResend?: boolean;
  /** When true, existing users get a new temp password emailed. */
  resetTempPassword?: boolean;
}) {
  const email = normalizeStaffEmail(input.email);
  if (!email || !email.includes("@")) {
    return {
      created: false,
      emailed: false,
      tempPassword: null as string | null,
      error: "Manager email is required.",
    };
  }

  const supabase = createSupabaseAdminClient();
  let existingId: string | null = null;
  try {
    existingId = await findAuthUserIdByEmail(email);
  } catch (err) {
    return {
      created: false,
      emailed: false,
      tempPassword: null as string | null,
      error: err instanceof Error ? err.message : "Could not look up auth user.",
    };
  }

  const base = getPublicAppUrl().replace(/\/$/, "");
  const loginUrl = input.restaurantSlug
    ? adminLoginUrl(input.restaurantSlug)
    : `${base}/login`;
  const resetUrl = `${base}/forgot-password`;

  if (existingId && input.resetTempPassword) {
    const tempPassword = generateTempPassword();
    const setError = await setTempPassword(existingId, tempPassword);
    if (setError) {
      return {
        created: false,
        emailed: false,
        tempPassword: null as string | null,
        error: setError,
      };
    }
    const mailed = await sendProvisionEmail({
      to: email,
      subject: `Altatab login: ${input.restaurantName}`,
      html: newAccountHtml({
        email,
        password: tempPassword,
        restaurantName: input.restaurantName,
        loginUrl,
      }),
    });
    return {
      created: false,
      emailed: !mailed.error,
      tempPassword: mailed.error ? tempPassword : null,
      error: mailed.error,
    };
  }

  if (existingId) {
    const mailed = await sendProvisionEmail({
      to: email,
      subject: `Altatab access: ${input.restaurantName}`,
      html: existingAccountHtml({
        email,
        restaurantName: input.restaurantName,
        loginUrl,
        resetUrl,
      }),
    });
    return {
      created: false,
      emailed: !mailed.error,
      tempPassword: null as string | null,
      error: mailed.error,
    };
  }

  const tempPassword = generateTempPassword();
  const created = await supabase.auth.admin.createUser({
    email,
    password: tempPassword,
    email_confirm: true,
    user_metadata: {
      provisioned_by: "super_admin",
      restaurant_name: input.restaurantName,
    },
  });
  if (created.error || !created.data.user?.id) {
    return {
      created: false,
      emailed: false,
      tempPassword: null as string | null,
      error: created.error?.message ?? "Could not create the auth user.",
    };
  }

  const mailed = await sendProvisionEmail({
    to: email,
    subject: `Altatab login: ${input.restaurantName}`,
    html: newAccountHtml({
      email,
      password: tempPassword,
      restaurantName: input.restaurantName,
      loginUrl,
    }),
  });

  return {
    created: true,
    emailed: !mailed.error,
    tempPassword: mailed.error ? tempPassword : null,
    error: mailed.error,
  };
}
