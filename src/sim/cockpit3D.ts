import * as THREE from 'three';
import { AircraftSpec, FlightTelemetry } from '../types/sim';

export interface CockpitRig {
  group: THREE.Group;
  cabinGroup: THREE.Group;
  setStyle: (spec: AircraftSpec) => void;
  update: (t: FlightTelemetry, pitchIn: number, rollIn: number, dt: number, spec: AircraftSpec) => void;
  dispose: () => void;
}

/**
 * Real 3D Glass Cockpit & Passenger Cabin Interior Rig (Three.js)
 * Renders live CanvasTexture PFD (Artificial Horizon + Speed/Alt tapes),
 * Navigation Display (ND), EICAS Engine Monitor, articulated Yoke / Stick,
 * moving Throttle Quadrant levers, Overhead Switch Panel, and Fighter Holographic HUD.
 */
export function buildCockpit3D(): CockpitRig {
  const group = new THREE.Group();
  group.visible = false;
  const cabinGroup = new THREE.Group();
  cabinGroup.visible = false;

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // High-quality matte aviation leather / powder-coated aluminum materials
  const dashMat = track(new THREE.MeshStandardMaterial({ color: 0x161b21, roughness: 0.78, metalness: 0.18 }));
  const bezelMat = track(new THREE.MeshStandardMaterial({ color: 0x262e36, roughness: 0.48, metalness: 0.55 }));
  const pillarMat = track(new THREE.MeshStandardMaterial({ color: 0x101418, roughness: 0.68, metalness: 0.25 }));
  const metalMat = track(new THREE.MeshStandardMaterial({ color: 0x606b75, roughness: 0.3, metalness: 0.85 }));
  const leatherMat = track(new THREE.MeshStandardMaterial({ color: 0x1e242a, roughness: 0.88, metalness: 0.05 }));
  const accentLedGreen = track(new THREE.MeshBasicMaterial({ color: 0x22e58b }));
  const accentLedAmber = track(new THREE.MeshBasicMaterial({ color: 0xf59e0b }));

  // ==================== 1. WINDSHIELD FRAME & GLARE SHIELD ====================
  // Curved forward glareshield lip (positioned around eye level y=0, z=-1.0)
  const glare = new THREE.Mesh(track(new THREE.BoxGeometry(2.6, 0.14, 0.55)), dashMat);
  glare.position.set(0, -0.34, -0.82);
  group.add(glare);

  // Main angled instrument dashboard backing
  const panel = new THREE.Mesh(track(new THREE.BoxGeometry(2.55, 0.56, 0.24)), bezelMat);
  panel.position.set(0, -0.62, -0.92);
  panel.rotation.x = -0.18;
  group.add(panel);

  // Lower knee bolster
  const lower = new THREE.Mesh(track(new THREE.BoxGeometry(2.55, 0.45, 0.4)), pillarMat);
  lower.position.set(0, -0.95, -0.85);
  group.add(lower);

  // Side windshield pillars (realistic cockpit enclosure)
  [-1.08, 1.08].forEach((px) => {
    const p = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 1.25, 0.14)), pillarMat);
    p.position.set(px, 0.12, -0.82);
    p.rotation.z = px < 0 ? -0.18 : 0.18;
    group.add(p);
  });

  // Top canopy arch & overhead MCP panel
  const topFrame = new THREE.Mesh(track(new THREE.BoxGeometry(2.25, 0.18, 0.45)), pillarMat);
  topFrame.position.set(0, 0.64, -0.66);
  topFrame.rotation.x = 0.28;
  group.add(topFrame);

  // Glowing overhead switch buttons
  for (let i = -4; i <= 4; i++) {
    const sw = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.06, 0.03, 0.03)),
      i % 3 === 0 ? accentLedAmber : accentLedGreen
    );
    sw.position.set(i * 0.12, 0.56, -0.56);
    group.add(sw);
  }

  // Center windshield mullion pillar (visible on airliners)
  const centerStrut = new THREE.Mesh(track(new THREE.BoxGeometry(0.055, 1.05, 0.09)), pillarMat);
  centerStrut.position.set(0, 0.16, -0.92);
  centerStrut.rotation.x = 0.18;
  group.add(centerStrut);

  // Fighter holographic green combiner HUD glass (shown strictly on military jets!)
  const hudGlassGroup = new THREE.Group();
  const hudGlass = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.36, 0.28)),
    track(
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    )
  );
  hudGlass.position.set(0, 0.02, -0.78);
  hudGlassGroup.add(hudGlass);

  const hudCanvas = document.createElement('canvas');
  hudCanvas.width = 256;
  hudCanvas.height = 256;
  const hudCtx = hudCanvas.getContext('2d')!;
  const hudTex = track(new THREE.CanvasTexture(hudCanvas));
  hudTex.colorSpace = THREE.SRGBColorSpace;
  const hudOverlay = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.36, 0.28)),
    track(
      new THREE.MeshBasicMaterial({
        map: hudTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    )
  );
  hudOverlay.position.set(0, 0.02, -0.775);
  hudGlassGroup.add(hudOverlay);
  hudGlassGroup.visible = false;
  group.add(hudGlassGroup);

  // ==================== 2. LIVE GLASS COCKPIT SCREENS (PFD / ND / EICAS) ====================
  const pfdCanvas = document.createElement('canvas');
  pfdCanvas.width = 320;
  pfdCanvas.height = 280;
  const pfdCtx = pfdCanvas.getContext('2d')!;
  const pfdTex = track(new THREE.CanvasTexture(pfdCanvas));
  pfdTex.colorSpace = THREE.SRGBColorSpace;

  const pfdMesh = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.46, 0.38)),
    track(new THREE.MeshBasicMaterial({ map: pfdTex }))
  );
  pfdMesh.position.set(-0.32, -0.56, -0.785);
  pfdMesh.rotation.x = -0.18;
  group.add(pfdMesh);

  const ndCanvas = document.createElement('canvas');
  ndCanvas.width = 320;
  ndCanvas.height = 280;
  const ndCtx = ndCanvas.getContext('2d')!;
  const ndTex = track(new THREE.CanvasTexture(ndCanvas));
  ndTex.colorSpace = THREE.SRGBColorSpace;

  const ndMesh = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.46, 0.38)),
    track(new THREE.MeshBasicMaterial({ map: ndTex }))
  );
  ndMesh.position.set(0.2, -0.56, -0.785);
  ndMesh.rotation.x = -0.18;
  group.add(ndMesh);

  const eicasCanvas = document.createElement('canvas');
  eicasCanvas.width = 256;
  eicasCanvas.height = 256;
  const eicasCtx = eicasCanvas.getContext('2d')!;
  const eicasTex = track(new THREE.CanvasTexture(eicasCanvas));
  eicasTex.colorSpace = THREE.SRGBColorSpace;

  const eicasMesh = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.32, 0.32)),
    track(new THREE.MeshBasicMaterial({ map: eicasTex }))
  );
  eicasMesh.position.set(0.65, -0.56, -0.785);
  eicasMesh.rotation.x = -0.18;
  group.add(eicasMesh);

  // ==================== 3. ARTICULATED CONTROL YOKE & THROTTLE QUADRANT ====================
  const yokePivot = new THREE.Group();
  yokePivot.position.set(-0.32, -0.72, -0.52);
  const column = new THREE.Mesh(track(new THREE.CylinderGeometry(0.025, 0.03, 0.38, 10)), metalMat);
  column.rotation.x = 0.25;
  yokePivot.add(column);

  const yokeBar = new THREE.Group();
  yokeBar.position.set(0, 0.14, 0.05);
  const hub = new THREE.Mesh(track(new THREE.BoxGeometry(0.34, 0.045, 0.045)), leatherMat);
  yokeBar.add(hub);
  [-0.16, 0.16].forEach((gx) => {
    const horn = new THREE.Mesh(track(new THREE.CylinderGeometry(0.022, 0.022, 0.22, 10)), leatherMat);
    horn.position.set(gx, 0.09, 0);
    horn.rotation.z = gx < 0 ? 0.14 : -0.14;
    yokeBar.add(horn);
  });
  yokePivot.add(yokeBar);
  group.add(yokePivot);

  // Pedestal Throttle Quadrant
  const pedestal = new THREE.Mesh(track(new THREE.BoxGeometry(0.36, 0.28, 0.42)), dashMat);
  pedestal.position.set(0.18, -0.84, -0.58);
  group.add(pedestal);

  const thrLeverPivot = new THREE.Group();
  thrLeverPivot.position.set(0.18, -0.72, -0.58);
  [-0.045, 0.045].forEach((lx) => {
    const arm = new THREE.Mesh(track(new THREE.BoxGeometry(0.018, 0.18, 0.022)), metalMat);
    arm.position.set(lx, 0.09, 0);
    thrLeverPivot.add(arm);
    const knob = new THREE.Mesh(track(new THREE.CylinderGeometry(0.022, 0.022, 0.06, 10)), leatherMat);
    knob.rotation.z = Math.PI / 2;
    knob.position.set(lx, 0.18, 0);
    thrLeverPivot.add(knob);
  });
  group.add(thrLeverPivot);

  // ==================== 4. SCULPTED PASSENGER WINDOW SEAT CABIN ====================
  const wallMat = track(new THREE.MeshStandardMaterial({ color: 0xd8dcde, roughness: 0.55, metalness: 0.08 }));
  const shadeMat = track(new THREE.MeshStandardMaterial({ color: 0x1e252c, roughness: 0.85 }));

  // Wall with authentic rounded oval window cutout using Shape + hole!
  const cabinWallShape = new THREE.Shape();
  cabinWallShape.moveTo(-1.4, -0.9);
  cabinWallShape.lineTo(1.4, -0.9);
  cabinWallShape.lineTo(1.4, 0.9);
  cabinWallShape.lineTo(-1.4, 0.9);
  cabinWallShape.closePath();

  const winHole = new THREE.Path();
  winHole.absellipse(0, 0.04, 0.34, 0.46, 0, Math.PI * 2, false, 0);
  cabinWallShape.holes.push(winHole);

  const cabinWallGeo = track(
    new THREE.ExtrudeGeometry(cabinWallShape, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.025, bevelSegments: 3 })
  );
  const cabinWall = new THREE.Mesh(cabinWallGeo, wallMat);
  cabinWall.position.set(0, 0, -0.62);
  cabinGroup.add(cabinWall);

  // Inner dark window rubber gasket ring
  const gasket = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.39, 0.024, 10, 32)),
    shadeMat
  );
  gasket.scale.set(0.92, 1.2, 1.0);
  gasket.position.set(0, 0.04, -0.51);
  cabinGroup.add(gasket);

  // Seat armrest edge in foreground
  const armrest = new THREE.Mesh(track(new THREE.BoxGeometry(0.55, 0.12, 0.5)), shadeMat);
  armrest.position.set(-0.62, -0.58, -0.25);
  cabinGroup.add(armrest);

  let isMilitary = false;
  let lastDraw = 0;

  const setStyle = (spec: AircraftSpec) => {
    isMilitary = spec.category === 'military';
    hudGlassGroup.visible = isMilitary;
    centerStrut.visible = !isMilitary;
    yokePivot.visible = spec.category !== 'military';
    bezelMat.color.setHex(isMilitary ? 0x1d2321 : spec.category === 'training' ? 0x26292d : 0x242c34);
  };

  const drawPfd = (t: FlightTelemetry) => {
    const w = 320;
    const h = 280;
    pfdCtx.fillStyle = '#070c11';
    pfdCtx.fillRect(0, 0, w, h);

    // Attitude sphere
    pfdCtx.save();
    pfdCtx.beginPath();
    pfdCtx.rect(58, 28, 204, 198);
    pfdCtx.clip();
    pfdCtx.translate(160, 127);
    pfdCtx.rotate((-t.rollDeg * Math.PI) / 180);
    const pOff = Math.max(-85, Math.min(85, t.pitchDeg * 3.1));
    pfdCtx.translate(0, pOff);
    pfdCtx.fillStyle = '#1864a6';
    pfdCtx.fillRect(-180, -240, 360, 240);
    pfdCtx.fillStyle = '#6c4923';
    pfdCtx.fillRect(-180, 0, 360, 240);
    pfdCtx.strokeStyle = '#ffffff';
    pfdCtx.lineWidth = 2.5;
    pfdCtx.beginPath();
    pfdCtx.moveTo(-160, 0);
    pfdCtx.lineTo(160, 0);
    pfdCtx.stroke();
    pfdCtx.lineWidth = 1.5;
    for (let deg = -20; deg <= 20; deg += 5) {
      if (deg === 0) continue;
      const py = -deg * 3.1;
      const len = deg % 10 === 0 ? 34 : 18;
      pfdCtx.beginPath();
      pfdCtx.moveTo(-len, py);
      pfdCtx.lineTo(len, py);
      pfdCtx.stroke();
    }
    pfdCtx.restore();

    // Aircraft flight director chevron
    pfdCtx.strokeStyle = '#fbbf24';
    pfdCtx.lineWidth = 3;
    pfdCtx.beginPath();
    pfdCtx.moveTo(126, 127);
    pfdCtx.lineTo(148, 127);
    pfdCtx.lineTo(160, 136);
    pfdCtx.lineTo(172, 127);
    pfdCtx.lineTo(194, 127);
    pfdCtx.stroke();

    // Airspeed box
    pfdCtx.fillStyle = '#111820';
    pfdCtx.fillRect(6, 28, 48, 198);
    pfdCtx.fillStyle = '#0f172a';
    pfdCtx.strokeStyle = '#e2e8f0';
    pfdCtx.lineWidth = 1.5;
    pfdCtx.fillRect(4, 114, 52, 26);
    pfdCtx.strokeRect(4, 114, 52, 26);
    pfdCtx.fillStyle = '#34d399';
    pfdCtx.font = 'bold 16px monospace';
    pfdCtx.textAlign = 'right';
    pfdCtx.fillText(`${Math.round(t.airspeedKts)}`, 51, 133);

    // Altitude box
    pfdCtx.fillStyle = '#111820';
    pfdCtx.fillRect(266, 28, 48, 198);
    pfdCtx.fillStyle = '#0f172a';
    pfdCtx.fillRect(262, 114, 54, 26);
    pfdCtx.strokeRect(262, 114, 54, 26);
    pfdCtx.fillStyle = '#34d399';
    pfdCtx.font = 'bold 13px monospace';
    pfdCtx.textAlign = 'left';
    pfdCtx.fillText(`${Math.round(t.altitudeFt)}`, 266, 132);

    // Heading tape
    pfdCtx.fillStyle = '#111820';
    pfdCtx.fillRect(58, 236, 204, 34);
    pfdCtx.fillStyle = '#f8fafc';
    pfdCtx.font = 'bold 18px monospace';
    pfdCtx.textAlign = 'center';
    pfdCtx.fillText(`HDG ${String(Math.round(t.headingDeg) % 360).padStart(3, '0')}°`, 160, 260);
    pfdCtx.fillStyle = '#38bdf8';
    pfdCtx.font = 'bold 12px monospace';
    pfdCtx.fillText(`VSI ${t.verticalSpeedFpm > 0 ? '+' : ''}${Math.round(t.verticalSpeedFpm)}`, 160, 18);

    pfdTex.needsUpdate = true;
  };

  const drawNd = (t: FlightTelemetry) => {
    const w = 320;
    const h = 280;
    ndCtx.fillStyle = '#070c11';
    ndCtx.fillRect(0, 0, w, h);

    // Compass rose
    ndCtx.strokeStyle = '#334155';
    ndCtx.lineWidth = 2;
    ndCtx.beginPath();
    ndCtx.arc(160, 182, 128, Math.PI, 0);
    ndCtx.stroke();

    ndCtx.strokeStyle = '#1e293b';
    ndCtx.lineWidth = 1.5;
    ndCtx.beginPath();
    ndCtx.arc(160, 182, 68, Math.PI, 0);
    ndCtx.stroke();

    // Active magenta route line to destination
    const rel = ((t.destBearingDeg - t.headingDeg + 540) % 360) - 180;
    const rad = (rel * Math.PI) / 180;
    ndCtx.strokeStyle = '#e879f9';
    ndCtx.lineWidth = 2.5;
    ndCtx.beginPath();
    ndCtx.moveTo(160, 182);
    ndCtx.lineTo(160 + Math.sin(rad) * 124, 182 - Math.cos(rad) * 124);
    ndCtx.stroke();

    // Ownship symbol
    ndCtx.strokeStyle = '#facc15';
    ndCtx.lineWidth = 2.5;
    ndCtx.beginPath();
    ndCtx.moveTo(160, 170);
    ndCtx.lineTo(160, 198);
    ndCtx.moveTo(146, 182);
    ndCtx.lineTo(174, 182);
    ndCtx.stroke();

    ndCtx.fillStyle = '#34d399';
    ndCtx.font = 'bold 14px monospace';
    ndCtx.textAlign = 'left';
    ndCtx.fillText(`DEST ${t.destIcao}`, 14, 24);
    ndCtx.fillStyle = '#cbd5e1';
    ndCtx.fillText(`${(t.destDistKm * 0.54).toFixed(1)} NM`, 14, 44);
    ndCtx.textAlign = 'right';
    ndCtx.fillText(`GS ${Math.round(t.groundSpeedKts)} KT`, 306, 24);
    ndCtx.fillText(`WND ${Math.round(t.windSpeedKts)} KT`, 306, 44);

    ndCtx.fillStyle = '#f1f5f9';
    ndCtx.font = 'bold 14px monospace';
    ndCtx.textAlign = 'center';
    ndCtx.fillText(`TRK ${String(Math.round(t.headingDeg) % 360).padStart(3, '0')}°`, 160, 260);

    ndTex.needsUpdate = true;
  };

  const drawEicas = (t: FlightTelemetry, spec: AircraftSpec) => {
    eicasCtx.fillStyle = '#070c11';
    eicasCtx.fillRect(0, 0, 256, 256);

    const drawGauge = (cx: number, cy: number, pct: number, label: string, col: string) => {
      eicasCtx.strokeStyle = '#334155';
      eicasCtx.lineWidth = 7;
      eicasCtx.beginPath();
      eicasCtx.arc(cx, cy, 40, Math.PI * 0.75, Math.PI * 2.15);
      eicasCtx.stroke();

      eicasCtx.strokeStyle = col;
      eicasCtx.lineWidth = 7;
      eicasCtx.beginPath();
      eicasCtx.arc(cx, cy, 40, Math.PI * 0.75, Math.PI * 0.75 + (pct / 100) * Math.PI * 1.4);
      eicasCtx.stroke();

      eicasCtx.fillStyle = '#f8fafc';
      eicasCtx.font = 'bold 20px monospace';
      eicasCtx.textAlign = 'center';
      eicasCtx.fillText(`${Math.round(pct)}`, cx, cy + 8);
      eicasCtx.fillStyle = '#94a3b8';
      eicasCtx.font = '12px monospace';
      eicasCtx.fillText(label, cx, cy + 32);
    };

    drawGauge(70, 74, t.engineN1, 'N1 %', t.engineN1 > 92 ? '#f59e0b' : '#34d399');
    drawGauge(186, 74, t.fuelPct, 'FUEL %', t.fuelPct < 15 ? '#ef4444' : '#38bdf8');

    eicasCtx.fillStyle = '#94a3b8';
    eicasCtx.font = '13px monospace';
    eicasCtx.textAlign = 'left';
    eicasCtx.fillText(`AIRCRAFT: ${spec.shortName}`, 18, 160);
    eicasCtx.fillStyle = t.gearDown ? '#34d399' : '#94a3b8';
    eicasCtx.fillText(`GEAR:  ${t.gearDown ? 'DOWN LOCKED' : 'UP RETRACTED'}`, 18, 184);
    eicasCtx.fillStyle = t.flaps > 0 ? '#facc15' : '#94a3b8';
    eicasCtx.fillText(`FLAPS: ${t.flaps * 10}° (${t.flaps}/3)`, 18, 208);
    eicasCtx.fillStyle = t.brakesOn ? '#f87171' : '#94a3b8';
    eicasCtx.fillText(`BRAKE: ${t.brakesOn ? 'SET' : 'RELEASED'}`, 18, 232);

    eicasTex.needsUpdate = true;
  };

  const drawFighterHud = (t: FlightTelemetry) => {
    hudCtx.clearRect(0, 0, 256, 256);
    hudCtx.strokeStyle = '#34ff9a';
    hudCtx.fillStyle = '#34ff9a';
    hudCtx.lineWidth = 2;

    // Velocity vector reticle
    hudCtx.beginPath();
    hudCtx.arc(128, 128, 10, 0, Math.PI * 2);
    hudCtx.moveTo(106, 128);
    hudCtx.lineTo(118, 128);
    hudCtx.moveTo(138, 128);
    hudCtx.lineTo(150, 128);
    hudCtx.moveTo(128, 118);
    hudCtx.lineTo(128, 106);
    hudCtx.stroke();

    // Pitch ladder bars
    hudCtx.save();
    hudCtx.translate(128, 128);
    hudCtx.rotate((-t.rollDeg * Math.PI) / 180);
    hudCtx.translate(0, Math.max(-45, Math.min(45, t.pitchDeg * 2)));
    hudCtx.beginPath();
    hudCtx.moveTo(-58, 0);
    hudCtx.lineTo(-22, 0);
    hudCtx.moveTo(22, 0);
    hudCtx.lineTo(58, 0);
    hudCtx.stroke();
    hudCtx.restore();

    hudCtx.font = 'bold 16px monospace';
    hudCtx.textAlign = 'left';
    hudCtx.fillText(`${Math.round(t.airspeedKts)}`, 10, 134);
    hudCtx.textAlign = 'right';
    hudCtx.fillText(`${Math.round(t.altitudeFt)}`, 246, 134);
    hudCtx.textAlign = 'center';
    hudCtx.fillText(`${String(Math.round(t.headingDeg) % 360).padStart(3, '0')}`, 128, 28);
    hudCtx.fillText(`G ${t.gForce.toFixed(1)}`, 36, 232);
    hudCtx.fillText(`M ${t.mach.toFixed(2)}`, 212, 232);

    hudTex.needsUpdate = true;
  };

  const update = (t: FlightTelemetry, pitchIn: number, rollIn: number, dt: number, spec: AircraftSpec) => {
    // Animate yoke/stick & throttle smoothly
    yokeBar.rotation.z += (-rollIn * 0.65 - yokeBar.rotation.z) * Math.min(1, dt * 10);
    yokePivot.rotation.x += (-pitchIn * 0.22 - yokePivot.rotation.x) * Math.min(1, dt * 10);
    thrLeverPivot.rotation.x += ((-0.45 + t.throttle * 0.9) - thrLeverPivot.rotation.x) * Math.min(1, dt * 10);

    // Redraw displays at ~15 Hz for buttery performance
    const now = performance.now();
    if (now - lastDraw > 65) {
      lastDraw = now;
      drawPfd(t);
      drawNd(t);
      drawEicas(t, spec);
      if (isMilitary) drawFighterHud(t);
    }
  };

  return {
    group,
    cabinGroup,
    setStyle,
    update,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
