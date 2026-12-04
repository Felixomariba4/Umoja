import { describe, expect, it } from "vitest";
import { detectImageFormat } from "./imageFormat.js";

describe("detectImageFormat", () => {
  it("recognizes supported image signatures", () => {
    expect(detectImageFormat(Buffer.from([0xff, 0xd8, 0xff, 0x00]))).toEqual({
      extension: "jpg",
      contentType: "image/jpeg",
    });
    expect(detectImageFormat(Buffer.from("89504e470d0a1a0a", "hex"))).toEqual({
      extension: "png",
      contentType: "image/png",
    });
    expect(detectImageFormat(Buffer.from("RIFF0000WEBP", "ascii"))).toEqual({
      extension: "webp",
      contentType: "image/webp",
    });
  });

  it("rejects unsupported or incomplete file signatures", () => {
    expect(detectImageFormat(Buffer.from("GIF89a"))).toBeUndefined();
    expect(detectImageFormat(Buffer.from([0xff, 0xd8]))).toBeUndefined();
  });
});
