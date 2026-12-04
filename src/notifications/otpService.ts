import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import nodemailer from "nodemailer";

export interface OtpSendResult {
  delivered: boolean;
  mode: "smtp" | "dev-preview" | "unconfigured";
  devCode?: string;
}

/** Generates a cryptographically random 6-digit numeric OTP code. */
export function generateOtpCode(): string {
  return String(randomInt(100000, 1000000));
}

/** Computes a SHA-256 digest bound to the normalized email address and OTP code. */
export function hashOtpCode(email: string, code: string): string {
  return createHash("sha256").update(`${email.trim().toLowerCase()}:${code.trim()}`).digest("hex");
}

/** Timing-safe comparison between a submitted OTP code and a stored SHA-256 hash. */
export function verifyOtpHash(email: string, code: string, expectedHash: string): boolean {
  const actual = Buffer.from(hashOtpCode(email, code), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** Sends a 6-digit OTP email via SMTP when configured, or falls back to local dev preview outside production. */
export async function sendOtpEmail(toEmail: string, code: string): Promise<OtpSendResult> {
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();
  const smtpHost = process.env.SMTP_HOST?.trim() || "smtp.gmail.com";
  const smtpPort = Number(process.env.SMTP_PORT ?? 465);
  const smtpFrom = process.env.SMTP_FROM?.trim() || smtpUser || "no-reply@umoja.local";

  if (smtpUser && smtpPass) {
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: { user: smtpUser, pass: smtpPass },
    });
    await transporter.sendMail({
      from: `"Umoja" <${smtpFrom}>`,
      to: toEmail,
      subject: "Your Umoja verification code",
      text: `Your Umoja 6-digit verification code is: ${code}\n\nThis code expires in 10 minutes. Never share this code with anyone.`,
      html: `<p>Your Umoja 6-digit verification code is:</p><p style="font-size:24px;font-weight:700;letter-spacing:4px;">${code}</p><p>This code expires in 10 minutes. Never share this code with anyone.</p>`,
    });
    return { delivered: true, mode: "smtp" };
  }

  if (process.env.NODE_ENV === "production") {
    return { delivered: false, mode: "unconfigured" };
  }

  console.log(`[Umoja DEV OTP] To: ${toEmail} | Code: ${code} (expires in 10 minutes)`);
  return { delivered: true, mode: "dev-preview", devCode: code };
}
