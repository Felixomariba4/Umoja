import { afterEach, describe, expect, it, vi } from "vitest";
import { generateOtpCode, hashOtpCode, normalizePhoneNumber, otpDeliveryStatus, sendOtpEmail, sendPhoneOtp, verifyOtpHash, verifyTwilioVerifyCode } from "./otpService.js";

const originalEnv = { ...process.env };

afterEach(() => {
  process.env = { ...originalEnv };
  vi.unstubAllGlobals();
});

describe("email OTP generation and verification", () => {
  it("generates 6-digit numeric codes", () => {
    for (let i = 0; i < 20; i += 1) {
      const code = generateOtpCode();
      expect(code).toMatch(/^\d{6}$/);
    }
  });

  it("hashes OTP codes bound to normalized email and verifies safely", () => {
    const hash = hashOtpCode("FelixOmariba026@gmail.com", "482913");
    expect(verifyOtpHash("felixomariba026@gmail.com", "482913", hash)).toBe(true);
    expect(verifyOtpHash("felixomariba026@gmail.com", "000000", hash)).toBe(false);
    expect(verifyOtpHash("other@gmail.com", "482913", hash)).toBe(false);
  });
});

describe("Kenyan phone normalization and SMS OTP delivery", () => {
  it("normalizes Kenyan 07xx, 01xx, 2547xx and E.164 formats cleanly", () => {
    expect(normalizePhoneNumber("0712 345 678")).toBe("+254712345678");
    expect(normalizePhoneNumber("0110-123-456")).toBe("+254110123456");
    expect(normalizePhoneNumber("254712345678")).toBe("+254712345678");
    expect(normalizePhoneNumber("+254712345678")).toBe("+254712345678");
    expect(normalizePhoneNumber("+1 415 555 2671")).toBe("+14155552671");
    expect(normalizePhoneNumber("123")).toBeNull();
    expect(normalizePhoneNumber("not-a-phone")).toBeNull();
  });

  it("delivers via Africa's Talking sandbox, Twilio, or dev-preview outside production", async () => {
    delete process.env.AFRICASTALKING_API_KEY;
    delete process.env.AFRICASTALKING_USERNAME;
    delete process.env.TWILIO_ACCOUNT_SID;
    process.env.NODE_ENV = "test";

    const preview = await sendPhoneOtp("+254712345678", "654321");
    expect(preview).toMatchObject({ delivered: true, mode: "dev-preview", devCode: "654321" });

    process.env.NODE_ENV = "production";
    const blocked = await sendPhoneOtp("+254712345678", "654321");
    expect(blocked).toEqual({ delivered: false, mode: "unconfigured" });

    process.env.AFRICASTALKING_USERNAME = "sandbox";
    process.env.AFRICASTALKING_API_KEY = "at-key-1";
    const fetchAt = vi.fn(async (url: string, init?: RequestInit) => {
      expect(url).toBe("https://api.sandbox.africastalking.com/version1/messaging");
      expect((init?.headers as Record<string, string>).apiKey).toBe("at-key-1");
      expect(String(init?.body)).toContain("to=%2B254712345678");
      return new Response(JSON.stringify({ SMSMessageData: { Recipients: [{ status: "Success" }] } }), { status: 201 });
    });
    vi.stubGlobal("fetch", fetchAt);

    const atResult = await sendPhoneOtp("+254712345678", "654321");
    expect(atResult).toEqual({ delivered: true, mode: "africastalking" });
  });

  it("reports non-secret OTP readiness and clarifies Twilio trial geo/caller errors", async () => {
    delete process.env.AFRICASTALKING_API_KEY;
    delete process.env.AFRICASTALKING_USERNAME;
    delete process.env.BREVO_API_KEY;
    delete process.env.TWILIO_VERIFY_SERVICE_SID;
    delete process.env.REQUIRE_PHONE_VERIFICATION;
    process.env.SMTP_USER = "umoja@example.test";
    process.env.SMTP_PASS = "app-pass-16chars";
    process.env.TWILIO_ACCOUNT_SID = "AC123";
    process.env.TWILIO_AUTH_TOKEN = "tok123";
    process.env.TWILIO_FROM_NUMBER = "+15005550006";

    expect(otpDeliveryStatus()).toEqual({
      emailSmtpConfigured: true,
      emailProvider: "smtp",
      phoneSmsConfigured: true,
      phoneProvider: "twilio",
      requirePhoneVerification: true,
    });

    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ code: 21408, message: "Geo permission" }), { status: 400 })));
    await expect(sendPhoneOtp("+254712345678", "654321")).rejects.toThrow(/geo-permission/i);

    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ code: 21608, message: "Unverified number" }), { status: 400 })));
    await expect(sendPhoneOtp("+254712345678", "654321")).rejects.toThrow(/Verified Caller IDs/i);
  });

  it("delivers email via Brevo HTTPS API and phone OTP via Twilio Verify API when configured", async () => {
    delete process.env.AFRICASTALKING_API_KEY;
    delete process.env.AFRICASTALKING_USERNAME;
    delete process.env.REQUIRE_PHONE_VERIFICATION;
    process.env.BREVO_API_KEY = "xkeysib-test-123";
    process.env.SMTP_FROM = "felix@example.test";
    process.env.TWILIO_ACCOUNT_SID = "AC123";
    process.env.TWILIO_AUTH_TOKEN = "tok123";
    process.env.TWILIO_VERIFY_SERVICE_SID = "VA123456";

    expect(otpDeliveryStatus()).toEqual({
      emailSmtpConfigured: true,
      emailProvider: "brevo",
      phoneSmsConfigured: true,
      phoneProvider: "twilio-verify",
      requirePhoneVerification: true,
    });

    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "https://api.brevo.com/v3/smtp/email") {
        expect((init?.headers as Record<string, string>)["api-key"]).toBe("xkeysib-test-123");
        return new Response(JSON.stringify({ messageId: "msg_1" }), { status: 201 });
      }
      if (url.endsWith("/Services/VA123456/Verifications")) {
        expect(String(init?.body)).toContain("Channel=sms");
        return new Response(JSON.stringify({ status: "pending" }), { status: 201 });
      }
      if (url.endsWith("/Services/VA123456/VerificationCheck")) {
        const approved = String(init?.body).includes("Code=123456");
        return new Response(JSON.stringify({ status: approved ? "approved" : "pending" }), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    }));

    expect(await sendOtpEmail("user@example.test", "123456")).toEqual({ delivered: true, mode: "brevo" });
    expect(await sendPhoneOtp("+254746144228", "000000")).toEqual({ delivered: true, mode: "twilio-verify" });
    expect(await verifyTwilioVerifyCode("+254746144228", "123456")).toBe(true);
    expect(await verifyTwilioVerifyCode("+254746144228", "999999")).toBe(false);

    process.env.BREVO_API_KEY = "xsmtpsib-wrong-key";
    await expect(sendOtpEmail("user@example.test", "123456")).rejects.toThrow(/xkeysib-/i);

    process.env.MOBILESASA_API_KEY = "mbs_test_123";
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      expect(url).toBe("https://api.mobilesasa.com/v1/send/message");
      expect((init?.headers as Record<string, string>).Authorization).toBe("Bearer mbs_test_123");
      expect(JSON.parse(String(init?.body ?? "{}"))).toMatchObject({ senderID: "MOBILESASA", phone: "+254746144228" });
      return new Response(JSON.stringify({ status: true, responseCode: "0200", message: "Accepted" }), { status: 200 });
    }));
    expect(await sendPhoneOtp("+254746144228", "654321")).toEqual({ delivered: true, mode: "mobilesasa" });

    process.env.PHONE_OTP_PROVIDER = "twilio";
    process.env.TWILIO_FROM_NUMBER = "whatsapp:+14155238886";
    delete process.env.TWILIO_VERIFY_SERVICE_SID;
    expect(otpDeliveryStatus().phoneProvider).toBe("twilio");
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      expect(url).toContain("/Messages.json");
      expect(String(init?.body)).toContain("To=whatsapp%3A%2B254746144228");
      return new Response(JSON.stringify({ sid: "SM_1" }), { status: 201 });
    }));
    expect(await sendPhoneOtp("+254746144228", "654321")).toEqual({ delivered: true, mode: "twilio" });

    process.env.PHONE_OTP_PROVIDER = "auto";
    process.env.MOBILESASA_API_KEY = "mbs_test_123";
    process.env.TWILIO_FROM_NUMBER = "whatsapp:+14155238886";
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url.includes("api.mobilesasa.com")) {
        return new Response(JSON.stringify({ status: false, message: "Trial sender restricted to registered phone" }), { status: 403 });
      }
      return new Response(JSON.stringify({ sid: "SM_fallback" }), { status: 201 });
    }));
    expect(await sendPhoneOtp("+254799111222", "654321")).toEqual({ delivered: true, mode: "twilio" });

    delete process.env.TWILIO_ACCOUNT_SID;
    await expect(sendPhoneOtp("+254799111222", "654321")).rejects.toThrow(/Business Registration Certificate/i);

    process.env.REQUIRE_PHONE_VERIFICATION = "false";
    expect(otpDeliveryStatus().requirePhoneVerification).toBe(false);
  });
});
