import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Pin the time zone so server-rendered and client-rendered dates always match.
// Without this, SSR (often UTC) and the visitor's browser time zone can differ,
// which causes React hydration mismatches.
const DISPLAY_TIME_ZONE = "Asia/Jakarta";

export function formatShortDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: DISPLAY_TIME_ZONE,
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

export function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: DISPLAY_TIME_ZONE,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatCoords(lat: number, lng: number): string {
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}
