import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { APP_ICONS, ICON_COLORS, ICON_MARK_PATH, appIconSpec, dropScale } from "@/lib/app-icon";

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
  const mark = Math.round(size * dropScale(spec));
  const png = await readFile(path.join(process.cwd(), ICON_MARK_PATH));
  const src = `data:image/png;base64,${png.toString("base64")}`;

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
        {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse draws plain img */}
        <img src={src} width={mark} height={mark} alt="" />
      </div>
    ),
    {
      width: size,
      height: size,
      headers: { "cache-control": "public, max-age=86400, immutable" },
    },
  );
}
