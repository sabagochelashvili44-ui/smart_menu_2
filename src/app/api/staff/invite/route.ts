import { getPublicAppUrl } from "@/lib/app-url";
import { findAuthUserIdByEmail } from "@/lib/provision-platform-user";
import { normalizeStaffEmail } from "@/lib/staff-role-shared";
import {
  createStaffWriteClient,
  staffWriteErrorMessage,
} from "@/lib/staff-write-client";
import { requireTenantApi } from "@/lib/tenant";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { Resend } from "resend";

export const runtime = "nodejs";

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function roleLabelKa(role: string) {
  if (role === "manager") return "მენეჯერი";
  return "მიმტანი";
}

function roleAssignedHtml(
  roleKa: string,
  restaurantName: string,
  loginUrl: string,
) {
  const role = escapeHtml(roleKa);
  const name = escapeHtml(restaurantName);
  const href = escapeHtml(loginUrl);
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
                  გამარჯობა, თქვენ მოგენიჭათ <b>${role}</b>-ის სტატუსი რესტორან <b>${name}</b>-ის სისტემაში.
                </p>
                <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#5c564e;">
                  გამოიყენეთ თქვენი არსებული Altatab ანგარიში შესასვლელად.
                </p>
                <p style="margin:24px 0 0;">
                  <a href="${href}" style="display:inline-block;background:#6d0808;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:700;">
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

async function upsertStaffRow(
  restaurantId: string,
  email: string,
  role: "manager" | "waiter",
) {
  const { client: supabase, mode } = await createStaffWriteClient();
  const existing = await supabase
    .from("restaurant_staff")
    .select("id")
    .eq("restaurant_id", restaurantId)
    .ilike("email", email)
    .maybeSingle();

  if (existing.data?.id) {
    const result = await supabase
      .from("restaurant_staff")
      .update({ email, role })
      .eq("id", existing.data.id)
      .eq("restaurant_id", restaurantId);
    return {
      error: result.error
        ? { message: staffWriteErrorMessage(result.error, mode) }
        : null,
    };
  }

  const result = await supabase.from("restaurant_staff").insert({
    restaurant_id: restaurantId,
    email,
    role,
  });
  return {
    error: result.error
      ? { message: staffWriteErrorMessage(result.error, mode) }
      : null,
  };
}

export async function POST(request: Request) {
  const tenant = await requireTenantApi(["owner"]);
  if (!tenant.ok) return tenant.response;

  try {
    const body = (await request.json()) as {
      email?: string;
      role?: string;
      restaurant_name?: string;
      restaurant_id?: string;
    };

    const email = normalizeStaffEmail(body.email);
    const role = body.role === "manager" ? "manager" : "waiter";
    const restaurantId = String(body.restaurant_id ?? "").trim();
    const restaurantName =
      String(body.restaurant_name ?? "").trim() || tenant.restaurant.name;

    if (!email || !email.includes("@")) {
      return NextResponse.json({ error: "Enter a valid email." }, { status: 400 });
    }
    if (restaurantId && restaurantId !== tenant.restaurant.id) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    let authUserId: string | null = null;
    try {
      authUserId = await findAuthUserIdByEmail(email);
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Auth lookup failed." },
        { status: 500 },
      );
    }
    if (!authUserId) {
      return NextResponse.json(
        {
          error:
            "A super admin must add this email to the platform first.",
          code: "NEEDS_SUPER_ADMIN",
        },
        { status: 403 },
      );
    }

    const { error } = await upsertStaffRow(tenant.restaurant.id, email, role);
    if (error) {
      console.error("[staff:invite] upsert", error.message);
      return NextResponse.json({ error: "Could not save the staff member." }, { status: 500 });
    }

    const apiKey = process.env.RESEND_API_KEY?.trim();
    if (apiKey) {
      const resend = new Resend(apiKey);
      const fromEmail =
        process.env.RESEND_FROM_EMAIL?.trim() || "Altatab <menu@altatab.com>";
      const loginUrl = `${getPublicAppUrl()}/login`;
      const { error: emailError } = await resend.emails.send({
        from: fromEmail,
        to: email,
        subject: "Altatab: დაგემატათ როლი",
        html: roleAssignedHtml(roleLabelKa(role), restaurantName, loginUrl),
      });
      if (emailError) {
        console.error("Staff role email error:", emailError);
      }
    }

    revalidatePath("/admin/staff");
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Staff invite error:", error);
    return NextResponse.json({ error: "Could not send the invite." }, { status: 500 });
  }
}
