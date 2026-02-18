import { IntegrationError } from "../utils/errors.js";
import { requestJson } from "../utils/httpClient.js";

function resolvePath(templatePath, values) {
  let path = templatePath;
  for (const [key, value] of Object.entries(values)) {
    path = path.replace(`{${key}}`, encodeURIComponent(String(value)));
  }
  return path;
}

export class SkedClient {
  constructor(config, logger) {
    this.config = config;
    this.logger = logger;
  }

  ensureConfigured() {
    if (!this.config.baseUrl) {
      throw new IntegrationError("SKED_BASE_URL is not configured.", {
        statusCode: 500,
        code: "SKED_NOT_CONFIGURED",
      });
    }

    if (!this.config.apiKey) {
      throw new IntegrationError("SKED_API_KEY is not configured.", {
        statusCode: 500,
        code: "SKED_NOT_CONFIGURED",
      });
    }
  }

  defaultHeaders() {
    return {
      Authorization: `Bearer ${this.config.apiKey}`,
      "X-Sked-Location-Id": this.config.locationId,
    };
  }

  async getAvailability(params) {
    this.ensureConfigured();

    return requestJson({
      baseUrl: this.config.baseUrl,
      path: this.config.availabilityPath,
      method: "GET",
      query: params,
      headers: this.defaultHeaders(),
      timeoutMs: this.config.timeoutMs,
      retries: this.config.retries,
      logger: this.logger,
      serviceName: "sked",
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
      serviceName: "sked",
    });
  }

  async rescheduleAppointment({ appointmentId, newAppointment, reason }) {
    this.ensureConfigured();

    const path = resolvePath(this.config.reschedulePath, { appointmentId });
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
      serviceName: "sked",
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
      serviceName: "sked",
    });
  }
}
