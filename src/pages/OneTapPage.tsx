/**
 * @file Finishes Google One Tap started on the landing page (billpromax.com).
 *
 * The landing page sends the Google ID token in the URL fragment
 * (`/auth/one-tap#credential=…`, never sent to a server) and puts the raw nonce in a short-lived
 * `bpm_onetap_nonce` cookie on `.billpromax.com`. Reading the nonce from the cookie, not the URL,
 * means a link from another site can't sign a visitor into someone else's account: its token
 * would not match this browser's nonce, and Supabase rejects it.
 */
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { signInWithGoogleIdToken } from '../api/authApi';
import { AuthLayout } from '../components/auth/AuthLayout';
import { Notice, Spinner } from '../components/ui';

export const ONE_TAP_NONCE_COOKIE = 'bpm_onetap_nonce';

function readCookie(name: string): string | null {
  const row = document.cookie.split('; ').find(c => c.startsWith(`${name}=`));
  return row ? decodeURIComponent(row.slice(name.length + 1)) : null;
}

function clearCookie(name: string) {
  document.cookie = `${name}=; Max-Age=0; Path=/`;
  if (window.location.hostname.endsWith('billpromax.com')) {
    document.cookie = `${name}=; Max-Age=0; Path=/; Domain=.billpromax.com`;
  }
}

/** Token from the URL fragment and nonce from the cookie, read once on arrival. */
function readHandoff() {
  return {
    credential: new URLSearchParams(window.location.hash.slice(1)).get('credential'),
    nonce: readCookie(ONE_TAP_NONCE_COOKIE),
  };
}

export function OneTapPage() {
  const navigate = useNavigate();
  const [handoff] = useState(readHandoff);
  const [rejected, setRejected] = useState(false);
  const failed = rejected || !handoff.credential || !handoff.nonce;
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    // Drop the token from the address bar and history straight away.
    window.history.replaceState(null, '', window.location.pathname);
    clearCookie(ONE_TAP_NONCE_COOKIE);

    if (!handoff.credential || !handoff.nonce) return;
    signInWithGoogleIdToken(handoff.credential, handoff.nonce)
      .then(() => navigate('/', { replace: true }))
      .catch(() => setRejected(true));
  }, [handoff, navigate]);

  return (
    <AuthLayout
      title={failed ? 'Google sign-in didn’t finish' : 'Signing you in…'}
      footer={failed ? <Link to="/login">Back to sign in</Link> : undefined}
    >
      {failed ? (
        <Notice tone="danger">
          We couldn’t sign you in with Google. Please try again from the sign in page.
        </Notice>
      ) : (
        <Spinner message="One moment while we sign you in with Google." />
      )}
    </AuthLayout>
  );
}
