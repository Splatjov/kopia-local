export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code = "API_ERROR",
  ) {
    super(message);
    this.name = "ApiError";
  }
}
