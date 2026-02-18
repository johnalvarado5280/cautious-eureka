import dotenv from "dotenv";

dotenv.config();

function parseInteger(value, fallback) {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseBoolean(value, fallback) {
  if (value === undefined) {
    return fallback;
  }

  const normalized = String(value).trim().toLowerCase();
  if (["true", "1", "yes", "y", "on"].includes(normalized)) {
    return true;
  }
  if (["false", "0", "no", "n", "off"].includes(normalized)) {
    return false;
  }
  return fallback;
}

export const config = {
  app: {
    nodeEnv: process.env.NODE_ENV ?? "development",
    port: parseInteger(process.env.PORT, 3000),
    logLevel: process.env.LOG_LEVEL ?? "info",
  },
  retell: {
    webhookSecret: process.env.RETELL_WEBHOOK_SECRET ?? "",
    verifySignatures: parseBoolean(
      process.env.RETELL_VERIFY_SIGNATURES,
      true,
    ),
  },
  sked: {
    baseUrl: process.env.SKED_BASE_URL ?? "",
    apiKey: process.env.SKED_API_KEY ?? "",
    locationId: process.env.SKED_LOCATION_ID ?? "",
    timeoutMs: parseInteger(process.env.SKED_TIMEOUT_MS, 15000),
    retries: parseInteger(process.env.SKED_RETRIES, 2),
    availabilityPath: process.env.SKED_AVAILABILITY_PATH ?? "/availability",
    appointmentsPath: process.env.SKED_APPOINTMENTS_PATH ?? "/appointments",
    reschedulePath:
      process.env.SKED_RESCHEDULE_PATH ?? "/appointments/{appointmentId}",
    cancellationPath:
      process.env.SKED_CANCELLATION_PATH ?? "/appointments/{appointmentId}/cancel",
  },
  verticle: {
    baseUrl: process.env.VERTICLE_BASE_URL ?? "",
    apiKey: process.env.VERTICLE_API_KEY ?? "",
    organizationId: process.env.VERTICLE_ORGANIZATION_ID ?? "",
    timeoutMs: parseInteger(process.env.VERTICLE_TIMEOUT_MS, 15000),
    retries: parseInteger(process.env.VERTICLE_RETRIES, 2),
    patientUpsertPath: process.env.VERTICLE_PATIENT_UPSERT_PATH ?? "/patients/upsert",
    appointmentsPath: process.env.VERTICLE_APPOINTMENTS_PATH ?? "/appointments",
    cancellationPath:
      process.env.VERTICLE_CANCELLATION_PATH ?? "/appointments/{appointmentId}/cancel",
    callLogPath: process.env.VERTICLE_CALL_LOG_PATH ?? "/calls",
  },
  integration: {
    timezone: process.env.CLINIC_TIMEZONE ?? "America/Denver",
  },
};
