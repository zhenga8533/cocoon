/**
 * Player and clan tags use a fixed alphabet. Players often type the letter O for the digit 0,
 * so normalisation maps it before validating.
 */
export const TAG_ALPHABET = "0289PYLQGRJCUV";

const TAG_PATTERN = new RegExp(`^#[${TAG_ALPHABET}]{3,14}$`);

/** Returns the canonical `#TAG` form, or `null` when the input cannot be a valid tag. */
export function normalizeTag(input: string): string | null {
  const cleaned = input.trim().toUpperCase().replace(/^#+/, "").replaceAll("O", "0");
  const tag = `#${cleaned}`;
  return TAG_PATTERN.test(tag) ? tag : null;
}

export function isValidTag(input: string): boolean {
  return normalizeTag(input) !== null;
}

/** Encodes a normalised tag for use in a URL path segment (`#ABC` becomes `%23ABC`). */
export function encodeTag(tag: string): string {
  return encodeURIComponent(tag);
}
