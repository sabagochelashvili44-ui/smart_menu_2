import { clientIp, rateLimitPublicApi } from "@/lib/public-api-guard";
import { NextResponse } from "next/server";
import { Resend } from "resend";

export const runtime = "nodejs";

const DEFAULT_TO = "menu@altatab.com";

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function cleanField(value: unknown, max = 200) {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, max);
}

function isEmail(value: string) {
  return value.includes("@") && value.includes(".") && value.length >= 5;
}

function isPhone(value: string) {
  const digits = value.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 15;
}

function contactHtml(input: {
  name: string;
  venue: string;
  contact: string;
  message: string;
  ip: string;
}) {
  return `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#f4f1ea;font-family:Arial,Helvetica,sans-serif;color:#1f1b16;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
      <tr>
        <td align="center">
          <table role="presentation" width="560" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border-radius:16px;padding:28px;">
            <tr>
              <td>
                <p style="margin:0 0 8px;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#6d0808;">
                  AltaTab contact form
                </p>
                <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;">
                  New contact message
                </h1>
                <p style="margin:0 0 8px;"><b>Name:</b> ${escapeHtml(input.name)}</p>
                <p style="margin:0 0 8px;"><b>Venue:</b> ${escapeHtml(input.venue)}</p>
                <p style="margin:0 0 8px;"><b>Email / phone:</b> ${escapeHtml(input.contact)}</p>
                <p style="margin:16px 0 0;"><b>Message</b><br/>${escapeHtml(input.message)}</p>
                <p style="margin:20px 0 0;font-size:12px;color:#757d6f;">
                  IP: ${escapeHtml(input.ip)}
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

export async function POST(request: Request) {
  const limited = await rateLimitPublicApi(request, "contact", "public", 8);
  if (!limited.ok) return limited.response;

  try {
    const body = (await request.json()) as {
      name?: string;
      venue?: string;
      contact?: string;
      message?: string;
    };

    const name = cleanField(body.name, 120);
    const venue = cleanField(body.venue, 160);
    const contact = cleanField(body.contact, 160);
    const message = cleanField(body.message, 2000);

    if (!name || name.length < 2) {
      return NextResponse.json({ error: "Enter your full name." }, { status: 400 });
    }
    if (!venue || venue.length < 2) {
      return NextResponse.json({ error: "Enter your venue name." }, { status: 400 });
    }
    if (!contact || (!isEmail(contact) && !isPhone(contact))) {
      return NextResponse.json(
        { error: "Enter a valid email or phone number." },
        { status: 400 },
      );
    }
    if (!message || message.length < 2) {
      return NextResponse.json({ error: "Enter a message." }, { status: 400 });
    }

    const apiKey = process.env.RESEND_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json(
        { error: "RESEND_API_KEY is not set on the server." },
        { status: 500 },
      );
    }

    const toEmail = process.env.ACCESS_REQUEST_TO_EMAIL?.trim() || DEFAULT_TO;
    const fromEmail =
      process.env.RESEND_FROM_EMAIL?.trim() || "Altatab <onboarding@resend.dev>";

    const replyTo = isEmail(contact) ? contact.toLowerCase() : undefined;

    const resend = new Resend(apiKey);
    const { error: emailError } = await resend.emails.send({
      from: fromEmail,
      to: toEmail,
      ...(replyTo ? { replyTo } : {}),
      subject: `Contact: ${venue}`,
      html: contactHtml({
        name,
        venue,
        contact,
        message,
        ip: clientIp(request),
      }),
    });

    if (emailError) {
      throw emailError;
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Contact form email error:", error);
    return NextResponse.json(
      { error: "Could not send the message. Please try again." },
      { status: 500 },
    );
  }
}
