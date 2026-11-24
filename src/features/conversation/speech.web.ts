import { useCallback, useEffect, useRef, useState } from 'react';

import type { Dictation } from './speech';

type RecognitionAlternative = { transcript: string };
type RecognitionResult = { isFinal: boolean; 0: RecognitionAlternative; length: number };
type RecognitionEvent = { resultIndex: number; results: ArrayLike<RecognitionResult> };
type RecognitionErrorEvent = { error: string };

type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: RecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

type RecognitionConstructor = new () => Recognition;

const findConstructor = (): RecognitionConstructor | null => {
  if (typeof window === 'undefined') return null;
  const scope = window as unknown as { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
};

const UNSUPPORTED_REASON =
  'Voice input needs a browser with speech recognition, such as Chrome or Edge. This browser does not offer it.';

const errorMessage = (code: string): string | null => {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone access is blocked. Allow it in your browser’s site settings, then try again.';
    case 'no-speech':
      return 'No speech was heard. Press the microphone and try again.';
    case 'audio-capture':
      return 'No microphone was found. Connect one and try again.';
    case 'network':
      return 'Voice input needs a connection to the browser’s speech service. Check your network and try again.';
    case 'aborted':
      return null;
    default:
      return 'Voice input stopped unexpectedly. Try again, or type your message.';
  }
};

/**
 * Dictation through the Web Speech API (SpeechRecognition, or webkitSpeechRecognition in Chromium).
 * `onTranscript` receives everything heard in the current dictation, interim words included, so the caller can
 * show it live in the field. The hook owns the listening state and turns recogniser errors into plain sentences.
 */
export const useDictation = (onTranscript: (transcript: string) => void): Dictation => {
  const [supported] = useState(() => findConstructor() !== null);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recognition = useRef<Recognition | null>(null);
  const onTranscriptRef = useRef(onTranscript);
  useEffect(() => {
    onTranscriptRef.current = onTranscript;
  });

  const stop = useCallback(() => {
    recognition.current?.stop();
  }, []);

  const toggle = useCallback(() => {
    if (recognition.current) {
      recognition.current.stop();
      return;
    }
    const Constructor = findConstructor();
    if (!Constructor) return;

    const next = new Constructor();
    next.lang = typeof navigator === 'undefined' ? 'en-US' : navigator.language || 'en-US';
    next.continuous = true;
    next.interimResults = true;
    next.onstart = () => {
      setError(null);
      setListening(true);
    };
    next.onresult = (event) => {
      const heard = Array.from(event.results, (result) => result[0].transcript).join('');
      onTranscriptRef.current(heard);
    };
    next.onerror = (event) => setError(errorMessage(event.error));
    next.onend = () => {
      recognition.current = null;
      setListening(false);
    };
    recognition.current = next;
    try {
      next.start();
    } catch {
      recognition.current = null;
      setListening(false);
      setError('Voice input could not start. Try again.');
    }
  }, []);

  useEffect(
    () => () => {
      recognition.current?.abort();
      recognition.current = null;
    },
    [],
  );

  return { supported, unsupportedReason: supported ? null : UNSUPPORTED_REASON, listening, error, toggle, stop };
};
