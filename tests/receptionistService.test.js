import { describe, expect, it, vi } from "vitest";
import { clinicProfile } from "../src/clinicProfile.js";
import { ReceptionistIntegrationService } from "../src/services/receptionistIntegrationService.js";

function buildService(overrides = {}) {
  const skedClient = overrides.skedClient ?? {
    getAvailability: vi.fn(async () => ({ slots: [] })),
    createAppointment: vi.fn(async () => ({ id: "sked-apt-1" })),
    rescheduleAppointment: vi.fn(async () => ({ ok: true })),
    cancelAppointment: vi.fn(async () => ({ ok: true })),
  };

  const verticleClient = overrides.verticleClient ?? {
    upsertPatient: vi.fn(async () => ({ id: "verticle-patient-1" })),
    createAppointment: vi.fn(async () => ({ id: "verticle-apt-1" })),
    rescheduleAppointment: vi.fn(async () => ({ ok: true })),
    cancelAppointment: vi.fn(async () => ({ ok: true })),
    createCallLog: vi.fn(async () => ({ id: "call-log-1" })),
  };

  const logger = {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  };

  return {
    service: new ReceptionistIntegrationService({
      skedClient,
      verticleClient,
      clinicProfile,
      logger,
      timezone: "America/Denver",
    }),
    skedClient,
    verticleClient,
    logger,
  };
}

describe("ReceptionistIntegrationService", () => {
  it("books and syncs appointment to both systems", async () => {
    const { service, skedClient, verticleClient } = buildService();

    const result = await service.bookAppointment(
      {
        patient: {
          firstName: "Jamie",
          lastName: "Nguyen",
          phone: "720-555-0199",
          email: "jamie@example.com",
        },
        appointment: {
          startTime: "2026-02-24T18:00:00.000Z",
          durationMinutes: 30,
          visitType: "new_patient_exam",
        },
      },
      { call_id: "call-1" },
    );

    expect(result.ok).toBe(true);
    expect(result.data.status).toBe("booked_and_synced");
    expect(skedClient.createAppointment).toHaveBeenCalledTimes(1);
    expect(verticleClient.upsertPatient).toHaveBeenCalledTimes(1);
    expect(verticleClient.createAppointment).toHaveBeenCalledTimes(1);
  });

  it("returns partial success when Verticle sync fails", async () => {
    const { service, verticleClient, logger } = buildService({
      verticleClient: {
        upsertPatient: vi.fn(async () => {
          throw new Error("Verticle unavailable");
        }),
        createAppointment: vi.fn(),
        rescheduleAppointment: vi.fn(),
        cancelAppointment: vi.fn(),
        createCallLog: vi.fn(),
      },
    });

    const result = await service.bookAppointment({
      patient: {
        firstName: "Taylor",
        lastName: "Lopez",
        phone: "720-555-0133",
      },
      appointment: {
        startTime: "2026-03-01T16:30:00.000Z",
        durationMinutes: 30,
      },
    });

    expect(result.ok).toBe(true);
    expect(result.data.status).toBe("booked_in_sked_pending_verticle_sync");
    expect(result.data.warning).toContain("Verticle sync");
    expect(verticleClient.upsertPatient).toHaveBeenCalledTimes(1);
    expect(logger.error).toHaveBeenCalledTimes(1);
  });

  it("rejects unsupported function names", async () => {
    const { service } = buildService();
    await expect(service.handleFunctionCall("do_magic", {})).rejects.toMatchObject({
      code: "UNSUPPORTED_FUNCTION",
    });
  });
});
