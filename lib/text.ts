import type { Prediction } from "./engine";
import type { Level } from "./valleys";

/** Words and numbers as people read them. Shared by the pages, the API and the assistant. */
const LOCALE = "en-GB";
const day = (date: string) => new Date(`${date}T00:00:00Z`);

export const longDate = (date: string) => day(date).toLocaleDateString(LOCALE, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
export const shortDate = (date: string) => day(date).toLocaleDateString(LOCALE, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
export const fullDate = (date: string) => day(date).toLocaleDateString(LOCALE, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
export const pakistanTime = (iso: string) =>
  `${new Date(iso).toLocaleString(LOCALE, { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Karachi" })} Pakistan time`;

/** Dates in the flood record may name only a month or a year. */
export function eventDate(date: string): string {
  if (date.length === 4) return date;
  if (date.length === 7) return day(`${date}-01`).toLocaleDateString(LOCALE, { month: "long", year: "numeric", timeZone: "UTC" });
  return fullDate(date);
}

const twoDigits = (n: number) => Number(n.toPrecision(2));

/** "1 in 250". Rare chances read better this way than as a percentage with many zeros. */
export const oneIn = (chance: number) => `1 in ${Math.max(1, twoDigits(1 / chance)).toLocaleString(LOCALE)}`;
/** The record is too short to tell rarer chances apart, so they are not given as numbers. */
export const RAREST = 1e-4;
export const chanceText = (chance: number) => (chance < RAREST ? `less than ${oneIn(RAREST)}` : oneIn(chance));

export function comparedToAverage(times: number): string {
  if (times >= 1.5) return `${twoDigits(times).toLocaleString(LOCALE)} times an average day`;
  if (times >= 0.67) return "about an average day";
  if (times >= 0.1) return "below an average day";
  return "far below an average day";
}

export const LEVEL_MEANING: Record<Level, string> = {
  Low: "Conditions do not look like those before past floods.",
  Watch: "Conditions resemble some past flood days. Keep an eye on the river and the weather.",
  Warning: "Conditions resemble many past flood days. Be ready to move away from the river.",
  Danger: "Conditions are like those before the worst flood days on record. Stay away from streams and be ready to leave at once.",
};

export const LEVEL_ADVICE: Record<Level, string[]> = {
  Low: ["Carry on as normal.", "A lake can still burst without a weather sign, so act on any warning from upstream."],
  Watch: [
    "Check this page again in the evening, when streams run highest.",
    "Agree with your household where you will go on higher ground.",
    "Do not camp or park beside a stream.",
  ],
  Warning: [
    "Keep children and animals away from the stream.",
    "Pack documents, medicine, water and a torch.",
    "Put off travel on roads that cross side valleys.",
    "Move now if you live on the stream bank or an old flood fan.",
  ],
  Danger: [
    "Move to higher ground now if you live near the stream.",
    "Do not cross moving water on foot or by car.",
    "Tell neighbours downstream.",
    "Call Rescue 1122 if anyone is in danger.",
  ],
};

export const OUTBURST_SIGNS = [
  "The stream suddenly turns muddy or drops to a trickle.",
  "You hear a roar or feel the ground shake upstream.",
  "The water smells strongly of fresh earth.",
];

export const EMERGENCY = [
  { name: "Rescue 1122", number: "1122", tel: "1122" },
  { name: "PDMA Khyber Pakhtunkhwa", number: "1700", tel: "1700" },
  { name: "Police", number: "15", tel: "15" },
];

/** What moved the result, strongest first. Built only from the model's own inputs. */
export function reasons(p: Pick<Prediction, "effects" | "rain2d" | "warmer">): { text: string; raises: boolean }[] {
  const { season, rain, wetGround, warmth } = p.effects;
  const mm = p.rain2d < 10 ? p.rain2d.toFixed(1) : Math.round(p.rain2d);
  const found: { effect: number; text: string }[] = [
    { effect: season, text: season > 1 ? "It is the melt season, when snow and ice feed the streams and most floods happen." : "It is outside the melt season, when few floods happen." },
    { effect: rain, text: rain > 1 ? `About ${mm} mm of rain falls over two days.` : p.rain2d < 0.5 ? "Little or no rain falls." : `Only about ${mm} mm of rain falls over two days.` },
    { effect: wetGround, text: wetGround > 1 ? "The past month was wetter than usual, so the ground is already wet." : "The past month brought less rain than usual." },
    { effect: warmth, text: warmth > 1 ? `The past week was ${p.warmer.toFixed(1)}° warmer than usual, which speeds up melting.` : "The past week was not unusually warm." },
  ];
  return found
    .filter((f) => Math.abs(Math.log(f.effect)) > Math.log(1.15))
    .sort((a, b) => Math.abs(Math.log(b.effect)) - Math.abs(Math.log(a.effect)))
    .map((f) => ({ text: f.text, raises: f.effect > 1 }));
}
