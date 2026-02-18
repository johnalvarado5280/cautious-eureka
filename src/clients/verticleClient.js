import { IntegrationError } from "../utils/errors.js";
import { requestJson } from "../utils/httpClient.js";

function resolvePath(templatePath, values) {
  let path = templatePath;
  for (const [key, value] of Object.entries(values)) {
    path = path.replace(`{${key}}`, encodeURIComponent(String(value)));
  }
  return path;
}

function appointmentByIdPath(basePath, appointmentId) {
  const separator = basePath.endsWith("/") ? "" : "/";
  return `${basePath}${separator}${encodeURIComponent(String(appointmentId))}`;
}

export class VerticleClient {
  constructor(config, logger) {
    this.config = config;
    this.logger = logger;
  }

  ensureConfigured() {
    if (!this.config.baseUrl) {
      throw new IntegrationError("VERTICLE_BASE_URL is not configured.", {
        statusCode: 500,
        code: "VERTICLE_NOT_CONFIGURED",
      });
    }

    if (!this.config.apiKey) {
      throw new IntegrationError("VERTICLE_API_KEY is not configured.", {
        statusCode: 500,
        code: "VERTICLE_NOT_CONFIGURED",
      });
    }
  }

  defaultHeaders() {
    return {
      Authorization: `Bearer ${this.config.apiKey}`,
      "X-Verticle-Organization-Id": this.config.organizationId,
    };
  }

  async upsertPatient(payload) {
    this.ensureConfigured();

    return requestJson({
      baseUrl: this.config.baseUrl,
      path: this.config.patientUpsertPath,
      method: "POST",
      body: payload,
      headers: this.defaultHeaders(),
      timeoutMs: this.config.timeoutMs,
      retries: this.config.retries,
      logger: this.logger,
      serviceName: "verticle",
    });
  }

  async createAppointment(payload) {
    this.ensureConfigured();

    return requestJson({
      baseUrl: this.config.baseUrl,
      path: this.config.appointmentsPath,
      method: "POST",
      body: payload,
      headers: this.defaultHeaders(),
      timeoutMs: this.config.timeoutMs,
      retries: this.config.retries,
      logger: this.logger,
      serviceName: "verticle",
    });
  }

  async rescheduleAppointment({ appointmentId, newAppointment, reason }) {
    this.ensureConfigured();

    const path = appointmentByIdPath(this.config.appointmentsPath, appointmentId);
    return requestJson({
      baseUrl: this.config.baseUrl,
      path,
      method: "PATCH",
      body: {
        appointment: newAppointment,
        reason,
      },
      headers: this.defaultHeaders(),
      timeoutMs: this.config.timeoutMs,
      retries: this.config.retries,
      logger: this.logger,
      serviceName: "verticle",
    });
  }

  async cancelAppointment({ appointmentId, reason }) {
    this.ensureConfigured();

    const path = resolvePath(this.config.cancellationPath, { appointmentId });
    return requestJson({
      baseUrl: this.config.baseUrl,
      path,
      method: "POST",
      body: { reason },
      headers: this.defaultHeaders(),
      timeoutMs: this.config.timeoutMs,
      retries: this.config.retries,
      logger: this.logger,
      serviceName: "verticle",
    });
  }

  async createCallLog(payload) {
    this.ensureConfigured();

    return requestJson({
      baseUrl: this.config.baseUrl,
      path: this.config.callLogPath,
      method: "POST",
      body: payload,
      headers: this.defaultHeaders(),
      timeoutMs: this.config.timeoutMs,
      retries: this.config.retries,
      logger: this.logger,
      serviceName: "verticle",
    });
  }
}
