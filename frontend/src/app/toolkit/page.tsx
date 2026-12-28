"use client";
// /toolkit — Sprint D: Sri Lanka Smart Toolkit & Live Speech Translator.
// 5 Zero-Scroll Tabs:
//   1. Live Speech Translator (English <-> Sinhala / Tamil with Mic STT + TTS Audio + Phonetics)
//   2. Live Currency Switcher & Converter (USD / LKR / EUR / GBP synced with global CurrencyProvider)
//   3. Tuk-Tuk Honest Fare Calculator (Distance, night surcharge, presets & PickMe comparison)
//   4. Poya & Sri Lanka Festival Calendar (Live next-Poya countdown + dry-day alcohol alerts)
//   5. Interactive Sinhala & Tamil Audio Phrasebook (1-click audio playback + local etiquette tips)

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeftRight,
  BookOpen,
  Calendar,
  CarTaxiFront,
  Check,
  Coins,
  Copy,
  Languages,
  Loader2,
  Mic,
  MicOff,
  Moon,
  Sparkles,
  Volume2,
  WineOff,
} from "lucide-react";

import { CURRENCY_LIST, CURRENCY_META, useCurrency } from "@/components/currency-provider";
import { PageHero } from "@/components/page-hero";
import { useToast } from "@/components/toast-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ApiError,
  translateTravelPhrase,
  type SupportedCurrency,
  type TranslateContext,
  type TranslateResponse,
  type TranslateSourceLang,
  type TranslateTargetLang,
} from "@/lib/api/client";
import {
  getSpeechRecognitionCtor,
  isSpeechRecognitionSupported,
  isSpeechSynthesisSupported,
  speakText,
  stopSpeaking,
  type BrowserSpeechRecognition,
} from "@/lib/speech";
import {
  AUDIO_PHRASEBOOK,
  PHRASE_CATEGORIES,
  SRI_LANKA_CALENDAR,
  TUKTUK_PRESETS,
  type PhraseCategory,
} from "@/lib/toolkit-data";

type ToolkitTab = "translator" | "currency" | "tuktuk" | "poya" | "phrasebook";

const TOOLKIT_TABS: {
  id: ToolkitTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "translator", label: "Speech Translator", icon: Languages },
  { id: "currency", label: "Currency Converter", icon: Coins },
  { id: "tuktuk", label: "Tuk-Tuk Calculator", icon: CarTaxiFront },
  { id: "poya", label: "Poya & Festivals", icon: Calendar },
  { id: "phrasebook", label: "Audio Phrasebook", icon: BookOpen },
];

const TRANSLATE_CONTEXTS: { id: TranslateContext; label: string }[] = [
  { id: "general", label: "General" },
  { id: "tuktuk", label: "Tuk-Tuk" },
  { id: "food", label: "Food & Spice" },
  { id: "temple", label: "Temple" },
  { id: "shopping", label: "Shopping" },
  { id: "emergency", label: "Emergency" },
];

const QUICK_TRANSLATE_CHIPS = [
  { text: "How much to go to the railway station?", context: "tuktuk" as TranslateContext },
  { text: "Please make this curry less spicy, thank you.", context: "food" as TranslateContext },
  { text: "Can I take photos inside this temple?", context: "temple" as TranslateContext },
  { text: "Could you lower the price a little?", context: "shopping" as TranslateContext },
];

const REFERENCE_COSTS: { label: string; amount: number; from: SupportedCurrency; hint: string }[] = [
  { label: "Sigiriya Foreign Ticket", amount: 36, from: "USD", hint: "UNESCO Fortress entry" },
  { label: "Kandy → Ella Scenic Train", amount: 1500, from: "LKR", hint: "2nd class reserved seat" },
  { label: "Street Kottu Roti", amount: 950, from: "LKR", hint: "Local restaurant dinner" },
  { label: "King Coconut (Thambili)", amount: 200, from: "LKR", hint: "Roadside chilled drink" },
  { label: "Mid-Range Boutique Stay", amount: 85, from: "USD", hint: "Per night average" },
  { label: "Yala Jeep Safari (Half-Day)", amount: 65, from: "USD", hint: "Shared jeep + park fee" },
];

export default function ToolkitPage() {
  const { currency, setCurrency, rates, source: ratesSource, formatAmount, convert } = useCurrency();
  const { success: toastSuccess, error: toastError, info: toastInfo } = useToast();

  const [activeTab, setActiveTab] = useState<ToolkitTab>("translator");
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // --- Tab 1: Live Speech Translator ---
  const [sourceLang, setSourceLang] = useState<TranslateSourceLang>("en");
  const [targetLang, setTargetLang] = useState<TranslateTargetLang>("si");
  const [context, setContext] = useState<TranslateContext>("general");
  const [phraseInput, setPhraseInput] = useState("How much to Colombo Fort?");
  const [translating, setTranslating] = useState(false);
  const [translation, setTranslation] = useState<TranslateResponse | null>(null);
  const [copiedTranslation, setCopiedTranslation] = useState(false);
  const [sttSupported, setSttSupported] = useState(false);
  const [ttsSupported, setTtsSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const recRef = useRef<BrowserSpeechRecognition | null>(null);

  // --- Tab 2: Currency Converter ---
  const [convAmount, setConvAmount] = useState<string>("50");
  const [convFrom, setConvFrom] = useState<SupportedCurrency>("USD");

  // --- Tab 3: Tuk-Tuk Calculator ---
  const [distanceKm, setDistanceKm] = useState<number>(5);
  const [waitingMins, setWaitingMins] = useState<number>(0);
  const [rideStyle, setRideStyle] = useState<"metered" | "hill" | "street">("metered");
  const [nightRide, setNightRide] = useState<boolean>(false);
  const [luggageExtra, setLuggageExtra] = useState<boolean>(false);

  // --- Tab 4: Poya Calendar ---
  const [calendarFilter, setCalendarFilter] = useState<"all" | "poya" | "festival">("all");

  // --- Tab 5: Audio Phrasebook ---
  const [phraseCategory, setPhraseCategory] = useState<PhraseCategory>("greetings");

  useEffect(() => {
    setSttSupported(isSpeechRecognitionSupported());
    setTtsSupported(isSpeechSynthesisSupported());
    return () => {
      recRef.current?.abort();
      stopSpeaking();
    };
  }, []);

  function handleTabKeyDown(e: React.KeyboardEvent, idx: number) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft" && e.key !== "Home" && e.key !== "End") {
      return;
    }
    e.preventDefault();
    let next = idx;
    if (e.key === "ArrowRight") next = (idx + 1) % TOOLKIT_TABS.length;
    if (e.key === "ArrowLeft") next = (idx - 1 + TOOLKIT_TABS.length) % TOOLKIT_TABS.length;
    if (e.key === "Home") next = 0;
    if (e.key === "End") next = TOOLKIT_TABS.length - 1;
    setActiveTab(TOOLKIT_TABS[next].id);
    tabRefs.current[next]?.focus();
  }

  async function runTranslate(
    textToTranslate = phraseInput,
    overrideContext = context,
    overrideTarget = targetLang,
  ) {
    const clean = textToTranslate.trim();
    if (!clean || translating) return;
    setTranslating(true);
    try {
      const res = await translateTravelPhrase({
        text: clean,
        source_lang: sourceLang,
        target_lang: overrideTarget,
        context: overrideContext,
      });
      setTranslation(res);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Translation failed. Please try again.";
      toastError("Translator error", msg);
    } finally {
      setTranslating(false);
    }
  }

  function swapLanguages() {
    const prevSource = sourceLang === "auto" ? "en" : sourceLang;
    setSourceLang(targetLang);
    setTargetLang(prevSource);
    if (translation) {
      setPhraseInput(translation.translated_text);
    }
  }

  function toggleTranslatorMic() {
    if (listening) {
      recRef.current?.stop();
      setListening(false);
      return;
    }
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      toastInfo("Voice input unavailable", "Use Chrome or Edge for live microphone speech input.");
      return;
    }
    stopSpeaking();

    const rec = new Ctor();
    rec.lang = sourceLang === "si" ? "si-LK" : sourceLang === "ta" ? "ta-LK" : "en-US";
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    let finalText = "";
    rec.onstart = () => setListening(true);
    rec.onresult = (ev) => {
      let interim = "";
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const t = ev.results[i][0]?.transcript ?? "";
        if (ev.results[i].isFinal) finalText += t;
        else interim += t;
      }
      setPhraseInput((finalText + interim).trim());
    };
    rec.onerror = (ev) => {
      setListening(false);
      if (ev.error === "not-allowed") {
        toastError("Microphone blocked", "Allow microphone access in your browser settings.");
      }
    };
    rec.onend = () => {
      setListening(false);
      recRef.current = null;
      if (finalText.trim()) {
        runTranslate(finalText.trim());
      }
    };

    recRef.current = rec;
    try {
      rec.start();
    } catch {
      setListening(false);
    }
  }

  function handleSpeakAudio(text: string, locale: string, phoneticFallback?: string) {
    const ok = speakText(text, { lang: locale, phoneticFallback });
    if (!ok) {
      toastInfo("Audio unavailable", "Your browser does not support Web Speech synthesis.");
    }
  }

  // Tuk-Tuk Fare Estimate (LKR)
  const tuktukEstimate = useMemo(() => {
    const firstKm = 110;
    const extraKm = Math.max(0, distanceKm - 1);
    const perKm = rideStyle === "metered" ? 95 : rideStyle === "hill" ? 135 : 120;
    const base = firstKm + extraKm * perKm + waitingMins * 10;
    const nightMult = nightRide ? 1.2 : 1.0;
    const luggage = luggageExtra ? 250 : 0;
    const fairLow = Math.round((base * nightMult + luggage) / 50) * 50;
    const fairHigh = Math.round((fairLow * 1.25 + 50) / 50) * 50;
    const pickMeEst = Math.round(((100 + extraKm * 90 + waitingMins * 8) * nightMult) / 50) * 50;
    return { fairLow, fairHigh, pickMeEst };
  }, [distanceKm, waitingMins, rideStyle, nightRide, luggageExtra]);

  // Poya Calendar Next Event Countdown
  const { nextPoya, filteredEvents } = useMemo(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const upcoming = SRI_LANKA_CALENDAR.find((ev) => ev.kind === "poya" && ev.date >= todayIso)
      ?? SRI_LANKA_CALENDAR.find((ev) => ev.kind === "poya");
    let daysUntil: number | null = null;
    if (upcoming) {
      const diffMs =
        new Date(`${upcoming.date}T00:00:00`).getTime() -
        new Date(`${todayIso}T00:00:00`).getTime();
      daysUntil = Math.max(0, Math.round(diffMs / 86_400_000));
    }
    const list =
      calendarFilter === "all"
        ? SRI_LANKA_CALENDAR
        : SRI_LANKA_CALENDAR.filter((ev) => ev.kind === calendarFilter);
    return {
      nextPoya: upcoming ? { ...upcoming, daysUntil } : null,
      filteredEvents: list,
    };
  }, [calendarFilter]);

  const parsedConvAmount = Math.max(0, Number(convAmount) || 0);
  const filteredPhrases = AUDIO_PHRASEBOOK.filter((p) => p.category === phraseCategory);

  return (
    <div>
      <PageHero
        eyebrow="Sprint D · Sri Lanka Smart Toolkit"
        sinhalaTag="සංචාරක ස්මාර්ට් මෙවලම්"
        title="Smart Traveller Toolkit & Live Speech Translator"
        subtitle="Speak and translate English ↔ Sinhala / Tamil with phonetics, convert live USD/EUR/GBP/LKR rates, check honest tuk-tuk fares, track Poya dry days, and play local audio phrases."
        backgroundImage="/scenes/galle-fort.jpg"
        stats={[
          `1 USD = LKR ${Math.round(rates.LKR)}`,
          "Live EN ↔ SI / TA Speech",
          "Tuk-Tuk Meter Estimator",
          "Poya & Festival Calendar",
        ]}
        actions={
          <Button asChild variant="gold" className="rounded-full">
            <Link href="/chat">
              <Mic className="h-4 w-4" />
              Open Voice AI Travel Guide
            </Link>
          </Button>
        }
      />

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        {/* Accessible 5-Tab Workspace Navigation */}
        <div
          role="tablist"
          aria-label="Sri Lanka Smart Toolkit sections"
          className="flex flex-wrap items-center gap-1.5 rounded-xl border bg-muted/40 p-1.5"
        >
          {TOOLKIT_TABS.map((tab, idx) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[idx] = el;
                }}
                role="tab"
                id={`toolkit-tab-${tab.id}`}
                aria-selected={selected}
                aria-controls={`toolkit-panel-${tab.id}`}
                tabIndex={selected ? 0 : -1}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all sm:text-sm ${
                  selected
                    ? "bg-card text-primary shadow-xs ring-1 ring-border"
                    : "text-muted-foreground hover:bg-card/60 hover:text-foreground"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* =================================================================== */}
        {/* TAB 1: LIVE ENGLISH <-> SINHALA / TAMIL SPEECH TRANSLATOR           */}
        {/* =================================================================== */}
        {activeTab === "translator" && (
          <section
            role="tabpanel"
            id="toolkit-panel-translator"
            aria-labelledby="toolkit-tab-translator"
            className="grid gap-6 lg:grid-cols-12"
          >
            <Card className="lg:col-span-6">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Languages className="h-5 w-5 text-primary" />
                  Speak or Type to Translate
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Language Selector Bar */}
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Source language"
                    value={sourceLang}
                    onChange={(e) => setSourceLang(e.target.value as TranslateSourceLang)}
                    className="min-h-10 flex-1 rounded-xl border border-input bg-background px-3 text-sm font-medium"
                  >
                    <option value="auto">Auto-detect</option>
                    <option value="en">English</option>
                    <option value="si">Sinhala (සිංහල)</option>
                    <option value="ta">Tamil (தமிழ்)</option>
                  </select>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={swapLanguages}
                    title="Swap languages"
                    className="h-10 px-3"
                  >
                    <ArrowLeftRight className="h-4 w-4" />
                  </Button>

                  <select
                    aria-label="Target language"
                    value={targetLang}
                    onChange={(e) => setTargetLang(e.target.value as TranslateTargetLang)}
                    className="min-h-10 flex-1 rounded-xl border border-input bg-background px-3 text-sm font-medium"
                  >
                    <option value="si">Sinhala (සිංහල)</option>
                    <option value="ta">Tamil (தமிழ்)</option>
                    <option value="en">English</option>
                  </select>
                </div>

                {/* Situation Context Pills */}
                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-muted-foreground">
                    Travel situation (improves politeness &amp; local phrasing)
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {TRANSLATE_CONTEXTS.map((ctx) => (
                      <button
                        key={ctx.id}
                        type="button"
                        onClick={() => setContext(ctx.id)}
                        className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                          context === ctx.id
                            ? "border-primary bg-primary text-primary-foreground"
                            : "bg-muted/50 text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {ctx.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Phrase Input + Voice Mic */}
                <div className="space-y-2">
                  <textarea
                    rows={3}
                    value={phraseInput}
                    onChange={(e) => setPhraseInput(e.target.value)}
                    placeholder="Type or tap the microphone to speak in English, Sinhala, or Tamil…"
                    className="w-full rounded-xl border border-input bg-background p-3 text-sm tracking-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    {sttSupported && (
                      <Button
                        type="button"
                        variant={listening ? "gold" : "outline"}
                        onClick={toggleTranslatorMic}
                      >
                        {listening ? (
                          <>
                            <MicOff className="h-4 w-4 animate-pulse" />
                            Listening… Stop
                          </>
                        ) : (
                          <>
                            <Mic className="h-4 w-4 text-primary" />
                            Speak Phrase
                          </>
                        )}
                      </Button>
                    )}

                    <Button
                      type="button"
                      disabled={translating || !phraseInput.trim()}
                      onClick={() => runTranslate()}
                      className="flex-1"
                    >
                      {translating ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Translating…
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-4 w-4" />
                          Translate with Phonetics
                        </>
                      )}
                    </Button>
                  </div>
                </div>

                {/* Starter Chips */}
                <div className="space-y-1.5 border-t pt-3">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Try a common Sri Lanka phrase
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_TRANSLATE_CHIPS.map((chip) => (
                      <button
                        key={chip.text}
                        type="button"
                        onClick={() => {
                          setPhraseInput(chip.text);
                          setContext(chip.context);
                          runTranslate(chip.text, chip.context);
                        }}
                        className="rounded-lg border bg-muted/40 px-2.5 py-1.5 text-left text-xs text-foreground transition-colors hover:border-primary/50 hover:bg-accent/40"
                      >
                        {chip.text}
                      </button>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Translation Result Panel */}
            <Card className="border-primary/25 lg:col-span-6">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center justify-between text-lg">
                  <span>Spoken Sri Lankan Translation</span>
                  {translation && (
                    <Badge variant="secondary" className="uppercase">
                      {translation.source_lang_detected} → {translation.target_lang}
                    </Badge>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {!translation ? (
                  <div className="flex min-h-[260px] flex-col items-center justify-center rounded-xl border border-dashed bg-muted/25 p-6 text-center">
                    <Languages className="h-10 w-10 text-primary/60" />
                    <p className="mt-3 font-medium text-foreground">
                      Ready to interpret English, Sinhala &amp; Tamil
                    </p>
                    <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                      Tap <strong>Speak Phrase</strong> or click <strong>Translate with Phonetics</strong>{" "}
                      to get natural spoken Sri Lankan phrasing, syllable pronunciation, and audio playback.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Primary Translation Box — tracking-normal preserves Sinhala/Tamil ligatures! */}
                    <div className="rounded-2xl border border-primary/25 bg-accent/30 p-5">
                      <p className="text-xs font-semibold uppercase text-primary">
                        {translation.target_lang === "si"
                          ? "Spoken Sinhala (කථන සිංහල)"
                          : translation.target_lang === "ta"
                            ? "Spoken Tamil (தமிழ்)"
                            : "English"}
                      </p>
                      <p className="mt-2 text-2xl font-bold leading-snug tracking-normal text-foreground">
                        {translation.translated_text}
                      </p>
                      <p className="mt-2 text-sm font-medium text-primary">
                        Pronunciation: <span className="italic">{translation.phonetic_pronunciation}</span>
                      </p>

                      <div className="mt-4 flex flex-wrap gap-2">
                        {ttsSupported && (
                          <Button
                            type="button"
                            size="sm"
                            variant="gold"
                            onClick={() =>
                              handleSpeakAudio(
                                translation.translated_text,
                                translation.speech_locale,
                                translation.phonetic_pronunciation,
                              )
                            }
                          >
                            <Volume2 className="h-4 w-4" />
                            Play Audio
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(
                                `${translation.translated_text} (${translation.phonetic_pronunciation})`,
                              );
                              setCopiedTranslation(true);
                              toastSuccess("Copied!", "Translation copied to clipboard.");
                              window.setTimeout(() => setCopiedTranslation(false), 1800);
                            } catch {
                              toastError("Copy failed", "Browser blocked clipboard access.");
                            }
                          }}
                        >
                          {copiedTranslation ? (
                            <Check className="h-4 w-4 text-primary" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                          {copiedTranslation ? "Copied" : "Copy"}
                        </Button>
                      </div>
                    </div>

                    {translation.polite_form && (
                      <div className="rounded-xl border bg-muted/40 p-3.5 text-xs">
                        <p className="font-semibold text-foreground">
                          Extra-Polite Form (for elders / monks / drivers):
                        </p>
                        <p className="mt-1 text-sm font-medium tracking-normal text-primary">
                          {translation.polite_form}
                        </p>
                      </div>
                    )}

                    <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs">
                      <p className="font-semibold text-amber-800 dark:text-amber-300">
                        Sri Lanka Cultural Tip
                      </p>
                      <p className="mt-1 leading-relaxed text-foreground">
                        {translation.cultural_note}
                      </p>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </section>
        )}

        {/* =================================================================== */}
        {/* TAB 2: LIVE CURRENCY SWITCHER & CONVERTER (USD / LKR / EUR / GBP)   */}
        {/* =================================================================== */}
        {activeTab === "currency" && (
          <section
            role="tabpanel"
            id="toolkit-panel-currency"
            aria-labelledby="toolkit-tab-currency"
            className="space-y-6"
          >
            <div className="grid gap-6 lg:grid-cols-12">
              <Card className="lg:col-span-6">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="flex items-center gap-2 text-lg">
                      <Coins className="h-5 w-5 text-primary" />
                      Live Currency Converter
                    </CardTitle>
                    <Badge variant={ratesSource === "live_api" ? "default" : "secondary"}>
                      {ratesSource === "live_api" ? "Live FX API" : "Baseline Rates"}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-3 gap-3">
                    <div className="col-span-2">
                      <label htmlFor="conv-amount" className="text-xs font-medium text-muted-foreground">
                        Amount
                      </label>
                      <input
                        id="conv-amount"
                        type="number"
                        min={0}
                        step="any"
                        value={convAmount}
                        onChange={(e) => setConvAmount(e.target.value)}
                        className="mt-1 min-h-11 w-full rounded-xl border border-input bg-background px-3.5 text-base font-semibold"
                      />
                    </div>
                    <div>
                      <label htmlFor="conv-from" className="text-xs font-medium text-muted-foreground">
                        From
                      </label>
                      <select
                        id="conv-from"
                        value={convFrom}
                        onChange={(e) => setConvFrom(e.target.value as SupportedCurrency)}
                        className="mt-1 min-h-11 w-full rounded-xl border border-input bg-background px-3 text-sm font-semibold"
                      >
                        {CURRENCY_LIST.map((code) => (
                          <option key={code} value={code}>
                            {CURRENCY_META[code].flag} {code}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    {CURRENCY_LIST.map((code) => {
                      const val = convert(parsedConvAmount, convFrom, code);
                      const isActive = currency === code;
                      return (
                        <button
                          key={code}
                          type="button"
                          onClick={() => setCurrency(code)}
                          className={`rounded-xl border p-3.5 text-left transition-all ${
                            isActive
                              ? "border-primary bg-accent/40 ring-1 ring-primary"
                              : "bg-muted/35 hover:border-primary/40"
                          }`}
                        >
                          <div className="flex items-center justify-between text-xs text-muted-foreground">
                            <span>
                              {CURRENCY_META[code].flag} {code}
                            </span>
                            {isActive && (
                              <span className="font-semibold text-primary">Site Default</span>
                            )}
                          </div>
                          <p className="mt-1 text-lg font-bold tabular-nums text-foreground">
                            {code === "LKR"
                              ? `LKR ${Math.round(val).toLocaleString()}`
                              : `${CURRENCY_META[code].symbol}${val.toLocaleString(undefined, {
                                  minimumFractionDigits: 2,
                                  maximumFractionDigits: 2,
                                })}`}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {CURRENCY_META[code].label}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Click any currency card above (or use the Navbar pill) to set your preferred
                    display currency across Tour Sri.
                  </p>
                </CardContent>
              </Card>

              <Card className="lg:col-span-6">
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg">
                    Typical Sri Lanka Costs in {currency} ({CURRENCY_META[currency].flag})
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {REFERENCE_COSTS.map((item) => (
                    <div
                      key={item.label}
                      className="flex items-center justify-between gap-3 rounded-xl border bg-background/70 px-3.5 py-2.5 text-sm"
                    >
                      <div>
                        <p className="font-semibold text-foreground">{item.label}</p>
                        <p className="text-xs text-muted-foreground">{item.hint}</p>
                      </div>
                      <div className="text-right tabular-nums">
                        <p className="font-bold text-primary">
                          {formatAmount(item.amount, item.from, currency)}
                        </p>
                        {currency !== "LKR" && (
                          <p className="text-[11px] text-muted-foreground">
                            {formatAmount(item.amount, item.from, "LKR")}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>
          </section>
        )}

        {/* =================================================================== */}
        {/* TAB 3: TUK-TUK HONEST FARE CALCULATOR                               */}
        {/* =================================================================== */}
        {activeTab === "tuktuk" && (
          <section
            role="tabpanel"
            id="toolkit-panel-tuktuk"
            aria-labelledby="toolkit-tab-tuktuk"
            className="grid gap-6 lg:grid-cols-12"
          >
            <Card className="lg:col-span-7">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <CarTaxiFront className="h-5 w-5 text-primary" />
                  Sri Lanka Tuk-Tuk Fare Estimator
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                {/* Distance Slider */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <label htmlFor="tuk-km" className="font-medium">
                      Ride Distance
                    </label>
                    <span className="font-bold text-primary">{distanceKm} km</span>
                  </div>
                  <input
                    id="tuk-km"
                    type="range"
                    min={1}
                    max={35}
                    step={0.5}
                    value={distanceKm}
                    onChange={(e) => setDistanceKm(Number(e.target.value))}
                    className="w-full accent-primary"
                  />
                  <div className="flex justify-between text-[11px] text-muted-foreground">
                    <span>1 km (short hop)</span>
                    <span>15 km</span>
                    <span>35 km (inter-town)</span>
                  </div>
                </div>

                {/* Waiting Time Slider */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <label htmlFor="tuk-wait" className="font-medium">
                      Traffic / Waiting Time
                    </label>
                    <span className="font-semibold">{waitingMins} min</span>
                  </div>
                  <input
                    id="tuk-wait"
                    type="range"
                    min={0}
                    max={45}
                    step={5}
                    value={waitingMins}
                    onChange={(e) => setWaitingMins(Number(e.target.value))}
                    className="w-full accent-primary"
                  />
                </div>

                {/* Terrain / Ride Mode */}
                <div className="grid gap-2 sm:grid-cols-3">
                  {[
                    { id: "metered" as const, title: "City Metered", sub: "Colombo / Kandy / Galle" },
                    { id: "street" as const, title: "Unmetered Coast", sub: "Mirissa / Tangalle" },
                    { id: "hill" as const, title: "Steep Hill Country", sub: "Ella / Nuwara Eliya" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setRideStyle(opt.id)}
                      className={`rounded-xl border p-3 text-left text-xs transition-all ${
                        rideStyle === opt.id
                          ? "border-primary bg-accent/40 ring-1 ring-primary"
                          : "bg-background hover:border-primary/40"
                      }`}
                    >
                      <p className="font-semibold text-foreground">{opt.title}</p>
                      <p className="mt-0.5 text-muted-foreground">{opt.sub}</p>
                    </button>
                  ))}
                </div>

                {/* Night & Luggage toggles */}
                <div className="flex flex-wrap gap-3 text-xs">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2">
                    <input
                      type="checkbox"
                      checked={nightRide}
                      onChange={(e) => setNightRide(e.target.checked)}
                      className="accent-primary"
                    />
                    Night ride (22:00–05:00 · +20%)
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2">
                    <input
                      type="checkbox"
                      checked={luggageExtra}
                      onChange={(e) => setLuggageExtra(e.target.checked)}
                      className="accent-primary"
                    />
                    Heavy luggage / Surfboard (+LKR 250)
                  </label>
                </div>

                {/* Popular Route Presets */}
                <div className="space-y-2 border-t pt-3">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Popular Tourist Routes (Click to test)
                  </span>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {TUKTUK_PRESETS.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          setDistanceKm(preset.distanceKm);
                          setWaitingMins(0);
                          setRideStyle(
                            preset.from.includes("Ella") ? "hill" : "metered",
                          );
                          toastInfo(preset.label, preset.note);
                        }}
                        className="rounded-xl border bg-muted/35 p-2.5 text-left text-xs transition-colors hover:border-primary/50 hover:bg-accent/35"
                      >
                        <p className="font-semibold text-foreground">{preset.label}</p>
                        <p className="text-[11px] text-muted-foreground">
                          ~{preset.distanceKm} km · ~{preset.typicalMins} min
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Honest Fare Result Card */}
            <Card className="border-primary/25 lg:col-span-5">
              <CardHeader className="pb-2">
                <CardTitle className="text-lg">Fair Local Price Estimate</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-2xl border border-primary/25 bg-accent/35 p-5 text-center">
                  <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                    Fair Local Range ({distanceKm} km)
                  </p>
                  <p className="mt-2 text-3xl font-bold tabular-nums text-foreground">
                    LKR {tuktukEstimate.fairLow.toLocaleString()} –{" "}
                    {tuktukEstimate.fairHigh.toLocaleString()}
                  </p>
                  <p className="mt-1 text-sm font-medium text-primary">
                    ≈ {formatAmount(tuktukEstimate.fairLow, "LKR", currency)} –{" "}
                    {formatAmount(tuktukEstimate.fairHigh, "LKR", currency)} ({currency})
                  </p>
                </div>

                <div className="rounded-xl border bg-muted/40 p-3.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-foreground">PickMe / Uber Benchmark</span>
                    <span className="font-bold text-primary">
                      ~LKR {tuktukEstimate.pickMeEst.toLocaleString()}
                    </span>
                  </div>
                  <p className="mt-1 text-muted-foreground">
                    Open PickMe or Uber in Sri Lanka to check the live benchmark before negotiating
                    with a street tuk-tuk driver.
                  </p>
                </div>

                <div className="space-y-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs">
                  <p className="font-semibold text-amber-800 dark:text-amber-300">
                    Say it in Sinhala to get the fair meter!
                  </p>
                  <p className="text-sm font-bold tracking-normal text-foreground">
                    කරුණාකර මීටරේ දාන්න
                  </p>
                  <p className="italic text-muted-foreground">
                    “Ka-ru-na-ka-ra mee-ta-ray daan-na” (Please turn on the meter)
                  </p>
                  {ttsSupported && (
                    <Button
                      type="button"
                      size="sm"
                      variant="gold"
                      onClick={() =>
                        handleSpeakAudio(
                          "කරුණාකර මීටරේ දාන්න",
                          "si-LK",
                          "Ka-ru-na-ka-ra mee-ta-ray daan-na",
                        )
                      }
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      Play Sinhala Audio
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          </section>
        )}

        {/* =================================================================== */}
        {/* TAB 4: POYA & SRI LANKA FESTIVAL CALENDAR                           */}
        {/* =================================================================== */}
        {activeTab === "poya" && (
          <section
            role="tabpanel"
            id="toolkit-panel-poya"
            aria-labelledby="toolkit-tab-poya"
            className="space-y-5"
          >
            {/* Next Poya Countdown Banner */}
            {nextPoya && (
              <Card className="border-amber-500/40 bg-gradient-to-r from-amber-500/15 via-card to-card">
                <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="gold" className="gap-1">
                        <Moon className="h-3 w-3" />
                        Next Full Moon Poya
                      </Badge>
                      <Badge variant="outline" className="gap-1 border-amber-500/40 text-amber-800 dark:text-amber-300">
                        <WineOff className="h-3 w-3" />
                        Dry Day (No Alcohol Sales)
                      </Badge>
                    </div>
                    <h2 className="font-display text-2xl font-semibold text-foreground">
                      {nextPoya.name}{" "}
                      {nextPoya.sinhalaName && (
                        <span className="text-lg font-normal tracking-normal text-primary">
                          · {nextPoya.sinhalaName}
                        </span>
                      )}
                    </h2>
                    <p className="text-xs text-muted-foreground">{nextPoya.travellerTip}</p>
                  </div>
                  <div className="rounded-2xl border border-amber-500/35 bg-card px-5 py-3 text-center shadow-xs">
                    <p className="text-2xl font-bold tabular-nums text-primary">
                      {nextPoya.daysUntil === 0 ? "Today!" : `${nextPoya.daysUntil} days`}
                    </p>
                    <p className="text-xs font-medium text-muted-foreground">{nextPoya.date}</p>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Filter Pills */}
            <div className="flex flex-wrap gap-2">
              {[
                { id: "all" as const, label: "All Events" },
                { id: "poya" as const, label: "Poya Dry Days Only" },
                { id: "festival" as const, label: "Cultural Festivals" },
              ].map((f) => (
                <Button
                  key={f.id}
                  type="button"
                  size="sm"
                  variant={calendarFilter === f.id ? "default" : "outline"}
                  onClick={() => setCalendarFilter(f.id)}
                >
                  {f.label}
                </Button>
              ))}
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {filteredEvents.map((ev) => (
                <Card key={`${ev.date}-${ev.name}`} className="overflow-hidden">
                  <CardContent className="space-y-2.5 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-primary">{ev.date}</p>
                        <h3 className="text-base font-bold text-foreground">{ev.name}</h3>
                        {ev.sinhalaName && (
                          <p className="text-xs tracking-normal text-muted-foreground">
                            {ev.sinhalaName}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        {ev.dryDay ? (
                          <Badge variant="gold" className="gap-1 text-[10px]">
                            <WineOff className="h-3 w-3" />
                            Dry Day
                          </Badge>
                        ) : (
                          <Badge variant="secondary" className="text-[10px]">
                            Festival
                          </Badge>
                        )}
                        <span className="text-[10px] text-muted-foreground">
                          Crowd: {ev.crowdLevel}
                        </span>
                      </div>
                    </div>
                    <p className="text-xs leading-relaxed text-foreground/90">{ev.highlights}</p>
                    <p className="rounded-lg bg-muted/50 px-2.5 py-2 text-[11px] text-muted-foreground">
                      <strong>Tip:</strong> {ev.travellerTip}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>
        )}

        {/* =================================================================== */}
        {/* TAB 5: INTERACTIVE SINHALA & TAMIL AUDIO PHRASEBOOK                 */}
        {/* =================================================================== */}
        {activeTab === "phrasebook" && (
          <section
            role="tabpanel"
            id="toolkit-panel-phrasebook"
            aria-labelledby="toolkit-tab-phrasebook"
            className="space-y-5"
          >
            <div className="flex flex-wrap gap-2">
              {PHRASE_CATEGORIES.map((cat) => (
                <Button
                  key={cat.id}
                  type="button"
                  size="sm"
                  variant={phraseCategory === cat.id ? "default" : "outline"}
                  onClick={() => setPhraseCategory(cat.id)}
                >
                  {cat.label}
                </Button>
              ))}
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {filteredPhrases.map((phrase) => (
                <Card key={phrase.id}>
                  <CardContent className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-base font-bold text-foreground">{phrase.english}</h3>
                      <button
                        type="button"
                        onClick={() => {
                          setPhraseInput(phrase.english);
                          setActiveTab("translator");
                        }}
                        className="shrink-0 text-[11px] font-semibold text-primary hover:underline"
                      >
                        Customize →
                      </button>
                    </div>

                    {/* Sinhala Row */}
                    <div className="flex items-center justify-between gap-2 rounded-xl border bg-accent/25 p-3">
                      <div className="min-w-0">
                        <span className="text-[10px] font-semibold uppercase text-primary">
                          Sinhala (සිංහල)
                        </span>
                        <p className="text-base font-bold tracking-normal text-foreground">
                          {phrase.sinhala}
                        </p>
                        <p className="text-xs italic text-muted-foreground">
                          {phrase.sinhalaPhonetic}
                        </p>
                      </div>
                      {ttsSupported && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            handleSpeakAudio(phrase.sinhala, "si-LK", phrase.sinhalaPhonetic)
                          }
                          title="Listen in Sinhala"
                        >
                          <Volume2 className="h-4 w-4 text-primary" />
                        </Button>
                      )}
                    </div>

                    {/* Tamil Row */}
                    <div className="flex items-center justify-between gap-2 rounded-xl border bg-muted/35 p-3">
                      <div className="min-w-0">
                        <span className="text-[10px] font-semibold uppercase text-primary">
                          Tamil (தமிழ்)
                        </span>
                        <p className="text-base font-bold tracking-normal text-foreground">
                          {phrase.tamil}
                        </p>
                        <p className="text-xs italic text-muted-foreground">
                          {phrase.tamilPhonetic}
                        </p>
                      </div>
                      {ttsSupported && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            handleSpeakAudio(phrase.tamil, "ta-LK", phrase.tamilPhonetic)
                          }
                          title="Listen in Tamil"
                        >
                          <Volume2 className="h-4 w-4 text-primary" />
                        </Button>
                      )}
                    </div>

                    <p className="text-xs text-muted-foreground">
                      <strong>Tip:</strong> {phrase.tip}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
