import express from "express";
import { SkedClient } from "./clients/skedClient.js";
import { VerticleClient } from "./clients/verticleClient.js";
import { clinicProfile } from "./clinicProfile.js";
import { config as defaultConfig } from "./config.js";
import { buildHealthRoutes } from "./routes/healthRoutes.js";
import { buildRetellRoutes } from "./routes/retellRoutes.js";
import { ReceptionistIntegrationService } from "./services/receptionistIntegrationService.js";
import { IdempotencyStore } from "./utils/idempotencyStore.js";
import { createLogger } from "./utils/logger.js";

export function createApp(overrides = {}) {
  const config = overrides.config ?? defaultConfig;
  const logger = overrides.logger ?? createLogger(config.app.logLevel);
  const idempotencyStore = overrides.idempotencyStore ?? new IdempotencyStore();

  const skedClient = overrides.skedClient ?? new SkedClient(config.sked, logger);
  const verticleClient =
    overrides.verticleClient ?? new VerticleClient(config.verticle, logger);

  const receptionistService =
    overrides.receptionistService ??
    new ReceptionistIntegrationService({
      skedClient,
      verticleClient,
      clinicProfile,
      logger,
      timezone: config.integration.timezone,
    });

  const app = express();
  app.use(
    express.json({
      limit: "1mb",
      verify: (req, _res, buffer) => {
        req.rawBody = Buffer.from(buffer);
      },
    }),
  );

  app.use(buildHealthRoutes({ clinicProfile }));
  app.use(
    buildRetellRoutes({
      config,
      receptionistService,
      logger,
      idempotencyStore,
    }),
  );

  app.use((req, res) => {
    res.status(404).json({
      ok: false,
      error: {
        code: "NOT_FOUND",
        message: `No route for ${req.method} ${req.originalUrl}`,
      },
    });
  });

  return { app, logger };
}
