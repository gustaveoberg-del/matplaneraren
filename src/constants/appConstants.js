export const DEFAULT_TAGS = [
  "fisk",
  "fläsk",
  "pasta",
  "asiatiskt",
  "vegetariskt",
  "fredagsmat",
  "bjudning",
  "lyxigt",
  "snabbt",
  "avancerat",
  "enkelt",
  "kyckling",
  "nöt",
  "dyr",
  "festmat",
];

export const REASONS = [
  { label: "Inte sugen", penalty: 3 },
  { label: "Åt nyligen", penalty: 4 },
  { label: "För krånglig", penalty: 2 },
  { label: "För dyr", penalty: 2 },
];

export const WEEKDAYS = [
  { index: 1, label: "MÅN" },
  { index: 2, label: "TIS" },
  { index: 3, label: "ONS" },
  { index: 4, label: "TOR" },
  { index: 5, label: "FRE" },
  { index: 6, label: "LÖR" },
  { index: 0, label: "SÖN" },
];

export const DEFAULT_DAY_RULES = {
  0: { requiredTags: [], blockedTags: [] },
  1: { requiredTags: [], blockedTags: [] },
  2: { requiredTags: [], blockedTags: [] },
  3: { requiredTags: [], blockedTags: [] },
  4: { requiredTags: [], blockedTags: [] },
  5: { requiredTags: [], blockedTags: [] },
  6: { requiredTags: [], blockedTags: [] },
};

export const DEFAULT_TUNING = {
  comebackSpeed: 3,
  variationChaos: 4,
  luxuryLock: 4,
  fatigueMemory: 4,
  fridayMagic: 5,
};

export const PASTELS = ["retro-green", "retro-yellow", "retro-orange", "retro-cream"];
