import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";

function buildConfig(overrides = {}) {
  return {
    app: { logLevel: "error" },
    retell: {
      webhookSecret: "",
      verifySignatures: false,
      ...(overrides.retell ?? {}),
    },
    sked: {},
    verticle: {},
    integration: { timezone: "America/Denver" },
  };
}

describe("Retell routes", () => {
  it("handles function call webhooks", async () => {
    const receptionistService = {
      handleFunctionCall: vi.fn(async () => ({
        ok: true,
        action: "book_appointment",
        spokenResponse: "Booked successfully.",
        data: { appointmentId: "apt-1" },
      })),
      handleRetellEvent: vi.fn(),
    };

    const { app } = createApp({
      config: buildConfig(),
      receptionistService,
    });

    const response = await request(app)
      .post("/webhooks/retell/functions")
      .send({
        name: "book_appointment",
        args: {
          patient: {
            firstName: "Ana",
            lastName: "Rivera",
            phone: "720-555-0100",
          },
        },
      });

    expect(response.status).toBe(200);
    expect(response.body.ok).toBe(true);
    expect(response.body.response).toBe("Booked successfully.");
    expect(receptionistService.handleFunctionCall).toHaveBeenCalledTimes(1);
  });

  it("de-duplicates repeated function payloads", async () => {
    const receptionistService = {
      handleFunctionCall: vi.fn(async () => ({
        ok: true,
        action: "check_availability",
        spokenResponse: "I found options.",
        data: {},
      })),
      handleRetellEvent: vi.fn(),
    };

    const { app } = createApp({
      config: buildConfig(),
      receptionistService,
    });

    const payload = {
      name: "check_availability",
      args: {
        startDate: "2026-02-20T16:00:00.000Z",
      },
    };

    const firstResponse = await request(app)
      .post("/webhooks/retell/functions")
      .send(payload);
    const secondResponse = await request(app)
      .post("/webhooks/retell/functions")
      .send(payload);

    expect(firstResponse.status).toBe(200);
    expect(secondResponse.status).toBe(200);
    expect(secondResponse.body.duplicate).toBe(true);
    expect(receptionistService.handleFunctionCall).toHaveBeenCalledTimes(1);
  });

  it("rejects unsigned webhook when signature verification is enabled", async () => {
    const receptionistService = {
      handleFunctionCall: vi.fn(),
      handleRetellEvent: vi.fn(),
    };

    const { app } = createApp({
      config: buildConfig({
        retell: {
          webhookSecret: "secret",
          verifySignatures: true,
        },
      }),
      receptionistService,
    });

    const response = await request(app).post("/webhooks/retell/functions").send({
      name: "check_availability",
      args: { startDate: "2026-02-20T16:00:00.000Z" },
    });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("INVALID_RETELL_SIGNATURE");
    expect(receptionistService.handleFunctionCall).toHaveBeenCalledTimes(0);
  });
});
