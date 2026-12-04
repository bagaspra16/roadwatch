"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { Map as MapLibreMap, Marker } from "maplibre-gl";
import { AlertTriangle, ExternalLink, Globe, MapPin, Search } from "lucide-react";
import Link from "next/link";
import {
  DAMAGE_CATEGORY_LABELS,
  SEVERITY_LABELS,
  STATUS_LABELS,
} from "@/lib/domain/lifecycle";
import type {
  IncidentStatus,
  PublicIncidentSummary,
  SeverityLevel,
} from "@/lib/domain/types";
import type { OsmCuratedLocation, OsmSearchCandidate } from "@/lib/geo/osm";
import { buildGoogleMapsLink } from "@/lib/geo/spatial";

const SEVERITY_COLORS: Record<SeverityLevel, string> = {
  CRITICAL: "#dc2626",
  HIGH: "#ea580c",
  MEDIUM: "#d97706",
  LOW: "#2563eb",
};

// Next/Turbopack emits the MapLibre worker as a chunk whose URL can resolve
// incorrectly in some runtimes. Serve the package worker from /public so the
// map always has a stable, same-origin module worker.
const MAPLIBRE_WORKER_URL = "/maplibre-gl-worker.mjs";

type LifecycleStage = "PROBLEM" | "PROCESSING" | "REPAIRED";

export function getLifecycleStage(status: IncidentStatus): LifecycleStage {
  if (
    status === "VERIFIED_RESOLVED" ||
    status === "MONITORING_30_60_90" ||
    status === "PARTIALLY_REPAIRED"
  ) {
    return "REPAIRED";
  }
  if (
    status === "READY_FOR_SUBMISSION" ||
    status === "SUBMITTED_TO_AUTHORITY" ||
    status === "UNDER_REVIEW" ||
    status === "IN_PROGRESS" ||
    status === "REPAIR_CLAIMED" ||
    status === "VERIFICATION_PENDING"
  ) {
    return "PROCESSING";
  }
  return "PROBLEM";
}

const OSM_STANDARD_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: "raster",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      attribution: "&copy; OpenStreetMap contributors",
    },
  },
  layers: [
    {
      id: "osm-tiles",
      type: "raster",
      source: "osm",
      minzoom: 0,
      maxzoom: 19,
    },
  ],
};

export interface HazardMapProps {
  incidents?: PublicIncidentSummary[];
  mode?: "view" | "picker";
  colorBy?: "severity" | "lifecycle";
  selectedLocation?: { lat: number; lng: number } | null;
  onSelectLocation?: (coords: { lat: number; lng: number }) => void;
  onOsmCurated?: (curated: OsmCuratedLocation) => void;
  onBoundsChange?: (bbox: {
    minLng: number;
    minLat: number;
    maxLng: number;
    maxLat: number;
  }) => void;
  heightClassName?: string;
  minHeightPx?: number;
  fillHeight?: boolean;
  initialCenter?: [number, number]; // [lng, lat]
  initialZoom?: number;
  showSearch?: boolean;
}

export function HazardMap({
  incidents = [],
  mode = "view",
  colorBy = "severity",
  selectedLocation,
  onSelectLocation,
  onOsmCurated,
  onBoundsChange,
  heightClassName = "h-[480px]",
  minHeightPx = 420,
  fillHeight = false,
  initialCenter = [106.8456, -6.2088],
  initialZoom = 12,
  showSearch = true,
}: HazardMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const pickerMarkerRef = useRef<Marker | null>(null);
  const hasAutoFittedRef = useRef(false);

  const [tileError, setTileError] = useState(false);
  const [activeIncident, setActiveIncident] =
    useState<PublicIncidentSummary | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<OsmSearchCandidate[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [curatedLabel, setCuratedLabel] = useState<OsmCuratedLocation | null>(
    null
  );

  const onSelectRef = useRef(onSelectLocation);
  onSelectRef.current = onSelectLocation;
  const onCuratedRef = useRef(onOsmCurated);
  onCuratedRef.current = onOsmCurated;
  const onBoundsRef = useRef(onBoundsChange);
  onBoundsRef.current = onBoundsChange;
  const incidentsRef = useRef(incidents);
  incidentsRef.current = incidents;
  const colorByRef = useRef(colorBy);
  colorByRef.current = colorBy;

  const geoJsonData = useMemo(
    () => ({
      type: "FeatureCollection" as const,
      features: incidents.map((inc) => ({
        type: "Feature" as const,
        geometry: {
          type: "Point" as const,
          coordinates: [inc.longitude, inc.latitude],
        },
        properties: {
          id: inc.id,
          incidentNumber: inc.incidentNumber,
          severity: inc.severity,
          damageType: inc.damageType,
          status: inc.status,
          stage: getLifecycleStage(inc.status),
        },
      })),
    }),
    [incidents]
  );

  function addIncidentLayers(map: MapLibreMap) {
    if (map.getSource("incidents")) return;

    map.addSource("incidents", {
      type: "geojson",
      data: {
        type: "FeatureCollection",
        features: incidentsRef.current.map((inc) => ({
          type: "Feature",
          geometry: {
            type: "Point",
            coordinates: [inc.longitude, inc.latitude],
          },
          properties: {
            id: inc.id,
            incidentNumber: inc.incidentNumber,
            severity: inc.severity,
            damageType: inc.damageType,
            status: inc.status,
            stage: getLifecycleStage(inc.status),
          },
        })),
      },
      cluster: true,
      clusterMaxZoom: 13,
      clusterRadius: 46,
    });

    map.addLayer({
      id: "clusters",
      type: "circle",
      source: "incidents",
      filter: ["has", "point_count"],
      paint: {
        "circle-color": "#111214",
        "circle-radius": [
          "step",
          ["get", "point_count"],
          20,
          10,
          26,
          30,
          32,
        ],
        "circle-stroke-width": 3,
        "circle-stroke-color": "#ffffff",
      },
    });

    map.addLayer({
      id: "cluster-count",
      type: "symbol",
      source: "incidents",
      filter: ["has", "point_count"],
      layout: {
        "text-field": "{point_count_abbreviated}",
        "text-size": 13,
      },
      paint: {
        "text-color": "#ffffff",
      },
    });

    const colorExpression: maplibregl.ExpressionSpecification =
      colorByRef.current === "lifecycle"
        ? [
            "match",
            ["get", "stage"],
            "REPAIRED",
            "#16a34a",
            "PROCESSING",
            "#4f46e5",
            "#dc2626",
          ]
        : [
            "match",
            ["get", "severity"],
            "CRITICAL",
            SEVERITY_COLORS.CRITICAL,
            "HIGH",
            SEVERITY_COLORS.HIGH,
            "MEDIUM",
            SEVERITY_COLORS.MEDIUM,
            "LOW",
            SEVERITY_COLORS.LOW,
            "#111214",
          ];

    map.addLayer({
      id: "unclustered-halo",
      type: "circle",
      source: "incidents",
      filter: ["!", ["has", "point_count"]],
      paint: {
        "circle-color": colorExpression,
        "circle-radius": 18,
        "circle-opacity": 0.25,
      },
    });

    map.addLayer({
      id: "unclustered-point",
      type: "circle",
      source: "incidents",
      filter: ["!", ["has", "point_count"]],
      paint: {
        "circle-color": colorExpression,
        "circle-radius": 9.5,
        "circle-stroke-width": 2.5,
        "circle-stroke-color": "#ffffff",
      },
    });
  }

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    maplibregl.setWorkerUrl(MAPLIBRE_WORKER_URL);

    const map = new maplibregl.Map({
      container: el,
      style: OSM_STANDARD_STYLE,
      center: selectedLocation
        ? [selectedLocation.lng, selectedLocation.lat]
        : initialCenter,
      zoom: initialZoom,
    });

    map.addControl(new maplibregl.NavigationControl(), "top-right");

    const resizeObserver = new ResizeObserver(() => {
      map.resize();
    });
    resizeObserver.observe(el);

    map.on("error", () => {
      setTileError(true);
    });

    if (mode === "picker") {
      map.getCanvas().style.cursor = "crosshair";
      map.on("click", (e) => {
        onSelectRef.current?.({
          lat: Number(e.lngLat.lat.toFixed(6)),
          lng: Number(e.lngLat.lng.toFixed(6)),
        });
      });
    } else {
      map.on("load", () => {
        addIncidentLayers(map);
        map.resize();

        map.on("click", "clusters", async (e) => {
          const features = map.queryRenderedFeatures(e.point, {
            layers: ["clusters"],
          });
          const clusterId = features[0]?.properties?.cluster_id;
          const source = map.getSource("incidents") as
            | maplibregl.GeoJSONSource
            | undefined;
          if (!source || clusterId === undefined) return;
          const zoom = await source.getClusterExpansionZoom(clusterId);
          const geom = features[0]?.geometry as GeoJSON.Point;
          map.easeTo({
            center: geom.coordinates as [number, number],
            zoom,
          });
        });

        map.on("click", "unclustered-point", (e) => {
          const props = e.features?.[0]?.properties;
          if (!props?.id) return;
          const found =
            incidentsRef.current.find((item) => item.id === props.id) ?? null;
          setActiveIncident(found);
        });

        map.on("mouseenter", "unclustered-point", () => {
          map.getCanvas().style.cursor = "pointer";
        });
        map.on("mouseleave", "unclustered-point", () => {
          map.getCanvas().style.cursor = "";
        });
      });

      map.on("moveend", () => {
        const b = map.getBounds();
        onBoundsRef.current?.({
          minLng: b.getWest(),
          minLat: b.getSouth(),
          maxLng: b.getEast(),
          maxLat: b.getNorth(),
        });
      });
    }

    mapRef.current = map;
    return () => {
      resizeObserver.disconnect();
      pickerMarkerRef.current?.remove();
      pickerMarkerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || mode !== "view") return;

    const applyUpdate = () => {
      if (!map.getSource("incidents")) {
        addIncidentLayers(map);
      } else {
        const source = map.getSource("incidents") as maplibregl.GeoJSONSource;
        source.setData(geoJsonData);

        const expr: maplibregl.ExpressionSpecification =
          colorBy === "lifecycle"
            ? [
                "match",
                ["get", "stage"],
                "REPAIRED",
                "#16a34a",
                "PROCESSING",
                "#4f46e5",
                "#dc2626",
              ]
            : [
                "match",
                ["get", "severity"],
                "CRITICAL",
                SEVERITY_COLORS.CRITICAL,
                "HIGH",
                SEVERITY_COLORS.HIGH,
                "MEDIUM",
                SEVERITY_COLORS.MEDIUM,
                "LOW",
                SEVERITY_COLORS.LOW,
                "#111214",
              ];
        if (map.getLayer("unclustered-halo")) {
          map.setPaintProperty("unclustered-halo", "circle-color", expr);
        }
        if (map.getLayer("unclustered-point")) {
          map.setPaintProperty("unclustered-point", "circle-color", expr);
        }
      }

      if (!hasAutoFittedRef.current && incidents.length > 0) {
        hasAutoFittedRef.current = true;
        if (incidents.length === 1) {
          map.flyTo({
            center: [incidents[0]!.longitude, incidents[0]!.latitude],
            zoom: 14.5,
          });
        } else {
          const bounds = new maplibregl.LngLatBounds();
          for (const inc of incidents) {
            bounds.extend([inc.longitude, inc.latitude]);
          }
          map.fitBounds(bounds, { padding: 64, maxZoom: 14 });
        }
      }
    };

    if (map.isStyleLoaded()) {
      applyUpdate();
    } else {
      map.once("load", applyUpdate);
    }
  }, [colorBy, geoJsonData, incidents, mode]);

  // Update pin marker & auto-curate OpenStreetMap road metadata in picker mode
  useEffect(() => {
    const map = mapRef.current;
    if (!map || mode !== "picker" || !selectedLocation) return;

    if (!pickerMarkerRef.current) {
      const marker = new maplibregl.Marker({
        color: "#e11d2e",
        draggable: true,
      })
        .setLngLat([selectedLocation.lng, selectedLocation.lat])
        .addTo(map);
      marker.on("dragend", () => {
        const lngLat = marker.getLngLat();
        onSelectRef.current?.({
          lat: Number(lngLat.lat.toFixed(6)),
          lng: Number(lngLat.lng.toFixed(6)),
        });
      });
      pickerMarkerRef.current = marker;
    } else {
      pickerMarkerRef.current.setLngLat([
        selectedLocation.lng,
        selectedLocation.lat,
      ]);
    }

    map.easeTo({
      center: [selectedLocation.lng, selectedLocation.lat],
      zoom: Math.max(map.getZoom(), 15),
    });

    const controller = new AbortController();
    fetch(
      `/api/geo/osm?lat=${selectedLocation.lat}&lng=${selectedLocation.lng}`,
      { signal: controller.signal }
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { curated?: OsmCuratedLocation | null } | null) => {
        if (d?.curated) {
          setCuratedLabel(d.curated);
          onCuratedRef.current?.(d.curated);
        }
      })
      .catch(() => {});

    return () => controller.abort();
  }, [mode, selectedLocation]);

  async function handleGeoSearch(e?: React.SyntheticEvent) {
    e?.preventDefault();
    const q = searchQuery.trim();
    if (q.length < 2) return;
    setSearching(true);
    setSearchError(null);
    setSearchResults([]);
    try {
      const res = await fetch(`/api/geo/osm?q=${encodeURIComponent(q)}`);
      if (!res.ok) throw new Error("Pencarian OSM Nominatim tidak tersedia.");
      const data = (await res.json()) as { results?: OsmSearchCandidate[] };
      const list = data.results ?? [];
      if (list.length === 0) {
        setSearchError(
          "Tempat tidak ditemukan di OpenStreetMap. Coba nama jalan, kecamatan, atau kota."
        );
        return;
      }
      setSearchResults(list);
      const first = list[0]!;
      mapRef.current?.flyTo({
        center: [first.longitude, first.latitude],
        zoom: 15.5,
      });
      if (mode === "picker") {
        onSelectRef.current?.({
          lat: first.latitude,
          lng: first.longitude,
        });
      }
    } catch {
      setSearchError(
        "Pencarian OpenStreetMap sementara tidak tersedia. Geser peta atau masukkan koordinat secara manual."
      );
    } finally {
      setSearching(false);
    }
  }

  function handlePickSearchResult(item: OsmSearchCandidate) {
    setSearchResults([]);
    mapRef.current?.flyTo({
      center: [item.longitude, item.latitude],
      zoom: 16,
    });
    if (mode === "picker") {
      onSelectRef.current?.({
        lat: item.latitude,
        lng: item.longitude,
      });
    }
  }

  return (
    <div className={fillHeight ? "flex h-full min-h-0 flex-col gap-2.5" : "space-y-3"}>
      {showSearch ? (
        <div className="relative shrink-0">
          <search>
            <div
              className="flex flex-col sm:flex-row gap-2"
              aria-label="Cari lokasi geografis melalui OpenStreetMap"
            >
              <label htmlFor="map-geo-search" className="visually-hidden">
                Cari jalan, kecamatan, atau kota di OpenStreetMap
              </label>
              <div className="relative flex-1">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
                />
                <input
                  id="map-geo-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleGeoSearch(e);
                    }
                  }}
                  placeholder="Cari jalan, persimpangan, atau kota (OpenStreetMap)..."
                  className="rw-input w-full pl-9 pr-3 text-xs sm:text-sm"
                />
              </div>
              <button
                type="button"
                onClick={handleGeoSearch}
                disabled={searching}
                className="min-h-[40px] rounded-xl border border-white/15 bg-white/10 px-4 text-xs sm:text-sm font-medium text-white hover:bg-white/20 disabled:opacity-50 cursor-pointer shrink-0"
              >
                {searching ? "Mencari di OSM..." : "Cari di OSM"}
              </button>
            </div>
          </search>

          {searchResults.length > 1 ? (
            <ul
              className={
                fillHeight
                  ? "absolute inset-x-0 top-full z-30 mt-1.5 max-h-48 overflow-y-auto divide-y divide-white/10 rounded-xl border border-white/15 glass-strong shadow-2xl text-xs"
                  : "mt-2 divide-y divide-white/10 rounded-xl border border-white/12 glass shadow-lg text-xs"
              }
            >
              {searchResults.map((cand, idx) => (
                <li key={`${cand.latitude}-${cand.longitude}-${idx}`}>
                  <button
                    type="button"
                    onClick={() => handlePickSearchResult(cand)}
                    className="flex w-full items-start gap-2 px-3.5 py-2.5 text-left hover:bg-white/[0.08] cursor-pointer"
                  >
                    <MapPin
                      className="h-3.5 w-3.5 text-[#ff8a8d] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span>
                      <strong className="text-white">
                        {cand.roadName || cand.municipality || "Lokasi"}
                      </strong>
                      <span className="block text-slate-400 line-clamp-1">
                        {cand.displayName}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {searchError ? (
        <p
          role="status"
          className="shrink-0 text-xs text-amber-200 bg-amber-300/10 border border-amber-300/25 rounded-xl px-3 py-2"
        >
          {searchError}
        </p>
      ) : null}

      <div
        className={
          fillHeight
            ? "relative flex-1 min-h-[180px] w-full overflow-hidden rounded-2xl border border-white/20 bg-[#0b1510] shadow-inner"
            : "relative w-full overflow-hidden rounded-2xl border border-white/20 bg-[#0b1510] shadow-inner"
        }
        style={fillHeight ? undefined : { minHeight: minHeightPx }}
      >
        <div
          ref={containerRef}
          className={fillHeight ? "h-full w-full" : `w-full ${heightClassName}`}
          style={fillHeight ? undefined : { minHeight: minHeightPx }}
          aria-label={
            mode === "picker"
              ? "Pemilih lokasi OpenStreetMap interaktif. Klik untuk menempatkan penanda bahaya."
              : "Peta bahaya jalan publik OpenStreetMap interaktif"
          }
        />

        {/* Pure OpenStreetMap Status Pill */}
        <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1.5 rounded-full border border-white/12 glass-strong px-3 py-1.5 text-[11px] font-medium text-slate-100 shadow-md backdrop-blur-sm">
          <Globe className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
          <span>OpenStreetMap · API Langsung</span>
        </div>

        {mode === "picker" && curatedLabel ? (
          <div className="absolute bottom-3 left-3 z-10 max-w-md rounded-xl border border-white/12 glass-strong px-3.5 py-2 text-xs shadow-md backdrop-blur-sm">
            <p className="font-mono text-[10px] uppercase tracking-wider text-emerald-300">
              DIKURASI DARI OPENSTREETMAP
              {curatedLabel.roadClass ? ` · ${curatedLabel.roadClass}` : ""}
            </p>
            <p className="mt-0.5 font-medium text-white line-clamp-1">
              {curatedLabel.roadName || curatedLabel.displayName}
            </p>
            {curatedLabel.municipality ? (
              <p className="text-[11px] text-slate-300">
                {[curatedLabel.subDistrict, curatedLabel.municipality]
                  .filter(Boolean)
                  .join(", ")}
              </p>
            ) : null}
          </div>
        ) : null}

        {tileError ? (
          <div className="absolute top-14 left-3 z-10 max-w-sm rounded-xl border border-amber-300/30 bg-amber-300/10 px-3 py-2 text-xs text-amber-200 shadow">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              Ubin OpenStreetMap sementara tidak dapat diakses
            </div>
            <p className="mt-0.5">
              Penanda insiden dan entri koordinat tetap aktif.
            </p>
          </div>
        ) : null}

        {mode === "view" ? (
          <div className="absolute bottom-3 left-3 z-10 flex flex-wrap items-center gap-2.5 rounded-full border border-white/12 glass-strong px-3.5 py-1.5 text-[11px] font-medium text-slate-100 shadow-md backdrop-blur-sm">
            {colorBy === "lifecycle" ? (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#dc2626]" />{" "}
                  Bahaya Dilaporkan
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#4f46e5]" />{" "}
                  Dieskalasi / Diproses
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#16a34a]" />{" "}
                  Diperbaiki / Diaudit
                </span>
              </>
            ) : (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#dc2626]" />{" "}
                  Kritis
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#ea580c]" />{" "}
                  Tinggi
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#d97706]" />{" "}
                  Sedang
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#2563eb]" />{" "}
                  Rendah
                </span>
              </>
            )}
          </div>
        ) : null}

        {activeIncident && mode === "view" ? (
          <div className="absolute bottom-3 right-3 z-10 w-[min(92vw,340px)] rounded-2xl border border-white/12 glass p-4 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-mono text-xs font-semibold text-slate-400">
                  {activeIncident.incidentNumber}
                </p>
                <h3 className="text-sm font-semibold text-white">
                  {DAMAGE_CATEGORY_LABELS[activeIncident.damageType]}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveIncident(null)}
                aria-label="Tutup pratinjau insiden"
                className="rounded-full px-2 py-1 text-xs text-slate-400 hover:bg-white/10 cursor-pointer"
              >
                Tutup
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-300 line-clamp-2">
              {activeIncident.locationDescription ||
                activeIncident.roadName ||
                `${activeIncident.latitude.toFixed(5)}, ${activeIncident.longitude.toFixed(5)}`}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
              <span className="rounded-full bg-white/[0.06] px-2 py-0.5 font-medium">
                {SEVERITY_LABELS[activeIncident.severity]}
              </span>
              <span className="rounded-full bg-white/[0.06] px-2 py-0.5 font-medium">
                {STATUS_LABELS[activeIncident.status]}
              </span>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <Link
                href={`/incidents/${activeIncident.incidentNumber}`}
                className="inline-flex flex-1 items-center justify-center rounded-full bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-[#ff5a5f]"
              >
                Periksa &amp; Lacak
              </Link>
              <a
                href={buildGoogleMapsLink(
                  activeIncident.latitude,
                  activeIncident.longitude
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-full border border-white/20 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/[0.08]"
              >
                Peta
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
