const levelOrder = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

function normalizeLevel(level) {
  const normalized = String(level ?? "info").toLowerCase();
  return levelOrder[normalized] ? normalized : "info";
}

export function createLogger(level = "info") {
  const threshold = levelOrder[normalizeLevel(level)];

  function shouldLog(messageLevel) {
    return levelOrder[messageLevel] >= threshold;
  }

  function log(messageLevel, message, context = {}) {
    if (!shouldLog(messageLevel)) {
      return;
    }

    const payload = {
      ts: new Date().toISOString(),
      level: messageLevel,
      message,
      ...context,
    };

    const output = JSON.stringify(payload);
    if (messageLevel === "error") {
      console.error(output);
      return;
    }
    if (messageLevel === "warn") {
      console.warn(output);
      return;
    }
    console.log(output);
  }

  return {
    debug: (message, context) => log("debug", message, context),
    info: (message, context) => log("info", message, context),
    warn: (message, context) => log("warn", message, context),
    error: (message, context) => log("error", message, context),
  };
}
