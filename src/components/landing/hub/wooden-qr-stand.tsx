"use client";

import {
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { ContactShadows, PerspectiveCamera } from "@react-three/drei";
import * as THREE from "three";
import QRCode from "qrcode";

/** Tiny separation so no two faces share exact coordinates (kills z-fighting). */
const EPS = 0.004;
const DEMO_QR_URL = "https://altatab.app/menu/altatab-demo/table/1";

const FRAME_W = 1.02;
const FRAME_H = 1.18;
const RAIL = 0.088;
const DEPTH = 0.058;
const INNER_W = FRAME_W - RAIL * 2;
const INNER_H = FRAME_H - RAIL * 2;

let sharedWood: THREE.CanvasTexture | null = null;

function getWoodTexture() {
  if (typeof document === "undefined") return null;
  if (sharedWood) return sharedWood;

  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  // Lighter mid-wood base so it reads on dark UI
  ctx.fillStyle = "#8a5a38";
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 90; i++) {
    const x = (i / 90) * size + Math.sin(i * 0.7) * 4;
    const alpha = 0.045 + (i % 5) * 0.014;
    ctx.strokeStyle = `rgba(42, 24, 14, ${alpha})`;
    ctx.lineWidth = 1.2 + (i % 3) * 0.6;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    for (let y = 0; y <= size; y += 8) {
      ctx.lineTo(x + Math.sin(y * 0.04 + i) * 3.5, y);
    }
    ctx.stroke();
  }

  for (let i = 0; i < 36; i++) {
    const x = Math.random() * size;
    ctx.strokeStyle = `rgba(160, 110, 70, ${0.06 + Math.random() * 0.07})`;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + (Math.random() - 0.5) * 10, size);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  sharedWood = tex;
  return tex;
}

function useWoodMap(repeatX: number, repeatY: number) {
  const map = useMemo(() => {
    const base = getWoodTexture();
    if (!base) return null;
    const cloned = base.clone();
    cloned.wrapS = THREE.RepeatWrapping;
    cloned.wrapT = THREE.RepeatWrapping;
    cloned.repeat.set(repeatX, repeatY);
    cloned.needsUpdate = true;
    return cloned;
  }, [repeatX, repeatY]);

  useEffect(() => {
    return () => {
      map?.dispose();
    };
  }, [map]);

  return map;
}

function WoodBeam({
  args,
  position,
  rotation,
  repeatX,
  repeatY,
}: {
  args: [number, number, number];
  position: [number, number, number];
  rotation?: [number, number, number];
  repeatX: number;
  repeatY: number;
}) {
  const map = useWoodMap(repeatX, repeatY);

  return (
    <mesh castShadow receiveShadow position={position} rotation={rotation}>
      <boxGeometry args={args} />
      <meshStandardMaterial
        map={map ?? undefined}
        color={map ? "#e0c2a0" : "#9a6540"}
        roughness={0.78}
        metalness={0.02}
        envMapIntensity={0.2}
      />
    </mesh>
  );
}

function useQrCardTexture() {
  const [map, setMap] = useState<THREE.CanvasTexture | null>(null);

  useEffect(() => {
    let cancelled = false;
    const canvas = document.createElement("canvas");
    canvas.width = 768;
    canvas.height = 960;
    const ctx = canvas.getContext("2d")!;

    (async () => {
      ctx.fillStyle = "#F3EEE4";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const qrSize = 480;
      const qrDataUrl = await QRCode.toDataURL(DEMO_QR_URL, {
        width: qrSize,
        margin: 1,
        color: { dark: "#111111", light: "#F3EEE4" },
        errorCorrectionLevel: "M",
      });

      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = reject;
        img.src = qrDataUrl;
      });
      if (cancelled) return;

      const qx = (canvas.width - qrSize) / 2;
      const qy = 96;
      ctx.drawImage(img, qx, qy, qrSize, qrSize);

      ctx.fillStyle = "#16120f";
      ctx.font = "600 64px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("AltaTab", canvas.width / 2, qy + qrSize + 88);

      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      tex.needsUpdate = true;
      setMap(tex);
    })().catch(() => {
      if (cancelled) return;
      ctx.fillStyle = "#16120f";
      ctx.font = "600 64px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("AltaTab", canvas.width / 2, canvas.height / 2);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      setMap(tex);
    });

    return () => {
      cancelled = true;
      setMap((prev) => {
        prev?.dispose();
        return null;
      });
    };
  }, []);

  return map;
}

function FrontFrame() {
  const halfW = FRAME_W / 2;
  const halfH = FRAME_H / 2;

  return (
    <group>
      <WoodBeam
        args={[RAIL, FRAME_H, DEPTH]}
        position={[-(halfW - RAIL / 2), 0, 0]}
        repeatX={0.35}
        repeatY={2.2}
      />
      <WoodBeam
        args={[RAIL, FRAME_H, DEPTH]}
        position={[halfW - RAIL / 2 + EPS, 0, 0]}
        repeatX={0.35}
        repeatY={2.2}
      />
      <WoodBeam
        args={[INNER_W - EPS * 2, RAIL, DEPTH]}
        position={[0, halfH - RAIL / 2, EPS]}
        repeatX={2.0}
        repeatY={0.35}
      />
      <WoodBeam
        args={[INNER_W - EPS * 2, RAIL, DEPTH]}
        position={[0, -(halfH - RAIL / 2), EPS]}
        repeatX={2.0}
        repeatY={0.35}
      />
    </group>
  );
}

function BackSupport() {
  const lean = 0.42;
  const legH = FRAME_H * 0.98;
  const legDepth = DEPTH * 0.92;

  return (
    <group position={[0, -0.02, -lean]}>
      <WoodBeam
        args={[RAIL * 0.95, legH, legDepth]}
        position={[-(FRAME_W / 2 - RAIL / 2), 0.01, 0]}
        rotation={[0.38, 0, 0]}
        repeatX={0.3}
        repeatY={2.0}
      />
      <WoodBeam
        args={[RAIL * 0.95, legH, legDepth]}
        position={[FRAME_W / 2 - RAIL / 2 + EPS, 0.01, EPS]}
        rotation={[0.38, 0, 0]}
        repeatX={0.3}
        repeatY={2.0}
      />
      <WoodBeam
        args={[INNER_W * 0.92, RAIL * 0.7, DEPTH * 0.7]}
        position={[0, FRAME_H * 0.42, 0.12]}
        rotation={[0.38, 0, 0]}
        repeatX={1.6}
        repeatY={0.28}
      />
    </group>
  );
}

function QrSign() {
  const map = useQrCardTexture();
  // Recessed in the frame pocket — clear of rail front/back faces
  const cardZ = -DEPTH * 0.12;
  const cardW = INNER_W - 0.02;
  const cardH = INNER_H - 0.02;

  return (
    <mesh castShadow={false} receiveShadow position={[0, 0, cardZ]} renderOrder={2}>
      <planeGeometry args={[cardW, cardH]} />
      <meshStandardMaterial
        map={map ?? undefined}
        color={map ? "#ffffff" : "#F3EEE4"}
        roughness={0.95}
        metalness={0}
        side={THREE.FrontSide}
        depthWrite
        polygonOffset
        polygonOffsetFactor={-2}
        polygonOffsetUnits={-2}
      />
    </mesh>
  );
}

function StandModel() {
  return (
    <group position={[0, -0.12, 0]} rotation={[0.04, -0.38, 0]} scale={1.0}>
      <group rotation={[-0.08, 0, 0]} position={[0, 0, 0.14]}>
        <FrontFrame />
        <QrSign />
      </group>
      <BackSupport />
    </group>
  );
}

function StudioLights() {
  const { gl } = useThree();

  useLayoutEffect(() => {
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFSoftShadowMap;
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 1.2;
  }, [gl]);

  return (
    <>
      <ambientLight intensity={0.72} color="#f5ebe0" />
      <hemisphereLight args={["#ffeeda", "#3a281c", 0.85]} position={[0, 2, 0]} />
      <directionalLight
        castShadow
        position={[2.2, 3.4, 2.8]}
        intensity={1.25}
        color="#fff6ea"
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.025}
        shadow-camera-near={0.5}
        shadow-camera-far={12}
        shadow-camera-left={-3}
        shadow-camera-right={3}
        shadow-camera-top={3}
        shadow-camera-bottom={-3}
      />
      <directionalLight
        position={[-2.4, 1.8, -1.4]}
        intensity={0.7}
        color="#e0c8a8"
      />
      <directionalLight
        position={[1.6, 0.9, -2.2]}
        intensity={0.55}
        color="#f0dcc0"
      />
      <directionalLight
        position={[0.1, 0.5, 3.4]}
        intensity={0.45}
        color="#fffaf3"
      />
    </>
  );
}

function FramedCamera() {
  const ref = useRef<THREE.PerspectiveCamera>(null);

  useLayoutEffect(() => {
    const cam = ref.current;
    if (!cam) return;
    cam.position.set(0.7, 0.08, 3.35);
    cam.lookAt(0, -0.05, 0);
    cam.updateProjectionMatrix();
  }, []);

  return (
    <PerspectiveCamera
      ref={ref}
      makeDefault
      position={[0.7, 0.08, 3.35]}
      fov={30}
      near={0.1}
      far={40}
    />
  );
}

function Scene() {
  return (
    <>
      <FramedCamera />
      <StudioLights />
      <StandModel />
      <ContactShadows
        position={[0, -0.85, 0]}
        opacity={0.4}
        scale={5}
        blur={2.6}
        far={3}
        resolution={512}
        color="#0a0705"
      />
    </>
  );
}

export function WoodenQrStand({ className }: { className?: string }) {
  return (
    <div className={className} aria-hidden>
      <Canvas
        dpr={[1, 1.75]}
        gl={{
          antialias: true,
          alpha: true,
          powerPreference: "high-performance",
        }}
        style={{ width: "100%", height: "100%", background: "transparent" }}
      >
        <Suspense fallback={null}>
          <Scene />
        </Suspense>
      </Canvas>
    </div>
  );
}
