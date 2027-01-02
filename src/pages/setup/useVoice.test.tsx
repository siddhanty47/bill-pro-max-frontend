import { act, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl, ok } from '../../test/msw/handlers';
import { server } from '../../test/msw/server';
import { renderWithProviders, signedIn } from '../../test/render';
import { useVoice } from './useVoice';

const stopTrack = vi.fn();
let said = 'voice';

class FakeRecorder {
  mimeType = 'audio/webm';
  ondataavailable?: (e: { data: Blob }) => void;
  onstop?: () => void;
  start() {}
  stop() {
    this.ondataavailable?.({ data: new Blob(said ? [said] : []) });
    this.onstop?.();
  }
}

const getUserMedia = vi.fn();

beforeEach(() => {
  said = 'voice';
  stopTrack.mockClear();
  getUserMedia.mockReset().mockResolvedValue({ getTracks: () => [{ stop: stopTrack }] });
  vi.stubGlobal('MediaRecorder', FakeRecorder);
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
});
afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'mediaDevices');
});

function setup() {
  const onText = vi.fn();
  const onError = vi.fn();
  function Mic() {
    const { listening, toggle } = useVoice(onText, onError);
    return <button onClick={toggle}>{listening ? 'Stop' : 'Speak'}</button>;
  }
  const view = renderWithProviders(<Mic />, { preloadedState: signedIn() });
  const speak = async () => {
    await view.user.click(screen.getByRole('button', { name: 'Speak' }));
    await view.user.click(await screen.findByRole('button', { name: 'Stop' }));
  };
  return { ...view, onText, onError, speak };
}

const answer = (text: string) =>
  server.use(http.post(apiUrl('/setup-talk/transcribe'), () => ok({ text })));

describe('useVoice', () => {
  it('sends what was said as text and lets the microphone go', async () => {
    answer(' clamps are 20 paise ');
    const { speak, onText, onError } = setup();
    await speak();
    await waitFor(() => expect(onText).toHaveBeenCalledWith('clamps are 20 paise'));
    expect(stopTrack).toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });

  it('says so when nothing was heard', async () => {
    answer('  ');
    const { speak, onText, onError } = setup();
    await speak();
    await waitFor(() => expect(onError).toHaveBeenCalledWith(expect.stringMatching(/not hear/)));
    expect(onText).not.toHaveBeenCalled();
  });

  it('passes on an error of the server', async () => {
    server.use(
      http.post(apiUrl('/setup-talk/transcribe'), () =>
        HttpResponse.json({ success: false, message: 'Voice is off' }, { status: 503 })
      )
    );
    const { speak, onError } = setup();
    await speak();
    await waitFor(() => expect(onError).toHaveBeenCalledWith('Voice is off'));
  });

  it('asks to allow a blocked microphone', async () => {
    getUserMedia.mockRejectedValue(new Error('denied'));
    const { user, onError } = setup();
    await user.click(screen.getByRole('button', { name: 'Speak' }));
    await waitFor(() => expect(onError).toHaveBeenCalledWith(expect.stringMatching(/blocked/)));
    expect(screen.getByRole('button', { name: 'Speak' })).toBeInTheDocument();
  });

  it('lets the microphone go when the page is left while the browser is asking', async () => {
    let allow: (stream: unknown) => void = () => {};
    getUserMedia.mockReturnValue(new Promise(resolve => (allow = resolve)));
    const { user, unmount } = setup();
    await user.click(screen.getByRole('button', { name: 'Speak' }));
    unmount();
    await act(async () => allow({ getTracks: () => [{ stop: stopTrack }] }));
    expect(stopTrack).toHaveBeenCalledTimes(1);
  });

  it('sends nothing when the page is left while listening', async () => {
    const sent = vi.fn();
    server.use(
      http.post(apiUrl('/setup-talk/transcribe'), () => {
        sent();
        return ok({ text: 'late' });
      })
    );
    const { user, unmount, onText } = setup();
    await user.click(screen.getByRole('button', { name: 'Speak' }));
    await screen.findByRole('button', { name: 'Stop' });
    unmount();
    await act(async () => {});
    expect(stopTrack).toHaveBeenCalled();
    expect(sent).not.toHaveBeenCalled();
    expect(onText).not.toHaveBeenCalled();
  });
});
