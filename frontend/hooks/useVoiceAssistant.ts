'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

interface SpeechRecognitionEventLike {
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [index: number]: { transcript: string };
    };
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

export function useVoiceAssistant(options: {
  language: 'en-US' | 'te-IN' | 'te-en';
  voiceEnabled: boolean;
  voiceRate?: number;
  voicePitch?: number;
  voiceName?: string | null;
  onFinalTranscript: (transcript: string) => void;
}) {
  const [supported, setSupported] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const callbackRef = useRef(options.onFinalTranscript);
  callbackRef.current = options.onFinalTranscript;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    setSupported(Boolean(win.SpeechRecognition || win.webkitSpeechRecognition));

    if ('speechSynthesis' in window) {
      const loadVoices = () => setAvailableVoices(window.speechSynthesis.getVoices());
      loadVoices();
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
  }, []);

  const stopListening = useCallback(() => {
    recognitionRef.current?.stop();
    setIsListening(false);
  }, []);

  const startListening = useCallback(() => {
    if (typeof window === 'undefined') return;
    setError(null);

    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) {
      setError('Web Speech API is not supported in this browser. Please use Google Chrome or Microsoft Edge.');
      return;
    }

    // Stop any active TTS so mic does not capture JARVIS's own voice
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }

    try {
      const recognition = new Ctor();
      // en-IN works best in Chrome/Edge for Telugu-English mixed speech (Tenglish)
      recognition.lang =
        options.language === 'te-IN' ? 'te-IN' : options.language === 'te-en' ? 'en-IN' : 'en-US';
      recognition.continuous = false;
      recognition.interimResults = true;

      recognition.onstart = () => {
        setIsListening(true);
        setInterimTranscript('');
      };

      recognition.onresult = (event) => {
        let interim = '';
        let finalText = '';
        for (let i = 0; i < event.results.length; i += 1) {
          const res = event.results[i];
          const text = res[0]?.transcript || '';
          if (res.isFinal) {
            finalText += text;
          } else {
            interim += text;
          }
        }
        setInterimTranscript(interim);
        if (finalText.trim()) {
          setInterimTranscript('');
          callbackRef.current(finalText.trim());
        }
      };

      recognition.onerror = (event) => {
        setIsListening(false);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setError('Microphone permission denied. Please allow microphone access in your browser address bar.');
        } else if (event.error === 'audio-capture') {
          setError('No microphone detected on this device.');
        } else if (event.error === 'no-speech') {
          setError('No speech detected. Try speaking clearly closer to your microphone.');
        } else {
          setError(`Voice recognition error: ${event.error}`);
        }
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (err) {
      setIsListening(false);
      setError(err instanceof Error ? err.message : 'Unable to start voice recognition.');
    }
  }, [options.language]);

  const speak = useCallback(
    (text: string) => {
      if (!options.voiceEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) {
        return;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = Number(options.voiceRate || 1);
      utterance.pitch = Number(options.voicePitch || 1);
      utterance.lang = options.language === 'te-IN' ? 'te-IN' : options.language === 'te-en' ? 'en-IN' : 'en-US';

      if (options.voiceName) {
        const chosen = availableVoices.find((v) => v.name === options.voiceName);
        if (chosen) utterance.voice = chosen;
      }

      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);
      window.speechSynthesis.speak(utterance);
    },
    [options.voiceEnabled, options.voiceRate, options.voicePitch, options.voiceName, options.language, availableVoices]
  );

  const stopSpeaking = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  return {
    supported,
    isListening,
    isSpeaking,
    interimTranscript,
    error,
    availableVoices,
    startListening,
    stopListening,
    speak,
    stopSpeaking,
    clearError: () => setError(null),
  };
}
