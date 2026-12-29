import { NextRequest, NextResponse } from "next/server";

const secure = process.env.NODE_ENV === "production";
const cookieName = secure ? "__Secure-smart-crm-dot" : "smart-crm-dot";
const cookieOptions = { httpOnly: true, secure, sameSite: "strict" as const, path: "/api/dot" };
const noStore = { "Cache-Control": "no-store" };

export async function POST(request: NextRequest) {
  // Amplify can present an internal URL here. Fetch Metadata reflects the
  // browser's view of the origin before the request went through the proxy.
  const fetchSite = request.headers.get("sec-fetch-site");
  const isSameOrigin = fetchSite === null
    ? request.headers.get("origin") === request.nextUrl.origin
    : fetchSite === "same-origin";
  if (!isSameOrigin) {
    return NextResponse.json({ message: "Origem inválida." }, { status: 403, headers: noStore });
  }

  const input = await request.json().catch(() => null);
  const action = input?.action;
  if (action === "disconnect") {
    const response = NextResponse.json({ connected: false }, { headers: noStore });
    response.cookies.set(cookieName, "", { ...cookieOptions, maxAge: 0 });
    return response;
  }

  if (!["connect", "destinations", "findTask", "prepare", "create"].includes(action)) {
    return NextResponse.json({ message: "Comando inválido." }, { status: 400, headers: noStore });
  }
  const credential = action === "connect" ? input.credential : request.cookies.get(cookieName)?.value;
  if (typeof credential !== "string" || !/^dot_[A-Za-z0-9_-]{43}$/.test(credential)) {
    return NextResponse.json({ message: "Conecte a conta do Dot para continuar." }, { status: 401, headers: noStore });
  }

  const base = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "");
  if (!base) return NextResponse.json({ message: "Serviço do Dot indisponível." }, { status: 503, headers: noStore });

  try {
    const upstream = await fetch(`${base}/dot/intake`, {
      method: "POST",
      headers: { Authorization: `Bearer ${credential}`, "Content-Type": "application/json" },
      body: JSON.stringify(action === "connect" ? { action: "destinations" } : input),
      cache: "no-store",
      redirect: "error",
    });
    const output = await upstream.json();
    const response = NextResponse.json(output, { status: upstream.status, headers: noStore });
    if (action === "connect" && upstream.ok) {
      response.cookies.set(cookieName, credential, { ...cookieOptions, maxAge: 30 * 24 * 60 * 60 });
    }
    if (upstream.status === 401 && action !== "connect") {
      response.cookies.set(cookieName, "", { ...cookieOptions, maxAge: 0 });
    }
    return response;
  } catch {
    return NextResponse.json({ message: "Serviço do Dot indisponível. Tente novamente." }, { status: 502, headers: noStore });
  }
}
