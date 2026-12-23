export const VALLEYS = ["Bumburet", "Rumbur", "Birir", "Reshun", "Mastuj", "Yarkhun", "Torkhow", "Golain"] as const;
export type Valley = (typeof VALLEYS)[number];

export const LEVELS = ["Low", "Watch", "Warning", "Danger"] as const;
export type Level = (typeof LEVELS)[number];

export const isValley = (value: unknown): value is Valley => (VALLEYS as readonly unknown[]).includes(value);

/** What each valley covers. Boundaries are traced from the terrain, down to the mouth named here. */
export const PLACES: Record<Valley, { district: "Upper Chitral" | "Lower Chitral"; covers: string }> = {
  Bumburet: { district: "Lower Chitral", covers: "The Bumburet valley down to where it meets the Rumbur stream, including Krakal and Kandesar." },
  Rumbur: { district: "Lower Chitral", covers: "The Rumbur valley down to its meeting with the Bumburet stream." },
  Birir: { district: "Lower Chitral", covers: "The Birir valley above the Chitral River." },
  Reshun: { district: "Upper Chitral", covers: "Reshun Gol, the steep side valley that empties through Reshun village." },
  Mastuj: { district: "Upper Chitral", covers: "The Laspur river and its side valleys down to Mastuj, including Harchin and Gasht." },
  Yarkhun: { district: "Upper Chitral", covers: "The Yarkhun river from Broghil down to Mastuj, including Yarkhun Lasht and Brep." },
  Torkhow: { district: "Upper Chitral", covers: "Torkhow, Mulkhow and Tirich down to the Mastuj river, including Rech and Shagram." },
  Golain: { district: "Lower Chitral", covers: "Golain Gol down to the Chitral River, including the hydropower intake." },
};

/** "ShishiKoh" in the data files is "Shishi Koh" on the page. */
export const siteName = (site: string) => site.replace(/([a-z])([A-Z])/g, "$1 $2");
