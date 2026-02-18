import crypto from "node:crypto";

function safeEqual(a, b) {
  const aBuffer = Buffer.from(a);
  const bBuffer = Buffer.from(b);
  if (aBuffer.length !== bBuffer.length) {
    return false;
  }
  return crypto.timingSafeEqual(aBuffer, bBuffer);
}

export function verifyRetellSignature({
  rawBody,
  signatureHeader,
  secret,
  verifySignatures,
}) {
  if (!verifySignatures) {
    return true;
  }

  if (!secret) {
    return false;
  }

  if (!signatureHeader || !rawBody) {
    return false;
  }

  const providedSignature = String(signatureHeader)
    .trim()
    .replace(/^sha256=/i, "");
  const expectedSignature = crypto
    .createHmac("sha256", secret)
    .update(rawBody)
    .digest("hex");

  return safeEqual(expectedSignature, providedSignature);
}
