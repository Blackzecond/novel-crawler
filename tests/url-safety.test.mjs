import test from 'node:test';
import assert from 'node:assert/strict';
import {
  UrlSafetyError,
  fetchPublicHttp,
  isPrivateIpAddress,
  parsePublicHttpUrl,
  resolvePublicHttpUrl,
} from '../lib/urlSafety.mjs';

test('rejects invalid protocols and non-http schemes', () => {
  for (const value of [
    'file:///etc/passwd',
    'javascript:alert(1)',
    'ftp://example.com/file',
    'data:text/html,hi',
    'gopher://example.com/',
    'not a url',
    '',
  ]) {
    assert.equal(parsePublicHttpUrl(value), null, value);
  }
});

test('rejects localhost, loopback, link-local, private, and metadata hosts', () => {
  for (const value of [
    'http://localhost/chapter',
    'https://localhost.localdomain/',
    'http://foo.localhost/x',
    'http://printer.local/x',
    'http://127.0.0.1/',
    'http://127.1/',
    'http://2130706433/',
    'http://0x7f000001/',
    'http://[::1]/',
    'http://0.0.0.0/',
    'http://10.0.0.8/admin',
    'http://192.168.1.20/',
    'http://172.16.0.4/',
    'http://172.31.255.1/',
    'http://169.254.169.254/latest/meta-data/',
    'http://[fd12:3456:789a::1]/',
    'http://[fe80::1]/',
    'http://[::ffff:127.0.0.1]/',
    'http://metadata.google.internal/',
  ]) {
    assert.equal(parsePublicHttpUrl(value), null, value);
  }
});

test('allows public http and https novel hosts', () => {
  assert.equal(parsePublicHttpUrl('https://example.com/book/1.html')?.hostname, 'example.com');
  assert.equal(parsePublicHttpUrl('http://www.example.org/chapter')?.protocol, 'http:');
  assert.equal(isPrivateIpAddress('8.8.8.8'), false);
  assert.equal(isPrivateIpAddress('127.0.0.1'), true);
});

test('rejects hostnames that resolve to private addresses', async () => {
  const lookup = async (hostname) => {
    if (hostname === 'internal.example') return ['10.0.0.9'];
    if (hostname === 'mixed.example') return ['1.1.1.1', '192.168.0.10'];
    if (hostname === 'public.example') return ['93.184.216.34'];
    throw new Error(`unexpected host ${hostname}`);
  };

  assert.equal(await resolvePublicHttpUrl('https://internal.example/ch', { lookup }), null);
  assert.equal(await resolvePublicHttpUrl('https://mixed.example/ch', { lookup }), null);
  assert.equal((await resolvePublicHttpUrl('https://public.example/ch', { lookup }))?.hostname, 'public.example');
});

test('does not follow redirects to private or local targets', async () => {
  const lookup = async (hostname) => {
    if (hostname === 'example.com') return ['93.184.216.34'];
    throw new Error(`DNS lookup should not run for blocked redirect host ${hostname}`);
  };
  const requested = [];
  const fetchImpl = async (url) => {
    requested.push(String(url));
    if (String(url) === 'https://example.com/chapter') {
      return new Response(null, { status: 302, headers: { Location: 'http://127.0.0.1/secret' } });
    }
    throw new Error(`followed disallowed redirect to ${url}`);
  };

  await assert.rejects(
    () => fetchPublicHttp('https://example.com/chapter', {}, { fetch: fetchImpl, lookup }),
    (error) => error instanceof UrlSafetyError,
  );
  assert.deepEqual(requested, ['https://example.com/chapter']);
});

test('follows redirects only when the next hop is still a public URL', async () => {
  const lookup = async (hostname) => {
    if (hostname === 'example.com' || hostname === 'cdn.example.com') return ['93.184.216.34'];
    throw new Error(`unexpected host ${hostname}`);
  };
  const requested = [];
  const fetchImpl = async (url) => {
    requested.push(String(url));
    if (String(url) === 'https://example.com/chapter') {
      return new Response(null, { status: 301, headers: { Location: 'https://cdn.example.com/chapter' } });
    }
    if (String(url) === 'https://cdn.example.com/chapter') {
      return new Response('<p>ok</p>', { status: 200, headers: { 'Content-Type': 'text/html' } });
    }
    throw new Error(`unexpected fetch ${url}`);
  };

  const { response, url } = await fetchPublicHttp('https://example.com/chapter', {}, { fetch: fetchImpl, lookup });
  assert.equal(url.hostname, 'cdn.example.com');
  assert.equal(await response.text(), '<p>ok</p>');
  assert.deepEqual(requested, ['https://example.com/chapter', 'https://cdn.example.com/chapter']);
});
