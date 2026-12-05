import { afterEach, describe, expect, it, vi } from "vitest";
import { generateOtpCode, hashOtpCode, normalizePhoneNumber, sendPhoneOtp, verifyOtpHash } from "./otpService.js";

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
});
