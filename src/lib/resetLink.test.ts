import { afterEach, describe, expect, it } from 'vitest';
import {
  openResetLink,
  readResetLink,
  resetLink,
  signupLinkExpired,
  signupLinkTarget,
} from './resetLink';

const VALID = '#access_token=abc&expires_in=3600&refresh_token=r&token_type=bearer&type=recovery';
const EXPIRED =
  '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid';

describe('readResetLink', () => {
  it('knows a reset link, an expired one, and everything else', () => {
    expect(readResetLink(VALID)).toBe('valid');
    expect(readResetLink(EXPIRED)).toBe('expired');
    expect(readResetLink('#access_token=abc&type=signup')).toBeNull();
    expect(readResetLink('#type=recovery')).toBeNull();
    expect(readResetLink('')).toBeNull();
  });
});

describe('openResetLink', () => {
  afterEach(() => window.history.replaceState(null, '', '/'));
  const open = (url: string) => {
    window.history.replaceState(null, '', url);
    openResetLink();
    return window.location.pathname + window.location.hash;
  };

  it('goes to the reset page from wherever the link landed, keeping what Supabase reads', () => {
    expect(open(`/login${VALID}`)).toBe(`/reset-password${VALID}`);
    expect(resetLink()).toBe('valid');
    expect(open(`/${EXPIRED}`)).toBe('/reset-password');
    expect(resetLink()).toBe('expired');
  });

  it('keeps an old sign-up link on the sign-in page, with its invitation', () => {
    expect(open(`/login?signup=1&invitation=tok${EXPIRED}`)).toBe('/login');
    expect(window.location.search).toBe('?signup=1&invitation=tok');
    expect(resetLink()).toBeNull();
    expect(signupLinkExpired()).toBe(true);
  });

  it('leaves a working sign-up link to Supabase', () => {
    const hash = '#access_token=abc&type=signup';
    expect(open(`/login?signup=1${hash}`)).toBe(`/login${hash}`);
    expect(signupLinkExpired()).toBe(false);
  });

  it('leaves every other address alone', () => {
    expect(open('/bills#top')).toBe('/bills#top');
    expect(resetLink()).toBeNull();
  });
});

describe('signupLinkTarget', () => {
  it('is the sign-in page, carrying an invitation if there is one', () => {
    const { origin } = window.location;
    expect(signupLinkTarget()).toBe(`${origin}/login?signup=1`);
    expect(signupLinkTarget('a b')).toBe(`${origin}/login?signup=1&invitation=a%20b`);
  });
});
