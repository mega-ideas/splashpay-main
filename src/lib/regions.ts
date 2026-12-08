import { z } from "zod";

// The countries Splashz shows local options for (regulated exchanges today).
// Pure: the server reads the visitor's country from the hosting platform's
// IP-country header; the person can always change it, and the choice stays on
// their device. Nothing here is stored on the server.

export const COUNTRIES = ["MY", "ID", "TH", "PH", "SG", "VN"] as const;
export type Country = (typeof COUNTRIES)[number];

export const COUNTRY_NAME: Record<Country, string> = {
  MY: "Malaysia",
  ID: "Indonesia",
  TH: "Thailand",
  PH: "Philippines",
  SG: "Singapore",
  VN: "Vietnam",
};

/** Splashz is Malaysian first: anyone outside the list starts on Malaysia and can change it. */
export const DEFAULT_COUNTRY: Country = "MY";

export const countrySchema = z.enum(COUNTRIES);

/** A two-letter country code from a header or storage, or null when it isn't one we cover. */
export function parseCountry(v: string | null | undefined): Country | null {
  const r = countrySchema.safeParse(v?.trim().toUpperCase());
  return r.success ? r.data : null;
}

/** Where the person's chosen country is kept on their device. */
export const COUNTRY_STORAGE_KEY = "splashz-country:v1";
