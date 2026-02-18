import { IntegrationError } from "./errors.js";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildUrl(baseUrl, path, query) {
  if (!baseUrl) {
    throw new IntegrationError("Missing base URL for outbound API call.", {
      statusCode: 500,
      code: "MISSING_BASE_URL",
    });
  }

  const url = new URL(path, baseUrl);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null || value === "") {
        continue;
      }
      url.searchParams.set(key, String(value));
    }
  }
  return url;
}

async function parseResponse(response) {
  const text = await response.text();
  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function shouldRetry(statusCode) {
  return statusCode >= 500 || statusCode === 429;
}

export async function requestJson({
  baseUrl,
  path,
  method = "GET",
  query,
  body,
  headers = {},
  timeoutMs = 15000,
  retries = 2,
  logger,
  serviceName = "external_service",
}) {
  const url = buildUrl(baseUrl, path, query);
  let attempt = 0;

  while (attempt <= retries) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        method,
        headers: {
          Accept: "application/json",
          ...(body ? { "Content-Type": "application/json" } : {}),
          ...headers,
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });

      clearTimeout(timeout);
      const parsed = await parseResponse(response);

      if (!response.ok) {
        const canRetry = shouldRetry(response.status) && attempt < retries;
        if (canRetry) {
          const delay = 250 * 2 ** attempt;
          logger?.warn("Retrying failed outbound API request.", {
            service: serviceName,
            statusCode: response.status,
            attempt,
            delayMs: delay,
            url: url.toString(),
          });
          attempt += 1;
          await sleep(delay);
          continue;
        }

        throw new IntegrationError(
          `${serviceName} request failed with status ${response.status}.`,
          {
            statusCode: 502,
            code: "UPSTREAM_REQUEST_FAILED",
            context: {
              service: serviceName,
              upstreamStatusCode: response.status,
              response: parsed,
              url: url.toString(),
            },
          },
        );
      }

      return parsed;
    } catch (error) {
      clearTimeout(timeout);

      const isAbort = error?.name === "AbortError";
      const isIntegrationError =
        typeof error === "object" &&
        error !== null &&
        "statusCode" in error &&
        "code" in error;
      const isNetworkError = !isIntegrationError;
      const canRetry = isNetworkError && attempt < retries;

      if (canRetry) {
        const delay = 250 * 2 ** attempt;
        logger?.warn("Retrying outbound API request after network failure.", {
          service: serviceName,
          attempt,
          delayMs: delay,
          url: url.toString(),
          error: error?.message ?? String(error),
        });
        attempt += 1;
        await sleep(delay);
        continue;
      }

      if (isAbort) {
        throw new IntegrationError(
          `${serviceName} request timed out after ${timeoutMs}ms.`,
          {
            statusCode: 504,
            code: "UPSTREAM_TIMEOUT",
            context: { service: serviceName, timeoutMs, url: url.toString() },
          },
        );
      }

      if (error instanceof IntegrationError) {
        throw error;
      }

      throw new IntegrationError("Unexpected outbound API error.", {
        statusCode: 502,
        code: "UPSTREAM_NETWORK_ERROR",
        context: {
          service: serviceName,
          url: url.toString(),
          error: error?.message ?? String(error),
        },
      });
    }
  }

  throw new IntegrationError("Outbound request retry limit exhausted.", {
    statusCode: 502,
    code: "RETRY_LIMIT_EXHAUSTED",
    context: { service: serviceName, url: url.toString() },
  });
}
