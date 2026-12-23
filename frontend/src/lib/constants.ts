// Shared constants usable in both Server Components and Client Components.

export const MONTHS = [
  { value: 1, name: "January", short: "Jan" },
  { value: 2, name: "February", short: "Feb" },
  { value: 3, name: "March", short: "Mar" },
  { value: 4, name: "April", short: "Apr" },
  { value: 5, name: "May", short: "May" },
  { value: 6, name: "June", short: "Jun" },
  { value: 7, name: "July", short: "Jul" },
  { value: 8, name: "August", short: "Aug" },
  { value: 9, name: "September", short: "Sep" },
  { value: 10, name: "October", short: "Oct" },
  { value: 11, name: "November", short: "Nov" },
  { value: 12, name: "December", short: "Dec" },
] as const;

// Category slug -> distinct marker colour (used on the map and in the legend).
export const CATEGORY_COLORS: Record<string, string> = {
  beach: "#0284c7", // ocean blue
  "culture-heritage": "#d97706", // amber / temple gold
  wildlife: "#16a34a", // emerald green
  hiking: "#15803d", // deep forest green
  nature: "#0d9488", // teal
  city: "#7c3aed", // purple
};

