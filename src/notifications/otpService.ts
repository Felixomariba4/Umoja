import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import nodemailer from "nodemailer";

export interface OtpSendResult {
  delivered: boolean;
  mode: "smtp" | "africastalking" | "twilio" | "dev-preview" | "unconfigured";
  devCode?: string;
}

/** Normalizes Kenyan local numbers (07xx/01xx/2547xx) and E.164 numbers (+254...) into canonical E.164 format. */
export function normalizePhoneNumber(raw: string): string | null {
  const cleaned = raw.trim().replace(/[\s()-]+/g, "");
  if (!cleaned) return null;
  let candidate = cleaned;
  if (/^0[17]\d{8}$/.test(cleaned)) {
    candidate = `+254${cleaned.slice(1)}`;
  } else if (/^254[17]\d{8}$/.test(cleaned)) {
    candidate = `+${cleaned}`;
  } else if (!/^\+[1-9]\d{6,14}$/.test(cleaned)) {
    return null;
  }
  return /^\+[1-9]\d{6,14}$/.test(candidate) ? candidate : null;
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

/** Sends a 6-digit phone OTP via Africa's Talking SMS, Twilio SMS/WhatsApp, or local dev preview outside production. */
export async function sendPhoneOtp(toPhoneE164: string, code: string): Promise<OtpSendResult> {
  const message = `Your Umoja 6-digit verification code is ${code}. Expires in 10 minutes. Never share this code.`;

  const atApiKey = process.env.AFRICASTALKING_API_KEY?.trim();
  const atUsername = process.env.AFRICASTALKING_USERNAME?.trim();
  const atSenderId = process.env.AFRICASTALKING_SENDER_ID?.trim();
  if (atApiKey && atUsername) {
    const endpoint = atUsername === "sandbox"
      ? "https://api.sandbox.africastalking.com/version1/messaging"
      : "https://api.africastalking.com/version1/messaging";
    const params = new URLSearchParams({ username: atUsername, to: toPhoneE164, message });
    if (atSenderId) params.set("from", atSenderId);
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        apiKey: atApiKey,
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params.toString(),
    });
    if (!response.ok) {
      throw new Error(`Africa's Talking SMS failed (${response.status}).`);
    }
    return { delivered: true, mode: "africastalking" };
  }

  const twilioSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const twilioToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const twilioFrom = process.env.TWILIO_FROM_NUMBER?.trim();
  if (twilioSid && twilioToken && twilioFrom) {
    const isWhatsApp = twilioFrom.startsWith("whatsapp:");
    const recipient = isWhatsApp ? `whatsapp:${toPhoneE164}` : toPhoneE164;
    const params = new URLSearchParams({ From: twilioFrom, To: recipient, Body: message });
    const basic = Buffer.from(`${twilioSid}:${twilioToken}`).toString("base64");
    const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twilioSid)}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${basic}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params.toString(),
    });
    if (!response.ok) {
      throw new Error(`Twilio verification delivery failed (${response.status}).`);
    }
    return { delivered: true, mode: "twilio" };
  }

  if (process.env.NODE_ENV === "production") {
    return { delivered: false, mode: "unconfigured" };
  }

  console.log(`[Umoja DEV PHONE OTP] To: ${toPhoneE164} | Code: ${code} (expires in 10 minutes)`);
  return { delivered: true, mode: "dev-preview", devCode: code };
}
