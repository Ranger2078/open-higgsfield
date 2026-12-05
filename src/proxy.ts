import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { cookieOptions } from "./generation/cookies";
import { DEVICE_COOKIE, resolveDeviceId } from "./generation/device";

export function proxy(request: NextRequest) {
  const { deviceId, minted } = resolveDeviceId(request.cookies.get(DEVICE_COOKIE)?.value);
  if (!minted) return NextResponse.next();
  const response = NextResponse.next();
  response.cookies.set(DEVICE_COOKIE, deviceId, cookieOptions("device", request.headers));
  return response;
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
