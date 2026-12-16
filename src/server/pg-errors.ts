// Ported from the AUTONEX API into GULF MOTORS' own server code. It no longer depends on AUTONEX.
import 'server-only';
import { BadRequestException, ConflictException, ForbiddenException, HttpException, UnprocessableEntityException } from './http';

/** Converts known Postgres errors into HTTP errors; rethrows anything else unchanged. */
export function mapPgError(e: unknown): never {
  const err = e as { code?: string; hint?: string; message?: string; constraint?: string };
  if (e instanceof HttpException) throw e;
  switch (err.code) {
    case '23505':
      throw new ConflictException(`Already exists (${err.constraint ?? 'unique'})`);
    case '42501':
      throw new ForbiddenException();
    case '23502': // not null
    case '23503': // foreign key (e.g. a branch of another showroom)
    case '23514': // check
      throw new BadRequestException(`Invalid value (${err.constraint ?? err.code})`);
    case 'P0001':
      if (err.hint === 'plan_limit') throw new UnprocessableEntityException(err.message);
      if (err.hint === 'frozen') throw new ConflictException(err.message);
      if (err.hint === 'rule') throw new BadRequestException(err.message);
  }
  throw e;
}
