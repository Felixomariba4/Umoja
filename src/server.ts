import "dotenv/config";
import express, { Request, Response, NextFunction } from "express";
import multer from "multer";
import { randomBytes, scryptSync, timingSafeEqual, randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod";
import { store } from "./data/store.js";
import { Campaign, CampaignComment, CampaignPhoto, CampaignUpdate, Contribution, Pledge } from "./domain/types.js";
import {
  canDiscoverCampaign,
  canManageCampaign,
  canViewCampaign,
  confirmedRaisedMinor,
  maskEmail,
  sanitizeCampaignView,
} from "./domain/campaignRules.js";
import { CAMPAIGN_CATEGORIES, isValidCategorySelection, resolveCategoryFields } from "./domain/categories.js";
import { UMOJA_RULES_VERSION, UMOJA_RULE_SECTIONS } from "./domain/rules.js";
import { generateOtpCode, hashOtpCode, normalizePhoneNumber, otpDeliveryStatus, sendOtpEmail, sendPhoneOtp, verifyOtpHash, verifyTwilioVerifyCode } from "./notifications/otpService.js";
import { PaystackProvider } from "./payments/paystackProvider.js";
import { IntaSendProvider } from "./payments/intasendProvider.js";
import { PayPalProvider } from "./payments/paypalProvider.js";
import { processVerifiedWebhook } from "./payments/webhookProcessor.js";
import { detectImageFormat } from "./storage/imageFormat.js";

const app = express();
app.set("trust proxy", 1);
const port = Number(process.env.PORT ?? 8787);
const photoUploadDir = resolve(process.env.UPLOADS_DIR ?? "uploads");
const webDistDir = resolve(process.cwd(), "services/web/dist");
const photoUpload = multer({ storage: multer.memoryStorage(), limits: { files: 1, fileSize: 5 * 1024 * 1024 } });
const paymentProvider = new PaystackProvider(
  process.env.PAYSTACK_KENYA_VERIFIED === "true",
  process.env.PAYSTACK_SECRET_KEY ?? "",
  process.env.PAYSTACK_WEBHOOK_SECRET ?? "",
);
const intaSendProvider = new IntaSendProvider(
  process.env.INTASEND_PUBLIC_KEY ?? "",
  process.env.INTASEND_SECRET_KEY ?? "",
  process.env.INTASEND_WEBHOOK_CHALLENGE ?? "",
);
const payPalProvider = new PayPalProvider(
  process.env.PAYPAL_CLIENT_ID ?? "",
  process.env.PAYPAL_CLIENT_SECRET ?? "",
  process.env.PAYPAL_WEBHOOK_ID ?? "",
  process.env.PAYPAL_ENV === "live" ? "live" : "sandbox",
);

function paymentProviderStatuses() {
  const paystackReady = Boolean(process.env.PAYSTACK_KENYA_VERIFIED === "true" && process.env.PAYSTACK_SECRET_KEY);
  return {
    intasend: {
      configured: intaSendProvider.isConfigured,
      mode: intaSendProvider.mode,
      currency: "KES" as const,
      label: "IntaSend (M-Pesa & Cards)",
    },
    paypal: {
      configured: payPalProvider.isConfigured,
      mode: payPalProvider.mode,
      currency: "USD" as const,
      label: "PayPal (Diaspora USD)",
    },
    paystack: {
      configured: paystackReady,
      mode: paystackReady ? ((process.env.PAYSTACK_SECRET_KEY ?? "").startsWith("sk_live_") ? "live" : "sandbox") : "unconfigured",
      currency: "KES" as const,
      label: "Paystack Kenya (Direct ACCT_)",
    },
  };
}

// Persist state before returning successful API responses when PostgreSQL is configured.
app.use((_req, res, next) => {
  const sendJson = res.json.bind(res);
  res.json = ((body?: unknown) => {
    const pending = store.persist();
    if (!pending) {
      sendJson(body);
      return res;
    }
    void pending.then(() => sendJson(body)).catch((error: unknown) => {
      console.error("Could not persist application state:", error);
      if (!res.headersSent) {
        res.status(503);
        sendJson({ error: "The service could not save this change. Please retry." });
      }
    });
    return res;
  }) as Response["json"];
  next();
});

function cookieValue(req: Request, key: string): string | undefined {
  const raw = req.headers.cookie;
  if (!raw) return undefined;
  const item = raw.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${key}=`));
  return item ? decodeURIComponent(item.slice(key.length + 1)) : undefined;
}
function currentUser(req: Request) {
  return store.userFromToken(cookieValue(req, "umoja_session"));
}
function requireUser(req: Request, res: Response): boolean {
  if (!currentUser(req)) {
    res.status(401).json({ error: "Sign in to continue." });
    return false;
  }
  return true;
}
function requireAdmin(req: Request, res: Response): boolean {
  if (!requireUser(req, res)) return false;
  if (!currentUser(req)?.roles.includes("admin")) {
    res.status(403).json({ error: "Administrator access required." });
    return false;
  }
  return true;
}
function errorHandler(error: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (error instanceof z.ZodError) {
    res.status(400).json({ error: error.issues[0]?.message || "Please check the information and try again.", details: error.issues });
    return;
  }
  if (error instanceof multer.MulterError) {
    const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
    res.status(status).json({ error: status === 413 ? "Photo must be 5 MB or smaller." : "Choose one photo to upload." });
    return;
  }
  console.error(error);
  res.status(500).json({ error: "Something went wrong. Please try again." });
}
function safeCampaign(campaign: Campaign, includePrivate = false) {
  return sanitizeCampaignView({
    ...campaign,
    raisedMinor: confirmedRaisedMinor(campaign.id, store.contributions.values(), "KES"),
    raisedUsdMinor: confirmedRaisedMinor(campaign.id, store.contributions.values(), "USD"),
    contributionCount: [...store.contributions.values()].filter((item) => item.campaignId === campaign.id && item.status === "paid").length,
    pledgedMinor: [...store.pledges.values()].filter((pledge) => pledge.campaignId === campaign.id).reduce((sum, pledge) => sum + pledge.amountMinor, 0),
    pledgeCount: [...store.pledges.values()].filter((pledge) => pledge.campaignId === campaign.id).length,
    updates: [...campaign.updates].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    photos: [...campaign.photos].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    comments: [...campaign.comments].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  }, includePrivate);
}
function canManage(req: Request, campaign: Campaign) {
  const user = currentUser(req);
  return canManageCampaign(campaign, user?.id, user?.roles.includes("admin"));
}
function isVisible(req: Request, campaign: Campaign) {
  return canViewCampaign(campaign, currentUser(req)?.id, currentUser(req)?.roles.includes("admin"));
}
function passwordDigest(password: string, salt = randomBytes(16).toString("hex")) {
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}
function passwordMatches(password: string, digest: string) {
  const [salt, hashed] = digest.split(":");
  if (!salt || !hashed) return false;
  const expected = Buffer.from(hashed, "hex");
  const actual = scryptSync(password, salt, 64);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
function sessionCookie(token: string, clear = false) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `umoja_session=${clear ? "" : encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${clear ? 0 : 60 * 60 * 24 * 14}${secure}`;
}

function applyWebhookOutcome(
  res: Response,
  auditLabel: string,
  verified: { eventId?: string; eventType?: string; reference?: string; amount?: unknown; currency?: unknown },
) {
  if (!verified.eventId) return res.status(200).json({ received: true });
  if (store.processedWebhooks.has(verified.eventId)) return res.status(200).json({ received: true, duplicate: true });
  const outcome = processVerifiedWebhook({
    eventId: verified.eventId,
    eventType: String(verified.eventType ?? ""),
    reference: verified.reference,
    amount: verified.amount,
    currency: verified.currency,
  }, store.paymentAttempts, store.contributions, store.processedWebhooks);
  if (outcome === "mismatch") return res.status(409).json({ error: "Payment does not reconcile with the recorded attempt." });
  if (outcome === "duplicate") return res.status(200).json({ received: true, duplicate: true });
  store.recordAudit(null, auditLabel, "webhook_event", verified.eventId);
  return res.status(200).json({ received: true, ignored: outcome === "ignored" });
}

app.get("/api/health", (_req, res) => {
  const providers = paymentProviderStatuses();
  const anyLiveOrSandbox = providers.intasend.configured || providers.paypal.configured || providers.paystack.configured;
  res.json({
    status: "ok",
    persistence: store.persistenceMode,
    payments: anyLiveOrSandbox ? "configured" : "disabled-pending-launch-approval",
    providers,
    otp: otpDeliveryStatus(),
  });
});

app.get("/api/payments/providers", (_req, res) => {
  res.json({ providers: paymentProviderStatuses() });
});

// Verify the HMAC over the exact request bytes, not a JSON reserialization.
app.post("/api/payments/paystack/webhook", express.raw({ type: "application/json", limit: "256kb" }), (req, res) => {
  const raw = Buffer.isBuffer(req.body) ? req.body.toString("utf8") : "";
  const verified = paymentProvider.verifyWebhook(raw, req.header("x-paystack-signature"));
  if (!verified.valid) return res.status(401).json({ error: "Invalid webhook signature." });
  if (!verified.eventId) return res.status(200).json({ received: true });
  let event: any;
  try { event = JSON.parse(raw); } catch { return res.status(400).json({ error: "Malformed event." }); }
  return applyWebhookOutcome(res, `payment_webhook:${String(event.event)}`, {
    eventId: verified.eventId,
    eventType: String(event.event ?? ""),
    reference: event.data?.reference,
    amount: event.data?.amount,
    currency: event.data?.currency,
  });
});

app.post("/api/payments/intasend/webhook", express.raw({ type: "application/json", limit: "256kb" }), (req, res) => {
  const raw = Buffer.isBuffer(req.body) ? req.body.toString("utf8") : "";
  const verified = intaSendProvider.verifyWebhook(raw);
  if (!verified.valid) return res.status(401).json({ error: "Invalid IntaSend webhook challenge." });
  return applyWebhookOutcome(res, `intasend_webhook:${verified.eventType ?? "event"}`, {
    eventId: verified.eventId,
    eventType: verified.eventType,
    reference: verified.reference,
    amount: verified.amountMinor,
    currency: verified.currency,
  });
});

app.post("/api/payments/paypal/webhook", express.raw({ type: "application/json", limit: "256kb" }), async (req, res) => {
  const raw = Buffer.isBuffer(req.body) ? req.body.toString("utf8") : "";
  const verified = await payPalProvider.verifyWebhook({
    "paypal-auth-algo": req.header("paypal-auth-algo"),
    "paypal-cert-url": req.header("paypal-cert-url"),
    "paypal-transmission-id": req.header("paypal-transmission-id"),
    "paypal-transmission-sig": req.header("paypal-transmission-sig"),
    "paypal-transmission-time": req.header("paypal-transmission-time"),
  }, raw);
  if (!verified.valid) return res.status(401).json({ error: "Invalid PayPal webhook signature." });
  return applyWebhookOutcome(res, `paypal_webhook:${verified.eventType ?? "event"}`, {
    eventId: verified.eventId,
    eventType: verified.eventType,
    reference: verified.reference,
    amount: verified.amountMinor,
    currency: verified.currency,
  });
});

app.use(express.json({ limit: "256kb" }));

app.get("/api/rules", (_req, res) => {
  res.json({ version: UMOJA_RULES_VERSION, sections: UMOJA_RULE_SECTIONS });
});

async function issueEmailOtpForUser(user: NonNullable<ReturnType<typeof currentUser>>) {
  const code = generateOtpCode();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  store.emailOtps.set(user.id, {
    email: user.email,
    codeHash: hashOtpCode(user.email, code),
    expiresAt,
    attempts: 0,
  });
  const result = await sendOtpEmail(user.email, code);
  store.recordAudit(user.id, "auth_otp_sent", "user", user.id);
  return result;
}

async function issuePhoneOtpForUser(user: NonNullable<ReturnType<typeof currentUser>>, phoneE164: string) {
  const code = generateOtpCode();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  const result = await sendPhoneOtp(phoneE164, code);
  store.phoneOtps.set(user.id, {
    phone: phoneE164,
    codeHash: hashOtpCode(phoneE164, code),
    expiresAt,
    attempts: 0,
    provider: result.mode === "twilio-verify" ? "twilio-verify" : "local",
  });
  store.recordAudit(user.id, "auth_phone_otp_sent", "user", user.id);
  return result;
}

async function verifyOtpChallenge<T extends { codeHash: string; expiresAt: string; attempts: number; provider?: "twilio-verify" | "local" }>(
  challenges: Map<string, T>,
  userId: string,
  subjectMatches: (challenge: T) => boolean,
  subjectValue: string,
  submittedCode: string,
  res: Response,
): Promise<boolean> {
  const challenge = challenges.get(userId);
  if (!challenge || !subjectMatches(challenge)) {
    res.status(400).json({ error: "No active OTP request found. Request a new code first." });
    return false;
  }
  if (Date.now() > Date.parse(challenge.expiresAt)) {
    challenges.delete(userId);
    res.status(400).json({ error: "That OTP code has expired. Request a new code." });
    return false;
  }
  if (challenge.attempts >= 5) {
    challenges.delete(userId);
    res.status(429).json({ error: "Too many incorrect attempts. Request a new OTP code." });
    return false;
  }
  const matched = challenge.provider === "twilio-verify"
    ? await verifyTwilioVerifyCode(subjectValue, submittedCode)
    : verifyOtpHash(subjectValue, submittedCode, challenge.codeHash);
  if (!matched) {
    challenge.attempts += 1;
    res.status(400).json({ error: `Incorrect OTP code. ${5 - challenge.attempts} attempts remaining.` });
    return false;
  }
  challenges.delete(userId);
  return true;
}

function phoneVerificationRequired() {
  return process.env.REQUIRE_PHONE_VERIFICATION !== "false";
}

function userCanPublish(user: NonNullable<ReturnType<typeof currentUser>>) {
  return user.emailVerified && (!phoneVerificationRequired() || user.phoneVerified);
}

app.post("/api/auth/register", async (req, res) => {
  const input = z.object({
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().email().max(254),
    password: z.string().min(12).max(200),
    phone: z.string().trim().min(7).max(24).optional(),
    gender: z.enum(["woman", "man", "non_binary", "self_described", "prefer_not_to_say"]).optional(),
    acceptRules: z.boolean().refine((value) => value === true, "You must agree to the Umoja Rules before creating an account."),
  }).parse(req.body);
  let normalizedPhone: string | undefined;
  if (input.phone) {
    const parsed = normalizePhoneNumber(input.phone);
    if (!parsed) {
      return res.status(400).json({ error: "Enter a valid Kenyan mobile number (e.g. 0712345678 or +254712345678)." });
    }
    normalizedPhone = parsed;
  }
  if (store.userByEmail(input.email)) return res.status(409).json({ error: "An account with that email already exists." });
  const admins = (process.env.ADMIN_EMAILS ?? "").toLowerCase().split(",").map((x) => x.trim()).filter(Boolean);
  const roles: ("organizer" | "contributor" | "admin")[] = admins.includes(input.email.toLowerCase())
    ? ["organizer", "contributor", "admin"]
    : ["organizer", "contributor"];
  const acceptedAt = new Date().toISOString();
  const user = store.createUser(
    input.name,
    input.email,
    roles,
    passwordDigest(input.password),
    normalizedPhone,
    input.gender,
    UMOJA_RULES_VERSION,
    acceptedAt,
  );
  store.recordAudit(user.id, "auth_rules_accepted", "user", user.id);
  const otpResult = await issueEmailOtpForUser(user).catch((error) => {
    console.error("Failed to send registration OTP email:", error instanceof Error ? error.message : error);
    return { delivered: false, mode: "unconfigured" as const, devCode: undefined };
  });
  let phoneOtpError: string | undefined;
  const phoneOtpResult = normalizedPhone
    ? await issuePhoneOtpForUser(user, normalizedPhone).catch((error) => {
        phoneOtpError = error instanceof Error ? error.message : String(error);
        console.error("Failed to send registration phone OTP:", phoneOtpError);
        return { delivered: false, mode: "unconfigured" as const, devCode: undefined };
      })
    : undefined;
  const token = store.createSession(user.id);
  res.setHeader("Set-Cookie", sessionCookie(token));
  const emailDeliveredLive = otpResult.mode === "smtp" || otpResult.mode === "brevo";
  res.status(201).json({
    user: publicUser(user),
    requirePhoneVerification: phoneVerificationRequired(),
    otp: { sent: otpResult.delivered, mode: otpResult.mode, devCode: otpResult.devCode },
    phoneOtp: phoneOtpResult
      ? { sent: phoneOtpResult.delivered, mode: phoneOtpResult.mode, devCode: phoneOtpResult.devCode, error: phoneOtpError }
      : undefined,
    verification: emailDeliveredLive
      ? `A 6-digit verification code was sent to ${user.email}.${phoneOtpResult?.delivered ? ` Phone verification code also sent to ${normalizedPhone}.` : phoneOtpError ? ` (Phone SMS note: ${phoneOtpError})` : ""}`
      : otpResult.delivered
        ? "Dev OTP preview generated on My account (configure BREVO_API_KEY / SMS keys for live inbox/SMS delivery)."
        : "Account created! Complete Email verification below on My account.",
  });
});

app.post("/api/auth/otp/send", async (req, res) => {
  if (!requireUser(req, res)) return;
  const user = currentUser(req)!;
  if (user.emailVerified) {
    return res.json({ ok: true, alreadyVerified: true, message: "Your email is already verified." });
  }
  try {
    const otpResult = await issueEmailOtpForUser(user);
    if (!otpResult.delivered) {
      return res.status(503).json({ error: "Email OTP delivery is not configured on the server." });
    }
    const isLive = otpResult.mode === "smtp" || otpResult.mode === "brevo";
    res.json({
      ok: true,
      mode: otpResult.mode,
      devCode: otpResult.devCode,
      message: isLive
        ? `Verification OTP sent to ${user.email}.`
        : `Dev OTP generated for ${user.email} (check server log or preview).`,
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    console.error("Failed to send email OTP:", detail);
    return res.status(502).json({
      error: detail.startsWith("Brevo ") ? detail : "Could not send verification email right now. Check server email settings.",
    });
  }
});

app.post("/api/auth/otp/verify", async (req, res) => {
  if (!requireUser(req, res)) return;
  const user = currentUser(req)!;
  const input = z.object({
    code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit OTP code."),
  }).parse(req.body);
  if (!(await verifyOtpChallenge(store.emailOtps, user.id, (c) => c.email === user.email, user.email, input.code, res))) {
    return;
  }
  user.emailVerified = true;
  store.recordAudit(user.id, "auth_email_verified", "user", user.id);
  res.json({ ok: true, user: publicUser(user), message: "Email verified successfully." });
});

app.post("/api/auth/phone-otp/send", async (req, res) => {
  if (!requireUser(req, res)) return;
  const user = currentUser(req)!;
  const input = z.object({ phone: z.string().trim().min(7).max(24).optional() }).parse(req.body ?? {});
  const rawPhone = input.phone ?? user.phone ?? "";
  const normalizedPhone = normalizePhoneNumber(rawPhone);
  if (!normalizedPhone) {
    return res.status(400).json({ error: "Enter a valid Kenyan mobile number first (e.g. 0712345678 or +254712345678)." });
  }
  if (user.phone !== normalizedPhone) {
    user.phone = normalizedPhone;
    user.phoneVerified = false;
    store.phoneOtps.delete(user.id);
  }
  if (user.phoneVerified) {
    return res.json({ ok: true, alreadyVerified: true, user: publicUser(user), message: "Your phone number is already verified." });
  }
  try {
    const phoneOtp = await issuePhoneOtpForUser(user, normalizedPhone);
    if (!phoneOtp.delivered) {
      return res.status(503).json({
        error: "Phone SMS verification is not configured on this server yet (add Africa's Talking or Twilio credentials in environment variables).",
        user: publicUser(user),
      });
    }
    res.json({
      ok: true,
      mode: phoneOtp.mode,
      devCode: phoneOtp.devCode,
      user: publicUser(user),
      message: phoneOtp.mode === "dev-preview"
        ? `Dev phone OTP generated for ${normalizedPhone}.`
        : `6-digit verification SMS sent to ${normalizedPhone}.`,
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    console.error("Failed to send phone OTP:", detail);
    const isActionable = detail.startsWith("Twilio ") || detail.startsWith("MobileSasa ") || detail.startsWith("Africa's Talking ");
    return res.status(502).json({
      error: isActionable ? detail : "Could not send verification SMS right now. Please try again.",
    });
  }
});

app.post("/api/auth/phone-otp/verify", async (req, res) => {
  if (!requireUser(req, res)) return;
  const user = currentUser(req)!;
  if (!user.phone) {
    return res.status(400).json({ error: "Add a phone number first before verifying." });
  }
  const input = z.object({
    code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit phone OTP code."),
  }).parse(req.body);
  if (!(await verifyOtpChallenge(store.phoneOtps, user.id, (c) => c.phone === user.phone, user.phone, input.code, res))) {
    return;
  }
  user.phoneVerified = true;
  store.recordAudit(user.id, "auth_phone_verified", "user", user.id);
  res.json({ ok: true, user: publicUser(user), message: "Phone number verified successfully." });
});
app.post("/api/auth/login", (req, res) => {
  const input = z.object({ email: z.string().email(), password: z.string().min(1) }).parse(req.body);
  const user = store.userByEmail(input.email);
  if (!user?.passwordHash || !passwordMatches(input.password, user.passwordHash)) {
    return res.status(401).json({ error: "Email or password is incorrect." });
  }
  const token = store.createSession(user.id);
  res.setHeader("Set-Cookie", sessionCookie(token));
  res.json({ user: publicUser(user) });
});
function publicUser(user: NonNullable<ReturnType<typeof currentUser>>) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    gender: user.gender,
    roles: user.roles,
    emailVerified: user.emailVerified,
    phoneVerified: user.phoneVerified,
    acceptedRulesVersion: user.acceptedRulesVersion,
    acceptedRulesAt: user.acceptedRulesAt,
    defaultAnonymous: user.defaultAnonymous ?? true,
    payoutMethod: user.payoutMethod,
  };
}
app.get("/api/auth/me", (req, res) => {
  const user = currentUser(req);
  res.json({ user: user ? publicUser(user) : null, requirePhoneVerification: phoneVerificationRequired() });
});
app.patch("/api/account", (req, res) => {
  if (!requireUser(req, res)) return;
  const user = currentUser(req)!;
  const input = z.object({
    name: z.string().trim().min(2).max(100).optional(),
    phone: z.union([z.literal(""), z.string().trim().min(7).max(24)]).optional(),
    gender: z.union([z.literal(""), z.enum(["woman", "man", "non_binary", "self_described", "prefer_not_to_say"])]).optional(),
    defaultAnonymous: z.boolean().optional(),
  }).parse(req.body);
  if (input.name !== undefined) user.name = input.name;
  if (input.phone !== undefined) {
    const trimmed = input.phone.trim();
    if (!trimmed) {
      user.phone = undefined;
      user.phoneVerified = false;
      store.phoneOtps.delete(user.id);
    } else {
      const normalized = normalizePhoneNumber(trimmed);
      if (!normalized) {
        return res.status(400).json({ error: "Enter a valid Kenyan mobile number (e.g. 0712345678 or +254712345678)." });
      }
      if (normalized !== user.phone) {
        user.phone = normalized;
        user.phoneVerified = false;
        store.phoneOtps.delete(user.id);
      }
    }
  }
  if (input.gender !== undefined) user.gender = input.gender || undefined;
  if (input.defaultAnonymous !== undefined) user.defaultAnonymous = input.defaultAnonymous;
  store.recordAudit(user.id, "account_updated", "user", user.id);
  res.json({ user: publicUser(user) });
});
app.patch("/api/payout-preferences", (req, res) => {
  if (!requireUser(req, res)) return;
  const user = currentUser(req)!;
  const input = z.object({
    channel: z.enum(["mpesa", "bank", "card_subaccount"]),
    accountLabel: z.string().trim().max(80).optional(),
  }).parse(req.body);
  user.payoutMethod = {
    ...user.payoutMethod,
    channel: input.channel,
    accountLabel: input.accountLabel || undefined,
    settlementCurrency: "KES",
    updatedAt: new Date().toISOString(),
  };
  store.recordAudit(user.id, "payout_preference_updated", "user", user.id);
  res.json({ user: publicUser(user) });
});
app.post("/api/payout/paystack/link", async (req, res) => {
  if (!requireUser(req, res)) return;
  const user = currentUser(req)!;
  const input = z.object({
    subaccountCode: z.string().trim().regex(/^ACCT_[a-zA-Z0-9]+$/, "Enter a valid Paystack subaccount code starting with ACCT_."),
    channel: z.enum(["mpesa", "bank", "card_subaccount"]).optional(),
    accountLabel: z.string().trim().max(80).optional(),
  }).parse(req.body);
  const verification = await paymentProvider.verifySubaccount(input.subaccountCode);
  if (!verification.ok) {
    return res.status(400).json({ error: verification.message });
  }
  user.payoutMethod = {
    provider: "paystack",
    channel: input.channel ?? (user.payoutMethod?.channel === "bank" || user.payoutMethod?.channel === "card_subaccount" ? user.payoutMethod.channel : "mpesa"),
    accountLabel: input.accountLabel !== undefined ? (input.accountLabel || undefined) : user.payoutMethod?.accountLabel,
    settlementCurrency: "KES",
    subaccountCode: input.subaccountCode,
    businessName: verification.businessName,
    settlementBank: verification.settlementBank,
    verificationStatus: verification.status,
    updatedAt: new Date().toISOString(),
  };
  store.recordAudit(user.id, "paystack_subaccount_linked", "user", user.id);
  res.json({ user: publicUser(user), verification });
});
app.post("/api/payout/intasend/link", (req, res) => {
  if (!requireUser(req, res)) return;
  const user = currentUser(req)!;
  const input = z.object({
    intasendWalletId: z.string().trim().regex(/^[a-zA-Z0-9_-]{4,64}$/, "Enter an IntaSend Wallet ID (4-64 letters/numbers) or leave blank to use platform settlement.").optional().or(z.literal("")),
    accountLabel: z.string().trim().max(80).optional(),
  }).parse(req.body);
  const walletId = input.intasendWalletId ? input.intasendWalletId.trim() : undefined;
  user.payoutMethod = {
    provider: "intasend",
    channel: "intasend_wallet",
    accountLabel: input.accountLabel !== undefined ? (input.accountLabel || undefined) : user.payoutMethod?.accountLabel,
    settlementCurrency: "KES",
    intasendWalletId: walletId,
    verificationStatus: intaSendProvider.isConfigured ? "verified" : "pending_api_check",
    updatedAt: new Date().toISOString(),
  };
  store.recordAudit(user.id, "intasend_payout_linked", "user", user.id);
  res.json({
    user: publicUser(user),
    message: intaSendProvider.isConfigured
      ? "IntaSend KES payout preference linked."
      : "Saved for onboarding preview. Configure INTASEND_PUBLIC_KEY and INTASEND_SECRET_KEY in .env to enable checkout.",
  });
});
app.post("/api/payout/paypal/link", (req, res) => {
  if (!requireUser(req, res)) return;
  const user = currentUser(req)!;
  const input = z.object({
    paypalEmail: z.string().trim().email("Enter a valid PayPal email address.").max(254),
    accountLabel: z.string().trim().max(80).optional(),
  }).parse(req.body);
  user.payoutMethod = {
    provider: "paypal",
    channel: "paypal_email",
    accountLabel: input.accountLabel !== undefined ? (input.accountLabel || undefined) : user.payoutMethod?.accountLabel,
    settlementCurrency: "USD",
    paypalEmail: input.paypalEmail.toLowerCase(),
    verificationStatus: payPalProvider.isConfigured ? "verified" : "pending_api_check",
    updatedAt: new Date().toISOString(),
  };
  store.recordAudit(user.id, "paypal_payout_linked", "user", user.id);
  res.json({
    user: publicUser(user),
    message: payPalProvider.isConfigured
      ? "PayPal USD payout email linked privately to your account."
      : "Saved for onboarding preview. Configure PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET in .env to enable USD checkout.",
  });
});
const unlinkPayout = (req: Request, res: Response) => {
  if (!requireUser(req, res)) return;
  const user = currentUser(req)!;
  user.payoutMethod = undefined;
  store.recordAudit(user.id, "payout_link_removed", "user", user.id);
  res.json({ user: publicUser(user) });
};
app.delete("/api/payout/paystack/link", unlinkPayout);
app.delete("/api/payout/link", unlinkPayout);
app.post("/api/auth/logout", (req, res) => {
  const token = cookieValue(req, "umoja_session");
  if (token) store.removeSession(token);
  res.setHeader("Set-Cookie", sessionCookie("", true));
  res.json({ ok: true });
});

const webUrl = z.string().url().max(2000).refine((value) => {
  const protocol = new URL(value).protocol;
  return protocol === "https:" || protocol === "http:";
}, "Only HTTP(S) image URLs are supported.");
const campaignInput = z.object({
  title: z.string().trim().min(5).max(120),
  description: z.string().trim().min(20).max(5000),
  category: z.enum(CAMPAIGN_CATEGORIES),
  customCategory: z.string().trim().max(80).optional(),
  targetMinor: z.number().int().positive().max(1_000_000_000),
  startsOn: z.string().date(),
  endsOn: z.string().date(),
  eventDate: z.string().date().optional(),
  eventLocation: z.string().trim().max(200).optional(),
  coverImage: webUrl.optional(),
  recipientType: z.enum(["organizer", "beneficiary", "organization"]),
  recipientName: z.string().trim().min(2).max(120),
  access: z.enum(["public", "unlisted"]),
});
app.get("/api/campaigns", (req, res) => {
  const category = typeof req.query.category === "string" ? req.query.category : undefined;
  const campaigns = [...store.campaigns.values()]
    .filter(canDiscoverCampaign)
    .filter((campaign) => !category || campaign.category === category)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((campaign) => safeCampaign(campaign, false));
  res.json({ campaigns, categories: CAMPAIGN_CATEGORIES });
});
app.get("/api/dashboard/campaigns", (req, res) => {
  if (!requireUser(req, res)) return;
  const user = currentUser(req)!;
  const campaigns = [...store.campaigns.values()].filter((c) => c.organizerId === user.id).map((campaign) => safeCampaign(campaign, true));
  res.json({ campaigns, verified: userCanPublish(user), requirePhoneVerification: phoneVerificationRequired() });
});
app.post("/api/campaigns", (req, res) => {
  if (!requireUser(req, res)) return;
  const user = currentUser(req)!;
  if (!user.roles.includes("organizer")) return res.status(403).json({ error: "Organizer access required." });
  const input = campaignInput.parse(req.body);
  if (input.endsOn < input.startsOn) return res.status(400).json({ error: "End date must be on or after the start date." });
  const categoryFields = resolveCategoryFields(input.category, input.customCategory);
  if (!isValidCategorySelection(categoryFields.category, categoryFields.customCategory)) {
    return res.status(400).json({ error: "Please enter a custom name (at least 2 characters) when selecting Other." });
  }
  const campaign: Campaign = {
    id: randomUUID(), organizerId: user.id, ...input, ...categoryFields, currency: "KES", status: "draft",
    updates: [], photos: [], comments: [], createdAt: new Date().toISOString(),
  };
  store.campaigns.set(campaign.id, campaign);
  res.status(201).json({
    campaign: safeCampaign(campaign, true),
    message: phoneVerificationRequired()
      ? "Saved as a draft. Verified email and phone are required before publishing."
      : "Saved as a draft. Email verification is required before publishing.",
  });
});
app.get("/api/campaigns/:id", (req, res) => {
  const campaign = store.campaigns.get(req.params.id);
  if (!campaign || !isVisible(req, campaign)) return res.status(404).json({ error: "Campaign not found." });
  res.json({ campaign: safeCampaign(campaign, canManage(req, campaign)) });
});
app.get("/api/campaigns/:id/pledges", (req, res) => {
  if (!requireUser(req, res)) return;
  const campaign = store.campaigns.get(req.params.id);
  if (!campaign) return res.status(404).json({ error: "Campaign not found." });
  if (!canManage(req, campaign)) return res.status(403).json({ error: "Only the organizer can view pledge records." });
  const pledges = [...store.pledges.values()]
    .filter((pledge) => pledge.campaignId === campaign.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(({ id, campaignId, displayName, amountMinor, note, createdAt }) => ({ id, campaignId, displayName, amountMinor, note, createdAt }));
  res.json({ pledges });
});
app.post("/api/campaigns/:id/publish", (req, res) => {
  if (!requireUser(req, res)) return;
  const campaign = store.campaigns.get(req.params.id);
  if (!campaign) return res.status(404).json({ error: "Campaign not found." });
  if (!canManage(req, campaign)) return res.status(403).json({ error: "You cannot publish this campaign." });
  const user = currentUser(req)!;
  if (!userCanPublish(user)) {
    return res.status(403).json({
      error: phoneVerificationRequired()
        ? "Verify both your email and phone number on My account before publishing."
        : "Verify your email address via OTP on My account before publishing.",
    });
  }
  campaign.status = "published";
  res.json({ campaign: safeCampaign(campaign, true) });
});
app.patch("/api/campaigns/:id", (req, res) => {
  if (!requireUser(req, res)) return;
  const campaign = store.campaigns.get(req.params.id);
  if (!campaign) return res.status(404).json({ error: "Campaign not found." });
  if (!canManage(req, campaign)) return res.status(403).json({ error: "You cannot edit this campaign." });
  const input = campaignInput.partial().parse(req.body);
  if ((input.endsOn ?? campaign.endsOn) < (input.startsOn ?? campaign.startsOn)) {
    return res.status(400).json({ error: "End date must be on or after the start date." });
  }
  if (input.category !== undefined || input.customCategory !== undefined) {
    const nextCategory = (input.category ?? campaign.category) as typeof CAMPAIGN_CATEGORIES[number];
    const nextCustom = input.customCategory !== undefined ? input.customCategory : campaign.customCategory;
    const categoryFields = resolveCategoryFields(nextCategory, nextCustom);
    if (!isValidCategorySelection(categoryFields.category, categoryFields.customCategory)) {
      return res.status(400).json({ error: "Please enter a custom name (at least 2 characters) when selecting Other." });
    }
    Object.assign(campaign, input, categoryFields);
  } else {
    Object.assign(campaign, input);
  }
  res.json({ campaign: safeCampaign(campaign, true) });
});
app.post("/api/campaigns/:id/updates", (req, res) => {
  if (!requireUser(req, res)) return;
  const campaign = store.campaigns.get(req.params.id);
  if (!campaign) return res.status(404).json({ error: "Campaign not found." });
  if (!canManage(req, campaign)) return res.status(403).json({ error: "You cannot update this campaign." });
  const { message } = z.object({ message: z.string().trim().min(5).max(2000) }).parse(req.body);
  const update: CampaignUpdate = { id: randomUUID(), message, createdAt: new Date().toISOString() };
  campaign.updates.unshift(update);
  res.status(201).json({ update });
});
app.post("/api/campaigns/:id/photos", (req, res) => {
  if (!requireUser(req, res)) return;
  const campaign = store.campaigns.get(req.params.id);
  if (!campaign) return res.status(404).json({ error: "Campaign not found." });
  if (!canManage(req, campaign)) return res.status(403).json({ error: "You cannot add photos to this campaign." });
  const input = z.object({ url: webUrl, caption: z.string().trim().max(200).default("") }).parse(req.body);
  const photo: CampaignPhoto = { id: randomUUID(), ...input, createdAt: new Date().toISOString() };
  campaign.photos.unshift(photo);
  res.status(201).json({ photo });
});
app.post(
  "/api/campaigns/:id/photos/upload",
  (req, res, next) => {
    if (!requireUser(req, res)) return;
    const campaignId = req.params.id;
    if (typeof campaignId !== "string") return res.status(404).json({ error: "Campaign not found." });
    const campaign = store.campaigns.get(campaignId);
    if (!campaign) return res.status(404).json({ error: "Campaign not found." });
    if (!canManage(req, campaign)) return res.status(403).json({ error: "You cannot add photos to this campaign." });
    if (process.env.NODE_ENV === "production") {
      return res.status(503).json({ error: "Computer uploads are available in local preview only until durable hosted storage is configured." });
    }
    next();
  },
  photoUpload.single("photo"),
  async (req, res, next) => {
    try {
      const campaignId = req.params.id;
      if (typeof campaignId !== "string") return res.status(404).json({ error: "Campaign not found." });
      const campaign = store.campaigns.get(campaignId);
      if (!campaign || !canManage(req, campaign)) return res.status(404).json({ error: "Campaign not found." });
      if (!req.file) return res.status(400).json({ error: "Choose an image file to upload." });
      const format = detectImageFormat(req.file.buffer);
      if (!format) return res.status(415).json({ error: "Upload a valid JPEG, PNG, or WebP image." });

      const filename = `${randomUUID()}.${format.extension}`;
      await mkdir(photoUploadDir, { recursive: true });
      await writeFile(resolve(photoUploadDir, filename), req.file.buffer, { flag: "wx" });
      const photo: CampaignPhoto = {
        id: randomUUID(),
        url: `/api/uploads/${filename}`,
        caption: "",
        createdAt: new Date().toISOString(),
      };
      campaign.photos.unshift(photo);
      res.status(201).json({ photo });
    } catch (error) {
      next(error);
    }
  },
);
app.get("/api/uploads/:filename", (req, res, next) => {
  const { filename } = req.params;
  if (process.env.NODE_ENV === "production" || !/^[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(filename)) {
    return res.status(404).end();
  }
  const photoUrl = `/api/uploads/${filename}`;
  const campaign = [...store.campaigns.values()].find((item) => item.photos.some((photo) => photo.url === photoUrl));
  if (!campaign || !isVisible(req, campaign)) return res.status(404).end();

  res.setHeader("X-Content-Type-Options", "nosniff");
  res.sendFile(resolve(photoUploadDir, filename), (error) => {
    if (!error) return;
    if (!res.headersSent && (error as NodeJS.ErrnoException).code === "ENOENT") {
      res.status(404).end();
      return;
    }
    if (!res.headersSent) next(error);
  });
});
app.post("/api/campaigns/:id/comments", (req, res) => {
  const campaign = store.campaigns.get(req.params.id);
  if (!campaign || campaign.status !== "published") return res.status(404).json({ error: "Campaign not found." });
  const input = z.object({ displayName: z.string().trim().min(2).max(80), message: z.string().trim().min(2).max(500) }).parse(req.body);
  const comment: CampaignComment = { id: randomUUID(), ...input, createdAt: new Date().toISOString() };
  campaign.comments.unshift(comment);
  res.status(201).json({ comment });
});
app.post("/api/campaigns/:id/pledges", (req, res) => {
  const campaign = store.campaigns.get(req.params.id);
  if (!campaign || campaign.status !== "published") return res.status(404).json({ error: "Campaign not found." });
  const input = z.object({ displayName: z.string().trim().min(2).max(80), amountMinor: z.number().int().positive().max(100_000_000), note: z.string().trim().max(300).default("") }).parse(req.body);
  const user = currentUser(req);
  const pledge: Pledge = { id: randomUUID(), campaignId: campaign.id, userId: user?.id ?? null, ...input, createdAt: new Date().toISOString() };
  store.pledges.set(pledge.id, pledge);
  res.status(201).json({ pledge, message: "Pledge recorded separately. It does not count as money raised." });
});
app.post("/api/campaigns/:id/contributions/checkout", async (req, res) => {
  const campaign = store.campaigns.get(req.params.id);
  if (!campaign || campaign.status !== "published") return res.status(404).json({ error: "Campaign not found." });
  const input = z.object({
    amountMinor: z.number().int().positive().max(100_000_000),
    email: z.string().email().max(254),
    displayName: z.string().trim().max(80).optional(),
    anonymous: z.boolean().default(false),
    tribute: z.string().trim().max(500).default(""),
    provider: z.enum(["paystack", "intasend", "paypal"]).default("intasend"),
    currency: z.enum(["KES", "USD"]).optional(),
    phoneNumber: z.string().trim().max(20).optional(),
  }).parse(req.body);
  const currency = input.provider === "paypal" ? "USD" : (input.currency ?? "KES");
  const reference = `umoja_${randomUUID().replace(/-/g, "")}`;
  const organizer = store.users.get(campaign.organizerId);
  const host = req.get("host");
  const baseOrigin = host ? `${req.protocol}://${host}` : `http://localhost:${port}`;
  const campaignUrl = `${baseOrigin}/campaign/${encodeURIComponent(campaign.id)}`;

  const result = input.provider === "intasend"
    ? await intaSendProvider.initializeCheckout({
        reference,
        amountMinor: input.amountMinor,
        currency,
        email: input.email,
        campaignId: campaign.id,
        provider: "intasend",
        phoneNumber: input.phoneNumber || undefined,
        walletId: organizer?.payoutMethod?.provider === "intasend" ? organizer.payoutMethod.intasendWalletId : undefined,
        returnUrl: `${campaignUrl}?payment=intasend&reference=${encodeURIComponent(reference)}`,
      })
    : input.provider === "paypal"
      ? await payPalProvider.initializeCheckout({
          reference,
          amountMinor: input.amountMinor,
          currency: "USD",
          email: input.email,
          campaignId: campaign.id,
          provider: "paypal",
          paypalEmail: organizer?.payoutMethod?.provider === "paypal" ? organizer.payoutMethod.paypalEmail : undefined,
          returnUrl: `${campaignUrl}?paypal_return=1`,
          cancelUrl: `${campaignUrl}?paypal_cancelled=1`,
        })
      : await paymentProvider.initializeCheckout({
          reference,
          amountMinor: input.amountMinor,
          currency: "KES",
          email: input.email,
          campaignId: campaign.id,
          provider: "paystack",
          subaccountCode: organizer?.payoutMethod?.verificationStatus === "verified" ? organizer.payoutMethod.subaccountCode : undefined,
        });

  if (result.status === "blocked") return res.status(503).json({ status: "blocked", provider: input.provider, error: result.message });
  const user = currentUser(req);
  const contribution: Contribution = {
    id: randomUUID(), campaignId: campaign.id, userId: user?.id ?? null,
    displayName: input.anonymous ? null : input.displayName || user?.name || "Guest",
    amountMinor: input.amountMinor, currency, provider: input.provider, providerOrderId: result.providerOrderId,
    tribute: input.tribute, status: "pending", createdAt: new Date().toISOString(), reference, anonymous: input.anonymous,
  };
  store.contributions.set(contribution.id, contribution);
  store.paymentAttempts.set(reference, {
    reference, contributionId: contribution.id, amountMinor: contribution.amountMinor,
    currency, provider: input.provider, providerOrderId: result.providerOrderId,
  });
  res.status(201).json({
    status: "pending", provider: input.provider, currency,
    authorizationUrl: result.authorizationUrl, providerOrderId: result.providerOrderId, reference,
  });
});

app.post("/api/payments/paypal/capture", async (req, res) => {
  const input = z.object({ orderId: z.string().trim().min(4).max(120) }).parse(req.body);
  const capture = await payPalProvider.captureOrder(input.orderId);
  if (!capture.ok) return res.status(400).json({ error: capture.message });
  const eventId = `paypal_capture:${capture.captureId || input.orderId}`;
  const attemptByOrder = [...store.paymentAttempts.values()].find((item) => item.providerOrderId === input.orderId);
  const reference = capture.reference || attemptByOrder?.reference;
  const outcome = processVerifiedWebhook({
    eventId,
    eventType: "charge.success",
    reference,
    amount: capture.amountMinor,
    currency: capture.currency,
  }, store.paymentAttempts, store.contributions, store.processedWebhooks);
  if (outcome === "mismatch") return res.status(409).json({ error: "Captured PayPal payment does not reconcile with the recorded attempt." });
  if (outcome === "processed") store.recordAudit(currentUser(req)?.id ?? null, "paypal_order_captured", "webhook_event", eventId);
  res.json({ ok: true, status: "paid", reference, duplicate: outcome === "duplicate" });
});
app.post("/api/campaigns/:id/reports", (req, res) => {
  const campaign = store.campaigns.get(req.params.id);
  if (!campaign) return res.status(404).json({ error: "Campaign not found." });
  const input = z.object({ reason: z.string().trim().min(10).max(1000), email: z.string().email().optional() }).parse(req.body);
  const report = { id: randomUUID(), campaignId: campaign.id, reporterId: currentUser(req)?.id ?? input.email ?? "anonymous", reason: input.reason, createdAt: new Date().toISOString(), status: "open" as const };
  store.reports.set(report.id, report);
  store.recordAudit(currentUser(req)?.id ?? null, "campaign_reported", "report", report.id);
  res.status(201).json({ ok: true, message: "Thank you. The report has been sent to our team." });
});

app.get("/api/admin/reports", (req, res) => {
  if (!requireAdmin(req, res)) return;
  res.json({ reports: [...store.reports.values()].map((report) => ({ ...report, campaign: store.campaigns.get(report.campaignId)?.title })) });
});
app.get("/api/admin/users", (req, res) => {
  if (!requireAdmin(req, res)) return;
  res.json({ users: [...store.users.values()].map(({ id, name, email, roles, suspended, emailVerified, phoneVerified }) =>
    ({ id, name, email: maskEmail(email), roles, suspended: !!suspended, emailVerified, phoneVerified })) });
});
app.post("/api/admin/reports/:id/review", (req, res) => {
  if (!requireAdmin(req, res)) return;
  const report = store.reports.get(req.params.id);
  if (!report) return res.status(404).json({ error: "Report not found." });
  const input = z.object({ action: z.enum(["reviewed", "dismissed", "hide"]) }).parse(req.body);
  if (input.action === "hide") {
    const campaign = store.campaigns.get(report.campaignId);
    if (campaign) campaign.status = "hidden";
    report.status = "reviewed";
  } else report.status = input.action;
  store.recordAudit(currentUser(req)!.id, `report_${input.action}`, "report", report.id);
  res.json({ report });
});
app.get("/api/admin/payments", (req, res) => {
  if (!requireAdmin(req, res)) return;
  res.json({
    contributions: [...store.contributions.values()].map((c) => ({ ...c, userId: null, displayName: c.anonymous ? "Anonymous" : "Supporter" })),
    webhookEventIds: [...store.processedWebhooks],
    auditLog: store.auditLog.filter((entry) => entry.targetType === "webhook_event" || entry.action.includes("payment")),
    launchGate: "Live checkout disabled until Paystack Kenya/KES eligibility and compliant direct-organizer payout are confirmed.",
  });
});
app.get("/api/admin/audit", (req, res) => {
  if (!requireAdmin(req, res)) return;
  res.json({ entries: [...store.auditLog].reverse() });
});
app.post("/api/admin/users/:id/suspend", (req, res) => {
  if (!requireAdmin(req, res)) return;
  const user = store.users.get(req.params.id);
  if (!user) return res.status(404).json({ error: "User not found." });
  user.suspended = true;
  for (const campaign of store.campaigns.values()) if (campaign.organizerId === user.id) campaign.status = "suspended";
  store.recordAudit(currentUser(req)!.id, "organizer_suspended", "user", user.id);
  res.json({ ok: true });
});

app.use(express.static(webDistDir));
app.use((req, res, next) => {
  if (req.path.startsWith("/api/")) return next();
  res.sendFile(resolve(webDistDir, "index.html"), (error) => {
    if (error) next(error);
  });
});

app.use(errorHandler);

async function start() {
  await store.initialize();
  app.listen(port, () => console.log(`Umoja API listening on http://localhost:${port} (${store.persistenceMode} persistence)`));
}

start().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
