import "server-only";

/** An error with an HTTP status. The message is shown to staff, so keep it plain. */
export class HttpException extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
  }
}

export const HttpStatus = { BAD_REQUEST: 400, TOO_MANY_REQUESTS: 429 } as const;

const make = (status: number, fallback: string) =>
  class extends HttpException {
    constructor(message = fallback) {
      super(message, status);
    }
  };

export const BadRequestException = make(400, "Bad request");
export const UnauthorizedException = make(401, "Unauthorized");
export const ForbiddenException = make(403, "Forbidden");
export const NotFoundException = make(404, "Not found");
export const ConflictException = make(409, "Conflict");
export const PayloadTooLargeException = make(413, "File too large");
export const UnprocessableEntityException = make(422, "Unprocessable");
export const ServiceUnavailableException = make(503, "Service unavailable");
