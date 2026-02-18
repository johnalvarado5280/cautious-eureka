import { createApp } from "./app.js";
import { config } from "./config.js";

const { app, logger } = createApp();

app.listen(config.app.port, () => {
  logger.info("Retell -> Sked -> Verticle integration service started.", {
    port: config.app.port,
    environment: config.app.nodeEnv,
  });
});
