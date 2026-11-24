export type Dictation = {
  /** False when this runtime cannot do speech recognition. The microphone button is then disabled, with `unsupportedReason` as its tooltip. */
  supported: boolean;
  unsupportedReason: string | null;
  listening: boolean;
  /** A short sentence for the person (never a raw error code), or null. */
  error: string | null;
  toggle: () => void;
  stop: () => void;
};

const NATIVE_REASON =
  'Voice input is not available in the mobile app yet. Use your keyboard’s microphone key to dictate instead.';

/** Native build: no speech recognition module is installed, so dictation is honestly unavailable. See speech.web.ts. */
export const useDictation = (_onTranscript: (transcript: string) => void): Dictation => ({
  supported: false,
  unsupportedReason: NATIVE_REASON,
  listening: false,
  error: null,
  toggle: () => undefined,
  stop: () => undefined,
});
