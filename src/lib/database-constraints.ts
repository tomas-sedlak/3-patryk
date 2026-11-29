/** Prisma and D1 may wrap a SQLite trigger failure in adapter error metadata. */
export function hasDatabaseConstraint(error: unknown, constraint: string): boolean {
  const visited = new Set<object>();
  function contains(value: unknown, depth: number): boolean {
    if (typeof value === "string") return value.includes(constraint);
    if (!value || typeof value !== "object" || depth > 6 || visited.has(value)) return false;
    visited.add(value);
    if (value instanceof Error && contains(value.message, depth + 1)) return true;
    return Object.values(value).some((nested) => contains(nested, depth + 1)) ||
      ("cause" in value && contains(value.cause, depth + 1));
  }
  return contains(error, 0);
}
