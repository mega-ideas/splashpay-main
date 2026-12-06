import { ImageResponse } from "next/og";
import { APP_ICONS, ICON_COLORS, appIconSpec, dropScale } from "@/lib/app-icon";

// Built once at build time: the icons never change between requests.
export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(APP_ICONS).map((name) => ({ name }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const spec = appIconSpec(name);
  if (!spec) return new Response("Not found", { status: 404 });

  const { size } = spec;
  const drop = Math.round(size * dropScale(spec));

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: `linear-gradient(145deg, ${ICON_COLORS.from} 0%, ${ICON_COLORS.to} 70%)`,
        }}
      >
        <svg width={drop} height={drop} viewBox="0 0 100 100">
          <path d="M50 8 C50 8 19 45 19 64 C19 81.1 32.9 95 50 95 C67.1 95 81 81.1 81 64 C81 45 50 8 50 8 Z" fill={ICON_COLORS.drop} />
          <path d="M35 66 C35 75 41.5 81.5 50 82" fill="none" stroke={ICON_COLORS.to} strokeOpacity={0.35} strokeWidth={6} strokeLinecap="round" />
        </svg>
      </div>
    ),
    {
      width: size,
      height: size,
      headers: { "cache-control": "public, max-age=86400, immutable" },
    },
  );
}
