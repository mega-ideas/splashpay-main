/** A failure we can explain to the person: status + plain-English message. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** Extra fields for the JSON body, next to `error`, for screens that need more than a message. */
    readonly extra?: Record<string, unknown>,
  ) {
    super(message);
  }
}
