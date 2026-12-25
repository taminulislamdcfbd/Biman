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
 * Generates high-detail sculpted multi-part 3D aircraft models for all 14 aircraft.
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

  // Calibrated aerospace clearcoat PBR materials for realistic sunlight sheen
  const bodyMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: skinTex,
      roughness: spec.category === 'military' ? 0.5 : 0.2,
      metalness: spec.category === 'military' ? 0.52 : 0.24,
      clearcoat: spec.category === 'military' ? 0.18 : 0.88,
      clearcoatRoughness: 0.14,
    })
  );
  const secondaryMat = track(
    new THREE.MeshPhysicalMaterial({
      color: spec.secondaryColor,
      roughness: spec.category === 'military' ? 0.55 : 0.24,
      metalness: 0.28,
      clearcoat: spec.category === 'military' ? 0.15 : 0.65,
      clearcoatRoughness: 0.18,
    })
  );
  const accentMat = track(
    new THREE.MeshStandardMaterial({
      color: spec.accentColor,
      roughness: 0.28,
      metalness: 0.22,
    })
  );
  const tailMat = track(
    new THREE.MeshPhysicalMaterial({
      color: spec.tailColor,
      roughness: 0.28,
      metalness: 0.2,
      clearcoat: 0.65,
      clearcoatRoughness: 0.2,
    })
  );
  const wingMat = track(
    new THREE.MeshPhysicalMaterial({
      color: spec.wingColor,
      roughness: 0.3,
      metalness: 0.34,
      clearcoat: 0.52,
      clearcoatRoughness: 0.24,
    })
  );
  const fairingMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd9dfe4,
      roughness: 0.36,
      metalness: 0.22,
    })
  );
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x0b1824,
      roughness: 0.06,
      metalness: 0.25,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 1.0,
    })
  );
  const metalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x5c6670,
      roughness: 0.26,
      metalness: 0.9,
    })
  );
  const exhaustDarkMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x22262b,
      roughness: 0.52,
      metalness: 0.78,
    })
  );
  const tireMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x17191c,
      roughness: 0.9,
      metalness: 0.04,
    })
  );

  const L = spec.length;
  const W = spec.wingspan;
  const R = spec.fuselageRadius;

  // 1. High-segment sculpted aerodynamic fuselage (smooth curved cross-section, zero boxy slabs!)
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -L * 0.505),
    new THREE.Vector2(R * 0.22, -L * 0.485),
    new THREE.Vector2(R * 0.5, -L * 0.45),
    new THREE.Vector2(R * 0.76, -L * 0.405),
    new THREE.Vector2(R * 0.93, -L * 0.345),
    new THREE.Vector2(R * 0.99, -L * 0.28),
    new THREE.Vector2(R, -L * 0.16),
    new THREE.Vector2(R, L * 0.18),
    new THREE.Vector2(R * 0.94, L * 0.28),
    new THREE.Vector2(R * 0.78, L * 0.37),
    new THREE.Vector2(R * 0.55, L * 0.44),
    new THREE.Vector2(R * 0.29, L * 0.485),
    new THREE.Vector2(R * 0.11, L * 0.505),
    new THREE.Vector2(0.02, L * 0.51),
  ];
  const fuselageGeo = track(new THREE.LatheGeometry(profile, 36));
  fuselageGeo.rotateX(Math.PI / 2); // align lathe Y axis onto Z axis (nose at -Z)
  const fuselage = new THREE.Mesh(fuselageGeo, bodyMat);
  fuselage.castShadow = true;
  fuselage.receiveShadow = true;
  root.add(fuselage);

  // Subtle curved APU exhaust cone on commercial & cargo tails
  if (spec.category !== 'military' && spec.engineType !== 'piston') {
    const apuGeo = track(new THREE.CylinderGeometry(R * 0.11, R * 0.15, L * 0.035, 16));
    apuGeo.rotateX(Math.PI / 2);
    const apu = new THREE.Mesh(apuGeo, exhaustDarkMat);
    apu.position.set(0, R * 0.04, L * 0.508);
    root.add(apu);

    // Smooth aerodynamic wing-root belly fairing
    const bellyFairingGeo = track(new THREE.CapsuleGeometry(R * 0.56, L * 0.22, 8, 20));
    bellyFairingGeo.rotateX(Math.PI / 2);
    const bellyFairing = new THREE.Mesh(bellyFairingGeo, fairingMat);
    bellyFairing.scale.set(1.55, 0.48, 1.0);
    bellyFairing.position.set(0, -R * 0.68, L * 0.01);
    root.add(bellyFairing);
  }

  // Boeing 747 upper deck hump
  if (spec.id.startsWith('b747')) {
    const humpGeo = track(new THREE.CapsuleGeometry(R * 0.64, L * 0.2, 12, 24));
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
    new THREE.SphereGeometry(R * (spec.category === 'military' ? 0.58 : 0.68), 24, 16)
  );
  const canopy = new THREE.Mesh(canopyGeo, glassMat);
  canopy.position.set(
    0,
    R * (spec.category === 'military' ? 0.72 : 0.5) + (spec.id.startsWith('b747') ? R * 0.42 : 0),
    -L * (spec.category === 'military' ? 0.24 : 0.345)
  );
  canopy.scale.set(
    spec.category === 'military' ? 0.7 : 0.98,
    spec.category === 'military' ? 0.64 : 0.56,
    canopyLen / Math.max(0.5, R * 1.1)
  );
  root.add(canopy);

  // 2. Sculpted Swept Main Wings with blended winglets & flap track fairings
  const wingY = spec.wingStyle === 'high' ? R * 0.72 : -R * 0.26;
  const wingZ = spec.wingStyle === 'delta' ? L * 0.04 : -L * 0.04;
  const halfSpan = W * 0.5;
  const rootChord = spec.wingStyle === 'delta' ? L * 0.46 : L * 0.19;
  const tipChord =
    spec.wingStyle === 'delta'
      ? L * 0.1
      : spec.wingStyle === 'straight'
      ? rootChord * 0.66
      : rootChord * 0.28;
  const sweepBack =
    spec.wingStyle === 'delta' ? L * 0.34 : spec.wingStyle === 'swept' ? W * 0.245 : W * 0.03;
  const dihedral = spec.wingStyle === 'high' ? -0.015 : 0.048;

  const buildWingSide = (side: 1 | -1) => {
    const shape = new THREE.Shape();
    shape.moveTo(0, -rootChord * 0.46);
    shape.lineTo(side * halfSpan, -tipChord * 0.36 + sweepBack);
    shape.lineTo(side * halfSpan, tipChord * 0.62 + sweepBack);
    shape.lineTo(0, rootChord * 0.56);
    shape.closePath();

    const geo = track(
      new THREE.ExtrudeGeometry(shape, {
        depth: Math.max(0.14, R * 0.16),
        bevelEnabled: true,
        bevelThickness: Math.max(0.05, R * 0.055),
        bevelSize: 0.09,
        bevelSegments: 4,
      })
    );
    geo.rotateX(Math.PI / 2);
    const mesh = new THREE.Mesh(geo, wingMat);
    mesh.position.set(0, wingY, wingZ);
    mesh.rotation.z = side * dihedral;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);

    // Sculpted swept blended winglet on commercial jets
    if (spec.wingStyle === 'swept' && spec.category !== 'military') {
      const wlH = Math.max(0.95, W * 0.052);
      const wlShape = new THREE.Shape();
      wlShape.moveTo(0, 0);
      wlShape.lineTo(tipChord * 0.78, 0);
      wlShape.lineTo(tipChord * 0.88, wlH);
      wlShape.lineTo(tipChord * 0.42, wlH);
      wlShape.closePath();
      const wlGeo = track(
        new THREE.ExtrudeGeometry(wlShape, {
          depth: Math.max(0.08, R * 0.045),
          bevelEnabled: true,
          bevelThickness: 0.03,
          bevelSize: 0.03,
          bevelSegments: 2,
        })
      );
      wlGeo.rotateY(Math.PI / 2);
      const wl = new THREE.Mesh(wlGeo, secondaryMat);
      wl.position.set(
        side * (halfSpan - 0.08),
        wingY + halfSpan * Math.sin(dihedral) + 0.02,
        wingZ + sweepBack + tipChord * 0.56
      );
      wl.rotation.z = side * -0.26;
      wl.castShadow = true;
      root.add(wl);
    }

    // Realistic underwing flap-track canoe fairings (huge visual realism upgrade from behind!)
    if (spec.category === 'commercial' || spec.category === 'cargo') {
      [0.24, 0.44, 0.64].forEach((frac) => {
        const fx = side * halfSpan * frac;
        const fy = wingY + Math.abs(fx) * Math.sin(dihedral) - Math.max(0.18, R * 0.14);
        const fz = wingZ + rootChord * 0.48 + frac * sweepBack * 0.72;
        const canoeGeo = track(new THREE.CapsuleGeometry(Math.max(0.09, R * 0.06), rootChord * 0.2, 6, 12));
        canoeGeo.rotateX(Math.PI / 2);
        const canoe = new THREE.Mesh(canoeGeo, fairingMat);
        canoe.position.set(fx, fy, fz);
        root.add(canoe);
      });
    }

    // Sleek animated trailing edge flap panel matched seamlessly to wing color
    const flapGeo = track(new THREE.BoxGeometry(halfSpan * 0.46, Math.max(0.05, R * 0.045), rootChord * 0.18));
    const flap = new THREE.Mesh(flapGeo, wingMat);
    flap.position.set(
      side * halfSpan * 0.36,
      wingY + halfSpan * 0.36 * Math.sin(dihedral) - 0.05,
      wingZ + rootChord * 0.5 + sweepBack * 0.26
    );
    flap.rotation.y = side * -Math.atan2(sweepBack, halfSpan);
    root.add(flap);

    // Wingtip navigation lights (Red port / Green starboard)
    const navGeo = track(new THREE.SphereGeometry(Math.max(0.12, W * 0.007), 10, 10));
    const navMat = track(new THREE.MeshBasicMaterial({ color: side < 0 ? 0xff2a2a : 0x22ff66 }));
    const nav = new THREE.Mesh(navGeo, navMat);
    nav.position.set(
      side * halfSpan,
      wingY + halfSpan * Math.sin(dihedral),
      wingZ + sweepBack + tipChord * 0.1
    );
    root.add(nav);

    // Bright wing-root landing light lens
    const landLightGeo = track(new THREE.CircleGeometry(Math.max(0.14, R * 0.11), 10));
    const landLightMat = track(new THREE.MeshBasicMaterial({ color: 0xfff6dd }));
    const landLight = new THREE.Mesh(landLightGeo, landLightMat);
    landLight.position.set(side * (R * 1.15), wingY, wingZ - rootChord * 0.42);
    landLight.rotation.y = Math.PI;
    root.add(landLight);

    return flap;
  };

  const flapsLeft = buildWingSide(-1);
  const flapsRight = buildWingSide(1);

  // 3. Sculpted Curved Vertical Tail Fin (Stabilizer) & Embedded Rudder
  const tailH = spec.height * 0.49;
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(L * 0.18, 0);
  finShape.lineTo(L * 0.195, tailH);
  finShape.lineTo(L * 0.11, tailH);
  finShape.quadraticCurveTo(L * 0.04, tailH * 0.52, -L * 0.02, R * 0.15);
  finShape.closePath();

  const finGeo = track(
    new THREE.ExtrudeGeometry(finShape, {
      depth: Math.max(0.14, R * 0.13),
      bevelEnabled: true,
      bevelThickness: 0.055,
      bevelSize: 0.05,
      bevelSegments: 4,
    })
  );
  finGeo.translate(0, 0, -Math.max(0.07, R * 0.065));
  finGeo.rotateY(Math.PI / 2);

  if (spec.id === 'mig29') {
    [-1, 1].forEach((side) => {
      const fin = new THREE.Mesh(finGeo, tailMat);
      fin.position.set(side * R * 0.85, R * 0.35, L * 0.44);
      fin.rotation.z = side * -0.14;
      fin.castShadow = true;
      root.add(fin);
    });
  } else {
    const fin = new THREE.Mesh(finGeo, tailMat);
    fin.position.set(0, R * 0.32, L * 0.465);
    fin.castShadow = true;
    root.add(fin);
  }

  // Smooth thin rudder trim control surface
  const rudderGeo = track(new THREE.BoxGeometry(Math.max(0.09, R * 0.08), tailH * 0.72, L * 0.032));
  const rudder = new THREE.Mesh(rudderGeo, accentMat);
  rudder.position.set(0, R * 0.36 + tailH * 0.42, L * 0.472);
  root.add(rudder);

  // Sculpted Horizontal Stabilizers with beveled airfoil edges
  const hSpan = W * (spec.wingStyle === 'delta' ? 0.36 : 0.34);
  const hShape = new THREE.Shape();
  hShape.moveTo(-hSpan * 0.5, L * 0.045);
  hShape.lineTo(0, -L * 0.065);
  hShape.lineTo(hSpan * 0.5, L * 0.045);
  hShape.lineTo(hSpan * 0.44, L * 0.11);
  hShape.lineTo(0, L * 0.06);
  hShape.lineTo(-hSpan * 0.44, L * 0.11);
  hShape.closePath();
  const hGeo = track(
    new THREE.ExtrudeGeometry(hShape, {
      depth: Math.max(0.09, R * 0.08),
      bevelEnabled: true,
      bevelThickness: 0.035,
      bevelSize: 0.035,
      bevelSegments: 3,
    })
  );
  hGeo.rotateX(Math.PI / 2);
  const hStab = new THREE.Mesh(hGeo, wingMat);
  hStab.position.set(0, R * 0.24, L * 0.415);
  hStab.rotation.x = 0;
  hStab.castShadow = true;
  root.add(hStab);

  const elevGeo = track(new THREE.BoxGeometry(hSpan * 0.78, Math.max(0.06, R * 0.045), L * 0.025));
  const elevator = new THREE.Mesh(elevGeo, wingMat);
  elevator.position.set(0, R * 0.21, L * 0.468);
  root.add(elevator);

  // 4. Engines, Spinning Fans / Propellers, Exhaust Cones, Afterburners
  const propellers: THREE.Object3D[] = [];
  const afterburners: THREE.Mesh[] = [];

  if (spec.engineType === 'piston') {
    const hubGroup = new THREE.Group();
    hubGroup.position.set(0, 0, -L * 0.51);
    const spinnerGeo = track(new THREE.ConeGeometry(R * 0.24, R * 0.55, 16));
    spinnerGeo.rotateX(-Math.PI / 2);
    hubGroup.add(new THREE.Mesh(spinnerGeo, accentMat));
    const bladeGeo = track(new THREE.BoxGeometry(R * 2.1, 0.13, 0.05));
    const blade = new THREE.Mesh(bladeGeo, tireMat);
    hubGroup.add(blade);
    const blade2 = blade.clone();
    blade2.rotation.z = Math.PI / 2;
    hubGroup.add(blade2);
    root.add(hubGroup);
    propellers.push(hubGroup);
  } else if (spec.engineType === 'turboprop') {
    const offsets = [-0.46, -0.24, 0.24, 0.46];
    offsets.forEach((f) => {
      const nacGeo = track(new THREE.CylinderGeometry(R * 0.28, R * 0.23, L * 0.16, 18));
      nacGeo.rotateX(Math.PI / 2);
      const nac = new THREE.Mesh(nacGeo, metalMat);
      nac.position.set(f * W, wingY - R * 0.18, wingZ - L * 0.04);
      nac.castShadow = true;
      root.add(nac);

      const propGroup = new THREE.Group();
      propGroup.position.set(f * W, wingY - R * 0.18, wingZ - L * 0.13);
      for (let b = 0; b < 4; b++) {
        const bg = track(new THREE.BoxGeometry(R * 1.45, 0.14, 0.04));
        const bm = new THREE.Mesh(bg, tireMat);
        bm.rotation.z = (b * Math.PI) / 4;
        propGroup.add(bm);
      }
      root.add(propGroup);
      propellers.push(propGroup);
    });
  } else if (spec.category === 'military') {
    const engOffsets = spec.engineCount === 2 ? [-R * 0.44, R * 0.44] : [0];
    engOffsets.forEach((ox) => {
      const nozGeo = track(new THREE.CylinderGeometry(R * 0.34, R * 0.26, L * 0.12, 20));
      nozGeo.rotateX(Math.PI / 2);
      const noz = new THREE.Mesh(nozGeo, exhaustDarkMat);
      noz.position.set(ox, 0, L * 0.485);
      root.add(noz);

      const abGeo = track(new THREE.ConeGeometry(R * 0.25, L * 0.28, 16));
      abGeo.rotateX(Math.PI / 2);
      const abMat = track(
        new THREE.MeshBasicMaterial({
          color: 0xffa64d,
          transparent: true,
          opacity: 0.78,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const ab = new THREE.Mesh(abGeo, abMat);
      ab.position.set(ox, 0, L * 0.66);
      ab.visible = false;
      root.add(ab);
      afterburners.push(ab);
    });
  } else {
    const offsets = spec.engineCount === 4 ? [-0.34, -0.18, 0.18, 0.34] : [-0.205, 0.205];
    offsets.forEach((f) => {
      const podX = f * W;
      const podY = wingY - R * 0.56 + Math.abs(f * W) * Math.sin(dihedral);
      const podZ = wingZ + Math.abs(f) * sweepBack * 0.54 - L * 0.03;
      const podR = R * (spec.id === 'b777_300er' ? 0.52 : 0.43);
      const podL = L * 0.118;

      const pylonGeo = track(new THREE.BoxGeometry(podR * 0.3, R * 0.52, podL * 0.72));
      const pylon = new THREE.Mesh(pylonGeo, fairingMat);
      pylon.position.set(podX, podY + R * 0.36, podZ + podL * 0.08);
      root.add(pylon);

      const cowlGeo = track(new THREE.CylinderGeometry(podR, podR * 0.9, podL, 28));
      cowlGeo.rotateX(Math.PI / 2);
      const cowl = new THREE.Mesh(cowlGeo, secondaryMat);
      cowl.position.set(podX, podY, podZ);
      cowl.castShadow = true;
      root.add(cowl);

      // Chrome intake lip
      const intakeGeo = track(new THREE.TorusGeometry(podR * 0.94, podR * 0.08, 10, 28));
      const intake = new THREE.Mesh(intakeGeo, metalMat);
      intake.position.set(podX, podY, podZ - podL * 0.5);
      root.add(intake);

      // Rear turbine exhaust core & metallic nozzle cone
      const exGeo = track(new THREE.CylinderGeometry(podR * 0.65, podR * 0.46, podL * 0.36, 20));
      exGeo.rotateX(Math.PI / 2);
      const ex = new THREE.Mesh(exGeo, exhaustDarkMat);
      ex.position.set(podX, podY, podZ + podL * 0.56);
      root.add(ex);

      const coneGeo = track(new THREE.ConeGeometry(podR * 0.28, podL * 0.34, 16));
      coneGeo.rotateX(Math.PI / 2);
      const cone = new THREE.Mesh(coneGeo, metalMat);
      cone.position.set(podX, podY, podZ + podL * 0.8);
      root.add(cone);

      const fanGroup = new THREE.Group();
      fanGroup.position.set(podX, podY, podZ - podL * 0.44);
      const fanDisc = new THREE.Mesh(track(new THREE.CircleGeometry(podR * 0.86, 16)), metalMat);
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
    const strutGeo = track(new THREE.CylinderGeometry(wheelR * 0.22, wheelR * 0.18, gh * 0.88, 10));
    const strut = new THREE.Mesh(strutGeo, metalMat);
    strut.position.set(gx, -gh * 0.46, gz);
    gearGroup.add(strut);

    const wOffsets = twin ? [-wheelR * 0.6, wheelR * 0.6] : [0];
    wOffsets.forEach((wo) => {
      const wheelGeo = track(new THREE.CylinderGeometry(wheelR, wheelR, wheelR * 0.52, 16));
      wheelGeo.rotateZ(Math.PI / 2);
      const wheel = new THREE.Mesh(wheelGeo, tireMat);
      wheel.position.set(gx + wo, -gh + wheelR, gz);
      gearGroup.add(wheel);

      // Metallic wheel hub rim
      const rimGeo = track(new THREE.CylinderGeometry(wheelR * 0.46, wheelR * 0.46, wheelR * 0.56, 12));
      rimGeo.rotateZ(Math.PI / 2);
      const rim = new THREE.Mesh(rimGeo, metalMat);
      rim.position.set(gx + wo, -gh + wheelR, gz);
      gearGroup.add(rim);
    });
  };

  addWheelAssembly(0, -L * 0.34, spec.category === 'commercial');
  addWheelAssembly(-Math.max(1.2, W * 0.085), L * 0.04, spec.category === 'commercial' || spec.category === 'cargo');
  addWheelAssembly(Math.max(1.2, W * 0.085), L * 0.04, spec.category === 'commercial' || spec.category === 'cargo');
  root.add(gearGroup);

  // Strobe anti-collision beacon on tail top & belly
  const strobeMat = track(new THREE.MeshBasicMaterial({ color: 0xff2b2b }));
  const strobe = new THREE.Mesh(track(new THREE.SphereGeometry(Math.max(0.13, R * 0.13), 10, 10)), strobeMat);
  strobe.position.set(0, R * 0.38 + tailH, L * 0.42);
  root.add(strobe);

  const bellyBeacon = new THREE.Mesh(track(new THREE.SphereGeometry(Math.max(0.11, R * 0.11), 10, 10)), strobeMat);
  bellyBeacon.position.set(0, -R * 1.0, 0);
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
