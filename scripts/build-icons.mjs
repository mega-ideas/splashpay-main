// Builds src/components/icons/index.tsx from the Solar icon set (480 Design,
// CC BY 4.0, credited in Me → About). Only the icons the app uses are
// written, so nothing is fetched at runtime and the bundle stays small.
//
// Each export keeps the name the app already used, so screens import from
// "@/components/icons" with the same names and props. weight="fill" or
// "duotone" draws Solar Bold Duotone; anything else draws Solar Linear.
//
// Run: node scripts/build-icons.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const solar = JSON.parse(readFileSync(require.resolve("@iconify-json/solar/icons.json"), "utf8"));

/** App name → Solar base name. "phosphor" keeps the Phosphor glyph (no Solar match). */
const MAP = {
  AppleLogo: "phosphor",
  AddressBook: "notebook",
  ArrowCircleUp: "round-arrow-up",
  ArrowsLeftRight: "transfer-horizontal",
  Briefcase: "case-round",
  ChartBar: "chart-2",
  ClockCounterClockwise: "history",
  DotsNine: "widget-4",
  DownloadSimple: "download-minimalistic",
  EyeSlash: "eye-closed",
  Gauge: "speedometer-middle",
  GearSix: "settings",
  Gift: "gift",
  HandCoins: "hand-money",
  Headset: "headphones-round",
  Palette: "palette",
  Question: "question-circle",
  Robot: "cpu-bolt",
  Star: "star",
  XCircle: "close-circle",
  ArrowClockwise: "restart",
  ArrowDown: "arrow-down",
  ArrowDownRight: "arrow-right-down",
  ArrowLeft: "arrow-left",
  ArrowRight: "arrow-right",
  ArrowSquareOut: "square-arrow-right-up",
  ArrowUp: "arrow-up",
  ArrowUpRight: "arrow-right-up",
  ArrowsClockwise: "refresh",
  ArrowsInLineHorizontal: "quit-full-screen",
  ArrowsOut: "full-screen",
  At: "mention-circle",
  Backspace: "backspace",
  Bank: "bank",
  Bell: "bell",
  BowlFood: "plate",
  Bread: "donut",
  Buildings: "buildings-2",
  Cake: "cake",
  CalendarBlank: "calendar",
  Camera: "camera",
  Cards: "card-2",
  CaretDown: "alt-arrow-down",
  CaretRight: "alt-arrow-right",
  ChartLine: "chart",
  ChartLineUp: "graph-up",
  ChatCircleDots: "chat-round-dots",
  Check: "check-read",
  CheckCircle: "check-circle",
  ClipboardText: "clipboard-text",
  Clock: "clock-circle",
  Coffee: "cup-hot",
  Coins: "coins",
  Compass: "compass",
  ContactlessPayment: "phosphor",
  CookingPot: "chef-hat",
  Copy: "copy",
  CreditCard: "card",
  CurrencyBtc: "bitcoin",
  CurrencyCircleDollar: "dollar",
  CurrencyDollar: "dollar-minimalistic",
  Desktop: "monitor",
  DeviceMobile: "smartphone",
  Devices: "devices",
  Envelope: "letter",
  EnvelopeSimple: "letter",
  Export: "export",
  Eye: "eye",
  FilePdf: "document-text",
  FileText: "file-text",
  Fingerprint: "fingerprint",
  ForkKnife: "fork-knife",
  Globe: "global",
  GraduationCap: "square-academic-cap",
  Handshake: "hand-shake",
  Hourglass: "hourglass",
  HourglassMedium: "hourglass-line",
  House: "home-2",
  IdentificationCard: "user-id",
  ImageSquare: "gallery",
  Images: "gallery-wide",
  Info: "info-circle",
  Key: "key",
  Lifebuoy: "help",
  LineSegment: "pen-2",
  LinkSimple: "link",
  Lightning: "bolt",
  Lock: "lock",
  LockKey: "lock-keyhole",
  LockSimple: "lock-keyhole-minimalistic",
  MagnifyingGlass: "magnifier",
  Microphone: "microphone",
  Minus: "minus-circle",
  Money: "banknote-2",
  Moon: "moon",
  PaintBrush: "palette",
  PaperPlaneTilt: "plain",
  Paperclip: "paperclip",
  Pause: "pause",
  PencilSimple: "pen",
  PencilSimpleLine: "pen-new-round",
  PiggyBank: "piggy-bank",
  Plant: "sprout",
  Plus: "add-circle",
  Printer: "printer",
  Prohibit: "forbidden-circle",
  QrCode: "qr-code",
  Receipt: "bill-list",
  Rocket: "rocket",
  Scales: "scale",
  Scan: "scanner",
  SealCheck: "verified-check",
  ShareNetwork: "share",
  ShieldCheck: "shield-check",
  ShieldWarning: "shield-warning",
  SignOut: "logout-2",
  Signature: "pen-new-square",
  Snowflake: "snowflake",
  Sparkle: "stars",
  SpeakerHigh: "volume-loud",
  SquaresFour: "widget-2",
  Stop: "stop",
  Storefront: "shop",
  Sun: "sun",
  Tag: "tag",
  Translate: "translation",
  Trash: "trash-bin-trash",
  UserCircle: "user-circle",
  UserCirclePlus: "user-plus-rounded",
  UserPlus: "user-plus",
  Users: "users-group-two-rounded",
  UsersThree: "users-group-rounded",
  Wallet: "wallet",
  Warning: "danger-triangle",
  WarningCircle: "danger-circle",
  X: "close-circle",
};

/** Small chrome icons read better as bare glyphs than in a circle. */
const BARE = { Plus: "add", Minus: "minus", X: "close", Check: "check" };

function body(name) {
  const i = solar.icons[name];
  if (!i) return null;
  const w = i.width ?? solar.width ?? 24;
  const h = i.height ?? solar.height ?? 24;
  return { body: i.body, w, h };
}

function need(name) {
  const b = body(name);
  if (!b) throw new Error(`Solar has no "${name}"`);
  return b;
}

const out = [];
const phosphor = [];
for (const [app, base] of Object.entries(MAP)) {
  if (base === "phosphor") {
    phosphor.push(app);
    continue;
  }
  const lineBase = BARE[app] ?? base;
  const line = body(`${lineBase}-linear`) ?? need(`${base}-linear`);
  const duo = body(`${base}-bold-duotone`) ?? need(`${base}-bold`);
  out.push(`export const ${app} = solar(${JSON.stringify(app)}, ${JSON.stringify(line)}, ${JSON.stringify(duo)});`);
}

const file = `// Generated by scripts/build-icons.mjs. Don't edit by hand: add the name to MAP there.
// Icons: Solar by 480 Design (CC BY 4.0, https://www.figma.com/community/file/1166831539721848736).
import type { SVGProps } from "react";

export type IconWeight = "thin" | "light" | "regular" | "bold" | "fill" | "duotone";
export type IconProps = Omit<SVGProps<SVGSVGElement>, "ref"> & {
  size?: number | string;
  weight?: IconWeight;
  color?: string;
  mirrored?: boolean;
};

type Glyph = { body: string; w: number; h: number };

function solar(name: string, line: Glyph, duo: Glyph) {
  function Icon({ size = 24, weight = "regular", color, mirrored, style, ...rest }: IconProps) {
    const g = weight === "fill" || weight === "duotone" ? duo : line;
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox={\`0 0 \${g.w} \${g.h}\`}
        fill="none"
        color={color}
        style={mirrored ? { transform: "scaleX(-1)", ...style } : style}
        data-icon={name}
        {...rest}
        dangerouslySetInnerHTML={{ __html: g.body }}
      />
    );
  }
  Icon.displayName = name;
  return Icon;
}

${out.join("\n")}

// No Solar match: these keep the Phosphor glyph.
export { ${phosphor.join(", ")} } from "@phosphor-icons/react/dist/ssr";
`;

mkdirSync("src/components/icons", { recursive: true });
writeFileSync("src/components/icons/index.tsx", file);
console.log(`icons: ${out.length} Solar, ${phosphor.length} Phosphor`);
