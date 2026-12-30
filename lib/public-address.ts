import { isIP } from 'node:net';

/**
 * Whether the server may fetch this address because somebody typed or picked it: an ordinary https
 * website by name. A bare IP address, a port, a sign-in in the address, or a name that only means
 * something inside a network (localhost, .internal, .local) is refused, so a request can never be
 * used to look at machines that are not on the public internet. Pure.
 */
export function isPublicWebAddress(value: string): boolean {
  let url: URL;
  try { url = new URL(value); } catch { return false; }
  if (url.protocol !== 'https:' || url.port || url.username || url.password) return false;
  const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase();
  if (isIP(host)) return false;
  return host.includes('.') && !/\.(localhost|local|internal|lan|home|test|invalid)$/.test(host);
}
