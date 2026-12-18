/**
 * Browser voice mode: Web Speech recognition (ears) + speechSynthesis (mouth).
 * Used when the server sends voice_mode: browser (design 3.3 / 6.3).
 */

export type BrowserRecognitionResult = {
  text: string;
  isFinal: boolean;
};

export type BrowserVoice = {
  recognitionAvailable: boolean;
  synthesisAvailable: boolean;
  startListening: (handlers: {
    onResult: (result: BrowserRecognitionResult) => void;
    onError?: (message: string) => void;
    onEnd?: () => void;
  }) => void;
  stopListening: () => void;
  speak: (text: string, options?: { rate?: number; onEnd?: () => void }) => void;
  cancelSpeak: () => void;
};

type SpeechRecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
};

type SpeechRecognitionEventLike = {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
};

function getRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as Window & {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function detectBrowserVoiceCapabilities(): {
  recognition: boolean;
  synthesis: boolean;
} {
  if (typeof window === "undefined") {
    return { recognition: false, synthesis: false };
  }
  return {
    recognition: getRecognitionCtor() !== null,
    synthesis: typeof window.speechSynthesis !== "undefined",
  };
}

export function isFirefoxBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent.toLowerCase();
  return ua.includes("firefox/") && !ua.includes("chrome/") && !ua.includes("edg/");
}

const FIREFOX_NOTICE =
  "Voice listening is not available in this browser. You can still type.";

export function createBrowserVoice(): BrowserVoice {
  const Ctor = getRecognitionCtor();
  let recognition: SpeechRecognitionLike | null = null;

  return {
    recognitionAvailable: Ctor !== null,
    synthesisAvailable:
      typeof window !== "undefined" && typeof window.speechSynthesis !== "undefined",

    startListening({ onResult, onError, onEnd }) {
      if (!Ctor) {
        onError?.(FIREFOX_NOTICE);
        return;
      }
      recognition?.abort();
      recognition = new Ctor();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = "en-US";
      recognition.onresult = (event) => {
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const row = event.results[i];
          if (!row) continue;
          onResult({
            text: row[0].transcript.trim(),
            isFinal: row.isFinal,
          });
        }
      };
      recognition.onerror = (event) => {
        if (event.error === "aborted" || event.error === "no-speech") return;
        onError?.("Could not hear you. Tap to try again.");
      };
      recognition.onend = () => onEnd?.();
      try {
        recognition.start();
      } catch {
        onError?.("Could not start listening. Tap to try again.");
      }
    },

    stopListening() {
      try {
        recognition?.stop();
      } catch {
        // already stopped
      }
      recognition = null;
    },

    speak(text, options) {
      const onEnd = options?.onEnd;
      if (typeof window === "undefined" || !window.speechSynthesis) {
        onEnd?.();
        return;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      const rate = options?.rate;
      if (typeof rate === "number" && Number.isFinite(rate) && rate > 0) {
        utterance.rate = Math.min(2, Math.max(0.5, rate));
      }
      utterance.onend = () => onEnd?.();
      utterance.onerror = () => onEnd?.();
      window.speechSynthesis.speak(utterance);
    },

    cancelSpeak() {
      if (typeof window !== "undefined" && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    },
  };
}

export { FIREFOX_NOTICE };
