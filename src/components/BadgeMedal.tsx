import React from "react";
import { View } from "react-native";
import Svg, {
  Defs,
  LinearGradient,
  Stop,
  Path,
  Circle,
  Rect,
  Polygon,
  G,
  Text as SvgText,
} from "react-native-svg";
import { Badge, BadgeShape, BadgeTier } from "../model/Badge";
import Colors from "../constants/Colors";

export interface BadgeMedalProps {
  badge: Badge;
  size?: number;
  locked?: boolean;
  testID?: string;
}

interface TierPalette {
  rimStart: string;
  rimEnd: string;
  outerStroke: string;
  innerRim: string;
  pillBg: string;
  pillBorder: string;
  pillText: string;
  emblemAccent: string;
}

const TIER_PALETTES: Record<BadgeTier, TierPalette> = {
  bronze: {
    rimStart: "#FCD5B5",
    rimEnd: "#D98A4E",
    outerStroke: "#C2753D",
    innerRim: "#E5A06A",
    pillBg: "#B8652B",
    pillBorder: "#FDE2C8",
    pillText: Colors.white,
    emblemAccent: "#FEF3C7",
  },
  silver: {
    rimStart: Colors.white,
    rimEnd: "#94A3B8",
    outerStroke: "#94A3B8",
    innerRim: "#CBD5E1",
    pillBg: "#475569",
    pillBorder: "#F1F5F9",
    pillText: Colors.white,
    emblemAccent: "#E0F2FE",
  },
  gold: {
    rimStart: "#FEF08A",
    rimEnd: "#F59E0B",
    outerStroke: "#D97706",
    innerRim: "#FBBF24",
    pillBg: "#D97706",
    pillBorder: "#FEF08A",
    pillText: Colors.white,
    emblemAccent: "#FEF9C3",
  },
  mythic: {
    rimStart: "#5EEAD4",
    rimEnd: "#38BDF8",
    outerStroke: Colors.primary,
    innerRim: "#7DD3FC",
    pillBg: Colors.primary,
    pillBorder: "#A5F3FC",
    pillText: Colors.white,
    emblemAccent: "#D1FAE5",
  },
};

const LOCKED_PALETTE = {
  rimStart: Colors.borderDefault,
  rimEnd: "#CBD5E1",
  outerStroke: "#CBD5E1",
  innerRim: Colors.borderInput,
  plateStart: Colors.neutralAction.surface,
  plateEnd: Colors.borderDefault,
  lockColor: Colors.textScale.muted,
  lockKeyhole: Colors.neutralAction.surface,
};

const UNLOCKED_PLATE = {
  plateStart: "#F8FAFC",
  plateEnd: Colors.surface.tintActive,
  glowStartOpacity: 0.88,
  glowEndOpacity: 0.94,
};

interface ShapeGeometry {
  outer: string;
  inner: string;
  sheen: string;
}

const SHAPE_GEOMETRY: Record<BadgeShape, ShapeGeometry> = {
  shield: {
    outer: "M 50 4 L 88 18 L 84 60 C 82 76 68 88 50 96 C 32 88 18 76 16 60 L 12 18 Z",
    inner: "M 50 13 L 79 24 L 76 58 C 74 71 63 80 50 87 C 37 80 26 71 24 58 L 21 24 Z",
    sheen: "M 50 13 L 79 24 L 77 44 L 22 52 L 21 24 Z",
  },
  hexagon: {
    outer: "M 50 4 L 90 27 L 90 73 L 50 96 L 10 73 L 10 27 Z",
    inner: "M 50 14 L 81 32 L 81 68 L 50 86 L 19 68 L 19 32 Z",
    sheen: "M 50 14 L 81 32 L 81 44 L 19 56 L 19 32 Z",
  },
  diamond: {
    outer: "M 50 4 L 96 50 L 50 96 L 4 50 Z",
    inner: "M 50 15 L 85 50 L 50 85 L 15 50 Z",
    sheen: "M 50 15 L 85 50 L 15 50 Z",
  },
  starburst: {
    outer:
      "M 50 4 L 62 18 L 82 14 L 80 34 L 96 50 L 80 66 L 82 86 L 62 82 L 50 96 L 38 82 L 18 86 L 20 66 L 4 50 L 20 34 L 18 14 L 38 18 Z",
    inner:
      "M 50 15 L 59 25 L 74 22 L 73 37 L 85 50 L 73 63 L 74 78 L 59 75 L 50 85 L 41 75 L 26 78 L 27 63 L 15 50 L 27 37 L 26 22 L 41 25 Z",
    sheen: "M 50 15 L 59 25 L 74 22 L 73 37 L 85 50 L 15 50 L 27 37 L 26 22 L 41 25 Z",
  },
  pentagon: {
    outer: "M 50 4 L 94 36 L 77 92 L 23 92 L 6 36 Z",
    inner: "M 50 14 L 84 39 L 71 83 L 29 83 L 16 39 Z",
    sheen: "M 50 14 L 84 39 L 80 52 L 20 52 L 16 39 Z",
  },
  octagon: {
    outer: "M 31 6 L 69 6 L 94 31 L 94 69 L 69 94 L 31 94 L 6 69 L 6 31 Z",
    inner: "M 34 15 L 66 15 L 85 34 L 85 66 L 66 85 L 34 85 L 15 66 L 15 34 Z",
    sheen: "M 34 15 L 66 15 L 85 34 L 85 45 L 15 55 L 15 34 Z",
  },
  crest: {
    outer: "M 14 14 L 86 14 L 92 26 L 50 96 L 8 26 Z",
    inner: "M 22 22 L 78 22 L 82 30 L 50 84 L 18 30 Z",
    sheen: "M 22 22 L 78 22 L 82 30 L 70 50 L 30 50 L 18 30 Z",
  },
};

type Tone = "primary" | "accent" | "dark" | "none";

type EmblemPrimitive =
  | { type: "path"; d: string; fill?: Tone; stroke?: Tone; strokeWidth?: number }
  | { type: "circle"; cx: number; cy: number; r: number; fill?: Tone; stroke?: Tone; strokeWidth?: number }
  | { type: "rect"; x: number; y: number; width: number; height: number; rx?: number; fill?: Tone; stroke?: Tone; strokeWidth?: number }
  | { type: "polygon"; points: string; fill?: Tone; stroke?: Tone; strokeWidth?: number };

const EMBLEM_SHAPES: Record<string, EmblemPrimitive[]> = {
  // Streaks
  sneaker: [
    { type: "path", d: "M 28 56 L 34 38 L 44 43 L 52 46 L 68 49 C 72 50 74 54 73 58 L 28 58 Z", fill: "primary" },
    { type: "rect", x: 27, y: 58, width: 47, height: 5, rx: 2, fill: "accent" },
    { type: "path", d: "M 42 46 L 47 42 M 48 48 L 53 44", stroke: "dark", strokeWidth: 2 },
  ],
  cycle_arrows: [
    { type: "path", d: "M 33 44 A 17 17 0 0 1 65 38", fill: "none", stroke: "primary", strokeWidth: 4.5 },
    { type: "polygon", points: "68,31 69,43 58,40", fill: "accent" },
    { type: "path", d: "M 67 52 A 17 17 0 0 1 35 58", fill: "none", stroke: "primary", strokeWidth: 4.5 },
    { type: "polygon", points: "32,65 31,53 42,56", fill: "accent" },
  ],
  spaghetti: [
    { type: "path", d: "M 30 50 C 35 38 45 38 50 48 C 55 38 65 38 70 50", fill: "none", stroke: "accent", strokeWidth: 4 },
    { type: "path", d: "M 33 45 C 40 34 60 34 67 45", fill: "none", stroke: "primary", strokeWidth: 3 },
    { type: "path", d: "M 28 50 L 72 50 C 70 62 61 67 50 67 C 39 67 30 62 28 50 Z", fill: "primary" },
    { type: "circle", cx: 43, cy: 44, r: 4, fill: "accent" },
    { type: "circle", cx: 57, cy: 43, r: 4, fill: "accent" },
  ],
  briefcase: [
    { type: "rect", x: 30, y: 38, width: 40, height: 26, rx: 4, fill: "primary" },
    { type: "path", d: "M 42 38 L 42 33 C 42 31 44 30 46 30 L 54 30 C 56 30 58 31 58 33 L 58 38", fill: "none", stroke: "accent", strokeWidth: 3.5 },
    { type: "rect", x: 30, y: 48, width: 40, height: 3, fill: "dark" },
    { type: "rect", x: 46, y: 46, width: 8, height: 7, rx: 1.5, fill: "accent" },
  ],
  monster: [
    { type: "path", d: "M 33 44 L 38 35 L 43 40 L 57 40 L 62 35 L 67 44 L 71 54 L 65 54 L 65 62 L 58 62 L 58 56 L 42 56 L 42 62 L 35 62 L 35 54 L 29 54 Z", fill: "primary" },
    { type: "rect", x: 40, y: 44, width: 5, height: 5, fill: "accent" },
    { type: "rect", x: 55, y: 44, width: 5, height: 5, fill: "accent" },
  ],
  flame: [
    { type: "path", d: "M 50 26 C 60 36 67 44 65 55 C 63 63 57 68 50 68 C 43 68 36 63 35 54 C 34 47 38 41 42 37 C 42 42 45 43 46 39 C 47 34 48 30 50 26 Z", fill: "primary" },
    { type: "path", d: "M 50 43 C 55 48 57 53 56 58 C 55 62 53 64 50 64 C 47 64 45 62 44 58 C 43 53 46 48 50 43 Z", fill: "accent" },
  ],
  robot: [
    { type: "path", d: "M 50 28 L 50 35", stroke: "accent", strokeWidth: 3 },
    { type: "circle", cx: 50, cy: 27, r: 3, fill: "accent" },
    { type: "rect", x: 33, y: 35, width: 34, height: 28, rx: 5, fill: "primary" },
    { type: "circle", cx: 43, cy: 46, r: 3.5, fill: "accent" },
    { type: "circle", cx: 57, cy: 46, r: 3.5, fill: "accent" },
    { type: "rect", x: 41, y: 55, width: 18, height: 3.5, rx: 1.5, fill: "dark" },
  ],
  lightning: [
    { type: "polygon", points: "54,25 34,51 48,51 44,70 66,43 52,43", fill: "primary" },
    { type: "polygon", points: "53,31 41,49 50,49 48,62 60,46 51,46", fill: "accent" },
  ],
  rhino: [
    { type: "path", d: "M 30 54 L 34 40 L 48 36 L 62 39 L 70 32 L 69 44 L 74 42 L 71 54 L 64 62 L 36 62 Z", fill: "primary" },
    { type: "polygon", points: "63,39 71,30 69,43", fill: "accent" },
    { type: "circle", cx: 55, cy: 46, r: 2.5, fill: "dark" },
  ],
  crown: [
    { type: "polygon", points: "28,60 31,37 42,47 50,31 58,47 69,37 72,60", fill: "primary" },
    { type: "rect", x: 28, y: 61, width: 44, height: 5, rx: 2, fill: "accent" },
    { type: "circle", cx: 50, cy: 31, r: 3, fill: "accent" },
  ],
  martial_belt: [
    { type: "rect", x: 28, y: 41, width: 44, height: 9, rx: 2, fill: "primary" },
    { type: "rect", x: 44, y: 39, width: 12, height: 13, rx: 2, fill: "accent" },
    { type: "polygon", points: "46,52 36,68 44,68 50,54", fill: "primary" },
    { type: "polygon", points: "54,52 64,68 56,68 50,54", fill: "primary" },
  ],
  sun: [
    { type: "circle", cx: 50, cy: 48, r: 12, fill: "primary" },
    { type: "circle", cx: 50, cy: 48, r: 7, fill: "accent" },
    { type: "path", d: "M 50 26 L 50 32 M 50 64 L 50 70 M 28 48 L 34 48 M 66 48 L 72 48 M 34 32 L 39 37 M 61 59 L 66 64 M 66 32 L 61 37 M 39 59 L 34 64", stroke: "primary", strokeWidth: 3.5 },
  ],
  shield_check: [
    { type: "path", d: "M 50 28 L 67 35 L 65 52 C 64 60 58 65 50 69 C 42 65 36 60 35 52 L 33 35 Z", fill: "primary" },
    { type: "path", d: "M 42 49 L 48 55 L 59 42", fill: "none", stroke: "accent", strokeWidth: 4.5 },
  ],
  double_repeat: [
    { type: "path", d: "M 32 41 L 64 41", stroke: "primary", strokeWidth: 4 },
    { type: "polygon", points: "62,34 71,41 62,48", fill: "accent" },
    { type: "path", d: "M 68 55 L 36 55", stroke: "primary", strokeWidth: 4 },
    { type: "polygon", points: "38,48 29,55 38,62", fill: "accent" },
  ],
  twin_crown: [
    { type: "polygon", points: "26,58 30,40 39,48 45,35 50,48 55,35 61,48 70,40 74,58", fill: "primary" },
    { type: "rect", x: 26, y: 59, width: 48, height: 5, rx: 2, fill: "accent" },
  ],
  trident_duo: [
    { type: "path", d: "M 50 68 L 50 30 M 36 33 L 36 47 C 36 53 64 53 64 47 L 64 33", fill: "none", stroke: "primary", strokeWidth: 4 },
    { type: "polygon", points: "50,25 45,33 55,33", fill: "accent" },
    { type: "polygon", points: "36,28 32,35 40,35", fill: "accent" },
    { type: "polygon", points: "64,28 60,35 68,35", fill: "accent" },
  ],
  triple_crown: [
    { type: "polygon", points: "25,60 29,38 38,48 44,32 50,46 56,32 62,48 71,38 75,60", fill: "primary" },
    { type: "rect", x: 25, y: 61, width: 50, height: 5, rx: 2, fill: "accent" },
    { type: "circle", cx: 44, cy: 31, r: 2.5, fill: "accent" },
    { type: "circle", cx: 56, cy: 31, r: 2.5, fill: "accent" },
    { type: "circle", cx: 50, cy: 26, r: 3, fill: "primary" },
  ],

  // Volume
  tornado: [
    { type: "path", d: "M 30 34 L 70 34 M 34 42 L 66 42 M 39 50 L 61 50 M 43 58 L 57 58 M 47 65 L 53 65", stroke: "primary", strokeWidth: 4.5 },
    { type: "path", d: "M 36 38 L 62 38 M 42 54 L 56 54", stroke: "accent", strokeWidth: 2.5 },
  ],
  battery: [
    { type: "rect", x: 37, y: 34, width: 26, height: 34, rx: 4, fill: "none", stroke: "primary", strokeWidth: 3.5 },
    { type: "rect", x: 44, y: 29, width: 12, height: 4, rx: 1.5, fill: "primary" },
    { type: "polygon", points: "52,39 43,52 50,52 48,63 57,49 50,49", fill: "accent" },
  ],
  century: [
    { type: "path", d: "M 31 40 L 31 58 M 28 42 L 31 39", stroke: "primary", strokeWidth: 4 },
    { type: "rect", x: 39, y: 39, width: 11, height: 19, rx: 5, fill: "none", stroke: "primary", strokeWidth: 3.5 },
    { type: "rect", x: 55, y: 39, width: 11, height: 19, rx: 5, fill: "none", stroke: "primary", strokeWidth: 3.5 },
    { type: "path", d: "M 28 64 L 72 62 M 31 68 L 69 66", stroke: "accent", strokeWidth: 3 },
  ],

  // Timing & Feats
  sunrise: [
    { type: "path", d: "M 34 55 A 16 16 0 0 1 66 55 Z", fill: "accent" },
    { type: "path", d: "M 26 57 L 74 57 M 32 63 L 68 63", stroke: "primary", strokeWidth: 3.5 },
    { type: "path", d: "M 50 30 L 50 36 M 34 37 L 38 41 M 66 37 L 62 41", stroke: "primary", strokeWidth: 3.5 },
  ],
  owl: [
    { type: "path", d: "M 35 33 L 42 38 L 58 38 L 65 33 L 66 54 C 66 62 59 67 50 67 C 41 67 34 62 34 54 Z", fill: "primary" },
    { type: "circle", cx: 43, cy: 47, r: 5, fill: "dark" },
    { type: "circle", cx: 57, cy: 47, r: 5, fill: "dark" },
    { type: "circle", cx: 43, cy: 47, r: 2.2, fill: "accent" },
    { type: "circle", cx: 57, cy: 47, r: 2.2, fill: "accent" },
    { type: "polygon", points: "47,53 53,53 50,58", fill: "accent" },
  ],
  lungs: [
    { type: "path", d: "M 50 30 L 50 47 M 50 42 L 42 46 M 50 42 L 58 46", stroke: "accent", strokeWidth: 3.5 },
    { type: "path", d: "M 46 37 C 36 37 30 46 31 58 C 32 64 38 66 44 63 C 46 61 47 56 47 49 Z", fill: "primary" },
    { type: "path", d: "M 54 37 C 64 37 70 46 69 58 C 68 64 62 66 56 63 C 54 61 53 56 53 49 Z", fill: "primary" },
  ],
  palette: [
    { type: "path", d: "M 50 30 C 37 30 29 39 29 50 C 29 60 37 66 45 66 C 49 66 50 63 50 60 C 50 57 52 56 55 56 L 60 56 C 67 56 71 51 71 45 C 71 36 62 30 50 30 Z", fill: "primary" },
    { type: "circle", cx: 40, cy: 44, r: 3, fill: "accent" },
    { type: "circle", cx: 49, cy: 38, r: 3, fill: "accent" },
    { type: "circle", cx: 59, cy: 42, r: 3, fill: "accent" },
    { type: "circle", cx: 40, cy: 55, r: 3, fill: "dark" },
  ],
  double_bolt: [
    { type: "polygon", points: "44,28 30,49 40,49 37,65 52,44 42,44", fill: "primary" },
    { type: "polygon", points: "61,32 48,51 57,51 54,67 69,46 60,46", fill: "accent" },
  ],
  triple_flame: [
    { type: "path", d: "M 50 26 C 58 35 61 45 59 56 C 58 63 54 66 50 66 C 46 66 42 63 41 56 C 39 45 42 35 50 26 Z", fill: "primary" },
    { type: "path", d: "M 35 40 C 39 45 41 52 39 59 C 38 63 35 65 32 64 C 29 62 28 57 30 51 Z", fill: "accent" },
    { type: "path", d: "M 65 40 C 61 45 59 52 61 59 C 62 63 65 65 68 64 C 71 62 72 57 70 51 Z", fill: "accent" },
  ],
  victory_hand: [
    { type: "path", d: "M 42 46 L 38 30 C 37 28 41 27 42 29 L 48 44 L 54 29 C 55 27 59 28 58 30 L 54 46", fill: "none", stroke: "primary", strokeWidth: 5 },
    { type: "rect", x: 37, y: 45, width: 24, height: 20, rx: 7, fill: "primary" },
    { type: "path", d: "M 43 52 L 56 52", stroke: "accent", strokeWidth: 3 },
  ],
  trident: [
    { type: "path", d: "M 50 68 L 50 30 M 35 34 L 35 47 C 35 54 65 54 65 47 L 65 34", fill: "none", stroke: "primary", strokeWidth: 4 },
    { type: "polygon", points: "50,24 45,32 55,32", fill: "accent" },
    { type: "polygon", points: "35,28 31,35 39,35", fill: "accent" },
    { type: "polygon", points: "65,28 61,35 69,35", fill: "accent" },
  ],

  // Sharing
  megaphone: [
    { type: "polygon", points: "30,45 64,33 64,61 30,52", fill: "primary" },
    { type: "rect", x: 34, y: 52, width: 7, height: 12, rx: 2, fill: "accent" },
    { type: "path", d: "M 69 41 C 73 44 73 50 69 53", fill: "none", stroke: "accent", strokeWidth: 3.5 },
  ],
  squad: [
    { type: "circle", cx: 41, cy: 38, r: 6, fill: "primary" },
    { type: "circle", cx: 59, cy: 38, r: 6, fill: "accent" },
    { type: "path", d: "M 30 62 C 30 51 35 47 41 47 C 47 47 51 51 51 62 Z", fill: "primary" },
    { type: "path", d: "M 49 62 C 49 51 53 47 59 47 C 65 47 70 51 70 62 Z", fill: "accent" },
  ],
  envelope: [
    { type: "rect", x: 29, y: 37, width: 42, height: 26, rx: 3, fill: "primary" },
    { type: "path", d: "M 30 38 L 50 53 L 70 38", fill: "none", stroke: "accent", strokeWidth: 3.5 },
  ],
  rocket: [
    { type: "path", d: "M 50 26 C 58 34 61 45 59 57 L 41 57 C 39 45 42 34 50 26 Z", fill: "primary" },
    { type: "polygon", points: "41,49 32,59 41,58", fill: "accent" },
    { type: "polygon", points: "59,49 68,59 59,58", fill: "accent" },
    { type: "circle", cx: 50, cy: 43, r: 4, fill: "accent" },
    { type: "polygon", points: "46,59 54,59 50,69", fill: "accent" },
  ],
  camera_flash: [
    { type: "rect", x: 30, y: 39, width: 40, height: 25, rx: 4, fill: "primary" },
    { type: "polygon", points: "40,39 44,33 56,33 60,39", fill: "primary" },
    { type: "circle", cx: 50, cy: 51, r: 7, fill: "dark" },
    { type: "circle", cx: 50, cy: 51, r: 4, fill: "accent" },
    { type: "circle", cx: 63, cy: 44, r: 2, fill: "accent" },
  ],
  exec_badge: [
    { type: "polygon", points: "50,27 56,39 69,41 59,50 62,63 50,57 38,63 41,50 31,41 44,39", fill: "primary" },
    { type: "circle", cx: 50, cy: 47, r: 6, fill: "accent" },
  ],
  globe: [
    { type: "circle", cx: 50, cy: 48, r: 18, fill: "none", stroke: "primary", strokeWidth: 3.5 },
    { type: "path", d: "M 32 48 L 68 48 M 50 30 L 50 66", stroke: "accent", strokeWidth: 2.5 },
    { type: "path", d: "M 42 31 C 37 42 37 54 42 65 M 58 31 C 63 42 63 54 58 65", fill: "none", stroke: "primary", strokeWidth: 2.5 },
  ],
  candle: [
    { type: "rect", x: 43, y: 44, width: 14, height: 22, rx: 2, fill: "primary" },
    { type: "path", d: "M 50 26 C 55 31 56 36 54 40 C 53 42 47 42 46 40 C 44 36 45 31 50 26 Z", fill: "accent" },
    { type: "rect", x: 37, y: 65, width: 26, height: 3.5, rx: 1.5, fill: "accent" },
  ],
  ufo: [
    { type: "path", d: "M 38 44 C 38 35 62 35 62 44 Z", fill: "accent" },
    { type: "rect", x: 26, y: 44, width: 48, height: 10, rx: 5, fill: "primary" },
    { type: "circle", cx: 36, cy: 49, r: 2, fill: "dark" },
    { type: "circle", cx: 50, cy: 49, r: 2, fill: "dark" },
    { type: "circle", cx: 64, cy: 49, r: 2, fill: "dark" },
    { type: "polygon", points: "43,55 57,55 63,67 37,67", fill: "accent" },
  ],
  mailbox: [
    { type: "path", d: "M 31 45 C 31 37 37 35 45 35 L 62 35 C 67 35 69 39 69 45 L 69 57 L 31 57 Z", fill: "primary" },
    { type: "rect", x: 47, y: 57, width: 6, height: 11, fill: "primary" },
    { type: "path", d: "M 56 45 L 56 32 L 65 32 L 65 37 L 56 37", fill: "accent" },
  ],

  // Discovery
  magnifier: [
    { type: "circle", cx: 46, cy: 44, r: 13, fill: "none", stroke: "primary", strokeWidth: 4.5 },
    { type: "circle", cx: 46, cy: 44, r: 6, fill: "accent" },
    { type: "path", d: "M 56 54 L 68 66", stroke: "primary", strokeWidth: 5.5 },
  ],
  compass: [
    { type: "circle", cx: 50, cy: 48, r: 18, fill: "none", stroke: "primary", strokeWidth: 3.5 },
    { type: "polygon", points: "50,33 56,48 50,51 44,48", fill: "accent" },
    { type: "polygon", points: "50,63 56,48 50,45 44,48", fill: "primary" },
  ],
  microscope: [
    { type: "path", d: "M 45 31 L 53 31 L 50 49 L 42 49 Z", fill: "primary" },
    { type: "path", d: "M 51 42 C 62 43 66 52 60 61", fill: "none", stroke: "primary", strokeWidth: 4 },
    { type: "rect", x: 34, y: 61, width: 32, height: 5, rx: 2, fill: "accent" },
    { type: "rect", x: 37, y: 52, width: 16, height: 3.5, rx: 1, fill: "accent" },
  ],

  // Corrective
  bandage: [
    { type: "path", d: "M 34 36 L 64 60", stroke: "primary", strokeWidth: 12 },
    { type: "path", d: "M 64 36 L 34 60", stroke: "accent", strokeWidth: 12 },
    { type: "rect", x: 44, y: 42, width: 12, height: 12, rx: 2, fill: "primary" },
    { type: "circle", cx: 50, cy: 48, r: 2, fill: "dark" },
  ],
  joint_shield: [
    { type: "path", d: "M 50 28 L 68 35 L 66 52 C 64 60 58 65 50 69 C 42 65 36 60 34 52 L 32 35 Z", fill: "primary" },
    { type: "rect", x: 47, y: 39, width: 6, height: 18, rx: 1.5, fill: "accent" },
    { type: "rect", x: 41, y: 45, width: 18, height: 6, rx: 1.5, fill: "accent" },
  ],
  lotus_pose: [
    { type: "circle", cx: 50, cy: 34, r: 5.5, fill: "primary" },
    { type: "path", d: "M 50 42 L 50 56 M 36 50 L 50 45 L 64 50", stroke: "primary", strokeWidth: 4 },
    { type: "path", d: "M 33 61 C 41 55 59 55 67 61 C 59 65 41 65 33 61 Z", fill: "accent" },
  ],
  pillar: [
    { type: "polygon", points: "30,37 50,27 70,37", fill: "accent" },
    { type: "rect", x: 32, y: 38, width: 36, height: 4, fill: "primary" },
    { type: "rect", x: 35, y: 43, width: 6, height: 17, fill: "primary" },
    { type: "rect", x: 47, y: 43, width: 6, height: 17, fill: "primary" },
    { type: "rect", x: 59, y: 43, width: 6, height: 17, fill: "primary" },
    { type: "rect", x: 30, y: 61, width: 40, height: 5, rx: 1.5, fill: "accent" },
  ],

  // Variety
  dice: [
    { type: "rect", x: 33, y: 31, width: 34, height: 34, rx: 6, fill: "primary" },
    { type: "circle", cx: 42, cy: 40, r: 2.8, fill: "dark" },
    { type: "circle", cx: 58, cy: 40, r: 2.8, fill: "dark" },
    { type: "circle", cx: 50, cy: 48, r: 3.2, fill: "accent" },
    { type: "circle", cx: 42, cy: 56, r: 2.8, fill: "dark" },
    { type: "circle", cx: 58, cy: 56, r: 2.8, fill: "dark" },
  ],
  chameleon: [
    { type: "path", d: "M 31 54 C 31 40 42 33 55 36 C 63 38 69 44 68 51 C 67 56 61 58 55 55 C 51 53 47 55 47 59 C 47 63 53 64 56 61", fill: "none", stroke: "primary", strokeWidth: 5 },
    { type: "circle", cx: 61, cy: 44, r: 3, fill: "accent" },
    { type: "path", d: "M 38 39 L 44 35 L 50 38", fill: "none", stroke: "accent", strokeWidth: 3 },
  ],
  masks: [
    { type: "path", d: "M 30 35 L 49 35 L 49 51 C 49 57 44 61 39.5 61 C 35 61 30 57 30 51 Z", fill: "primary" },
    { type: "path", d: "M 51 39 L 70 39 L 70 55 C 70 61 65 65 60.5 65 C 56 65 51 61 51 55 Z", fill: "accent" },
    { type: "path", d: "M 35 51 C 38 54 41 54 44 51", fill: "none", stroke: "dark", strokeWidth: 2.5 },
    { type: "path", d: "M 56 56 C 59 53 62 53 65 56", fill: "none", stroke: "dark", strokeWidth: 2.5 },
  ],
  gem: [
    { type: "polygon", points: "37,33 63,33 72,45 50,68 28,45", fill: "primary" },
    { type: "polygon", points: "43,33 57,33 61,45 50,64 39,45", fill: "accent" },
    { type: "path", d: "M 28 45 L 72 45", stroke: "dark", strokeWidth: 2 },
  ],

  // Lifting Sessions Completed
  dumbbell_single: [
    { type: "rect", x: 35, y: 46, width: 30, height: 6, rx: 2, fill: "primary" },
    { type: "rect", x: 28, y: 37, width: 8, height: 24, rx: 2.5, fill: "primary" },
    { type: "rect", x: 64, y: 37, width: 8, height: 24, rx: 2.5, fill: "primary" },
    { type: "rect", x: 24, y: 41, width: 4, height: 16, rx: 1.5, fill: "accent" },
    { type: "rect", x: 72, y: 41, width: 4, height: 16, rx: 1.5, fill: "accent" },
  ],
  barbell_loaded: [
    { type: "rect", x: 24, y: 47, width: 52, height: 4.5, rx: 2, fill: "primary" },
    { type: "rect", x: 27, y: 36, width: 6, height: 26, rx: 2, fill: "primary" },
    { type: "rect", x: 34, y: 39, width: 5, height: 20, rx: 1.5, fill: "accent" },
    { type: "rect", x: 61, y: 39, width: 5, height: 20, rx: 1.5, fill: "accent" },
    { type: "rect", x: 67, y: 36, width: 6, height: 26, rx: 2, fill: "primary" },
  ],
  kettlebell_heavy: [
    { type: "path", d: "M 41 42 L 41 36 C 41 31 45 29 50 29 C 55 29 59 31 59 36 L 59 42", fill: "none", stroke: "accent", strokeWidth: 4.5 },
    { type: "path", d: "M 34 43 L 66 43 C 70 49 69 61 61 65 L 39 65 C 31 61 30 49 34 43 Z", fill: "primary" },
    { type: "circle", cx: 50, cy: 54, r: 6, fill: "accent" },
  ],
  barbell_crown: [
    { type: "polygon", points: "36,41 39,30 46,36 50,27 54,36 61,30 64,41", fill: "accent" },
    { type: "rect", x: 24, y: 50, width: 52, height: 4.5, rx: 2, fill: "primary" },
    { type: "rect", x: 27, y: 41, width: 6, height: 22, rx: 2, fill: "primary" },
    { type: "rect", x: 34, y: 44, width: 4.5, height: 16, rx: 1.5, fill: "accent" },
    { type: "rect", x: 61.5, y: 44, width: 4.5, height: 16, rx: 1.5, fill: "accent" },
    { type: "rect", x: 67, y: 41, width: 6, height: 22, rx: 2, fill: "primary" },
  ],

  // Comeback Deload Recovery
  comeback_arrow: [
    { type: "path", d: "M 30 60 L 42 52 L 50 56 L 66 36", fill: "none", stroke: "primary", strokeWidth: 4.5 },
    { type: "polygon", points: "58,34 70,32 68,44", fill: "accent" },
    { type: "circle", cx: 30, cy: 60, r: 3.5, fill: "accent" },
    { type: "circle", cx: 50, cy: 56, r: 3, fill: "accent" },
  ],
  phoenix_rise: [
    { type: "path", d: "M 50 66 L 50 34", stroke: "accent", strokeWidth: 4 },
    { type: "path", d: "M 50 48 C 42 44 33 41 27 33 C 30 45 36 53 45 56 Z", fill: "primary" },
    { type: "path", d: "M 50 48 C 58 44 67 41 73 33 C 70 45 64 53 55 56 Z", fill: "primary" },
    { type: "polygon", points: "50,27 44,36 56,36", fill: "accent" },
  ],
  rebound_shield: [
    { type: "path", d: "M 50 28 L 68 35 L 65 53 C 64 61 58 66 50 70 C 42 66 36 61 35 53 L 32 35 Z", fill: "primary" },
    { type: "path", d: "M 41 53 L 48 45 L 53 49 L 60 39", fill: "none", stroke: "accent", strokeWidth: 4 },
    { type: "polygon", points: "55,38 63,36 62,44", fill: "accent" },
  ],
  iron_phoenix: [
    { type: "path", d: "M 50 27 C 55 34 57 41 54 48 C 60 44 66 39 72 32 C 70 46 63 56 54 61 L 50 68 L 46 61 C 37 56 30 46 28 32 C 34 39 40 44 46 48 C 43 41 45 34 50 27 Z", fill: "primary" },
    { type: "polygon", points: "50,36 55,47 50,56 45,47", fill: "accent" },
  ],

  // Routine Achievements
  routine_blueprint: [
    { type: "rect", x: 31, y: 31, width: 38, height: 34, rx: 4, fill: "none", stroke: "primary", strokeWidth: 3.5 },
    { type: "rect", x: 37, y: 38, width: 8, height: 8, rx: 1.5, fill: "accent" },
    { type: "path", d: "M 49 42 L 63 42", stroke: "primary", strokeWidth: 3.5 },
    { type: "rect", x: 37, y: 50, width: 8, height: 8, rx: 1.5, fill: "accent" },
    { type: "path", d: "M 49 54 L 63 54", stroke: "primary", strokeWidth: 3.5 },
  ],
  routine_loop: [
    { type: "path", d: "M 50 30 A 18 18 0 1 1 33 54", fill: "none", stroke: "primary", strokeWidth: 4.5 },
    { type: "polygon", points: "27,49 34,42 39,52", fill: "accent" },
    { type: "path", d: "M 43 48 L 48 53 L 58 42", fill: "none", stroke: "accent", strokeWidth: 4 },
  ],
  routine_rings_1: [
    { type: "circle", cx: 50, cy: 48, r: 17, fill: "none", stroke: "primary", strokeWidth: 4 },
    { type: "circle", cx: 50, cy: 48, r: 9, fill: "none", stroke: "accent", strokeWidth: 3.5 },
    { type: "circle", cx: 50, cy: 48, r: 3.5, fill: "primary" },
  ],
  routine_rings_2: [
    { type: "circle", cx: 43, cy: 48, r: 13, fill: "none", stroke: "primary", strokeWidth: 4 },
    { type: "circle", cx: 57, cy: 48, r: 13, fill: "none", stroke: "accent", strokeWidth: 4 },
    { type: "circle", cx: 50, cy: 48, r: 3.5, fill: "primary" },
  ],
  routine_crest_star: [
    { type: "circle", cx: 50, cy: 48, r: 18, fill: "none", stroke: "primary", strokeWidth: 3.5 },
    { type: "polygon", points: "50,34 54,43 64,44 56,50 58,60 50,55 42,60 44,50 36,44 46,43", fill: "accent" },
  ],
  routine_crown_loop: [
    { type: "polygon", points: "35,41 38,30 45,36 50,27 55,36 62,30 65,41", fill: "accent" },
    { type: "circle", cx: 50, cy: 54, r: 13, fill: "none", stroke: "primary", strokeWidth: 4 },
    { type: "circle", cx: 50, cy: 54, r: 5, fill: "accent" },
  ],
  routine_cal_2: [
    { type: "rect", x: 31, y: 34, width: 38, height: 30, rx: 4, fill: "none", stroke: "primary", strokeWidth: 3.5 },
    { type: "path", d: "M 31 43 L 69 43 M 41 30 L 41 37 M 59 30 L 59 37", stroke: "primary", strokeWidth: 3.5 },
    { type: "rect", x: 37, y: 48, width: 26, height: 4.5, rx: 2, fill: "accent" },
    { type: "rect", x: 37, y: 55, width: 16, height: 4.5, rx: 2, fill: "primary" },
  ],
  routine_cal_4: [
    { type: "rect", x: 31, y: 34, width: 38, height: 30, rx: 4, fill: "none", stroke: "primary", strokeWidth: 3.5 },
    { type: "path", d: "M 31 43 L 69 43 M 41 30 L 41 37 M 59 30 L 59 37", stroke: "primary", strokeWidth: 3.5 },
    { type: "rect", x: 37, y: 47, width: 11, height: 5, rx: 1.5, fill: "accent" },
    { type: "rect", x: 52, y: 47, width: 11, height: 5, rx: 1.5, fill: "accent" },
    { type: "rect", x: 37, y: 55, width: 11, height: 5, rx: 1.5, fill: "accent" },
    { type: "rect", x: 52, y: 55, width: 11, height: 5, rx: 1.5, fill: "primary" },
  ],
  routine_cal_8: [
    { type: "rect", x: 31, y: 35, width: 38, height: 29, rx: 4, fill: "none", stroke: "primary", strokeWidth: 3.5 },
    { type: "path", d: "M 31 44 L 69 44 M 41 31 L 41 38 M 59 31 L 59 38", stroke: "primary", strokeWidth: 3.5 },
    { type: "path", d: "M 41 54 L 47 59 L 60 47", fill: "none", stroke: "accent", strokeWidth: 4.5 },
  ],
};

const FALLBACK_EMBLEM: EmblemPrimitive[] = [
  { type: "polygon", points: "50,28 56,41 70,43 60,52 62,66 50,59 38,66 40,52 30,43 44,41", fill: "primary" },
];

export function hasCustomEmblem(emblemKey: string): boolean {
  return Object.prototype.hasOwnProperty.call(EMBLEM_SHAPES, emblemKey);
}

function resolveTone(tone: Tone | undefined, accentColor: string): string {
  if (!tone || tone === "none") return "none";
  if (tone === "primary") return Colors.white;
  if (tone === "accent") return accentColor;
  return Colors.textScale.primary;
}

function renderPrimitive(primitive: EmblemPrimitive, index: number, accentColor: string) {
  const fill = resolveTone(primitive.fill, accentColor);
  const stroke = primitive.stroke ? resolveTone(primitive.stroke, accentColor) : "none";
  const strokeWidth = primitive.strokeWidth ?? 0;

  if (primitive.type === "path") {
    return (
      <Path
        key={index}
        d={primitive.d}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    );
  }
  if (primitive.type === "circle") {
    return (
      <Circle
        key={index}
        cx={primitive.cx}
        cy={primitive.cy}
        r={primitive.r}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
      />
    );
  }
  if (primitive.type === "rect") {
    return (
      <Rect
        key={index}
        x={primitive.x}
        y={primitive.y}
        width={primitive.width}
        height={primitive.height}
        rx={primitive.rx}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
      />
    );
  }
  return (
    <Polygon
      key={index}
      points={primitive.points}
      fill={fill}
      stroke={stroke}
      strokeWidth={strokeWidth}
      strokeLinejoin="round"
    />
  );
}

function BadgeMedal({
  badge,
  size = 64,
  locked = false,
  testID,
}: BadgeMedalProps) {
  const geometry = SHAPE_GEOMETRY[badge.medalShape] ?? SHAPE_GEOMETRY.shield;
  const palette = TIER_PALETTES[badge.medalTier] ?? TIER_PALETTES.bronze;
  const safeId = badge.id.replace(/[^a-zA-Z0-9_-]/g, "_");
  const rimGradId = `rim_${safeId}_${locked ? "l" : "u"}`;
  const plateGradId = `plate_${safeId}_${locked ? "l" : "u"}`;
  const glowGradId = `glow_${safeId}`;
  const accentColor = palette.emblemAccent;
  const primitives = EMBLEM_SHAPES[badge.emblem] ?? FALLBACK_EMBLEM;

  return (
    <View
      testID={testID ?? `badge-medal-${badge.id}`}
      accessibilityRole="image"
      accessibilityLabel={locked ? `${badge.name} (Locked)` : badge.name}
      style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}
    >
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id={rimGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={locked ? LOCKED_PALETTE.rimStart : palette.rimStart} />
            <Stop offset="100%" stopColor={locked ? LOCKED_PALETTE.rimEnd : palette.rimEnd} />
          </LinearGradient>
          <LinearGradient id={plateGradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop
              offset="0%"
              stopColor={locked ? LOCKED_PALETTE.plateStart : UNLOCKED_PLATE.plateStart}
            />
            <Stop
              offset="100%"
              stopColor={locked ? LOCKED_PALETTE.plateEnd : UNLOCKED_PLATE.plateEnd}
            />
          </LinearGradient>
          <LinearGradient id={glowGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop
              offset="0%"
              stopColor={badge.gradientColors[0]}
              stopOpacity={UNLOCKED_PLATE.glowStartOpacity}
            />
            <Stop
              offset="100%"
              stopColor={badge.gradientColors[1]}
              stopOpacity={UNLOCKED_PLATE.glowEndOpacity}
            />
          </LinearGradient>
        </Defs>

        {/* Outer metallic bevel silhouette */}
        <Path
          testID={`badge-medal-shape-${badge.medalShape}`}
          d={geometry.outer}
          fill={`url(#${rimGradId})`}
          stroke={locked ? LOCKED_PALETTE.outerStroke : palette.outerStroke}
          strokeWidth={2.2}
          strokeLinejoin="round"
        />

        {/* Lightened inner plate */}
        <Path
          d={geometry.inner}
          fill={`url(#${plateGradId})`}
          stroke={locked ? LOCKED_PALETTE.innerRim : palette.innerRim}
          strokeWidth={1.8}
          strokeLinejoin="round"
        />

        {/* Vibrant badge-colored inner gradient (unlocked only) */}
        {!locked && <Path d={geometry.inner} fill={`url(#${glowGradId})`} />}

        {/* Top diagonal specular sheen */}
        <Path
          d={geometry.sheen}
          fill={Colors.white}
          fillOpacity={locked ? 0.25 : 0.22}
        />

        {/* Center emblem or recessed vector padlock */}
        {locked ? (
          <G testID={`badge-medal-lock-${badge.id}`}>
            <Path
              d="M 42 47 L 42 41 C 42 36 45.5 33 50 33 C 54.5 33 58 36 58 41 L 58 47"
              fill="none"
              stroke={LOCKED_PALETTE.lockColor}
              strokeWidth={3.5}
              strokeLinecap="round"
            />
            <Rect
              x={38}
              y={46}
              width={24}
              height={19}
              rx={4}
              fill={LOCKED_PALETTE.lockColor}
            />
            <Circle cx={50} cy={54} r={2.5} fill={LOCKED_PALETTE.lockKeyhole} />
            <Rect x={48.8} y={55} width={2.4} height={5} rx={1} fill={LOCKED_PALETTE.lockKeyhole} />
          </G>
        ) : (
          <G testID={`badge-medal-emblem-${badge.emblem}`}>
            {primitives.map((primitive, index) => renderPrimitive(primitive, index, accentColor))}
          </G>
        )}

        {/* Optional bottom tier pill / Roman numeral */}
        {!locked && badge.tierLabel && (
          <G testID={`badge-medal-tier-${badge.id}`}>
            <Rect
              x={34}
              y={74}
              width={32}
              height={14}
              rx={7}
              fill={palette.pillBg}
              stroke={palette.pillBorder}
              strokeWidth={1.4}
            />
            <SvgText
              x={50}
              y={84}
              fill={palette.pillText}
              fontSize={8.5}
              fontWeight="bold"
              textAnchor="middle"
            >
              {badge.tierLabel}
            </SvgText>
          </G>
        )}
      </Svg>
    </View>
  );
}

export default React.memo(BadgeMedal);
