import { useEffect, useRef, useState } from "react";
import { useGetGraphIntelligence } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Box, RotateCcw, ZoomIn, ZoomOut, Info } from "lucide-react";
import * as THREE from "three";

/* -------------------------------------------------------------------------- */
/* 3D force-directed graph using Three.js + WebGL                              */
/* -------------------------------------------------------------------------- */

const RISK_COLORS: Record<string, number> = {
  critical: 0xdc2626,
  high: 0xf59e0b,
  medium: 0x0ea5e9,
  low: 0x01411C,
};

const COMMUNITY_PALETTE = [
  0x01411C, 0x0ea5e9, 0xf59e0b, 0x8b5cf6,
  0xdc2626, 0x14b8a6, 0xec4899, 0x6366f1,
];

function getRiskBand(score: number): "low" | "medium" | "high" | "critical" {
  if (score < 25) return "low";
  if (score < 50) return "medium";
  if (score < 75) return "high";
  return "critical";
}

export default function Graph3D() {
  const canvasRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const frameRef = useRef<number>(0);
  const isDragging = useRef(false);
  const lastMouse = useRef({ x: 0, y: 0 });
  const rotation = useRef({ x: 0.3, y: 0 });
  const zoomLevel = useRef(6);
  const [hoveredNode, setHoveredNode] = useState<{ name: string; score: number; community: number } | null>(null);
  const [stats, setStats] = useState({ nodes: 0, edges: 0, communities: 0 });
  const [colorMode, setColorMode] = useState<"community" | "risk">("community");

  const { data: intel } = useGetGraphIntelligence();

  useEffect(() => {
    if (!canvasRef.current || !intel) return;

    const container = canvasRef.current;
    const W = container.clientWidth;
    const H = container.clientHeight;

    // Scene setup
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f1117);
    sceneRef.current = scene;

    // Camera
    const camera = new THREE.PerspectiveCamera(60, W / H, 0.1, 1000);
    camera.position.z = zoomLevel.current;
    cameraRef.current = camera;

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(W, H);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Lighting
    scene.add(new THREE.AmbientLight(0xffffff, 0.6));
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
    dirLight.position.set(5, 5, 5);
    scene.add(dirLight);

    // Grid helper (subtle)
    const grid = new THREE.GridHelper(10, 20, 0x222233, 0x111122);
    grid.position.y = -2.5;
    scene.add(grid);

    // Build nodes from graph intelligence data
    const nodes = intel.nodes.slice(0, 80); // cap for performance
    const edges = intel.edges.slice(0, 200);

    setStats({ nodes: nodes.length, edges: edges.length, communities: intel.communities.length });

    // Map node id → index
    const nodeIndex = new Map<number, number>();
    nodes.forEach((n, i) => nodeIndex.set(n.id, i));

    // 3D positions (use embedding 2d + z from risk score spread)
    const positions: THREE.Vector3[] = nodes.map((n, i) => {
      const angle = (i / nodes.length) * Math.PI * 2;
      const radius = 1.5 + (n.community % 4) * 0.8;
      return new THREE.Vector3(
        n.embedding2d.x * 3,
        n.embedding2d.y * 3,
        Math.sin(angle + n.community) * 1.5,
      );
    });

    // Draw edges (line segments)
    const edgeGeo = new THREE.BufferGeometry();
    const edgeVerts: number[] = [];
    for (const e of edges) {
      const si = nodeIndex.get(e.source);
      const ti = nodeIndex.get(e.target);
      if (si === undefined || ti === undefined) continue;
      const s = positions[si], t = positions[ti];
      edgeVerts.push(s.x, s.y, s.z, t.x, t.y, t.z);
    }
    edgeGeo.setAttribute("position", new THREE.Float32BufferAttribute(edgeVerts, 3));
    const edgeMat = new THREE.LineBasicMaterial({ color: 0x334155, transparent: true, opacity: 0.4 });
    scene.add(new THREE.LineSegments(edgeGeo, edgeMat));

    // Draw nodes (spheres)
    const sphereMeshes: THREE.Mesh[] = [];
    const sphereGeo = new THREE.SphereGeometry(0.06, 10, 10);
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const band = getRiskBand(n.propagatedScore);
      const color = colorMode === "community"
        ? COMMUNITY_PALETTE[n.community % COMMUNITY_PALETTE.length]
        : RISK_COLORS[band];
      const mat = new THREE.MeshPhongMaterial({ color, transparent: true, opacity: 0.9, shininess: 80 });
      const mesh = new THREE.Mesh(sphereGeo, mat);
      mesh.position.copy(positions[i]);
      mesh.scale.setScalar(0.8 + n.propagatedScore / 120);
      (mesh as any).userData = { name: n.name, score: n.propagatedScore, community: n.community };
      sphereMeshes.push(mesh);
      scene.add(mesh);
    }

    // Raycaster for hover
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();

    const handleMouseMove = (e: MouseEvent) => {
      if (isDragging.current) {
        const dx = e.clientX - lastMouse.current.x;
        const dy = e.clientY - lastMouse.current.y;
        rotation.current.y += dx * 0.005;
        rotation.current.x += dy * 0.005;
        lastMouse.current = { x: e.clientX, y: e.clientY };
      }
      // Hover detection
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouse, camera);
      const hits = raycaster.intersectObjects(sphereMeshes);
      if (hits.length > 0) {
        setHoveredNode((hits[0].object as any).userData);
      } else {
        setHoveredNode(null);
      }
    };

    const handleMouseDown = (e: MouseEvent) => {
      isDragging.current = true;
      lastMouse.current = { x: e.clientX, y: e.clientY };
    };

    const handleMouseUp = () => { isDragging.current = false; };
    const handleWheel = (e: WheelEvent) => {
      zoomLevel.current = Math.max(3, Math.min(15, zoomLevel.current + e.deltaY * 0.01));
    };

    renderer.domElement.addEventListener("mousemove", handleMouseMove);
    renderer.domElement.addEventListener("mousedown", handleMouseDown);
    renderer.domElement.addEventListener("mouseup", handleMouseUp);
    renderer.domElement.addEventListener("wheel", handleWheel, { passive: true });

    // Animation loop
    const pivot = new THREE.Object3D();
    scene.add(pivot);
    sphereMeshes.forEach((m) => pivot.add(m));
    scene.children
      .filter((c) => c instanceof THREE.LineSegments)
      .forEach((l) => pivot.add(l));

    const animate = () => {
      frameRef.current = requestAnimationFrame(animate);
      pivot.rotation.x = rotation.current.x;
      pivot.rotation.y += 0.003;
      if (!isDragging.current) rotation.current.y += 0.003;
      camera.position.z = zoomLevel.current;
      renderer.render(scene, camera);
    };
    animate();

    // Resize handler
    const handleResize = () => {
      const w = container.clientWidth, h = container.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    window.addEventListener("resize", handleResize);

    return () => {
      cancelAnimationFrame(frameRef.current);
      renderer.domElement.removeEventListener("mousemove", handleMouseMove);
      renderer.domElement.removeEventListener("mousedown", handleMouseDown);
      renderer.domElement.removeEventListener("mouseup", handleMouseUp);
      renderer.domElement.removeEventListener("wheel", handleWheel);
      window.removeEventListener("resize", handleResize);
      renderer.dispose();
      if (container.contains(renderer.domElement)) container.removeChild(renderer.domElement);
    };
  }, [intel, colorMode]);

  const resetView = () => {
    rotation.current = { x: 0.3, y: 0 };
    zoomLevel.current = 6;
  };

  return (
    <div className="p-6 space-y-4 max-w-7xl mx-auto">
      <div>
        <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Box className="w-6 h-6 text-primary" />
          3D Interactive Knowledge Graph
          <Badge className="bg-primary/10 text-primary border-primary/20 text-[11px] ml-1">WebGL · Three.js</Badge>
        </h2>
        <p className="text-sm text-gray-500 mt-1">
          Zoomable, rotatable 3D graph — drag to rotate, scroll to zoom. Nodes sized by propagated risk score.
        </p>
      </div>

      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex gap-2">
          <Button
            size="sm"
            variant={colorMode === "community" ? "default" : "outline"}
            onClick={() => setColorMode("community")}
          >
            Color by Community
          </Button>
          <Button
            size="sm"
            variant={colorMode === "risk" ? "default" : "outline"}
            onClick={() => setColorMode("risk")}
          >
            Color by Risk
          </Button>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => { zoomLevel.current = Math.max(3, zoomLevel.current - 1); }}>
            <ZoomIn className="w-4 h-4" />
          </Button>
          <Button size="sm" variant="outline" onClick={() => { zoomLevel.current = Math.min(15, zoomLevel.current + 1); }}>
            <ZoomOut className="w-4 h-4" />
          </Button>
          <Button size="sm" variant="outline" onClick={resetView}>
            <RotateCcw className="w-4 h-4 mr-1" /> Reset
          </Button>
        </div>

        <div className="flex items-center gap-3 ml-auto text-xs text-gray-500">
          <span><span className="font-bold text-gray-700">{stats.nodes}</span> nodes</span>
          <span><span className="font-bold text-gray-700">{stats.edges}</span> edges</span>
          <span><span className="font-bold text-gray-700">{stats.communities}</span> communities</span>
        </div>
      </div>

      <div className="relative rounded-xl overflow-hidden border border-gray-800 shadow-2xl" style={{ height: "560px" }}>
        <div ref={canvasRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

        {/* Overlay: hover tooltip */}
        {hoveredNode && (
          <div className="absolute top-4 right-4 bg-black/80 text-white rounded-lg p-3 text-xs backdrop-blur-sm border border-white/10 min-w-[160px]">
            <div className="font-bold text-sm mb-1">{hoveredNode.name}</div>
            <div>Risk Score: <span className={`font-bold ${hoveredNode.score >= 75 ? "text-red-400" : hoveredNode.score >= 50 ? "text-amber-400" : "text-green-400"}`}>{hoveredNode.score}</span></div>
            <div>Community: <span className="font-bold">{hoveredNode.community}</span></div>
          </div>
        )}

        {/* Controls hint */}
        {!intel && (
          <div className="absolute inset-0 flex items-center justify-center text-white/40 text-sm">
            Loading graph data...
          </div>
        )}

        <div className="absolute bottom-4 left-4 flex items-center gap-1.5 bg-black/60 text-white/60 text-[11px] px-2.5 py-1.5 rounded-full backdrop-blur-sm">
          <Info className="w-3 h-3" />
          Drag to rotate · Scroll to zoom
        </div>
      </div>

      {/* Legend */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {colorMode === "risk" ? (
          Object.entries({ Critical: "#dc2626", High: "#f59e0b", Medium: "#0ea5e9", Low: "#01411C" }).map(([band, color]) => (
            <Card key={band}>
              <CardContent className="p-3 flex items-center gap-2">
                <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: color }} />
                <span className="text-xs font-medium">{band} Risk</span>
              </CardContent>
            </Card>
          ))
        ) : (
          COMMUNITY_PALETTE.slice(0, 4).map((color, i) => (
            <Card key={i}>
              <CardContent className="p-3 flex items-center gap-2">
                <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: `#${color.toString(16).padStart(6, "0")}` }} />
                <span className="text-xs font-medium">Community {i}</span>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
