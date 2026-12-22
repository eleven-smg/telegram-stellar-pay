/**
 * Browser-safe byte helpers. stellar-base returns Buffer/Uint8Array values from
 * `tx.hash()`, `kp.sign()`, etc. We avoid the global Node `Buffer` so the bundle
 * works in a plain browser and inside the Telegram WebView.
 */

/** Lowercase hex of a byte array (Buffer or Uint8Array). */
export function toHex(bytes: Uint8Array | { length: number; [i: number]: number }): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += (bytes[i] as number).toString(16).padStart(2, '0');
  return out;
}

/** Standard base64 of a byte array (for the backend registry signature + x402 envelope). */
export function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i] as number);
  return btoa(binary);
}

/** base64 of a UTF-8 string (used for the X-PAYMENT header). */
export function encodeBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  return toBase64(bytes);
}

/** Decode a base64 string into a UTF-8 string. */
export function decodeBase64(base64: string): string {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}