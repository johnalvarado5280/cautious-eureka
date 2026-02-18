import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyRetellSignature } from "../src/utils/signature.js";

describe("verifyRetellSignature", () => {
  it("returns true for valid signature", () => {
    const rawBody = Buffer.from(JSON.stringify({ hello: "world" }));
    const secret = "test-secret";
    const signature = crypto
      .createHmac("sha256", secret)
      .update(rawBody)
      .digest("hex");

    const valid = verifyRetellSignature({
      rawBody,
      signatureHeader: `sha256=${signature}`,
      secret,
      verifySignatures: true,
    });

    expect(valid).toBe(true);
  });

  it("returns false for invalid signature", () => {
    const rawBody = Buffer.from(JSON.stringify({ hello: "world" }));
    const valid = verifyRetellSignature({
      rawBody,
      signatureHeader: "sha256=invalid",
      secret: "test-secret",
      verifySignatures: true,
    });
    expect(valid).toBe(false);
  });

  it("returns true when signature verification is disabled", () => {
    const rawBody = Buffer.from(JSON.stringify({ hello: "world" }));
    const valid = verifyRetellSignature({
      rawBody,
      signatureHeader: "",
      secret: "",
      verifySignatures: false,
    });
    expect(valid).toBe(true);
  });
});
