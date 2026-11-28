// Content of Upfall: every block, biome, creature and feat the game knows, in one place.
// A block's tiles are indices into the procedural atlas built by blocks.js.

export const BLOCK = {
  AIR: 0,
  MOSSLOAM: 1,
  EMBERSTONE: 2,
  GLASSMARSH: 3,
  DEEPSTONE: 4,
  PALEWOOD: 5,
  HANGROOT: 6,
  FROSTLACE: 7,
  VAULTSTONE: 8,
  RIFTSHALE: 9,
  AMBERGLASS: 10,
  LUMENMOSS: 11,
  EMBERBRICK: 12,
  PALEPLANK: 13,
  QUARTZVEIN: 14,
};

// tiles: [top, side, bottom]
export const BLOCKS = [
  null,
  { key: "mossloam", name: "Mossloam", tiles: [0, 1, 2], hardness: 0.22 },
  { key: "emberstone", name: "Emberstone", tiles: [3, 4, 2], hardness: 0.2 },
  { key: "glassmarsh", name: "Glassmarsh", tiles: [6, 5, 5], hardness: 0.25, glow: 0.12 },
  { key: "deepstone", name: "Deepstone", tiles: [7, 7, 7], hardness: 0.45 },
  { key: "palewood", name: "Palewood", tiles: [8, 9, 9], hardness: 0.3 },
  { key: "hangroot", name: "Hangroot", tiles: [11, 10, 10], hardness: 0.26 },
  { key: "frostlace", name: "Frostlace", tiles: [12, 13, 13], hardness: 0.28, glow: 0.1 },
  { key: "vaultstone", name: "Vaultstone", tiles: [14, 14, 14], hardness: 0.4 },
  { key: "riftshale", name: "Riftshale", tiles: [15, 15, 15], hardness: 0.34 },
  { key: "amberglass", name: "Amberglass", tiles: [16, 16, 16], hardness: 0.35, shard: true, glow: 0.55 },
  { key: "lumenmoss", name: "Lumenmoss", tiles: [17, 17, 17], hardness: 0.16, glow: 0.7 },
  { key: "emberbrick", name: "Emberbrick", tiles: [19, 19, 19], hardness: 0.24 },
  { key: "paleplank", name: "Paleplank", tiles: [18, 18, 18], hardness: 0.24 },
  { key: "quartzvein", name: "Quartzvein", tiles: [21, 21, 21], hardness: 0.5, glow: 0.22 },
];

// The four blocks a player can place, in hotbar order.
export const HOTBAR = [
  { block: BLOCK.EMBERBRICK, name: "Emberbrick" },
  { block: BLOCK.PALEPLANK, name: "Paleplank" },
  { block: BLOCK.LUMENMOSS, name: "Lumenmoss" },
  { block: BLOCK.RIFTSHALE, name: "Riftshale" },
];

// Six biomes, three on the floor island and three mirrored on the ceiling.
export const BIOMES = [
  {
    id: "mossgloam", name: "Mossgloam", side: -1, hue: "#5f8a3c",
    top: BLOCK.MOSSLOAM, sub: BLOCK.MOSSLOAM, deep: BLOCK.DEEPSTONE,
    accent: BLOCK.LUMENMOSS, accentChance: 0.05,
  },
  {
    id: "cinderreach", name: "Cinderreach", side: -1, hue: "#a2452c",
    top: BLOCK.EMBERSTONE, sub: BLOCK.EMBERSTONE, deep: BLOCK.DEEPSTONE,
    accent: BLOCK.QUARTZVEIN, accentChance: 0.06,
  },
  {
    id: "glassmarsh", name: "Glassmarsh", side: -1, hue: "#2f8f88",
    top: BLOCK.GLASSMARSH, sub: BLOCK.DEEPSTONE, deep: BLOCK.DEEPSTONE,
    accent: BLOCK.GLASSMARSH, accentChance: 0.1,
  },
  {
    id: "palevault", name: "Pale Vault", side: 1, hue: "#c9c2ab",
    top: BLOCK.VAULTSTONE, sub: BLOCK.VAULTSTONE, deep: BLOCK.DEEPSTONE,
    accent: BLOCK.PALEWOOD, accentChance: 0.07,
  },
  {
    id: "hangroot", name: "Hangroot", side: 1, hue: "#7a5230",
    top: BLOCK.HANGROOT, sub: BLOCK.HANGROOT, deep: BLOCK.DEEPSTONE,
    accent: BLOCK.LUMENMOSS, accentChance: 0.06,
  },
  {
    id: "frostlace", name: "Frostlace", side: 1, hue: "#8fc4d8",
    top: BLOCK.FROSTLACE, sub: BLOCK.FROSTLACE, deep: BLOCK.VAULTSTONE,
    accent: BLOCK.AMBERGLASS, accentChance: 0.02,
  },
];

export const CREATURES = [
  { key: "riftmoth", name: "Riftmoth", hostile: true, colour: 0x6b3fa0, glow: 0xff7ad9, size: 0.5 },
  { key: "lumenmite", name: "Lumenmite", hostile: false, colour: 0x8ff0c0, glow: 0xb6fff2, size: 0.24 },
  { key: "cinderling", name: "Cinderling", hostile: true, colour: 0xb8402a, glow: 0xffb45c, size: 0.3 },
];

export const FEATS = [
  { key: "first_mine", name: "First Cut", hint: "Mine a block" },
  { key: "first_place", name: "Mason", hint: "Place a block" },
  { key: "first_flip", name: "Upside Down", hint: "Flip gravity once" },
  { key: "ceiling_walk", name: "Ceiling Walker", hint: "Stand on The Upfall" },
  { key: "all_biomes", name: "Six Skies", hint: "Visit all six biomes" },
  { key: "first_shard", name: "Shardbearer", hint: "Mine an Emberglass shard" },
  { key: "deep_dig", name: "Deep Delver", hint: "Mine 20 blocks" },
  { key: "unharmed", name: "Still Air", hint: "Hold full Aether past 60s" },
];

export const TUNING = {
  worldX: 64,
  worldY: 52,
  worldZ: 64,
  floorSurface: 18,
  ceilingSurface: 33,
  gapTop: 31,
  gapBottom: 21,
  shardGoal: 6,
  aetherMax: 100,
  walkSpeed: 5.4,
  sprintSpeed: 8.4,
  jumpSpeed: 7.6,
  gravity: 23,
  reach: 6.5,
};
