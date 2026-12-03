import { getStorageMode } from "@/lib/env";
import { LocalRoadwatchRepository } from "./local-repository";
import { SupabaseRoadwatchRepository } from "./supabase-repository";
import type { RoadwatchRepository } from "./types";

const localRepo = new LocalRoadwatchRepository();
const supabaseRepo = new SupabaseRoadwatchRepository();

export function getRepository(): RoadwatchRepository {
  return getStorageMode() === "supabase" ? supabaseRepo : localRepo;
}
