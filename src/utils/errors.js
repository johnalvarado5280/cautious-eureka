export class IntegrationError extends Error {
  constructor(message, options = {}) {
    super(message);
    this.name = "IntegrationError";
    this.statusCode = options.statusCode ?? 500;
    this.code = options.code ?? "INTEGRATION_ERROR";
    this.context = options.context ?? {};
  }
}

export function toErrorResponse(error) {
  if (error instanceof IntegrationError) {
    return {
      statusCode: error.statusCode,
      body: {
        ok: false,
        error: {
          code: error.code,
          message: error.message,
          context: error.context,
        },
      },
    };
  }

  return {
    statusCode: 500,
    body: {
      ok: false,
      error: {
        code: "UNHANDLED_ERROR",
        message: "An unexpected error occurred.",
      },
    },
  };
}
