export function errorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  if (
    error &&
    typeof error === "object" &&
    "message" in error &&
    typeof error.message === "string"
  ) {
    return error.message;
  }
  return String(error);
}

/**
 * Logs the real (database/provider) error server-side and returns a generic
 * JSON body, so schema and constraint details never reach the client.
 */
export function serverErrorResponse(
  context: string,
  error: unknown,
  publicMessage = "Something went wrong. Please try again.",
  status = 500,
) {
  console.error(`[${context}]`, errorMessage(error));
  return Response.json({ error: publicMessage }, { status });
}
