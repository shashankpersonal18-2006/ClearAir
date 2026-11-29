/**
 * Shared input sanitization, URL validation, and safe API response helpers.
 */

const HTML_ESCAPE_MAP: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch] ?? ch);
}

/**
 * Normalizes untrusted text for safe plain-text state storage and prompts:
 * removes HTML tags/angle brackets and control characters, trims, and bounds length.
 */
export function sanitizePlainText(input: unknown, maxLength = 500): string {
  if (typeof input !== "string") return "";
  const withoutTags = input.replace(/<[^>]*>/g, " ");
  const withoutBracketsOrControls = withoutTags
    .replace(/[<>]/g, "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
  return withoutBracketsOrControls.replace(/\s+/g, " ").trim().slice(0, maxLength);
}

/**
 * Validates that an external link uses http: or https: (blocks javascript:, data:, vbscript:).
 */
export function safeExternalUrl(uri: unknown): string | null {
  if (typeof uri !== "string") return null;
  const trimmed = uri.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Parses a numeric value and ensures it is finite and within [min, max].
 */
export function parseFiniteNumber(value: unknown, min: number, max: number): number | null {
  if (value === null || value === undefined || value === "") return null;
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num) || num < min || num > max) return null;
  return num;
}

export async function safeReadJsonResponse<T>(
  resp: Response
): Promise<{ ok: boolean; status: number; data: T | null; error?: string }> {
  const status = resp.status;
  let text = "";
  try {
    text = await resp.text();
  } catch {
    return { ok: false, status, data: null, error: "Could not read server response." };
  }

  if (!text.trim()) {
    return {
      ok: resp.ok,
      status,
      data: null,
      error: resp.ok ? "Server returned an empty response." : `Request failed (${status}).`,
    };
  }

  try {
    const parsed = JSON.parse(text) as T & { error?: unknown };
    const serverErr = typeof parsed?.error === "string" && parsed.error.trim() ? parsed.error.trim() : undefined;
    return {
      ok: resp.ok,
      status,
      data: parsed,
      error: resp.ok ? undefined : serverErr ?? `Request failed (${status}).`,
    };
  } catch {
    return {
      ok: false,
      status,
      data: null,
      error: `Unexpected non-JSON response from server (${status}).`,
    };
  }
}
