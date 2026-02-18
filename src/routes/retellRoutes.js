import { Router } from "express";
import { retellEventSchema, retellFunctionCallSchema } from "../schemas.js";
import { toErrorResponse, IntegrationError } from "../utils/errors.js";
import { verifyRetellSignature } from "../utils/signature.js";

function signatureFromHeaders(req) {
  return req.get("x-retell-signature") ?? req.get("retell-signature") ?? "";
}

function assertValidSignature(req, config) {
  const signature = signatureFromHeaders(req);
  const rawBody = req.rawBody;

  const valid = verifyRetellSignature({
    rawBody,
    signatureHeader: signature,
    secret: config.retell.webhookSecret,
    verifySignatures: config.retell.verifySignatures,
  });

  if (!valid) {
    throw new IntegrationError("Invalid Retell webhook signature.", {
      statusCode: 401,
      code: "INVALID_RETELL_SIGNATURE",
    });
  }
}

function getEventId(payload) {
  return (
    payload?.event_id ??
    payload?.id ??
    payload?.eventId ??
    payload?.data?.id ??
    null
  );
}

function buildFunctionIdempotencyKey(payload) {
  const eventId = getEventId(payload);
  if (eventId) {
    return `retell:function:event:${eventId}`;
  }

  const callId = payload?.call?.call_id ?? "unknown-call";
  const name = payload?.name ?? "unknown-name";
  return `retell:function:${callId}:${name}:${JSON.stringify(payload?.args ?? {})}`;
}

function buildEventIdempotencyKey(payload) {
  const eventId = getEventId(payload);
  if (eventId) {
    return `retell:event:${eventId}`;
  }

  const callId = payload?.call?.call_id ?? "unknown-call";
  const eventType = payload?.event ?? payload?.type ?? "unknown-event";
  return `retell:event:${callId}:${eventType}:${JSON.stringify(payload?.analysis ?? {})}`;
}

export function buildRetellRoutes({
  config,
  receptionistService,
  logger,
  idempotencyStore,
}) {
  const router = Router();

  router.post("/webhooks/retell/functions", async (req, res) => {
    try {
      assertValidSignature(req, config);
      const parsed = retellFunctionCallSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new IntegrationError("Invalid Retell function payload.", {
          statusCode: 400,
          code: "INVALID_FUNCTION_PAYLOAD",
          context: { issues: parsed.error.issues },
        });
      }

      const payload = parsed.data;
      const key = buildFunctionIdempotencyKey(payload);
      if (idempotencyStore.has(key)) {
        res.json({
          ok: true,
          duplicate: true,
          response:
            "I already processed that request and have the clinic workflow running.",
        });
        return;
      }

      const result = await receptionistService.handleFunctionCall(
        payload.name,
        payload.args,
        payload.call ?? {},
      );
      idempotencyStore.mark(key);

      res.json({
        ok: true,
        response: result.spokenResponse,
        ...result,
      });
    } catch (error) {
      logger.error("Retell function webhook failed.", {
        error: error?.message ?? String(error),
      });
      const formatted = toErrorResponse(error);
      res.status(formatted.statusCode).json(formatted.body);
    }
  });

  router.post("/webhooks/retell/events", async (req, res) => {
    try {
      assertValidSignature(req, config);
      const parsed = retellEventSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new IntegrationError("Invalid Retell event payload.", {
          statusCode: 400,
          code: "INVALID_EVENT_PAYLOAD",
          context: { issues: parsed.error.issues },
        });
      }

      const payload = parsed.data;
      const key = buildEventIdempotencyKey(payload);
      if (idempotencyStore.has(key)) {
        res.json({ ok: true, duplicate: true, message: "Event already processed." });
        return;
      }

      const result = await receptionistService.handleRetellEvent(payload);
      idempotencyStore.mark(key);

      res.json({
        ok: true,
        event: payload.event ?? "unknown",
        result,
      });
    } catch (error) {
      logger.error("Retell event webhook failed.", {
        error: error?.message ?? String(error),
      });
      const formatted = toErrorResponse(error);
      res.status(formatted.statusCode).json(formatted.body);
    }
  });

  return router;
}
