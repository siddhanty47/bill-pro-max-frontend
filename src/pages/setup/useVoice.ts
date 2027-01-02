/** One voice note at a time: tap to speak, tap again to send it as text. */
import { useEffect, useRef, useState } from 'react';
import { getErrorMessage } from '../../api/baseApi';
import { useTranscribeSetupMutation } from '../../api/setupTalkApi';

export function useVoice(onText: (text: string) => void, onError: (text: string) => void) {
  const [transcribe, { isLoading: writing }] = useTranscribeSetupMutation();
  const [listening, setListening] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const gone = useRef(false);

  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      recorder.current?.stop();
    };
  }, []);

  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // The page was left while the browser was asking
      if (gone.current) return stream.getTracks().forEach(t => t.stop());
      const own = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      own.ondataavailable = e => chunks.push(e.data);
      own.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        const audio = new Blob(chunks, { type: own.mimeType || 'audio/webm' });
        if (gone.current || !audio.size) return;
        try {
          const { text } = await transcribe(audio).unwrap();
          if (text.trim()) onText(text.trim());
          else onError('I could not hear that. Please try again.');
        } catch (err) {
          onError(getErrorMessage(err));
        }
      };
      recorder.current = own;
      own.start();
      setListening(true);
    } catch {
      onError('The microphone is blocked. Allow it in your browser, or type.');
    }
  };

  const stop = () => {
    recorder.current?.stop();
    recorder.current = null;
    setListening(false);
  };

  return { listening, writing, toggle: () => (listening ? stop() : void start()) };
}
