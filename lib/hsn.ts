/**
 * HSN codes as a bill prints them ("8431.49.90", "HSN 8431 49 90") reduced to what GST needs: the
 * digits. GST asks for 4, 6 or 8 digits; anything else read off a bill is kept as its digits so the
 * owner can see and correct it, or dropped when it cannot be an HSN code at all.
 */

/** The digits of an HSN code, or '' when the text holds fewer than 4 or more than 8 of them. */
export function cleanHsnCode(value: unknown): string {
  // Labels around the code are fine ("HSN/SAC: 8431"); any other letters mean it is not one (a GSTIN).
  const text = String(value ?? '').replace(/\b(hsn|sac|code|no)\b/gi, '');
  if (/[a-z]/i.test(text)) return '';
  const digits = text.replace(/\D/g, '');
  return digits.length >= 4 && digits.length <= 8 ? digits : '';
}

/** A code GST accepts on a bill: 4, 6 or 8 digits. */
export function isHsnCode(value: unknown): boolean {
  return /^(\d{4}|\d{6}|\d{8})$/.test(String(value ?? '').trim());
}
