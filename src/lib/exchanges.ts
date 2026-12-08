import { EXCHANGES, EXCHANGES_CHECKED, SC_LIST_URL, type Exchange } from "@/lib/market";
import type { Country } from "@/lib/regions";

// Regulated crypto exchanges by country, for "Buy on a regulated exchange".
// Every list comes from the regulator's own register, with the date it was
// checked. Text only, no logos. Splashz links out: it doesn't sell crypto, isn't
// the seller and takes no fee.

export interface RegionExchanges {
  /** "Securities Commission Malaysia". */
  regulator: string;
  /** The regulator's register, linked under the list. */
  registerUrl: string;
  checked: string;
  /** Empty when no exchange is licensed there yet: the sheet says so. */
  exchanges: readonly Exchange[];
  /** Shown above the list when there's something to know first. */
  note?: string;
}

export const REGULATED_EXCHANGES: Record<Country, RegionExchanges> = {
  MY: {
    regulator: "Securities Commission Malaysia",
    registerUrl: SC_LIST_URL,
    checked: EXCHANGES_CHECKED,
    exchanges: EXCHANGES,
  },
  // OJK's list of licensed digital asset traders (PAKD), 22 Sep 2026 edition.
  // The big consumer apps with a checked website; the rest are on the list.
  ID: {
    regulator: "Otoritas Jasa Keuangan (OJK)",
    registerUrl:
      "https://ojk.go.id/id/Fungsi-Utama/ITSK/Perizinan-ITSK-Aset-Keuangan-Digital-Aset-Kripto/Documents/Daftar%20Penyelenggara%20Perdagangan%20Aset%20Keuangan%20Digital%20Posisi%2022%20September%202026.pdf",
    checked: "8 Dec 2026",
    exchanges: [
      { name: "Indodax", badge: "IN", note: "OJK licensed · rupiah", url: "https://indodax.com" },
      { name: "Tokocrypto", badge: "TO", note: "OJK licensed · rupiah", url: "https://www.tokocrypto.com/en" },
      { name: "Pintu", badge: "PI", note: "OJK licensed", url: "https://pintu.co.id" },
      { name: "Pluang", badge: "PL", note: "OJK licensed", url: "https://pluang.com" },
    ],
  },
  // SEC Thailand's licensed digital asset exchanges (TDX is left out: it
  // lists investment tokens, not crypto for the public).
  TH: {
    regulator: "Securities and Exchange Commission, Thailand",
    registerUrl: "https://market.sec.or.th/LicenseCheck/views/DABusiness/en",
    checked: "8 Dec 2026",
    exchanges: [
      { name: "Bitkub", badge: "BK", note: "SEC licensed exchange", url: "https://www.bitkub.com" },
      { name: "Binance TH", badge: "BT", note: "SEC licensed exchange", url: "https://www.binance.th/th" },
      { name: "Upbit Thailand", badge: "UP", note: "SEC licensed exchange", url: "https://th.upbit.com/" },
      { name: "Orbix Trade", badge: "OR", note: "SEC licensed exchange", url: "https://orbixtrade.com/" },
      { name: "Z.com EX", badge: "ZC", note: "SEC licensed exchange", url: "https://ex.z.com/" },
      { name: "WAANX", badge: "WA", note: "SEC licensed exchange", url: "https://www.waanx.com/" },
    ],
  },
  // BSP's list of virtual asset service providers.
  PH: {
    regulator: "Bangko Sentral ng Pilipinas (BSP)",
    registerUrl: "https://www.bsp.gov.ph/Lists/Directories/Attachments/19/VASP.pdf",
    checked: "8 Dec 2026",
    exchanges: [{ name: "PDAX", badge: "PD", note: "BSP registered · pesos", url: "https://pdax.ph" }],
    note: "Some e-wallets and banks are registered with the BSP too. Check the list before you use one.",
  },
  // MAS Major Payment Institutions licensed for digital payment token services.
  SG: {
    regulator: "Monetary Authority of Singapore (MAS)",
    registerUrl:
      "https://eservices.mas.gov.sg/fid/institution?sector=Payments&category=Major%20Payment%20Institution&activity=Digital%20Payment%20Token%20Service",
    checked: "8 Dec 2026",
    exchanges: [
      { name: "Coinhako", badge: "CH", note: "MAS licensed", url: "https://www.coinhako.com" },
      { name: "Independent Reserve", badge: "IR", note: "MAS licensed", url: "https://www.independentreserve.com/sg" },
      { name: "OKX SG", badge: "OK", note: "MAS licensed", url: "https://www.okx.com/en-sg" },
      { name: "Gemini", badge: "GE", note: "MAS licensed", url: "https://www.gemini.com" },
      { name: "Bitstamp", badge: "BS", note: "MAS licensed", url: "https://www.bitstamp.net" },
    ],
  },
  // No register yet: Vietnam's pilot took applications from 20 Jan 2026 and
  // no exchange had a final licence by late Oct 2026.
  VN: {
    regulator: "Ministry of Finance of Vietnam",
    registerUrl: "",
    checked: "8 Dec 2026",
    exchanges: [],
    note: "Vietnam's licensing pilot is still running: no exchange has a final licence yet.",
  },
};
