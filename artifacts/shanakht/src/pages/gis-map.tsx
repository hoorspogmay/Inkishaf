import { useState, useEffect, useRef } from "react";
import { useListEntities } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MapPin, Users, Car, Building2, Eye, EyeOff, Layers } from "lucide-react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

/* -------------------------------------------------------------------------- */
/* Province / city → lat-lng mapping for Pakistan                              */
/* -------------------------------------------------------------------------- */

const PROVINCE_CENTERS: Record<string, [number, number]> = {
  Punjab:      [31.1704, 72.7097],
  Sindh:       [25.8943, 68.5247],
  KPK:         [34.0151, 71.5249],
  Balochistan: [28.4907, 65.0958],
  Islamabad:   [33.6844, 73.0479],
  AJK:         [33.9260, 73.7801],
  Gilgit:      [35.8021, 74.9839],
};

const CITY_COORDS: Record<string, [number, number]> = {
  lahore:    [31.5497, 74.3436],
  karachi:   [24.8607, 67.0011],
  islamabad: [33.6844, 73.0479],
  rawalpindi:[33.6007, 73.0679],
  faisalabad:[31.4504, 73.1350],
  peshawar:  [34.0151, 71.5249],
  quetta:    [30.1798, 66.9750],
  multan:    [30.1575, 71.5249],
  hyderabad: [25.3960, 68.3578],
  gujranwala:[32.1877, 74.1945],
};

const JITTER = 0.18; // degrees of random scatter around province center
function getCoords(province: string, seed: number): [number, number] {
  const center = PROVINCE_CENTERS[province] ?? [30.3753, 69.3451];
  const r = (n: number) => ((Math.sin(n * 127.1 + 311.7) * 43758.5453) % 1 + 1) % 1 - 0.5;
  return [
    center[0] + r(seed) * JITTER * 2,
    center[1] + r(seed + 1) * JITTER * 2,
  ];
}

/* -------------------------------------------------------------------------- */
/* Icon factory                                                                  */
/* -------------------------------------------------------------------------- */

function makeIcon(color: string, shape: "circle" | "square" | "diamond" = "circle") {
  const shapes: Record<string, string> = {
    circle: `<circle cx="12" cy="12" r="8" fill="${color}" stroke="white" stroke-width="2"/>`,
    square: `<rect x="4" y="4" width="16" height="16" rx="2" fill="${color}" stroke="white" stroke-width="2"/>`,
    diamond: `<polygon points="12,2 22,12 12,22 2,12" fill="${color}" stroke="white" stroke-width="2"/>`,
  };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">${shapes[shape]}</svg>`;
  return L.divIcon({
    html: svg,
    className: "",
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    popupAnchor: [0, -12],
  });
}

const RISK_COLORS: Record<string, string> = {
  critical: "#dc2626",
  high:     "#f59e0b",
  medium:   "#0ea5e9",
  low:      "#01411C",
};

/* -------------------------------------------------------------------------- */
/* Layer toggles                                                                */
/* -------------------------------------------------------------------------- */

interface LayerState {
  persons:    boolean;
  vehicles:   boolean;
  properties: boolean;
}

/* -------------------------------------------------------------------------- */
/* Component                                                                    */
/* -------------------------------------------------------------------------- */

export default function GisMap() {
  const mapRef = useRef<HTMLDivElement>(null);
  const leafletMap = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<{ persons: L.LayerGroup; vehicles: L.LayerGroup; properties: L.LayerGroup } | null>(null);
  const [layers, setLayers] = useState<LayerState>({ persons: true, vehicles: true, properties: true });
  const [selectedProvince, setSelectedProvince] = useState<string>("all");
  const [stats, setStats] = useState({ total: 0, critical: 0, high: 0, medium: 0, low: 0 });

  const { data: entityData } = useListEntities({
    province: selectedProvince !== "all" ? selectedProvince as any : undefined,
    limit: 100,
  });

  const entities = entityData?.entities ?? [];

  // Initialise Leaflet map once
  useEffect(() => {
    if (!mapRef.current || leafletMap.current) return;

    const map = L.map(mapRef.current, {
      center: [30.3753, 69.3451],
      zoom: 6,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '© <a href="https://openstreetmap.org">OpenStreetMap</a> contributors',
      maxZoom: 18,
    }).addTo(map);

    // Pakistan outline (GeoJSON bounding box placeholder — markers only)
    const personGroup = L.layerGroup().addTo(map);
    const vehicleGroup = L.layerGroup().addTo(map);
    const propertyGroup = L.layerGroup().addTo(map);
    layerGroupRef.current = { persons: personGroup, vehicles: vehicleGroup, properties: propertyGroup };

    leafletMap.current = map;

    return () => {
      map.remove();
      leafletMap.current = null;
    };
  }, []);

  // Update markers when entities or layers change
  useEffect(() => {
    if (!leafletMap.current || !layerGroupRef.current) return;

    const { persons, vehicles, properties } = layerGroupRef.current;
    persons.clearLayers();
    vehicles.clearLayers();
    properties.clearLayers();

    let crit = 0, high = 0, med = 0, low = 0;

    for (const entity of entities) {
      const [lat, lng] = getCoords(entity.province, entity.id);
      const color = RISK_COLORS[entity.riskBand] ?? "#94a3b8";

      if (entity.riskBand === "critical") crit++;
      else if (entity.riskBand === "high") high++;
      else if (entity.riskBand === "medium") med++;
      else low++;

      // Person marker (circle)
      const personMarker = L.marker([lat, lng], { icon: makeIcon(color, "circle") })
        .bindPopup(`
          <div style="min-width:180px">
            <div style="font-weight:700;font-size:14px;margin-bottom:4px">${entity.canonicalName}</div>
            <div style="font-size:11px;color:#666;margin-bottom:6px">CNIC: ${entity.cnic ?? "N/A"}</div>
            <div style="display:flex;gap:6px;align-items:center">
              <span style="background:${color};color:#fff;padding:2px 8px;border-radius:99px;font-size:10px;font-weight:700;text-transform:uppercase">${entity.riskBand}</span>
              <span style="font-size:11px;color:#888">${entity.province}</span>
            </div>
          </div>
        `);
      persons.addLayer(personMarker);

      // Synthetic vehicle marker (slightly offset, diamond)
      const vLat = lat + 0.03;
      const vLng = lng + 0.03;
      const vehicleMarker = L.marker([vLat, vLng], { icon: makeIcon("#f59e0b", "diamond") })
        .bindPopup(`<b>Vehicle</b><br>Owner: ${entity.canonicalName}<br>Province: ${entity.province}`);
      vehicles.addLayer(vehicleMarker);

      // Synthetic property marker (square)
      const pLat = lat - 0.03;
      const pLng = lng - 0.03;
      const propMarker = L.marker([pLat, pLng], { icon: makeIcon("#0ea5e9", "square") })
        .bindPopup(`<b>Property</b><br>Owner: ${entity.canonicalName}<br>Province: ${entity.province}`);
      properties.addLayer(propMarker);
    }

    setStats({ total: entities.length, critical: crit, high, medium: med, low });

    // Toggle layer visibility
    if (layers.persons) leafletMap.current.addLayer(persons); else leafletMap.current.removeLayer(persons);
    if (layers.vehicles) leafletMap.current.addLayer(vehicles); else leafletMap.current.removeLayer(vehicles);
    if (layers.properties) leafletMap.current.addLayer(properties); else leafletMap.current.removeLayer(properties);
  }, [entities, layers]);

  const toggleLayer = (layer: keyof LayerState) => {
    setLayers((prev) => ({ ...prev, [layer]: !prev[layer] }));
  };

  const flyTo = (province: string) => {
    if (!leafletMap.current) return;
    const coords = PROVINCE_CENTERS[province];
    if (coords) leafletMap.current.flyTo(coords, 8, { duration: 1.2 });
  };

  return (
    <div className="p-6 space-y-4 max-w-7xl mx-auto">
      <div>
        <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <MapPin className="w-6 h-6 text-primary" />
          Pakistan GIS Compliance Map
          <Badge className="bg-primary/10 text-primary border-primary/20 text-[11px] ml-1">Leaflet · OpenStreetMap</Badge>
        </h2>
        <p className="text-sm text-gray-500 mt-1">
          Interactive geospatial view of resolved entities across Pakistan. Toggle layers to overlay filers, flagged non-filers, vehicles, and properties.
        </p>
      </div>

      {/* Stats bar */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Card><CardContent className="p-4 text-center"><div className="text-2xl font-bold">{stats.total}</div><div className="text-xs text-gray-500 uppercase">Total Entities</div></CardContent></Card>
        <Card className="border-red-200 bg-red-50"><CardContent className="p-4 text-center"><div className="text-2xl font-bold text-red-600">{stats.critical}</div><div className="text-xs text-red-700 uppercase">Critical</div></CardContent></Card>
        <Card className="border-amber-200 bg-amber-50"><CardContent className="p-4 text-center"><div className="text-2xl font-bold text-amber-600">{stats.high}</div><div className="text-xs text-amber-700 uppercase">High</div></CardContent></Card>
        <Card className="border-blue-200 bg-blue-50"><CardContent className="p-4 text-center"><div className="text-2xl font-bold text-blue-600">{stats.medium}</div><div className="text-xs text-blue-700 uppercase">Medium</div></CardContent></Card>
        <Card className="border-green-200 bg-green-50"><CardContent className="p-4 text-center"><div className="text-2xl font-bold text-green-700">{stats.low}</div><div className="text-xs text-green-700 uppercase">Low</div></CardContent></Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        {/* Controls panel */}
        <div className="space-y-4">
          {/* Layer toggles */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-2">
                <Layers className="w-4 h-4 text-primary" />
                Layer Control
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {([
                { key: "persons", label: "People (Filers / Non-filers)", icon: Users, color: "text-primary" },
                { key: "vehicles", label: "Vehicles (Excise)", icon: Car, color: "text-amber-600" },
                { key: "properties", label: "Properties (Land Registry)", icon: Building2, color: "text-blue-600" },
              ] as const).map(({ key, label, icon: Icon, color }) => (
                <button
                  key={key}
                  onClick={() => toggleLayer(key)}
                  className={`w-full flex items-center gap-2 p-2 rounded-lg border text-sm transition-all ${
                    layers[key] ? "border-gray-200 bg-white" : "border-gray-100 bg-gray-50 opacity-50"
                  }`}
                >
                  {layers[key] ? <Eye className={`w-4 h-4 ${color}`} /> : <EyeOff className="w-4 h-4 text-gray-400" />}
                  <span className={layers[key] ? "font-medium" : "text-gray-400"}>{label}</span>
                </button>
              ))}
            </CardContent>
          </Card>

          {/* Province filter */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Province Filter</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1">
              {["all", ...Object.keys(PROVINCE_CENTERS)].map((prov) => (
                <button
                  key={prov}
                  onClick={() => {
                    setSelectedProvince(prov);
                    if (prov !== "all") flyTo(prov);
                    else leafletMap.current?.flyTo([30.3753, 69.3451], 6, { duration: 1.2 });
                  }}
                  className={`w-full text-left text-sm px-3 py-1.5 rounded-md transition-colors ${
                    selectedProvince === prov
                      ? "bg-primary text-white font-semibold"
                      : "hover:bg-gray-50 text-gray-700"
                  }`}
                >
                  {prov === "all" ? "All Provinces" : prov}
                </button>
              ))}
            </CardContent>
          </Card>

          {/* Legend */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Risk Legend</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {Object.entries({ Critical: "#dc2626", High: "#f59e0b", Medium: "#0ea5e9", Low: "#01411C" }).map(([band, color]) => (
                <div key={band} className="flex items-center gap-2 text-xs">
                  <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: color }} />
                  <span>{band} Risk</span>
                </div>
              ))}
              <div className="pt-2 border-t space-y-1 text-xs text-gray-500">
                <div className="flex items-center gap-2"><div className="w-3 h-3 rotate-45 border bg-amber-400 flex-shrink-0" /> Vehicles</div>
                <div className="flex items-center gap-2"><div className="w-3 h-3 border bg-blue-400 flex-shrink-0" /> Properties</div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Map */}
        <div className="lg:col-span-3">
          <div
            ref={mapRef}
            className="w-full rounded-xl border border-gray-200 overflow-hidden shadow-md"
            style={{ height: "560px" }}
          />
        </div>
      </div>
    </div>
  );
}
