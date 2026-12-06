import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import nodemailer from "nodemailer";

export interface OtpSendResult {
  delivered: boolean;
  mode: "brevo" | "smtp" | "mobilesasa" | "africastalking" | "twilio-verify" | "twilio" | "dev-preview" | "unconfigured";
  devCode?: string;
}

type ActivePhoneProvider = "mobilesasa" | "africastalking" | "twilio-verify" | "twilio";

function configuredPhoneProviders(): ActivePhoneProvider[] {
  const mobileSasaReady = Boolean(process.env.MOBILESASA_API_KEY?.trim());
  const atReady = Boolean(process.env.AFRICASTALKING_API_KEY?.trim() && process.env.AFRICASTALKING_USERNAME?.trim());
  const twilioSid = Boolean(process.env.TWILIO_ACCOUNT_SID?.trim() && process.env.TWILIO_AUTH_TOKEN?.trim());
  const twilioVerifyReady = Boolean(twilioSid && process.env.TWILIO_VERIFY_SERVICE_SID?.trim());
  const twilioMsgReady = Boolean(twilioSid && process.env.TWILIO_FROM_NUMBER?.trim());

  const preferred = (process.env.PHONE_OTP_PROVIDER || "auto").trim().toLowerCase();
  if (preferred === "twilio" || preferred === "twilio-verify") {
    if (preferred === "twilio-verify") return twilioVerifyReady ? ["twilio-verify"] : [];
    return twilioMsgReady ? ["twilio"] : twilioVerifyReady ? ["twilio-verify"] : [];
  }
  if (preferred === "mobilesasa") return mobileSasaReady ? ["mobilesasa"] : [];
  if (preferred === "africastalking") return atReady ? ["africastalking"] : [];

  const list: ActivePhoneProvider[] = [];
  if (mobileSasaReady) list.push("mobilesasa");
  if (atReady) list.push("africastalking");
  if (twilioVerifyReady) list.push("twilio-verify");
  if (twilioMsgReady) list.push("twilio");
  return list;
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

/** Sends a 6-digit OTP email via Brevo HTTPS API (Render-safe) or SMTP, or dev-preview outside production. */
export async function sendOtpEmail(toEmail: string, code: string): Promise<OtpSendResult> {
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();
  const smtpHost = process.env.SMTP_HOST?.trim() || "smtp.gmail.com";
  const smtpPort = Number(process.env.SMTP_PORT ?? 465);
  const smtpFrom = process.env.SMTP_FROM?.trim() || smtpUser || "no-reply@umoja.local";
  const brevoKey = process.env.BREVO_API_KEY?.trim();

  if (brevoKey) {
    if (brevoKey.startsWith("xsmtpsib-")) {
      throw new Error("Brevo key error: BREVO_API_KEY holds an SMTP key (xsmtpsib-). Generate an API v3 key (xkeysib-...) under Brevo -> API keys & MCP.");
    }
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        accept: "application/json",
        "api-key": brevoKey,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        sender: { name: "Umoja", email: smtpFrom },
        to: [{ email: toEmail }],
        subject: "Your Umoja verification code",
        textContent: `Your Umoja 6-digit verification code is: ${code}\n\nThis code expires in 10 minutes. Never share this code with anyone.`,
        htmlContent: `<p>Your Umoja 6-digit verification code is:</p><p style="font-size:24px;font-weight:700;letter-spacing:4px;">${code}</p><p>This code expires in 10 minutes. Never share this code with anyone.</p>`,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      const errBody = (await response.json().catch(() => ({}))) as { message?: string };
      throw new Error(errBody.message ? `Brevo email error (${response.status}): ${errBody.message}` : `Brevo email delivery failed (${response.status}).`);
    }
    return { delivered: true, mode: "brevo" };
  }

  if (smtpUser && smtpPass) {
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: { user: smtpUser, pass: smtpPass },
      connectionTimeout: 6000,
      greetingTimeout: 6000,
      socketTimeout: 8000,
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

function resolvePhoneProvider(): ActivePhoneProvider | "unconfigured" {
  return configuredPhoneProviders()[0] ?? "unconfigured";
}

function formatTwilioError(status: number, errBody: { code?: number; message?: string }, isVerify: boolean): Error {
  if (errBody.code === 21408) {
    return new Error("Twilio Kenya (+254) SMS geo-permission is not enabled yet. Enable Kenya in Twilio Console -> Messaging -> Geo Permissions.");
  }
  if (errBody.code === 21608 || (isVerify && errBody.code === 60200)) {
    return new Error(
      isVerify && errBody.message
        ? `Twilio Verify error: ${errBody.message}`
        : "Twilio Free Trial can only send to verified numbers. Verify your phone number under Twilio Console -> Verified Caller IDs.",
    );
  }
  const prefix = isVerify ? "Twilio Verify" : "Twilio";
  return new Error(errBody.message ? `${prefix} error (${status}): ${errBody.message}` : `${prefix} delivery failed (${status}).`);
}

async function deliverViaPhoneProvider(provider: ActivePhoneProvider, toPhoneE164: string, message: string): Promise<OtpSendResult> {
  if (provider === "mobilesasa") {
    const mobileSasaKey = process.env.MOBILESASA_API_KEY!.trim();
    const mobileSasaSenderId = process.env.MOBILESASA_SENDER_ID?.trim() || "MOBILESASA";
    const response = await fetch("https://api.mobilesasa.com/v1/send/message", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${mobileSasaKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ senderID: mobileSasaSenderId, phone: toPhoneE164, message }),
      signal: AbortSignal.timeout(8000),
    });
    const body = (await response.json().catch(() => ({}))) as { status?: boolean; message?: string };
    if (!response.ok || body.status === false) {
      const rawMsg = body.message || "";
      if (response.status === 403 || /trial|sender|registered/i.test(rawMsg)) {
        throw new Error("MobileSasa trial only sends SMS to the platform owner's registered phone until a Business Registration Certificate unlocks full Sender ID access.");
      }
      throw new Error(rawMsg ? `MobileSasa error (${response.status}): ${rawMsg}` : `MobileSasa SMS failed (${response.status}).`);
    }
    return { delivered: true, mode: "mobilesasa" };
  }

  if (provider === "africastalking") {
    const atApiKey = process.env.AFRICASTALKING_API_KEY!.trim();
    const atUsername = process.env.AFRICASTALKING_USERNAME!.trim();
    const atSenderId = process.env.AFRICASTALKING_SENDER_ID?.trim();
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
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      throw new Error(`Africa's Talking SMS failed (${response.status}).`);
    }
    return { delivered: true, mode: "africastalking" };
  }

  if (provider === "twilio-verify") {
    const twilioSid = process.env.TWILIO_ACCOUNT_SID!.trim();
    const twilioToken = process.env.TWILIO_AUTH_TOKEN!.trim();
    const twilioVerifySid = process.env.TWILIO_VERIFY_SERVICE_SID!.trim();
    const basic = Buffer.from(`${twilioSid}:${twilioToken}`).toString("base64");
    const params = new URLSearchParams({ To: toPhoneE164, Channel: "sms" });
    const response = await fetch(`https://verify.twilio.com/v2/Services/${encodeURIComponent(twilioVerifySid)}/Verifications`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${basic}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params.toString(),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      const errBody = (await response.json().catch(() => ({}))) as { code?: number; message?: string };
      throw formatTwilioError(response.status, errBody, true);
    }
    return { delivered: true, mode: "twilio-verify" };
  }

  const twilioSid = process.env.TWILIO_ACCOUNT_SID!.trim();
  const twilioToken = process.env.TWILIO_AUTH_TOKEN!.trim();
  const twilioFrom = process.env.TWILIO_FROM_NUMBER!.trim();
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
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) {
    const errBody = (await response.json().catch(() => ({}))) as { code?: number; message?: string };
    throw formatTwilioError(response.status, errBody, false);
  }
  return { delivered: true, mode: "twilio" };
}

/** Sends a 6-digit phone OTP via configured SMS providers (with auto-fallback across providers) or local dev preview. */
export async function sendPhoneOtp(toPhoneE164: string, code: string): Promise<OtpSendResult> {
  const message = `Your Umoja 6-digit verification code is ${code}. Expires in 10 minutes. Never share this code.`;
  const providers = configuredPhoneProviders();

  if (providers.length > 0) {
    let firstError: unknown;
    for (const provider of providers) {
      try {
        return await deliverViaPhoneProvider(provider, toPhoneE164, message);
      } catch (error) {
        if (!firstError) firstError = error;
      }
    }
    throw firstError instanceof Error ? firstError : new Error("Could not send verification SMS.");
  }

  if (process.env.NODE_ENV === "production") {
    return { delivered: false, mode: "unconfigured" };
  }

  console.log(`[Umoja DEV PHONE OTP] To: ${toPhoneE164} | Code: ${code} (expires in 10 minutes)`);
  return { delivered: true, mode: "dev-preview", devCode: code };
}

/** Checks a user-submitted SMS code against Twilio Verify when using TWILIO_VERIFY_SERVICE_SID. */
export async function verifyTwilioVerifyCode(toPhoneE164: string, submittedCode: string): Promise<boolean> {
  const twilioSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const twilioToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const twilioVerifySid = process.env.TWILIO_VERIFY_SERVICE_SID?.trim();
  if (!twilioSid || !twilioToken || !twilioVerifySid) return false;
  const basic = Buffer.from(`${twilioSid}:${twilioToken}`).toString("base64");
  const params = new URLSearchParams({ To: toPhoneE164, Code: submittedCode.trim() });
  const response = await fetch(`https://verify.twilio.com/v2/Services/${encodeURIComponent(twilioVerifySid)}/VerificationCheck`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: params.toString(),
    signal: AbortSignal.timeout(8000),
  });
  const body = (await response.json().catch(() => ({}))) as { status?: string };
  return response.ok && body.status === "approved";
}

/** Reports non-secret OTP configuration readiness for /api/health diagnostics. */
export function otpDeliveryStatus() {
  const brevoReady = Boolean(process.env.BREVO_API_KEY?.trim());
  const smtpReady = Boolean(process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim());
  const emailProvider = brevoReady ? "brevo" : smtpReady ? "smtp" : "unconfigured";
  const phoneProvider = resolvePhoneProvider();

  return {
    emailSmtpConfigured: emailProvider !== "unconfigured",
    emailProvider: emailProvider as "brevo" | "smtp" | "unconfigured",
    phoneSmsConfigured: phoneProvider !== "unconfigured",
    phoneProvider,
    requirePhoneVerification: process.env.REQUIRE_PHONE_VERIFICATION !== "false",
  };
}
