// Ported from the AUTONEX API into GULF MOTORS' own server code. It no longer depends on AUTONEX.
import 'server-only';
/**
 * DTO keys the client actually sent (value !== undefined) that map to a known column.
 * Class fields exist on DTO instances even when unset, so Object.keys alone is wrong.
 */
export function sentKeys<T extends object>(dto: T, columns: Record<keyof T, string>): (keyof T)[] {
  return (Object.keys(dto) as (keyof T)[]).filter(
    (k) => k in columns && (dto as Record<keyof T, unknown>)[k] !== undefined,
  );
}
