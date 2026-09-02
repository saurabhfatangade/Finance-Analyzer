/**
 * Express's res.json() throws on BigInt ("Do not know how to serialize a
 * BigInt"). Every financial entity in this system stores money as BigInt,
 * so every controller that returns one needs to pass its payload through
 * this first. Centralizing it here means the conversion rule (BigInt ->
 * string, to avoid IEEE-754 precision loss on large paise values) only has
 * to be decided once.
 */
export function serializeBigInts<T>(value: T): T {
  if (typeof value === "bigint") {
    return value.toString() as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => serializeBigInts(item)) as unknown as T;
  }
  if (value instanceof Date) {
    return value;
  }
  if (value && typeof value === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
      result[key] = serializeBigInts(v);
    }
    return result as T;
  }
  return value;
}
