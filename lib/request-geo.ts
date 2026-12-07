import "server-only";

import { headers } from "next/headers";

/** Client network metadata from Vercel / proxy request headers. */
export type RequestGeo = {
  ip: string | null;
  country: string | null;
  city: string | null;
  region: string | null;
  timezone: string | null;
};

function firstForwardedIp(value: string | null): string | null {
  if (!value) return null;
  const first = value.split(",")[0]?.trim() ?? "";
  if (!first || first.length > 64) return null;
  return first;
}

/**
 * Best-effort IP + geo for lead risk review.
 * On Vercel: `x-vercel-ip-country` / city / region / timezone are set from the
 * visitor public IP. Locally these headers are usually absent.
 */
export async function getRequestGeo(): Promise<RequestGeo> {
  try {
    const h = await headers();
    const ip =
      firstForwardedIp(h.get("x-forwarded-for")) ??
      h.get("x-real-ip")?.trim() ??
      null;
    const country = h.get("x-vercel-ip-country")?.trim().toUpperCase() || null;
    const city = h.get("x-vercel-ip-city")?.trim() || null;
    const region = h.get("x-vercel-ip-country-region")?.trim() || null;
    const timezone = h.get("x-vercel-ip-timezone")?.trim() || null;

    return {
      ip: ip && ip.length <= 64 ? ip : null,
      country: country && /^[A-Z]{2}$/.test(country) ? country : null,
      city: city && city.length <= 80 ? city : null,
      region: region && region.length <= 40 ? region : null,
      timezone: timezone && timezone.length <= 64 ? timezone : null,
    };
  } catch {
    return { ip: null, country: null, city: null, region: null, timezone: null };
  }
}
