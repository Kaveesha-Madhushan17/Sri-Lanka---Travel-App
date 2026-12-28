"use client";
// Browser Web Speech API utilities for Sprint D:
// - Speech-to-Text (SpeechRecognition / webkitSpeechRecognition) with clean TypeScript wrappers
// - Text-to-Speech (window.speechSynthesis) with Markdown stripping + Sinhala/Tamil phonetic fallback
//   so browsers without native si-LK/ta-LK voices still speak clearly!

export interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onresult: ((event: {
    resultIndex: number;
    results: ArrayLike<{
      isFinal: boolean;
      0: { transcript: string };
    }>;
  }) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

export function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

/** Strip Markdown formatting (`**`, `#`, links, bullet symbols) so TTS reads cleanly aloud. */
export function cleanTextForSpeech(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_~#>]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function stopSpeaking(): void {
  if (!isSpeechSynthesisSupported()) return;
  window.speechSynthesis.cancel();
}

/**
 * Speak text aloud using Web Speech Synthesis.
 * If the target locale (e.g. `si-LK` or `ta-LK`) has no installed OS voice, gracefully falls back
 * to speaking `phoneticFallback` in an English voice so the traveller always hears clear audio!
 */
export function speakText(
  text: string,
  options?: {
    lang?: string;
    phoneticFallback?: string;
    rate?: number;
    onStart?: () => void;
    onEnd?: () => void;
    onError?: () => void;
  },
): boolean {
  if (!isSpeechSynthesisSupported()) return false;
  const synth = window.speechSynthesis;
  synth.cancel();

  const targetLang = options?.lang ?? "en-US";
  const voices = synth.getVoices();
  const baseLang = targetLang.toLowerCase().split("-")[0];

  const exactVoice =
    voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase()) ??
    voices.find((v) => v.lang.toLowerCase().startsWith(`${baseLang}-`)) ??
    voices.find((v) => v.lang.toLowerCase() === baseLang);

  let spokenText = cleanTextForSpeech(text);
  let chosenLang = targetLang;
  let chosenVoice = exactVoice ?? null;

  // If browser has no Sinhala/Tamil voice installed, speak the syllable phonetic guide cleanly in English!
  if (!exactVoice && baseLang !== "en" && options?.phoneticFallback) {
    spokenText = cleanTextForSpeech(options.phoneticFallback);
    chosenLang = "en-US";
    chosenVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith("en-gb")) ??
      voices.find((v) => v.lang.toLowerCase().startsWith("en-")) ??
      null;
  }

  if (!spokenText) return false;

  const utterance = new SpeechSynthesisUtterance(spokenText);
  utterance.lang = chosenLang;
  if (chosenVoice) utterance.voice = chosenVoice;
  utterance.rate = options?.rate ?? (baseLang === "en" ? 1.0 : 0.9);
  utterance.onstart = () => options?.onStart?.();
  utterance.onend = () => options?.onEnd?.();
  utterance.onerror = () => options?.onError?.();

  synth.speak(utterance);
  return true;
}
