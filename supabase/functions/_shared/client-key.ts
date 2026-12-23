/** A create retry must land on the row the first attempt already inserted. */

const CLIENT_KEY = /^[A-Za-z0-9_-]{1,64}$/;

export function readClientKey(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const key = value.trim();
  return CLIENT_KEY.test(key) ? key : null;
}

export function isUniqueViolation(error: unknown): boolean {
  return !!error && typeof error === "object" && (error as { code?: string }).code === "23505";
}

export async function findByClientKey(
  supabase: { from: (table: string) => any },
  table: "clients" | "projects" | "tasks" | "sessions",
  userId: string,
  clientKey: string
): Promise<Record<string, unknown> | null> {
  const { data, error } = await supabase
    .from(table)
    .select("*")
    .eq("user_id", userId)
    .filter("data->>clientKey", "eq", clientKey)
    .limit(1);
  if (error) throw error;
  return data?.[0] ?? null;
}
