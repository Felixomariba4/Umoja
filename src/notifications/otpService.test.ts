import { describe, expect, it } from "vitest";
import { generateOtpCode, hashOtpCode, verifyOtpHash } from "./otpService.js";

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
