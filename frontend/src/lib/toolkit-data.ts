// Curated Sri Lanka Smart Toolkit datasets for Sprint D:
// 1. Tuk-Tuk honest meter fare parameters & popular city route presets.
// 2. Poya (Full Moon) & Major Sri Lanka Cultural Festival Calendar (2026–2027).
// 3. Interactive English / Sinhala / Tamil Audio Phrasebook with syllable phonetics.

export type TukTukPreset = {
  label: string;
  from: string;
  to: string;
  distanceKm: number;
  typicalMins: number;
  note: string;
};

// Typical Sri Lankan metered tuk-tuk tariff structure (Colombo / Kandy / South Coast 2026):
// First 1 km: ~100–120 LKR, Each additional km: ~90–110 LKR, Waiting: ~10 LKR/min, Night (22:00-05:00): +20%
export const TUKTUK_PRESETS: TukTukPreset[] = [
  {
    label: "Colombo Fort → Galle Face Green",
    from: "Colombo Fort",
    to: "Galle Face Green",
    distanceKm: 2.5,
    typicalMins: 10,
    note: "Insist on meter or check PickMe — tourist street quotes are often 3x higher here.",
  },
  {
    label: "Kandy Lake → Peradeniya Gardens",
    from: "Kandy City",
    to: "Peradeniya Royal Botanical Gardens",
    distanceKm: 6.0,
    typicalMins: 22,
    note: "Traffic along Peradeniya Road can slow afternoons; PickMe works reliably in Kandy.",
  },
  {
    label: "Ella Town → Nine Arch Bridge",
    from: "Ella Town",
    to: "Nine Arch Bridge Trailhead",
    distanceKm: 2.8,
    typicalMins: 12,
    note: "Steep hill-country road — tuk-tuks here are mostly unmetered; agree the fare before boarding.",
  },
  {
    label: "Galle Fort → Unawatuna Beach",
    from: "Galle Fort",
    to: "Unawatuna Beach",
    distanceKm: 5.5,
    typicalMins: 15,
    note: "Easy coastal ride; PickMe & Uber operate smoothly around Galle and Unawatuna.",
  },
  {
    label: "Sigiriya Village → Pidurangala Rock",
    from: "Sigiriya Junction",
    to: "Pidurangala Entrance",
    distanceKm: 2.2,
    typicalMins: 8,
    note: "Book a 5:00 AM sunrise tuk-tuk the night before with your guesthouse host.",
  },
  {
    label: "Mirissa Beach → Weligama Surf Bay",
    from: "Mirissa",
    to: "Weligama",
    distanceKm: 7.0,
    typicalMins: 18,
    note: "Ask for a roof rack if carrying a surfboard (usually +200–300 LKR extra).",
  },
];

export type SriLankaCalendarEvent = {
  date: string; // YYYY-MM-DD
  name: string;
  sinhalaName?: string;
  kind: "poya" | "festival";
  dryDay: boolean; // true on Poya days (alcohol sales suspended island-wide)
  crowdLevel: "High" | "Very High" | "Moderate";
  highlights: string;
  travellerTip: string;
};

// Verified 2026–2027 Poya (Full Moon) & Major Sri Lankan Festival dates
export const SRI_LANKA_CALENDAR: SriLankaCalendarEvent[] = [
  {
    date: "2026-12-23",
    name: "Unduvap Full Moon Poya",
    sinhalaName: "උඳුවප් පොහොය",
    kind: "poya",
    dryDay: true,
    crowdLevel: "High",
    highlights: "Marks the arrival of the sacred Sri Maha Bodhi sapling and start of Sri Pada (Adam's Peak) pilgrimage season.",
    travellerTip: "Great time to start the Adam's Peak night hike; no alcohol sales island-wide.",
  },
  {
    date: "2026-12-25",
    name: "Christmas Day",
    sinhalaName: "නත්තල් දිනය",
    kind: "festival",
    dryDay: false,
    crowdLevel: "High",
    highlights: "Festive lights along Galle Face, Negombo ('Little Rome') churches, and southern beach resorts.",
    travellerTip: "Book coastal hotels & hill-country trains well in advance for peak holiday week.",
  },
  {
    date: "2027-01-14",
    name: "Thai Pongal Harvest Festival",
    sinhalaName: "තෛපොංගල්",
    kind: "festival",
    dryDay: false,
    crowdLevel: "Moderate",
    highlights: "Vibrant Tamil harvest celebration in Jaffna, Trincomalee, and Tea Country with sweet pongal rice and kolam art.",
    travellerTip: "Visit Hindu kovils early morning dressed modestly; colorful temple ceremonies all day.",
  },
  {
    date: "2027-01-22",
    name: "Duruthu Full Moon Poya",
    sinhalaName: "දුරුතු පොහොය",
    kind: "poya",
    dryDay: true,
    crowdLevel: "High",
    highlights: "Celebrates Buddha's first visit to Sri Lanka with the grand Kelaniya Raja Maha Vihara Perahera near Colombo.",
    travellerTip: "Dry day (no alcohol sales). Visit Kelaniya Temple evening procession for traditional drummers & dancers.",
  },
  {
    date: "2027-02-04",
    name: "Sri Lanka Independence Day",
    sinhalaName: "නිදහස් දිනය",
    kind: "festival",
    dryDay: false,
    crowdLevel: "High",
    highlights: "National parades, cultural pageants, and flag displays across Colombo and major towns.",
    travellerTip: "Expect road closures around Galle Face Green in Colombo during morning hours.",
  },
  {
    date: "2027-02-20",
    name: "Navam Full Moon Poya",
    sinhalaName: "නවම් පොහොය",
    kind: "poya",
    dryDay: true,
    crowdLevel: "Very High",
    highlights: "Famous Gangaramaya Navam Perahera in Colombo with ornate dancers, fire-spinners, and drummers around Beira Lake.",
    travellerTip: "Dry day. Arrive around Beira Lake by 6:00 PM for good viewing spots.",
  },
  {
    date: "2027-03-22",
    name: "Medin Full Moon Poya",
    sinhalaName: "මැදින් පොහොය",
    kind: "poya",
    dryDay: true,
    crowdLevel: "High",
    highlights: "Peak pilgrimage season up Sri Pada (Adam's Peak) under bright full-moon mountain skies.",
    travellerTip: "Dry day. Temples are serene and lively; dress in light white/modest clothing if visiting.",
  },
  {
    date: "2027-04-13",
    name: "Sinhala & Tamil New Year (Avurudu)",
    sinhalaName: "සිංහල හා දෙමළ අලුත් අවුරුද්ද",
    kind: "festival",
    dryDay: false,
    crowdLevel: "Very High",
    highlights: "Sri Lanka's biggest family festival (Apr 13–14) with oil lamps, milk rice (kiribath), kavum sweets, and village games.",
    travellerTip: "Many shops close Apr 13–15 and intercity trains/buses sell out weeks early — stock snacks & book ahead!",
  },
  {
    date: "2027-04-20",
    name: "Bak Full Moon Poya",
    sinhalaName: "බක් පොහොය",
    kind: "poya",
    dryDay: true,
    crowdLevel: "High",
    highlights: "Commemorates Buddha's second visit to Nagadeepa (near Jaffna).",
    travellerTip: "Dry day. Banks and government offices close; tourist sites and trains remain open.",
  },
  {
    date: "2027-05-20",
    name: "Vesak Full Moon Poya",
    sinhalaName: "වෙසක් පොහොය",
    kind: "poya",
    dryDay: true,
    crowdLevel: "Very High",
    highlights: "Sri Lanka's most magical festival! Millions of glowing bamboo Vesak lanterns, giant illuminated pandols (thorana), and free food stalls (dansal).",
    travellerTip: "Alcohol sales suspended for 2–3 days around Vesak. Walk around Colombo, Kandy, or Galle after sunset!",
  },
  {
    date: "2027-06-18",
    name: "Poson Full Moon Poya",
    sinhalaName: "පොසොන් පොහොය",
    kind: "poya",
    dryDay: true,
    crowdLevel: "Very High",
    highlights: "Celebrates the arrival of Buddhism to Sri Lanka at Mihintale & Anuradhapura with white-clad pilgrims and lantern zones.",
    travellerTip: "Dry day. Anuradhapura & Mihintale are unforgettable — expect heavy local pilgrim traffic.",
  },
  {
    date: "2027-07-18",
    name: "Esala Full Moon Poya",
    sinhalaName: "ඇසළ පොහොය",
    kind: "poya",
    dryDay: true,
    crowdLevel: "Very High",
    highlights: "Opens the sacred Kandy Esala Perahera & Kataragama festival season — one of Asia's grandest cultural pageants.",
    travellerTip: "Dry day. Book Kandy accommodation 2–3 months ahead if attending the Esala Perahera.",
  },
  {
    date: "2027-08-17",
    name: "Nikini Full Moon Poya",
    sinhalaName: "නිකිණි පොහොය",
    kind: "poya",
    dryDay: true,
    crowdLevel: "High",
    highlights: "Grand finale of the Kandy Esala Perahera (Diya Kepeema water-cutting ceremony) and peak East Coast beach season.",
    travellerTip: "Dry day. Combine Kandy cultural festivities with sunny Arugam Bay or Trincomalee beaches.",
  },
  {
    date: "2027-10-29",
    name: "Deepavali (Festival of Lights)",
    sinhalaName: "දීපාවලී",
    kind: "festival",
    dryDay: false,
    crowdLevel: "High",
    highlights: "Oil lamps, sweets, and joyous Hindu celebrations across Colombo, Jaffna, and Central Highland tea estates.",
    travellerTip: "Try freshly made laddu, jalebi, and vadai from local Tamil sweet shops.",
  },
];

export type PhraseCategory =
  | "greetings"
  | "tuktuk"
  | "food"
  | "shopping"
  | "emergency";

export type PhraseItem = {
  id: string;
  category: PhraseCategory;
  english: string;
  sinhala: string;
  sinhalaPhonetic: string;
  tamil: string;
  tamilPhonetic: string;
  tip: string;
};

export const PHRASE_CATEGORIES: { id: PhraseCategory; label: string }[] = [
  { id: "greetings", label: "Greetings & Politeness" },
  { id: "tuktuk", label: "Tuk-Tuk & Transport" },
  { id: "food", label: "Food & Spice" },
  { id: "shopping", label: "Shopping & Prices" },
  { id: "emergency", label: "Help & Emergency" },
];

export const AUDIO_PHRASEBOOK: PhraseItem[] = [
  {
    id: "hello",
    category: "greetings",
    english: "Hello / May you live long",
    sinhala: "ආයුබෝවන්",
    sinhalaPhonetic: "A-yu-bo-wan",
    tamil: "வணக்கம்",
    tamilPhonetic: "Va-nak-kam",
    tip: "Press palms together near your chest with a warm smile — works everywhere in Sri Lanka.",
  },
  {
    id: "thanks",
    category: "greetings",
    english: "Thank you very much",
    sinhala: "බොහොම ස්තූතියි",
    sinhalaPhonetic: "Bo-ho-ma stoo-tee-yi",
    tamil: "மிக்க நன்றி",
    tamilPhonetic: "Mik-ka nan-dri",
    tip: "Locals genuinely light up when visitors say thank you in Sinhala or Tamil.",
  },
  {
    id: "yes-no",
    category: "greetings",
    english: "Yes / No",
    sinhala: "ඔව් / නැහැ",
    sinhalaPhonetic: "O-wu / Nae-hae",
    tamil: "ஆம் / இல்லை",
    tamilPhonetic: "Aam / Il-lai",
    tip: "A gentle side-to-side head tilt in Sri Lanka usually means 'yes / okay / no problem'!",
  },
  {
    id: "how-much-ride",
    category: "tuktuk",
    english: "How much to go here?",
    sinhala: "මෙතනට යන්න කීයද?",
    sinhalaPhonetic: "Me-ta-na-ta yan-na kee-ya-da?",
    tamil: "இங்கே போக எவ்வளவு?",
    tamilPhonetic: "In-gae po-ga ev-va-la-vu?",
    tip: "Always ask or check PickMe before getting into an unmetered tuk-tuk.",
  },
  {
    id: "use-meter",
    category: "tuktuk",
    english: "Please turn on the meter",
    sinhala: "කරුණාකර මීටරේ දාන්න",
    sinhalaPhonetic: "Ka-ru-na-ka-ra mee-ta-ray daan-na",
    tamil: "தயவுசெய்து மீட்டர் போடுங்கள்",
    tamilPhonetic: "Tha-ya-vu-sei-thu mee-tar po-dun-gal",
    tip: "Most city tuk-tuks in Colombo and Kandy carry digital meters.",
  },
  {
    id: "stop-here",
    category: "tuktuk",
    english: "Please stop here",
    sinhala: "මෙතන නවත්තන්න",
    sinhalaPhonetic: "Me-ta-na na-wat-tan-na",
    tamil: "இங்கே நிறுத்துங்கள்",
    tamilPhonetic: "In-gae ni-rut-thun-gal",
    tip: "Short, polite, and super handy on local buses and tuk-tuks.",
  },
  {
    id: "less-spicy",
    category: "food",
    english: "Not too spicy, please",
    sinhala: "සැර අඩුවෙන් දෙන්න",
    sinhalaPhonetic: "Sae-ra a-du-wen den-na",
    tamil: "காரம் குறைவாக தாருங்கள்",
    tamilPhonetic: "Kaa-ram ku-rai-vaa-ga thaa-run-gal",
    tip: "Sri Lankan curry heat can surprise first-timers — asking for 'saera aduwen' keeps it delicious!",
  },
  {
    id: "delicious",
    category: "food",
    english: "This food is very delicious!",
    sinhala: "මේ කෑම හරිම රසයි!",
    sinhalaPhonetic: "May kae-ma ha-ri-ma ra-sai!",
    tamil: "இந்த உணவு மிகவும் சுவையாக உள்ளது!",
    tamilPhonetic: "In-tha u-na-vu mi-ga-vum su-vai-yaa-ga ul-la-thu!",
    tip: "Guaranteed to earn a huge smile from guesthouse cooks and kottu chefs.",
  },
  {
    id: "water",
    category: "food",
    english: "One bottle of water, please",
    sinhala: "වතුර බෝතලයක් දෙන්න",
    sinhalaPhonetic: "Wa-tu-ra bo-ta-la-yak den-na",
    tamil: "ஒரு தண்ணீர் பாட்டில் தாருங்கள்",
    tamilPhonetic: "O-ru than-neer bot-tle thaa-run-gal",
    tip: "Stick to sealed bottled or filtered water rather than tap water.",
  },
  {
    id: "how-much",
    category: "shopping",
    english: "How much is this?",
    sinhala: "මේක කීයද?",
    sinhalaPhonetic: "May-ka kee-ya-da?",
    tamil: "இது எவ்வளவு?",
    tamilPhonetic: "I-thu ev-va-la-vu?",
    tip: "Supermarkets and government craft shops (Laksala) have fixed prices; markets allow polite bargaining.",
  },
  {
    id: "lower-price",
    category: "shopping",
    english: "Can you reduce the price a little?",
    sinhala: "ගාණ ටිකක් අඩු කරන්න පුළුවන්ද?",
    sinhalaPhonetic: "Gaa-na ti-kak a-du ka-ran-na pu-lu-wan-da?",
    tamil: "விலை கொஞ்சம் குறைக்க முடியுமா?",
    tamilPhonetic: "Vi-lai kon-jam ku-raik-ka mu-di-yu-maa?",
    tip: "Keep bargaining friendly and cheerful — never aggressive.",
  },
  {
    id: "help",
    category: "emergency",
    english: "Please help me / I need a doctor",
    sinhala: "කරුණාකර මට උදව් කරන්න / දොස්තර කෙනෙක් ඕනේ",
    sinhalaPhonetic: "Ka-ru-na-ka-ra ma-ta u-daw ka-ran-na / Dos-ta-ra ke-nek oh-nay",
    tamil: "தயவுசெய்து உதவுங்கள் / மருத்துவர் வேண்டும்",
    tamilPhonetic: "Tha-ya-vu-sei-thu u-tha-vun-gal / Ma-rut-thu-var ven-dum",
    tip: "Emergency numbers: 119 Police · 1990 Suwa Seriya Free Ambulance · 1912 Tourist Police.",
  },
];
