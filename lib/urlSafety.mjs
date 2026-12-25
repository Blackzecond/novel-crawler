import { lookup as dnsLookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';

const BLOCKED_HOSTS = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata',
  'metadata.google.internal',
  'metadata.goog',
]);

const BLOCKED_HOST_SUFFIXES = ['.localhost', '.local', '.internal', '.lan', '.home', '.corp'];

const privateAddresses = new BlockList();
privateAddresses.addSubnet('0.0.0.0', 8, 'ipv4');
privateAddresses.addSubnet('10.0.0.0', 8, 'ipv4');
privateAddresses.addSubnet('100.64.0.0', 10, 'ipv4');
privateAddresses.addSubnet('127.0.0.0', 8, 'ipv4');
privateAddresses.addSubnet('169.254.0.0', 16, 'ipv4');
privateAddresses.addSubnet('172.16.0.0', 12, 'ipv4');
privateAddresses.addSubnet('192.0.0.0', 24, 'ipv4');
privateAddresses.addSubnet('192.0.2.0', 24, 'ipv4');
privateAddresses.addSubnet('192.168.0.0', 16, 'ipv4');
privateAddresses.addSubnet('198.18.0.0', 15, 'ipv4');
privateAddresses.addSubnet('198.51.100.0', 24, 'ipv4');
privateAddresses.addSubnet('203.0.113.0', 24, 'ipv4');
privateAddresses.addSubnet('224.0.0.0', 4, 'ipv4');
privateAddresses.addSubnet('240.0.0.0', 4, 'ipv4');
privateAddresses.addAddress('255.255.255.255', 'ipv4');
privateAddresses.addAddress('::', 'ipv6');
privateAddresses.addAddress('::1', 'ipv6');
privateAddresses.addSubnet('fc00::', 7, 'ipv6');
privateAddresses.addSubnet('fe80::', 10, 'ipv6');
privateAddresses.addSubnet('ff00::', 8, 'ipv6');
privateAddresses.addSubnet('2001:db8::', 32, 'ipv6');

export class UrlSafetyError extends Error {
  constructor(message = 'URL ไม่ถูกต้อง') {
    super(message);
    this.name = 'UrlSafetyError';
  }
}

function stripBrackets(hostname) {
  const host = String(hostname ?? '').trim().toLowerCase();
  return host.startsWith('[') && host.endsWith(']') ? host.slice(1, -1) : host;
}

function stripTrailingDots(hostname) {
  return hostname.replace(/\.+$/g, '');
}

function ipv4FromMappedIpv6(address) {
  const value = address.toLowerCase();
  const dotted = value.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (dotted) return dotted[1];
  const hex = value.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (!hex) return null;
  const high = Number.parseInt(hex[1], 16);
  const low = Number.parseInt(hex[2], 16);
  return `${(high >> 8) & 255}.${high & 255}.${(low >> 8) & 255}.${low & 255}`;
}

export function isPrivateIpAddress(address) {
  const raw = stripBrackets(address);
  if (!raw) return true;
  const mapped = ipv4FromMappedIpv6(raw);
  const candidate = mapped ?? raw;
  const family = isIP(candidate);
  if (family === 4) return privateAddresses.check(candidate, 'ipv4');
  if (family === 6) return privateAddresses.check(candidate, 'ipv6');
  return true;
}

function isBlockedHostname(hostname) {
  const host = stripTrailingDots(stripBrackets(hostname));
  if (!host) return true;
  if (BLOCKED_HOSTS.has(host)) return true;
  return BLOCKED_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

/** Parse a URL and reject non-http(s) schemes plus obvious private/local hosts. */
export function parsePublicHttpUrl(value) {
  try {
    const url = new URL(String(value ?? ''));
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    const hostname = stripTrailingDots(stripBrackets(url.hostname));
    if (!hostname || isBlockedHostname(hostname)) return null;
    const ipLiteral = isIP(hostname) ? hostname : null;
    if (ipLiteral && isPrivateIpAddress(ipLiteral)) return null;
    return url;
  } catch {
    return null;
  }
}

async function defaultLookup(hostname) {
  const results = await dnsLookup(hostname, { all: true, verbatim: true });
  return results.map((entry) => entry.address);
}

/**
 * Resolve a public http(s) URL. Literal private IPs fail immediately.
 * Hostnames are rejected when any resolved address is private or local.
 */
export async function resolvePublicHttpUrl(value, { lookup = defaultLookup } = {}) {
  const url = parsePublicHttpUrl(value);
  if (!url) return null;
  const hostname = stripTrailingDots(stripBrackets(url.hostname));
  if (isIP(hostname)) return url;
  const addresses = await lookup(hostname);
  if (!Array.isArray(addresses) || addresses.length === 0) return null;
  if (addresses.some((address) => isPrivateIpAddress(address))) return null;
  return url;
}

export async function assertPublicHttpUrl(value, options) {
  const parsed = parsePublicHttpUrl(value);
  if (!parsed) throw new UrlSafetyError();
  const resolved = await resolvePublicHttpUrl(value, options);
  if (!resolved) throw new UrlSafetyError();
  return resolved;
}

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

/**
 * Fetch a public URL while validating every redirect hop.
 * Private, loopback, and metadata targets are rejected before the request is sent.
 */
export async function fetchPublicHttp(targetUrl, init = {}, deps = {}) {
  const fetchImpl = deps.fetch ?? globalThis.fetch;
  const lookup = deps.lookup;
  const maxRedirects = deps.maxRedirects ?? 5;
  let current = await assertPublicHttpUrl(targetUrl, lookup ? { lookup } : undefined);

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const response = await fetchImpl(current.href, { ...init, redirect: 'manual' });
    if (!REDIRECT_STATUSES.has(response.status)) {
      return { response, url: current };
    }
    const location = response.headers.get('location');
    if (!location) throw new UrlSafetyError('URL ไม่ถูกต้อง');
    let nextUrl;
    try {
      nextUrl = new URL(location, current);
    } catch {
      throw new UrlSafetyError();
    }
    current = await assertPublicHttpUrl(nextUrl.href, lookup ? { lookup } : undefined);
  }

  throw new UrlSafetyError('URL ไม่ถูกต้อง');
}
