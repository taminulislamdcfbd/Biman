import * as THREE from 'three';
import { AircraftSpec } from '../types/sim';
import { createFuselageSkinTexture } from './textures';

export interface AircraftModelRig {
  root: THREE.Group;
  gearGroup: THREE.Group;
  propellers: THREE.Object3D[];
  flapsLeft?: THREE.Mesh;
  flapsRight?: THREE.Mesh;
  elevator?: THREE.Mesh;
  rudder?: THREE.Mesh;
  afterburners: THREE.Mesh[];
  strobeLights: THREE.Mesh[];
  dispose: () => void;
}

/**
 * Generates composite, realistic multi-part 3D aircraft models for all 14 aircraft.
 * Forward nose points along -Z in local aircraft space (matching Three.js flight frame).
 */
export function buildAircraftModel(spec: AircraftSpec): AircraftModelRig {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const skinTex = track(
    createFuselageSkinTexture(
      spec.primaryColor,
      spec.secondaryColor,
      spec.accentColor,
      spec.category === 'military',
      8
    )
  );

  // Calibrated automotive/aerospace clearcoat PBR materials
  const bodyMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: skinTex,
      roughness: spec.category === 'military' ? 0.56 : 0.24,
      metalness: spec.category === 'military' ? 0.48 : 0.28,
      clearcoat: spec.category === 'military' ? 0.15 : 0.72,
      clearcoatRoughness: 0.18,
    })
  );
  const secondaryMat = track(
    new THREE.MeshStandardMaterial({
      color: spec.secondaryColor,
      roughness: spec.category === 'military' ? 0.6 : 0.3,
      metalness: 0.32,
    })
  );
  const accentMat = track(
    new THREE.MeshStandardMaterial({
      color: spec.accentColor,
      roughness: 0.35,
      metalness: 0.18,
    })
  );
  const tailMat = track(
    new THREE.MeshStandardMaterial({
      color: spec.tailColor,
      roughness: 0.36,
      metalness: 0.2,
    })
  );
  const wingMat = track(
    new THREE.MeshStandardMaterial({
      color: spec.wingColor,
      roughness: 0.38,
      metalness: 0.28,
    })
  );
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x0e1a24,
      roughness: 0.08,
      metalness: 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      reflectivity: 0.9,
    })
  );
  const metalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x4b5563,
      roughness: 0.32,
      metalness: 0.85,
    })
  );
  const tireMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1a1c1e,
      roughness: 0.88,
      metalness: 0.05,
    })
  );

  const L = spec.length;
  const W = spec.wingspan;
  const R = spec.fuselageRadius;

  // 1. Sculpted aerodynamic fuselage via LatheGeometry (aligned along Z, nose at -Z)
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -L * 0.5),
    new THREE.Vector2(R * 0.32, -L * 0.47),
    new THREE.Vector2(R * 0.72, -L * 0.41),
    new THREE.Vector2(R * 0.96, -L * 0.32),
    new THREE.Vector2(R, -L * 0.18),
    new THREE.Vector2(R, L * 0.18),
    new THREE.Vector2(R * 0.82, L * 0.34),
    new THREE.Vector2(R * 0.46, L * 0.46),
    new THREE.Vector2(0.06, L * 0.5),
  ];
  const fuselageGeo = track(new THREE.LatheGeometry(profile, 22));
  fuselageGeo.rotateX(Math.PI / 2); // align lathe Y axis onto Z axis (nose at -Z)
  const fuselage = new THREE.Mesh(fuselageGeo, bodyMat);
  fuselage.castShadow = true;
  fuselage.receiveShadow = true;
  root.add(fuselage);

  // Lower belly cheatline stripe (Bangladesh aviation livery)
  if (spec.category !== 'military') {
    const bellyGeo = track(new THREE.BoxGeometry(R * 1.38, R * 0.36, L * 0.62));
    const belly = new THREE.Mesh(bellyGeo, secondaryMat);
    belly.position.set(0, -R * 0.55, -L * 0.02);
    root.add(belly);

    const stripeGeo = track(new THREE.BoxGeometry(R * 2.02, R * 0.14, L * 0.64));
    const stripe = new THREE.Mesh(stripeGeo, accentMat);
    stripe.position.set(0, -R * 0.12, -L * 0.01);
    root.add(stripe);
  }

  // Boeing 747 upper deck hump
  if (spec.id.startsWith('b747')) {
    const humpGeo = track(new THREE.CapsuleGeometry(R * 0.62, L * 0.2, 8, 16));
    humpGeo.rotateX(Math.PI / 2);
    const hump = new THREE.Mesh(humpGeo, bodyMat);
    hump.position.set(0, R * 0.56, -L * 0.22);
    hump.scale.set(0.95, 0.72, 1.0);
    hump.castShadow = true;
    root.add(hump);
  }

  // Cockpit windshield / fighter bubble canopy
  const canopyLen = spec.category === 'military' ? L * 0.2 : L * 0.095;
  const canopyGeo = track(
    new THREE.SphereGeometry(R * (spec.category === 'military' ? 0.58 : 0.68), 16, 12)
  );
  const canopy = new THREE.Mesh(canopyGeo, glassMat);
  canopy.position.set(
    0,
    R * (spec.category === 'military' ? 0.72 : 0.52) + (spec.id.startsWith('b747') ? R * 0.42 : 0),
    -L * (spec.category === 'military' ? 0.24 : 0.34)
  );
  canopy.scale.set(
    spec.category === 'military' ? 0.72 : 1.02,
    spec.category === 'military' ? 0.65 : 0.58,
    canopyLen / Math.max(0.5, R * 1.1)
  );
  root.add(canopy);

  // 2. Main Wings (swept / delta / straight / high)
  const wingY = spec.wingStyle === 'high' ? R * 0.72 : -R * 0.25;
  const wingZ = spec.wingStyle === 'delta' ? L * 0.04 : -L * 0.04;
  const halfSpan = W * 0.5;
  const rootChord = spec.wingStyle === 'delta' ? L * 0.46 : L * 0.19;
  const tipChord = spec.wingStyle === 'delta' ? L * 0.1 : spec.wingStyle === 'straight' ? rootChord * 0.68 : rootChord * 0.3;
  const sweepBack = spec.wingStyle === 'delta' ? L * 0.34 : spec.wingStyle === 'swept' ? W * 0.24 : W * 0.03;

  const buildWingSide = (side: 1 | -1) => {
    const shape = new THREE.Shape();
    shape.moveTo(0, -rootChord * 0.45);
    shape.lineTo(side * halfSpan, -tipChord * 0.4 + sweepBack);
    shape.lineTo(side * halfSpan, tipChord * 0.6 + sweepBack);
    shape.lineTo(0, rootChord * 0.55);
    shape.closePath();

    const geo = track(
      new THREE.ExtrudeGeometry(shape, {
        depth: Math.max(0.14, R * 0.18),
        bevelEnabled: true,
        bevelThickness: Math.max(0.04, R * 0.05),
        bevelSize: 0.06,
        bevelSegments: 2,
      })
    );
    geo.rotateX(Math.PI / 2);
    const mesh = new THREE.Mesh(geo, wingMat);
    mesh.position.set(0, wingY, wingZ);
    mesh.rotation.z = side * (spec.wingStyle === 'high' ? -0.015 : 0.045); // subtle dihedral
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);

    // Winglets on commercial jets
    if (spec.wingStyle === 'swept' && spec.category !== 'military') {
      const wlGeo = track(new THREE.BoxGeometry(0.16, Math.max(0.8, W * 0.045), tipChord * 0.72));
      const wl = new THREE.Mesh(wlGeo, secondaryMat);
      wl.position.set(side * (halfSpan - 0.1), wingY + Math.max(0.45, W * 0.025) + halfSpan * 0.042, wingZ + sweepBack + tipChord * 0.08);
      wl.rotation.z = side * -0.22;
      root.add(wl);
    }

    // Animated trailing edge flap panel
    const flapGeo = track(new THREE.BoxGeometry(halfSpan * 0.42, Math.max(0.08, R * 0.07), rootChord * 0.22));
    const flap = new THREE.Mesh(flapGeo, accentMat);
    flap.position.set(side * halfSpan * 0.36, wingY - 0.06, wingZ + rootChord * 0.5 + sweepBack * 0.26);
    root.add(flap);

    // Wingtip navigation lights (Red port / Green starboard)
    const navGeo = track(new THREE.SphereGeometry(Math.max(0.12, W * 0.008), 8, 8));
    const navMat = track(
      new THREE.MeshBasicMaterial({ color: side < 0 ? 0xff2a2a : 0x22ff66 })
    );
    const nav = new THREE.Mesh(navGeo, navMat);
    nav.position.set(side * halfSpan, wingY + halfSpan * (spec.wingStyle === 'high' ? -0.015 : 0.045), wingZ + sweepBack + tipChord * 0.1);
    root.add(nav);

    return flap;
  };

  const flapsLeft = buildWingSide(-1);
  const flapsRight = buildWingSide(1);

  // 3. Vertical Tail Fin (Stabilizer) & Rudder
  const tailH = spec.height * 0.48;
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(L * 0.16, 0);
  finShape.lineTo(L * 0.18, tailH);
  finShape.lineTo(L * 0.08, tailH);
  finShape.closePath();

  const finGeo = track(
    new THREE.ExtrudeGeometry(finShape, {
      depth: Math.max(0.16, R * 0.16),
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 2,
    })
  );
  finGeo.translate(0, 0, -Math.max(0.08, R * 0.08));
  finGeo.rotateY(Math.PI / 2);

  if (spec.id === 'mig29') {
    // Twin canted vertical tails on MiG-29
    [-1, 1].forEach((side) => {
      const fin = new THREE.Mesh(finGeo, tailMat);
      fin.position.set(side * R * 0.85, R * 0.35, L * 0.44);
      fin.rotation.z = side * -0.14;
      fin.castShadow = true;
      root.add(fin);
    });
  } else {
    const fin = new THREE.Mesh(finGeo, tailMat);
    fin.position.set(0, R * 0.38, L * 0.46);
    fin.castShadow = true;
    root.add(fin);
  }

  // Animated rudder accent strip
  const rudderGeo = track(new THREE.BoxGeometry(Math.max(0.14, R * 0.14), tailH * 0.78, L * 0.045));
  const rudder = new THREE.Mesh(rudderGeo, accentMat);
  rudder.position.set(0, R * 0.38 + tailH * 0.44, L * 0.47);
  root.add(rudder);

  // Horizontal Stabilizers
  const hSpan = W * (spec.wingStyle === 'delta' ? 0.36 : 0.34);
  const hShape = new THREE.Shape();
  hShape.moveTo(-hSpan * 0.5, 0);
  hShape.lineTo(0, -L * 0.06);
  hShape.lineTo(hSpan * 0.5, 0);
  hShape.lineTo(hSpan * 0.44, L * 0.08);
  hShape.lineTo(-hSpan * 0.44, L * 0.08);
  hShape.closePath();
  const hGeo = track(new THREE.ExtrudeGeometry(hShape, { depth: Math.max(0.1, R * 0.1), bevelEnabled: false }));
  hGeo.rotateX(Math.PI / 2);
  const hStab = new THREE.Mesh(hGeo, wingMat);
  hStab.position.set(0, R * 0.22, L * 0.41);
  hStab.castShadow = true;
  root.add(hStab);

  const elevGeo = track(new THREE.BoxGeometry(hSpan * 0.85, Math.max(0.08, R * 0.07), L * 0.032));
  const elevator = new THREE.Mesh(elevGeo, secondaryMat);
  elevator.position.set(0, R * 0.2, L * 0.465);
  root.add(elevator);

  // 4. Engines, Spinning Fans / Propellers, Afterburners
  const propellers: THREE.Object3D[] = [];
  const afterburners: THREE.Mesh[] = [];

  if (spec.engineType === 'piston') {
    // Nose propeller hub + spinning blades
    const hubGroup = new THREE.Group();
    hubGroup.position.set(0, 0, -L * 0.51);
    const spinnerGeo = track(new THREE.ConeGeometry(R * 0.24, R * 0.55, 12));
    spinnerGeo.rotateX(-Math.PI / 2);
    hubGroup.add(new THREE.Mesh(spinnerGeo, accentMat));
    const bladeGeo = track(new THREE.BoxGeometry(R * 2.1, 0.14, 0.06));
    const blade = new THREE.Mesh(bladeGeo, tireMat);
    hubGroup.add(blade);
    const blade2 = blade.clone();
    blade2.rotation.z = Math.PI / 2;
    hubGroup.add(blade2);
    root.add(hubGroup);
    propellers.push(hubGroup);
  } else if (spec.engineType === 'turboprop') {
    // 4 wing-mounted turboprop nacelles (C-130J)
    const offsets = [-0.46, -0.24, 0.24, 0.46];
    offsets.forEach((f) => {
      const nacGeo = track(new THREE.CylinderGeometry(R * 0.28, R * 0.24, L * 0.16, 12));
      nacGeo.rotateX(Math.PI / 2);
      const nac = new THREE.Mesh(nacGeo, metalMat);
      nac.position.set(f * W, wingY - R * 0.18, wingZ - L * 0.04);
      nac.castShadow = true;
      root.add(nac);

      const propGroup = new THREE.Group();
      propGroup.position.set(f * W, wingY - R * 0.18, wingZ - L * 0.13);
      for (let b = 0; b < 4; b++) {
        const bg = track(new THREE.BoxGeometry(R * 1.45, 0.16, 0.05));
        const bm = new THREE.Mesh(bg, tireMat);
        bm.rotation.z = (b * Math.PI) / 4;
        propGroup.add(bm);
      }
      root.add(propGroup);
      propellers.push(propGroup);
    });
  } else if (spec.category === 'military') {
    // Rear exhaust nozzles + afterburner cones
    const engOffsets = spec.engineCount === 2 ? [-R * 0.44, R * 0.44] : [0];
    engOffsets.forEach((ox) => {
      const nozGeo = track(new THREE.CylinderGeometry(R * 0.34, R * 0.28, L * 0.12, 14));
      nozGeo.rotateX(Math.PI / 2);
      const noz = new THREE.Mesh(nozGeo, metalMat);
      noz.position.set(ox, 0, L * 0.48);
      root.add(noz);

      const abGeo = track(new THREE.ConeGeometry(R * 0.26, L * 0.26, 12));
      abGeo.rotateX(Math.PI / 2);
      const abMat = track(
        new THREE.MeshBasicMaterial({
          color: 0xffa042,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const ab = new THREE.Mesh(abGeo, abMat);
      ab.position.set(ox, 0, L * 0.65);
      ab.visible = false;
      root.add(ab);
      afterburners.push(ab);
    });
  } else {
    // Underwing turbofan engine pods (2 or 4 engines)
    const offsets = spec.engineCount === 4 ? [-0.34, -0.18, 0.18, 0.34] : [-0.2, 0.2];
    offsets.forEach((f) => {
      const podX = f * W;
      const podY = wingY - R * 0.62;
      const podZ = wingZ + Math.abs(f) * sweepBack * 0.55 - L * 0.03;
      const podR = R * (spec.id === 'b777_300er' ? 0.52 : 0.42);
      const podL = L * 0.115;

      const pylonGeo = track(new THREE.BoxGeometry(podR * 0.35, R * 0.52, podL * 0.7));
      const pylon = new THREE.Mesh(pylonGeo, wingMat);
      pylon.position.set(podX, podY + R * 0.38, podZ + podL * 0.06);
      root.add(pylon);

      const cowlGeo = track(new THREE.CylinderGeometry(podR, podR * 0.9, podL, 18));
      cowlGeo.rotateX(Math.PI / 2);
      const cowl = new THREE.Mesh(cowlGeo, secondaryMat);
      cowl.position.set(podX, podY, podZ);
      cowl.castShadow = true;
      root.add(cowl);

      const intakeGeo = track(new THREE.TorusGeometry(podR * 0.94, podR * 0.08, 8, 18));
      const intake = new THREE.Mesh(intakeGeo, metalMat);
      intake.position.set(podX, podY, podZ - podL * 0.5);
      root.add(intake);

      const fanGroup = new THREE.Group();
      fanGroup.position.set(podX, podY, podZ - podL * 0.44);
      const fanDisc = new THREE.Mesh(track(new THREE.CircleGeometry(podR * 0.85, 12)), metalMat);
      fanDisc.rotation.y = Math.PI;
      fanGroup.add(fanDisc);
      root.add(fanGroup);
      propellers.push(fanGroup);
    });
  }

  // 5. Retractable Tricycle Landing Gear
  const gearGroup = new THREE.Group();
  const gh = spec.gearHeight;
  const wheelR = Math.max(0.24, gh * 0.24);

  const addWheelAssembly = (gx: number, gz: number, twin = false) => {
    const strutGeo = track(new THREE.CylinderGeometry(wheelR * 0.22, wheelR * 0.18, gh * 0.88, 8));
    const strut = new THREE.Mesh(strutGeo, metalMat);
    strut.position.set(gx, -gh * 0.46, gz);
    gearGroup.add(strut);

    const wOffsets = twin ? [-wheelR * 0.6, wheelR * 0.6] : [0];
    wOffsets.forEach((wo) => {
      const wheelGeo = track(new THREE.CylinderGeometry(wheelR, wheelR, wheelR * 0.52, 12));
      wheelGeo.rotateZ(Math.PI / 2);
      const wheel = new THREE.Mesh(wheelGeo, tireMat);
      wheel.position.set(gx + wo, -gh + wheelR, gz);
      gearGroup.add(wheel);
    });
  };

  addWheelAssembly(0, -L * 0.34, spec.category === 'commercial');
  addWheelAssembly(-Math.max(1.2, W * 0.085), L * 0.04, spec.category === 'commercial' || spec.category === 'cargo');
  addWheelAssembly(Math.max(1.2, W * 0.085), L * 0.04, spec.category === 'commercial' || spec.category === 'cargo');
  root.add(gearGroup);

  // Strobe anti-collision beacon on tail top
  const strobeMat = track(new THREE.MeshBasicMaterial({ color: 0xff2b2b }));
  const strobe = new THREE.Mesh(track(new THREE.SphereGeometry(Math.max(0.14, R * 0.14), 8, 8)), strobeMat);
  strobe.position.set(0, R * 0.42 + tailH, L * 0.42);
  root.add(strobe);

  // Belly beacon
  const bellyBeacon = new THREE.Mesh(track(new THREE.SphereGeometry(Math.max(0.12, R * 0.12), 8, 8)), strobeMat);
  bellyBeacon.position.set(0, -R * 1.02, 0);
  root.add(bellyBeacon);

  return {
    root,
    gearGroup,
    propellers,
    flapsLeft,
    flapsRight,
    elevator,
    rudder,
    afterburners,
    strobeLights: [strobe, bellyBeacon],
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
