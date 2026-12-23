// Curated cinematic scenes for the home page Sri Lanka fly-through scroll journey.
// Each `slug` matches a real destination in the backend database (`/destinations/<slug>`).
// `mapX` / `mapY` plot each stop accurately onto the SVG Sri Lanka silhouette (viewBox 0 0 180 260).
// To swap in your own photography, replace the matching JPEG inside `frontend/public/scenes/`.

export interface SceneItem {
  slug: string;
  name: string;
  sinhalaName: string;
  region: string;
  kicker: string;
  description: string;
  image: string;
  accent: string;
  coords: string;
  bestTime: string;
  journeyLeg: string;
  mapX: number;
  mapY: number;
}

export const SCENES: SceneItem[] = [
  {
    slug: "sigiriya",
    name: "Sigiriya Rock Fortress",
    sinhalaName: "සීගිරිය",
    region: "Cultural Triangle",
    kicker: "5th-century sky citadel",
    description:
      "Soar 200 metres above misty emerald jungle to King Kashyapa's royal rock palace, ancient frescoes and sunrise summit gardens.",
    image: "/scenes/sigiriya.jpg",
    accent: "#f59e0b",
    coords: "7.957° N, 80.760° E",
    bestTime: "Jan – Apr · Sunrise",
    journeyLeg: "Start · Ancient Heartland",
    mapX: 87.7,
    mapY: 125.3,
  },
  {
    slug: "temple-of-the-tooth",
    name: "Temple of the Tooth",
    sinhalaName: "දළදා මාළිගාව",
    region: "Kandy · Hill Country",
    kicker: "Sacred royal sanctuary",
    description:
      "Glide south into the last royal capital as golden temple lamps and evening drum ceremonies shimmer across tranquil Kandy Lake.",
    image: "/scenes/temple-of-the-tooth.jpg",
    accent: "#fbbf24",
    coords: "7.294° N, 80.641° E",
    bestTime: "Dec – Apr · Dusk puja",
    journeyLeg: "90 km south · Sacred Capital",
    mapX: 81.0,
    mapY: 163.0,
  },
  {
    slug: "nuwara-eliya",
    name: "Nuwara Eliya",
    sinhalaName: "නුවරඑළිය",
    region: "Central Highlands",
    kicker: "Misty Ceylon tea country",
    description:
      "Climb into cool mountain clouds where terraced velvet tea estates catch the first golden sunbeams of morning.",
    image: "/scenes/nuwara-eliya.jpg",
    accent: "#34d399",
    coords: "6.949° N, 80.789° E",
    bestTime: "Jan – Apr · Morning",
    journeyLeg: "76 km climb · 1,868m Tea Hills",
    mapX: 89.4,
    mapY: 182.7,
  },
  {
    slug: "nine-arch-bridge",
    name: "Nine Arch Bridge",
    sinhalaName: "නව ආරුක්කු පාලම",
    region: "Ella · Uva Highlands",
    kicker: "Iconic jungle viaduct",
    description:
      "Follow the world's most scenic railway across nine graceful stone arches framed by tropical canopy and emerald tea ridges.",
    image: "/scenes/nine-arch-bridge.jpg",
    accent: "#38bdf8",
    coords: "6.877° N, 81.061° E",
    bestTime: "Jan – Apr · Train hours",
    journeyLeg: "Scenic Rail · Highland Valley",
    mapX: 104.8,
    mapY: 186.8,
  },
  {
    slug: "yala-national-park",
    name: "Yala National Park",
    sinhalaName: "යාල",
    region: "Deep South Wilderness",
    kicker: "Wild leopard kingdom",
    description:
      "Descend from misty peaks to sun-drenched granite outcrops and coastal lagoons home to the highest density of wild leopards on Earth.",
    image: "/scenes/yala.jpg",
    accent: "#fb923c",
    coords: "6.372° N, 81.517° E",
    bestTime: "Feb – Jul · Dawn safari",
    journeyLeg: "Down to the Wild Coast",
    mapX: 130.8,
    mapY: 215.5,
  },
  {
    slug: "mirissa",
    name: "Mirissa Coast",
    sinhalaName: "මිරිස්ස",
    region: "Southern Beaches",
    kicker: "Golden bays & blue whales",
    description:
      "Drift along palm-fringed turquoise bays where warm sunset skies meet migrating blue whales just beyond the reef.",
    image: "/scenes/mirissa.jpg",
    accent: "#22d3ee",
    coords: "5.948° N, 80.472° E",
    bestTime: "Nov – Apr · Calm seas",
    journeyLeg: "Southern Ocean Horizon",
    mapX: 71.3,
    mapY: 239.6,
  },
  {
    slug: "galle-fort",
    name: "Galle Fort",
    sinhalaName: "ගාල්ල කොටුව",
    region: "South-West Coast",
    kicker: "UNESCO sunset ramparts",
    description:
      "Finish your island passage atop 17th-century sea walls beneath the white lighthouse as Indian Ocean waves glow in fiery gold.",
    image: "/scenes/galle-fort.jpg",
    accent: "#fb7185",
    coords: "6.026° N, 80.217° E",
    bestTime: "Dec – Apr · Sunset",
    journeyLeg: "Finale · Colonial Sea Wall",
    mapX: 56.8,
    mapY: 235.1,
  },
];
