import { NextRequest, NextResponse } from "next/server";

const ALLOWED_HOSTS = [
  "www.7timer.info",
  "services.swpc.noaa.gov",
  "api.sunrise-sunset.org",
];

function isAllowedHost(url: string) {
  try {
    const parsed = new URL(url);
    return ALLOWED_HOSTS.includes(parsed.hostname);
  } catch {
    return false;
  }
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const targetUrl = searchParams.get("url");

  if (!targetUrl || !isAllowedHost(targetUrl)) {
    return NextResponse.json({ error: "Forbidden or Missing URL" }, { status: 403 });
  }

  try {
    const response = await fetch(targetUrl, {
      cache: "no-store",
      headers: {
        "User-Agent": "SolObservatory-Proxy/1.0",
        "Accept": "application/json",
      },
    });

    if (!response.ok) throw new Error(`Upstream ${response.status}`);

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error("[Proxy Error]", error);
    return NextResponse.json({ error: "Proxy Failed" }, { status: 502 });
  }
}