import { afterEach, describe, expect, it } from 'vitest';
import { getAllowedOrigins, getPrimaryAppUrl } from './origins';

describe('origins utility', () => {
  const origAllowed = process.env.ALLOWED_ORIGIN;
  const origAppUrl = process.env.APP_URL;
  const origNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    if (origAllowed === undefined) delete process.env.ALLOWED_ORIGIN;
    else process.env.ALLOWED_ORIGIN = origAllowed;
    if (origAppUrl === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = origAppUrl;
    if (origNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = origNodeEnv;
  });

  it('excludes localhost and arbitrary extra origins in production', () => {
    process.env.NODE_ENV = 'production';
    process.env.ALLOWED_ORIGIN =
      'https://sankalpabhyasika.vision-academy.in,https://sankalp-abhyasika-web.pages.dev';
    process.env.APP_URL = 'https://sankalp-abhyasika.sankalp-library.workers.dev';

    const allowed = getAllowedOrigins(['https://spoofed.example.com']);
    expect(allowed).not.toContain('http://localhost:5173');
    expect(allowed).not.toContain('http://localhost:3001');
    expect(allowed).not.toContain('https://spoofed.example.com');
    expect(allowed).toContain('https://sankalpabhyasika.vision-academy.in');
    expect(allowed).toContain('https://sankalp-abhyasika-web.pages.dev');
  });

  it('supports multiple comma-separated origins in ALLOWED_ORIGIN', () => {
    process.env.ALLOWED_ORIGIN =
      'https://sankalpabhyasika.vision-academy.in/, https://sankalp-abhyasika.sankalp-library.workers.dev';
    process.env.APP_URL = 'https://sankalpabhyasika.vision-academy.in';

    const allowed = getAllowedOrigins();
    expect(allowed).toContain('https://sankalpabhyasika.vision-academy.in');
    expect(allowed).toContain(
      'https://sankalp-abhyasika.sankalp-library.workers.dev',
    );
    expect(getPrimaryAppUrl()).toBe(
      'https://sankalpabhyasika.vision-academy.in',
    );
  });

  it('falls back to first ALLOWED_ORIGIN when APP_URL is unset', () => {
    delete process.env.APP_URL;
    process.env.ALLOWED_ORIGIN =
      'https://sankalpabhyasika.vision-academy.in,https://sankalp-abhyasika.sankalp-library.workers.dev';

    expect(getPrimaryAppUrl()).toBe(
      'https://sankalpabhyasika.vision-academy.in',
    );
  });
});
