import * as THREE from 'three';

export interface ProceduralTextureSet {
  floorColor: THREE.CanvasTexture;
  metalGrain: THREE.CanvasTexture;
  castMetalBump: THREE.CanvasTexture;
  paintFlakeBump: THREE.CanvasTexture;
  rotorBrush: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  tireTread: THREE.CanvasTexture;
  tireBump: THREE.CanvasTexture;
  grilleMesh: THREE.CanvasTexture;
  dashCluster: THREE.CanvasTexture;
  batteryLabel: THREE.CanvasTexture;
  ecmLabel: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Workshop bay epoxy concrete floor with safety yellow service bay stripes & lift markings
  const floorCanvas = document.createElement('canvas');
  floorCanvas.width = 1024;
  floorCanvas.height = 1024;
  const fctx = floorCanvas.getContext('2d')!;
  fctx.fillStyle = '#161d27';
  fctx.fillRect(0, 0, 1024, 1024);

  // Concrete epoxy micro-speckle
  for (let i = 0; i < 9000; i++) {
    const x = (i * 73) % 1024;
    const y = (i * 197 + Math.floor(i / 14) * 31) % 1024;
    fctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.09)';
    fctx.fillRect(x, y, 2, 2);
  }

  // Tile seams
  fctx.strokeStyle = 'rgba(148, 163, 184, 0.07)';
  fctx.lineWidth = 2;
  for (let p = 0; p <= 1024; p += 128) {
    fctx.beginPath();
    fctx.moveTo(p, 0);
    fctx.lineTo(p, 1024);
    fctx.stroke();
    fctx.beginPath();
    fctx.moveTo(0, p);
    fctx.lineTo(1024, p);
    fctx.stroke();
  }

  // Safety yellow workshop bay outline
  fctx.strokeStyle = '#eab308';
  fctx.lineWidth = 10;
  fctx.strokeRect(110, 110, 804, 804);

  // Center vehicle alignment guide
  fctx.strokeStyle = 'rgba(234, 179, 8, 0.22)';
  fctx.setLineDash([20, 16]);
  fctx.lineWidth = 4;
  fctx.beginPath();
  fctx.moveTo(512, 160);
  fctx.lineTo(512, 864);
  fctx.stroke();
  fctx.setLineDash([]);

  // Bay hazard stripes along entrance
  fctx.fillStyle = 'rgba(234, 179, 8, 0.78)';
  for (let x = 130; x < 880; x += 48) {
    fctx.fillRect(x, 886, 26, 12);
  }

  // Bay number stencil
  fctx.fillStyle = 'rgba(148, 163, 184, 0.26)';
  fctx.font = 'bold 54px sans-serif';
  fctx.fillText('BAY 01', 142, 186);
  fctx.font = 'bold 20px sans-serif';
  fctx.fillText('DIAGNOSTIC & EMS LAB', 142, 214);

  const floorColor = new THREE.CanvasTexture(floorCanvas);
  floorColor.colorSpace = THREE.SRGBColorSpace;
  floorColor.anisotropy = maxAnisotropy;

  // 2. Machined metal grain for engine block/head
  const metalCanvas = document.createElement('canvas');
  metalCanvas.width = 256;
  metalCanvas.height = 256;
  const mctx = metalCanvas.getContext('2d')!;
  mctx.fillStyle = '#aeb8c4';
  mctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    mctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.09)';
    mctx.fillRect(0, y, 256, 1);
  }
  const metalGrain = new THREE.CanvasTexture(metalCanvas);
  metalGrain.colorSpace = THREE.SRGBColorSpace;
  metalGrain.wrapS = THREE.RepeatWrapping;
  metalGrain.wrapT = THREE.RepeatWrapping;
  metalGrain.repeat.set(3, 3);
  metalGrain.anisotropy = maxAnisotropy;

  // 2b. Sand-cast metal micro-bump (linear NoColorSpace)
  const castCanvas = document.createElement('canvas');
  castCanvas.width = 256;
  castCanvas.height = 256;
  const cctx = castCanvas.getContext('2d')!;
  cctx.fillStyle = '#808080';
  cctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4500; i++) {
    const x = (i * 53) % 256;
    const y = (i * 131 + Math.floor(i / 9) * 19) % 256;
    cctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.16)';
    cctx.fillRect(x, y, 2, 2);
  }
  const castMetalBump = new THREE.CanvasTexture(castCanvas);
  castMetalBump.colorSpace = THREE.NoColorSpace;
  castMetalBump.wrapS = THREE.RepeatWrapping;
  castMetalBump.wrapT = THREE.RepeatWrapping;
  castMetalBump.repeat.set(4, 4);

  // 2c. Ultra-fine metallic paint flake bump (NoColorSpace) for deep automotive clearcoat
  const flakeCanvas = document.createElement('canvas');
  flakeCanvas.width = 256;
  flakeCanvas.height = 256;
  const flctx = flakeCanvas.getContext('2d')!;
  flctx.fillStyle = '#808080';
  flctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6500; i++) {
    const x = (i * 89 + (i % 13) * 7) % 256;
    const y = (i * 173 + Math.floor(i / 11) * 23) % 256;
    flctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)';
    flctx.fillRect(x, y, 1, 1);
  }
  const paintFlakeBump = new THREE.CanvasTexture(flakeCanvas);
  paintFlakeBump.colorSpace = THREE.NoColorSpace;
  paintFlakeBump.wrapS = THREE.RepeatWrapping;
  paintFlakeBump.wrapT = THREE.RepeatWrapping;
  paintFlakeBump.repeat.set(10, 10);

  // 3. Radial machined & cross-drilled brake rotor pattern
  const rotorCanvas = document.createElement('canvas');
  rotorCanvas.width = 512;
  rotorCanvas.height = 512;
  const rctx = rotorCanvas.getContext('2d')!;
  rctx.fillStyle = '#a6b0bc';
  rctx.fillRect(0, 0, 512, 512);
  // Concentric swept lathe rings
  for (let r = 64; r < 248; r += 3) {
    rctx.beginPath();
    rctx.arc(256, 256, r, 0, Math.PI * 2);
    rctx.strokeStyle = r % 6 === 0 ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.15)';
    rctx.lineWidth = 1.4;
    rctx.stroke();
  }
  // Inner rotor hat dark shadow ring
  rctx.fillStyle = '#2b3340';
  rctx.beginPath();
  rctx.arc(256, 256, 108, 0, Math.PI * 2);
  rctx.fill();
  // Cross-drilled ventilation holes & cooling slots
  for (let a = 0; a < 12; a++) {
    const baseAng = (a / 12) * Math.PI * 2;
    for (let step = 0; step < 4; step++) {
      const rr = 132 + step * 28;
      const ang = baseAng + step * 0.08;
      rctx.fillStyle = '#181e29';
      rctx.beginPath();
      rctx.arc(256 + Math.cos(ang) * rr, 256 + Math.sin(ang) * rr, 5.5, 0, Math.PI * 2);
      rctx.fill();
    }
    if (a % 2 === 0) {
      rctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
      rctx.lineWidth = 4;
      rctx.beginPath();
      rctx.moveTo(256 + Math.cos(baseAng + 0.16) * 124, 256 + Math.sin(baseAng + 0.16) * 124);
      rctx.lineTo(256 + Math.cos(baseAng + 0.34) * 234, 256 + Math.sin(baseAng + 0.34) * 234);
      rctx.stroke();
    }
  }
  const rotorBrush = new THREE.CanvasTexture(rotorCanvas);
  rotorBrush.colorSpace = THREE.SRGBColorSpace;
  rotorBrush.anisotropy = maxAnisotropy;

  // 4. Soft radial contact shadow under car
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 512;
  shadowCanvas.height = 512;
  const sctx = shadowCanvas.getContext('2d')!;
  const grad = sctx.createRadialGradient(256, 256, 40, 256, 256, 250);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.78)');
  grad.addColorStop(0.65, 'rgba(0, 0, 0, 0.38)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 512, 512);
  const contactShadow = new THREE.CanvasTexture(shadowCanvas);

  // 5. Realistic directional performance tire tread + matching bump map
  const tireCanvas = document.createElement('canvas');
  tireCanvas.width = 512;
  tireCanvas.height = 512;
  const tctx = tireCanvas.getContext('2d')!;
  tctx.fillStyle = '#15181e';
  tctx.fillRect(0, 0, 512, 512);

  const tireBumpCanvas = document.createElement('canvas');
  tireBumpCanvas.width = 512;
  tireBumpCanvas.height = 512;
  const tbctx = tireBumpCanvas.getContext('2d')!;
  tbctx.fillStyle = '#d8d8d8';
  tbctx.fillRect(0, 0, 512, 512);

  // Circumferential rain grooves along U (around wheel circumference)
  [148, 224, 288, 364].forEach((gy) => {
    tctx.fillStyle = '#080a0d';
    tctx.fillRect(0, gy - 8, 512, 16);
    tbctx.fillStyle = '#181818';
    tbctx.fillRect(0, gy - 8, 512, 16);
  });

  // Directional shoulder tread lugs & inner sipes
  for (let x = 0; x < 512; x += 64) {
    tctx.fillStyle = '#07090c';
    tbctx.fillStyle = '#1e1e1e';
    // Left shoulder
    tctx.fillRect(x, 22, 22, 112);
    tbctx.fillRect(x, 22, 22, 112);
    // Right shoulder
    tctx.fillRect((x + 32) % 512, 378, 22, 112);
    tbctx.fillRect((x + 32) % 512, 378, 22, 112);
    // Inner blocks
    tctx.fillRect((x + 16) % 512, 166, 18, 48);
    tbctx.fillRect((x + 16) % 512, 166, 18, 48);
    tctx.fillRect((x + 44) % 512, 298, 18, 48);
    tbctx.fillRect((x + 44) % 512, 298, 18, 48);
  }
  const tireTread = new THREE.CanvasTexture(tireCanvas);
  tireTread.colorSpace = THREE.SRGBColorSpace;
  tireTread.wrapS = THREE.RepeatWrapping;
  tireTread.wrapT = THREE.RepeatWrapping;
  tireTread.repeat.set(8, 1);
  tireTread.anisotropy = maxAnisotropy;

  const tireBump = new THREE.CanvasTexture(tireBumpCanvas);
  tireBump.colorSpace = THREE.NoColorSpace;
  tireBump.wrapS = THREE.RepeatWrapping;
  tireBump.wrapT = THREE.RepeatWrapping;
  tireBump.repeat.set(8, 1);
  tireBump.anisotropy = maxAnisotropy;

  // 6. Hexagonal honeycomb front grille mesh
  const grilleCanvas = document.createElement('canvas');
  grilleCanvas.width = 256;
  grilleCanvas.height = 256;
  const gctx = grilleCanvas.getContext('2d')!;
  gctx.fillStyle = '#090d14';
  gctx.fillRect(0, 0, 256, 256);
  gctx.strokeStyle = '#334155';
  gctx.lineWidth = 3;
  const rHex = 14;
  const dx = rHex * 1.732;
  const dy = rHex * 1.5;
  for (let row = -1; row < 20; row++) {
    for (let col = -1; col < 18; col++) {
      const cx = col * dx + (row % 2 === 0 ? 0 : dx * 0.5);
      const cy = row * dy;
      gctx.beginPath();
      for (let v = 0; v < 6; v++) {
        const ang = (v / 6) * Math.PI * 2 + Math.PI / 6;
        const px = cx + Math.cos(ang) * (rHex - 1.5);
        const py = cy + Math.sin(ang) * (rHex - 1.5);
        if (v === 0) gctx.moveTo(px, py);
        else gctx.lineTo(px, py);
      }
      gctx.closePath();
      gctx.stroke();
    }
  }
  const grilleMesh = new THREE.CanvasTexture(grilleCanvas);
  grilleMesh.colorSpace = THREE.SRGBColorSpace;
  grilleMesh.wrapS = THREE.RepeatWrapping;
  grilleMesh.wrapT = THREE.RepeatWrapping;
  grilleMesh.repeat.set(3.5, 1.3);
  grilleMesh.anisotropy = maxAnisotropy;

  // 7. Cockpit Digital/Analog Instrument Cluster Gauge Face
  const dashCanvas = document.createElement('canvas');
  dashCanvas.width = 512;
  dashCanvas.height = 192;
  const dctx = dashCanvas.getContext('2d')!;
  dctx.fillStyle = '#060c18';
  dctx.fillRect(0, 0, 512, 192);
  // Left Tachometer dial
  dctx.strokeStyle = '#38bdf8';
  dctx.lineWidth = 4;
  dctx.beginPath();
  dctx.arc(112, 102, 70, Math.PI * 0.75, Math.PI * 2.25);
  dctx.stroke();
  // Redline zone
  dctx.strokeStyle = '#ef4444';
  dctx.lineWidth = 6;
  dctx.beginPath();
  dctx.arc(112, 102, 70, Math.PI * 1.9, Math.PI * 2.25);
  dctx.stroke();
  dctx.fillStyle = '#e2e8f0';
  dctx.font = 'bold 20px monospace';
  dctx.fillText('RPM', 92, 138);
  // Center telemetry readout
  dctx.strokeStyle = '#1e293b';
  dctx.lineWidth = 2;
  dctx.strokeRect(202, 28, 108, 136);
  dctx.fillStyle = '#22d3ee';
  dctx.font = 'bold 16px monospace';
  dctx.fillText('AUTOFIX', 218, 56);
  dctx.fillStyle = '#10b981';
  dctx.font = 'bold 18px monospace';
  dctx.fillText('12.6V', 226, 92);
  dctx.fillStyle = '#f59e0b';
  dctx.font = 'bold 14px monospace';
  dctx.fillText('90°C OK', 222, 122);
  // Right Speedometer dial
  dctx.strokeStyle = '#38bdf8';
  dctx.lineWidth = 4;
  dctx.beginPath();
  dctx.arc(400, 102, 70, Math.PI * 0.75, Math.PI * 2.25);
  dctx.stroke();
  dctx.fillStyle = '#e2e8f0';
  dctx.font = 'bold 20px monospace';
  dctx.fillText('KM/H', 376, 138);

  const dashCluster = new THREE.CanvasTexture(dashCanvas);
  dashCluster.colorSpace = THREE.SRGBColorSpace;
  dashCluster.anisotropy = maxAnisotropy;

  // 8. 12V Battery Top Technical Label
  const batCanvas = document.createElement('canvas');
  batCanvas.width = 256;
  batCanvas.height = 256;
  const bctx = batCanvas.getContext('2d')!;
  bctx.fillStyle = '#111827';
  bctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#0284c7';
  bctx.fillRect(16, 22, 224, 52);
  bctx.fillStyle = '#ffffff';
  bctx.font = 'bold 24px sans-serif';
  bctx.fillText('AGM 12V 62Ah', 28, 56);
  bctx.fillStyle = '#94a3b8';
  bctx.font = 'bold 18px monospace';
  bctx.fillText('540 CCA  DIN H6', 32, 112);
  bctx.fillStyle = '#ef4444';
  bctx.fillRect(190, 180, 44, 44);
  bctx.fillStyle = '#ffffff';
  bctx.font = 'bold 34px sans-serif';
  bctx.fillText('+', 202, 214);
  bctx.fillStyle = '#334155';
  bctx.fillRect(22, 180, 44, 44);
  bctx.fillStyle = '#ffffff';
  bctx.fillText('-', 37, 212);
  const batteryLabel = new THREE.CanvasTexture(batCanvas);
  batteryLabel.colorSpace = THREE.SRGBColorSpace;
  batteryLabel.anisotropy = maxAnisotropy;

  // 9. ECM Control Unit Plate
  const ecmCanvas = document.createElement('canvas');
  ecmCanvas.width = 256;
  ecmCanvas.height = 256;
  const ectx = ecmCanvas.getContext('2d')!;
  ectx.fillStyle = '#cbd5e1';
  ectx.fillRect(0, 0, 256, 256);
  ectx.strokeStyle = '#334155';
  ectx.lineWidth = 6;
  ectx.strokeRect(12, 12, 232, 232);
  ectx.fillStyle = '#0f172a';
  ectx.font = 'bold 22px monospace';
  ectx.fillText('EMS MOTRONIC', 36, 62);
  ectx.font = '16px monospace';
  ectx.fillText('1.6L DOHC 16V', 36, 98);
  ectx.fillText('PINOUT 32-WAY', 36, 128);
  ectx.fillStyle = '#0284c7';
  ectx.fillRect(36, 152, 184, 34);
  ectx.fillStyle = '#ffffff';
  ectx.font = 'bold 16px monospace';
  ectx.fillText('5V REF / CAN-BUS', 48, 175);
  const ecmLabel = new THREE.CanvasTexture(ecmCanvas);
  ecmLabel.colorSpace = THREE.SRGBColorSpace;
  ecmLabel.anisotropy = maxAnisotropy;

  return {
    floorColor,
    metalGrain,
    castMetalBump,
    paintFlakeBump,
    rotorBrush,
    contactShadow,
    tireTread,
    tireBump,
    grilleMesh,
    dashCluster,
    batteryLabel,
    ecmLabel,
    dispose: () => {
      floorColor.dispose();
      metalGrain.dispose();
      castMetalBump.dispose();
      paintFlakeBump.dispose();
      rotorBrush.dispose();
      contactShadow.dispose();
      tireTread.dispose();
      tireBump.dispose();
      grilleMesh.dispose();
      dashCluster.dispose();
      batteryLabel.dispose();
      ecmLabel.dispose();
    },
  };
}
