import * as THREE from 'three';
import { AIRPORTS, CITIES, LANDMARKS, RIVERS } from '../data/airports';
import { latLonToWorld } from './coords';
import {
  createBuildingFacadeTexture,
  createCityGroundTextures,
  createCloudTexture,
  createGlassTowerTextures,
  createResidentialFacadeTextures,
  createRunwayTexture,
  createTerrainTexture,
  createWaterTexture,
  getGroundHeight,
} from './textures';
import { TimeOfDayPreset, WeatherType } from '../types/sim';

export interface BangladeshWorldRig {
  group: THREE.Group;
  cloudGroup: THREE.Group;
  nightLightsGroup: THREE.Group;
  rainPoints: THREE.Points;
  skyMesh: THREE.Mesh;
  starsPoints: THREE.Points;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  fillLight: THREE.DirectionalLight;
  waterMat: THREE.MeshStandardMaterial;
  applyEnvironment: (time: TimeOfDayPreset, weather: WeatherType) => void;
  updateDynamic: (time: number, dt: number, aircraftPos: THREE.Vector3, weather: WeatherType) => void;
  dispose: () => void;
}

const SKY_PRESETS: Record<
  TimeOfDayPreset,
  {
    zenith: number;
    horizon: number;
    sunColor: number;
    sunIntensity: number;
    sunElevDeg: number;
    sunAzimDeg: number;
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    fogColor: number;
    stars: number;
    lightsOn: boolean;
  }
> = {
  sunrise: {
    zenith: 0x2c4b75,
    horizon: 0xf2a679,
    sunColor: 0xffc68a,
    sunIntensity: 2.0,
    sunElevDeg: 11,
    sunAzimDeg: 95,
    hemiSky: 0xd9a89a,
    hemiGround: 0x2f3b28,
    hemiIntensity: 0.72,
    fogColor: 0xe6ad8a,
    stars: 0.12,
    lightsOn: true,
  },
  morning: {
    zenith: 0x2d69a8,
    horizon: 0xb7d4ea,
    sunColor: 0xfff5e0,
    sunIntensity: 2.6,
    sunElevDeg: 34,
    sunAzimDeg: 112,
    hemiSky: 0xaad0ee,
    hemiGround: 0x3b4d30,
    hemiIntensity: 0.95,
    fogColor: 0xbcd6e8,
    stars: 0,
    lightsOn: false,
  },
  noon: {
    zenith: 0x1e5ea8,
    horizon: 0xbfd9ec,
    sunColor: 0xffffff,
    sunIntensity: 2.9,
    sunElevDeg: 68,
    sunAzimDeg: 180,
    hemiSky: 0xb8dcf5,
    hemiGround: 0x45583a,
    hemiIntensity: 1.05,
    fogColor: 0xc2d8e8,
    stars: 0,
    lightsOn: false,
  },
  afternoon: {
    zenith: 0x2b629e,
    horizon: 0xdccbb8,
    sunColor: 0xffe4bc,
    sunIntensity: 2.5,
    sunElevDeg: 28,
    sunAzimDeg: 245,
    hemiSky: 0xcad6e2,
    hemiGround: 0x444e34,
    hemiIntensity: 0.9,
    fogColor: 0xd4ccbe,
    stars: 0,
    lightsOn: false,
  },
  sunset: {
    zenith: 0x1e2c52,
    horizon: 0xe07b58,
    sunColor: 0xff8c52,
    sunIntensity: 1.9,
    sunElevDeg: 7,
    sunAzimDeg: 268,
    hemiSky: 0xa96f6e,
    hemiGround: 0x25241f,
    hemiIntensity: 0.65,
    fogColor: 0xba755e,
    stars: 0.25,
    lightsOn: true,
  },
  night: {
    zenith: 0x050a14,
    horizon: 0x132032,
    sunColor: 0x6c8bb8,
    sunIntensity: 0.42,
    sunElevDeg: 38,
    sunAzimDeg: 220,
    hemiSky: 0x1e2f48,
    hemiGround: 0x0c1318,
    hemiIntensity: 0.35,
    fogColor: 0x0e1826,
    stars: 0.95,
    lightsOn: true,
  },
};

export function buildBangladeshWorld(scene: THREE.Scene, maxAnisotropy: number): BangladeshWorldRig {
  const group = new THREE.Group();
  const nightLightsGroup = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // ==================== 1. SKY DOME SHADER ====================
  const skyUniforms = {
    uZenith: { value: new THREE.Color(SKY_PRESETS.morning.zenith) },
    uHorizon: { value: new THREE.Color(SKY_PRESETS.morning.horizon) },
    uSunDir: { value: new THREE.Vector3(0.6, 0.5, 0.3).normalize() },
    uSunColor: { value: new THREE.Color(SKY_PRESETS.morning.sunColor) },
  };
  const skyGeo = track(new THREE.SphereGeometry(52000, 32, 20));
  const skyMat = track(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: skyUniforms,
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uZenith;
        uniform vec3 uHorizon;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        varying vec3 vWorldDir;
        void main() {
          vec3 d = normalize(vWorldDir);
          float h = clamp(d.y, 0.0, 1.0);
          // Rich Rayleigh sky gradient + humid tropical Bangladesh horizon haze band
          vec3 col = mix(uHorizon, uZenith, pow(h, 0.44));
          float hazeBand = exp(-abs(d.y) * 8.5);
          col = mix(col, uHorizon * 1.12, hazeBand * 0.62);

          // Procedural wispy high-altitude cirrus cloud veil (smooth, zero extra geometry cost)
          if (d.y > 0.04) {
            vec2 skyUv = d.xz / (d.y + 0.18);
            float w1 = sin(skyUv.x * 1.9 + sin(skyUv.y * 1.4) * 1.2) * cos(skyUv.y * 2.1 - skyUv.x * 0.6);
            float w2 = sin(skyUv.x * 4.3 - skyUv.y * 2.8) * 0.5 + 0.5;
            float cirrus = smoothstep(0.28, 0.88, w1 * 0.55 + w2 * 0.45);
            float fade = smoothstep(0.04, 0.25, d.y) * (1.0 - smoothstep(0.65, 0.98, d.y));
            float dayLift = smoothstep(0.08, 0.45, uHorizon.r + uHorizon.g + uHorizon.b);
            vec3 cloudTint = mix(uHorizon * 1.18, vec3(1.0, 0.99, 0.96), 0.55);
            col = mix(col, cloudTint, cirrus * fade * 0.24 * dayLift);
          }

          float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
          // Soft Mie forward scattering halo + crisp solar disc
          col += uSunColor * pow(sunDot, 5.0) * 0.26;
          col += uSunColor * pow(sunDot, 38.0) * 0.42;
          col += uSunColor * pow(sunDot, 720.0) * 1.85;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  group.add(skyMesh);

  // Night stars
  const starPositions = new Float32Array(1200 * 3);
  for (let i = 0; i < 1200; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(Math.random() * 0.92 + 0.08);
    const r = 46000;
    starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPositions[i * 3 + 1] = r * Math.cos(phi);
    starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  const starGeo = track(new THREE.BufferGeometry());
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const starMat = track(
    new THREE.PointsMaterial({ color: 0xe2ecff, size: 120, sizeAttenuation: true, transparent: true, opacity: 0, fog: false })
  );
  const starsPoints = new THREE.Points(starGeo, starMat);
  group.add(starsPoints);

  // ==================== 2. LIGHTING RIG ====================
  const sunLight = new THREE.DirectionalLight(0xfff5e0, 2.6);
  sunLight.position.set(1200, 1800, 800);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  const sd = 240;
  sunLight.shadow.camera.left = -sd;
  sunLight.shadow.camera.right = sd;
  sunLight.shadow.camera.top = sd;
  sunLight.shadow.camera.bottom = -sd;
  sunLight.shadow.camera.near = 200;
  sunLight.shadow.camera.far = 4200;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.04;
  group.add(sunLight);
  group.add(sunLight.target);

  const hemiLight = new THREE.HemisphereLight(0xaad0ee, 0x3b4d30, 0.95);
  group.add(hemiLight);

  const fillLight = new THREE.DirectionalLight(0x88b4e6, 0.45);
  fillLight.position.set(-1000, 600, -1000);
  group.add(fillLight);

  // ==================== 3. BANGLADESH TERRAIN MESH ====================
  const terrainMaps = createTerrainTexture(maxAnisotropy);
  const terrainTex = track(terrainMaps.map);
  const terrainBump = track(terrainMaps.bumpMap);
  const terrainSize = 84000;
  const terrainSegs = 128;
  const terrainGeo = track(new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs));
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const h = getGroundHeight(x, z);
    posAttr.setY(i, h);

    // Subtle photographic desaturated earth biome tinting
    if (h < 1.2 && z > 23500) {
      tmpColor.setHex(0xd4be94); // sandy Cox's Bazar coast
    } else if (x < -4000 && z > 18000) {
      tmpColor.setHex(0x5b7654); // Sundarbans mangrove canopy
    } else if (h > 95) {
      tmpColor.setHex(0x647d58); // Hill Tracts / Sylhet tea slopes
    } else if (h > 35) {
      tmpColor.setHex(0x7c9068);
    } else {
      tmpColor.setHex(0xc4cbb8); // neutral satellite multiplier letting high-res texture shine
    }
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = track(
    new THREE.MeshStandardMaterial({
      map: terrainTex,
      bumpMap: terrainBump,
      bumpScale: 1.6,
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.02,
    })
  );
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // Bay of Bengal Ocean Plane with specular ripple reflections
  const waterMaps = createWaterTexture(maxAnisotropy);
  const waterTex = track(waterMaps.map);
  const waterBump = track(waterMaps.bumpMap);
  const waterMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x174d63,
      map: waterTex,
      bumpMap: waterBump,
      bumpScale: 0.58,
      roughness: 0.16,
      metalness: 0.5,
    })
  );
  const oceanGeo = track(new THREE.PlaneGeometry(110000, 110000));
  oceanGeo.rotateX(-Math.PI / 2);
  const ocean = new THREE.Mesh(oceanGeo, waterMat);
  ocean.position.y = 0.2;
  ocean.receiveShadow = true;
  group.add(ocean);

  // ==================== 4. MAJOR BANGLADESH RIVERS ====================
  RIVERS.forEach((river) => {
    const pts = river.points.map(([lat, lon]) => {
      const p = latLonToWorld(lat, lon);
      return new THREE.Vector3(p.x, getGroundHeight(p.x, p.z) + 0.65, p.z);
    });
    const curve = new THREE.CatmullRomCurve3(pts);
    const segs = 48;
    const sampled = curve.getPoints(segs);
    const hw = river.widthM * 0.5;
    const verts: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i < sampled.length; i++) {
      const cur = sampled[i];
      const next = sampled[Math.min(sampled.length - 1, i + 1)];
      const prev = sampled[Math.max(0, i - 1)];
      const tx = next.x - prev.x;
      const tz = next.z - prev.z;
      const len = Math.hypot(tx, tz) || 1;
      const nx = -tz / len;
      const nz = tx / len;
      const lx = cur.x + nx * hw;
      const lz = cur.z + nz * hw;
      const rx = cur.x - nx * hw;
      const rz = cur.z - nz * hw;
      const y = Math.max(1.0, Math.min(getGroundHeight(cur.x, cur.z) + 0.85, 22));
      verts.push(lx, y, lz, rx, y, rz);
      const vCoord = i / sampled.length;
      uvs.push(0, vCoord * 8, 1, vCoord * 8);
      if (i < sampled.length - 1) {
        const b = i * 2;
        indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
    const rGeo = track(new THREE.BufferGeometry());
    rGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    rGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    rGeo.setIndex(indices);
    rGeo.computeVertexNormals();
    const riverMesh = new THREE.Mesh(rGeo, waterMat);
    riverMesh.receiveShadow = true;
    group.add(riverMesh);
  });

  // Shared materials for airports & landmarks
  const concreteMat = track(new THREE.MeshStandardMaterial({ color: 0xbec3c6, roughness: 0.88, metalness: 0.04 }));
  const tarmacMat = track(new THREE.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.9, metalness: 0.04, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  const glassMat = track(new THREE.MeshStandardMaterial({ color: 0x2f5368, roughness: 0.14, metalness: 0.72 }));
  const whiteMat = track(new THREE.MeshStandardMaterial({ color: 0xe6e8ea, roughness: 0.72, metalness: 0.05 }));
  const steelMat = track(new THREE.MeshStandardMaterial({ color: 0x5c6870, roughness: 0.42, metalness: 0.68 }));
  const facadeTex = track(createBuildingFacadeTexture('#a8b0b6', '#283d4d', 12, 8, maxAnisotropy));
  const towerMat = track(new THREE.MeshStandardMaterial({ map: facadeTex, roughness: 0.52, metalness: 0.25 }));

  const edgeLightMat = track(new THREE.MeshBasicMaterial({ color: 0xfff3c4 }));
  const threshLightMat = track(new THREE.MeshBasicMaterial({ color: 0x22e56b }));
  const endLightMat = track(new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
  const lightBulbGeo = track(new THREE.SphereGeometry(1.8, 6, 6));

  // ==================== 5. BUILD ALL 8 BANGLADESH AIRPORTS ====================
  AIRPORTS.forEach((ap) => {
    const pos = latLonToWorld(ap.lat, ap.lon);
    const elev = ap.elevationFt * 0.3048;
    const apGroup = new THREE.Group();
    apGroup.position.set(pos.x, elev, pos.z);
    // Align runway -Z toward runwayHeadingDeg
    apGroup.rotation.y = (-ap.runwayHeadingDeg * Math.PI) / 180;

    // Paved runway with crisp weathered markings & rubber skid roughness glare
    const rwyMaps = createRunwayTexture(ap.runwayDesignator, maxAnisotropy);
    const rwyTex = track(rwyMaps.map);
    const rwyRough = track(rwyMaps.roughnessMap);
    const rwyMat = track(
      new THREE.MeshStandardMaterial({
        map: rwyTex,
        roughnessMap: rwyRough,
        roughness: 1.0,
        metalness: 0.08,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );
    const rwyGeo = track(new THREE.PlaneGeometry(ap.runwayWidthM, ap.runwayLengthM));
    rwyGeo.rotateX(-Math.PI / 2);
    const rwy = new THREE.Mesh(rwyGeo, rwyMat);
    rwy.position.y = 0.22;
    rwy.receiveShadow = true;
    apGroup.add(rwy);

    // Graded grassy shoulder strip
    const shoulderMat = track(new THREE.MeshStandardMaterial({ color: 0x4b6a3a, roughness: 0.98 }));
    const shGeo = track(new THREE.PlaneGeometry(ap.runwayWidthM + 190, ap.runwayLengthM + 360));
    shGeo.rotateX(-Math.PI / 2);
    const sh = new THREE.Mesh(shGeo, shoulderMat);
    sh.position.y = 0.08;
    sh.receiveShadow = true;
    apGroup.add(sh);

    // Parallel taxiway + apron
    const taxiGeo = track(new THREE.PlaneGeometry(24, ap.runwayLengthM * 0.85));
    taxiGeo.rotateX(-Math.PI / 2);
    const taxi = new THREE.Mesh(taxiGeo, tarmacMat);
    taxi.position.set(115, 0.16, 0);
    taxi.receiveShadow = true;
    apGroup.add(taxi);

    const apronGeo = track(new THREE.PlaneGeometry(180, Math.min(540, ap.runwayLengthM * 0.22)));
    apronGeo.rotateX(-Math.PI / 2);
    const apron = new THREE.Mesh(apronGeo, tarmacMat);
    apron.position.set(220, 0.18, 0);
    apron.receiveShadow = true;
    apGroup.add(apron);

    // Terminal connectors
    [-ap.runwayLengthM * 0.36, 0, ap.runwayLengthM * 0.36].forEach((tz) => {
      const connGeo = track(new THREE.PlaneGeometry(98, 22));
      connGeo.rotateX(-Math.PI / 2);
      const conn = new THREE.Mesh(connGeo, tarmacMat);
      conn.position.set(70, 0.17, tz);
      apGroup.add(conn);
    });

    // Main Terminal building
    const termH = ap.hasTerminal3 ? 22 : 13;
    const termW = ap.hasTerminal3 ? 85 : 44;
    const termL = ap.hasTerminal3 ? 320 : 120;
    const termGeo = track(new THREE.BoxGeometry(termW, termH, termL));
    const term = new THREE.Mesh(termGeo, concreteMat);
    term.position.set(345, termH * 0.5, 0);
    term.castShadow = true;
    term.receiveShadow = true;
    apGroup.add(term);

    const termGlass = new THREE.Mesh(track(new THREE.BoxGeometry(2.5, termH * 0.58, termL * 0.92)), glassMat);
    termGlass.position.set(345 - termW * 0.5 - 0.5, termH * 0.5, 0);
    apGroup.add(termGlass);

    // Iconic Hazrat Shahjalal Terminal 3 lotus roof canopy
    if (ap.hasTerminal3) {
      const canopyGeo = track(new THREE.CylinderGeometry(72, 86, 8, 24, 1, false, 0, Math.PI * 2));
      const canopy = new THREE.Mesh(canopyGeo, whiteMat);
      canopy.scale.set(0.85, 0.75, 2.4);
      canopy.position.set(345, termH + 4, 240);
      canopy.castShadow = true;
      apGroup.add(canopy);
    }

    // Air Traffic Control Tower
    const towerH = ap.icao === 'VGHS' ? 58 : 34;
    const shaft = new THREE.Mesh(track(new THREE.CylinderGeometry(4.2, 6.2, towerH, 10)), whiteMat);
    shaft.position.set(325, towerH * 0.5, -termL * 0.65);
    shaft.castShadow = true;
    apGroup.add(shaft);

    const cab = new THREE.Mesh(track(new THREE.CylinderGeometry(11.5, 7.2, 9, 10)), glassMat);
    cab.position.set(325, towerH + 4, -termL * 0.65);
    apGroup.add(cab);

    const cap = new THREE.Mesh(track(new THREE.CylinderGeometry(13, 12.2, 3, 10)), whiteMat);
    cap.position.set(325, towerH + 9.5, -termL * 0.65);
    apGroup.add(cap);

    // Hangars
    for (let h = 0; h < 2; h++) {
      const hang = new THREE.Mesh(track(new THREE.BoxGeometry(58, 18, 68)), steelMat);
      hang.position.set(320, 9, termL * 0.68 + h * 92 + (ap.hasTerminal3 ? 280 : 40));
      hang.castShadow = true;
      apGroup.add(hang);
    }

    // Runway Edge Lights + Threshold + Approach Bars (visible at night/fog)
    const rwyLights = new THREE.Group();
    rwyLights.position.set(pos.x, elev + 1.5, pos.z);
    rwyLights.rotation.y = (-ap.runwayHeadingDeg * Math.PI) / 180;
    const halfL = ap.runwayLengthM * 0.5;
    const halfW = ap.runwayWidthM * 0.5 + 3;
    const steps = 14;
    for (let i = 0; i <= steps; i++) {
      const lz = -halfL + (i / steps) * ap.runwayLengthM;
      const bL = new THREE.Mesh(lightBulbGeo, edgeLightMat);
      bL.position.set(-halfW, 0, lz);
      rwyLights.add(bL);
      const bR = new THREE.Mesh(lightBulbGeo, edgeLightMat);
      bR.position.set(halfW, 0, lz);
      rwyLights.add(bR);
    }
    // Threshold & approach lights
    for (let k = -3; k <= 3; k++) {
      const tl1 = new THREE.Mesh(lightBulbGeo, threshLightMat);
      tl1.position.set(k * 6.5, 0, halfL + 4);
      rwyLights.add(tl1);
      const tl2 = new THREE.Mesh(lightBulbGeo, endLightMat);
      tl2.position.set(k * 6.5, 0, -halfL - 4);
      rwyLights.add(tl2);
    }
    for (let a = 1; a <= 6; a++) {
      const al = new THREE.Mesh(lightBulbGeo, edgeLightMat);
      al.position.set(0, 0.5, halfL + a * 55);
      rwyLights.add(al);
    }
    nightLightsGroup.add(rwyLights);

    group.add(apGroup);
  });

  // ==================== 6. ICONIC REAL BANGLADESH LANDMARKS ====================
  LANDMARKS.forEach((lm) => {
    const p = latLonToWorld(lm.lat, lm.lon);
    const groundY = getGroundHeight(p.x, p.z);
    const lg = new THREE.Group();
    lg.position.set(p.x, groundY, p.z);
    if (lm.headingDeg) lg.rotation.y = (-lm.headingDeg * Math.PI) / 180;

    if (lm.type === 'parliament') {
      // Jatiya Sangsad Bhaban — Louis Kahn's iconic octagonal concrete Parliament & lake
      const lakeGeo = track(new THREE.RingGeometry(95, 165, 24));
      lakeGeo.rotateX(-Math.PI / 2);
      const lake = new THREE.Mesh(lakeGeo, waterMat);
      lake.position.y = 0.6;
      lg.add(lake);

      const core = new THREE.Mesh(track(new THREE.CylinderGeometry(72, 74, 52, 8)), concreteMat);
      core.position.y = 26;
      core.castShadow = true;
      lg.add(core);

      const crown = new THREE.Mesh(track(new THREE.CylinderGeometry(38, 42, 66, 8)), whiteMat);
      crown.position.y = 33;
      lg.add(crown);

      // 8 outer prism blocks around central plaza
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI * 2) / 8;
        const block = new THREE.Mesh(track(new THREE.BoxGeometry(36, 44, 24)), concreteMat);
        block.position.set(Math.cos(ang) * 74, 22, Math.sin(ang) * 74);
        block.rotation.y = -ang;
        lg.add(block);
      }
    } else if (lm.type === 'bridge_padma') {
      // Padma Multipurpose Bridge — iconic multi-span double-deck steel truss
      const spanCount = 14;
      const spanLen = 92;
      const totalLen = spanCount * spanLen;
      const deckY = 24;

      const deck = new THREE.Mesh(track(new THREE.BoxGeometry(22, 4, totalLen)), concreteMat);
      deck.position.y = deckY;
      deck.castShadow = true;
      lg.add(deck);

      for (let i = 0; i <= spanCount; i++) {
        const pz = -totalLen * 0.5 + i * spanLen;
        const pier = new THREE.Mesh(track(new THREE.CylinderGeometry(5.5, 7.5, deckY + 12, 8)), concreteMat);
        pier.position.set(0, (deckY - 10) * 0.5, pz);
        lg.add(pier);

        if (i < spanCount) {
          // Iconic grey-steel truss arches above deck
          [-9.5, 9.5].forEach((tx) => {
            const topBeam = new THREE.Mesh(track(new THREE.BoxGeometry(1.6, 1.8, spanLen)), steelMat);
            topBeam.position.set(tx, deckY + 14, pz + spanLen * 0.5);
            lg.add(topBeam);
            const diag1 = new THREE.Mesh(track(new THREE.BoxGeometry(1.2, 1.2, spanLen * 0.62)), steelMat);
            diag1.position.set(tx, deckY + 7, pz + spanLen * 0.28);
            diag1.rotation.x = 0.42;
            lg.add(diag1);
            const diag2 = new THREE.Mesh(track(new THREE.BoxGeometry(1.2, 1.2, spanLen * 0.62)), steelMat);
            diag2.position.set(tx, deckY + 7, pz + spanLen * 0.72);
            diag2.rotation.x = -0.42;
            lg.add(diag2);
          });
        }
      }
    } else if (lm.type === 'bridge_jamuna') {
      // Jamuna Multipurpose Bridge — long sleek concrete box-girder
      const totalLen = 1100;
      const deck = new THREE.Mesh(track(new THREE.BoxGeometry(18, 3.5, totalLen)), concreteMat);
      deck.position.y = 18;
      lg.add(deck);
      for (let i = -8; i <= 8; i++) {
        const pier = new THREE.Mesh(track(new THREE.CylinderGeometry(4, 5.2, 26, 8)), concreteMat);
        pier.position.set(0, 7, i * 65);
        lg.add(pier);
      }
    } else if (lm.type === 'memorial') {
      // Jatiyo Sriti Soudho (National Martyrs' Memorial, Savar) — 7 ascending triangular planes
      const pool = new THREE.Mesh(track(new THREE.PlaneGeometry(180, 70)), waterMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(0, 0.5, 65);
      lg.add(pool);

      for (let i = 0; i < 7; i++) {
        const h = 28 + i * 16;
        const w = 110 - i * 13;
        const spire = new THREE.Mesh(track(new THREE.ConeGeometry(w * 0.42, h, 3)), whiteMat);
        spire.position.set(0, h * 0.5, -i * 12);
        spire.scale.set(1.0, 1.0, 0.25);
        spire.castShadow = true;
        lg.add(spire);
      }
    } else if (lm.type === 'port') {
      // Chattogram Sea Port — container stacks, gantry cranes & docked cargo vessel
      const quay = new THREE.Mesh(track(new THREE.BoxGeometry(180, 6, 620)), concreteMat);
      quay.position.set(60, 2, 0);
      lg.add(quay);

      const contColors = [0xc94238, 0x20608a, 0x0a7a58, 0xd8962e, 0x4b5563];
      for (let c = 0; c < 18; c++) {
        const cm = track(new THREE.MeshStandardMaterial({ color: contColors[c % contColors.length], roughness: 0.72 }));
        const stack = new THREE.Mesh(track(new THREE.BoxGeometry(26, 12 + (c % 3) * 5, 42)), cm);
        stack.position.set(85 + (c % 3) * 32, 10, -240 + Math.floor(c / 3) * 85);
        lg.add(stack);
      }

      // Iconic blue-orange gantry cranes
      const craneMat = track(new THREE.MeshStandardMaterial({ color: 0x1e5c8f, roughness: 0.45, metalness: 0.55 }));
      for (let g = 0; g < 5; g++) {
        const gz = -220 + g * 105;
        const leg = new THREE.Mesh(track(new THREE.BoxGeometry(12, 48, 8)), craneMat);
        leg.position.set(-18, 24, gz);
        lg.add(leg);
        const boom = new THREE.Mesh(track(new THREE.BoxGeometry(68, 4, 5)), craneMat);
        boom.position.set(-36, 44, gz);
        lg.add(boom);
      }

      // Docked container ship
      const hull = new THREE.Mesh(track(new THREE.BoxGeometry(36, 16, 195)), steelMat);
      hull.position.set(-55, 6, -40);
      lg.add(hull);
    } else if (lm.type === 'beach') {
      // Cox's Bazar sandy golden shoreline strip + scenic beachfront hotel skyline
      const sandMat = track(new THREE.MeshStandardMaterial({ color: 0xd9c291, roughness: 0.96 }));
      const strip = new THREE.Mesh(track(new THREE.PlaneGeometry(175, 4400)), sandMat);
      strip.rotation.x = -Math.PI / 2;
      strip.position.y = 0.85;
      lg.add(strip);

      const hotelPal = [0xebe8e1, 0xd8cfc4, 0xc7d3dc, 0xe4dcd0];
      for (let i = 0; i < 16; i++) {
        const hm = track(
          new THREE.MeshStandardMaterial({
            color: hotelPal[i % hotelPal.length],
            roughness: 0.55,
            metalness: 0.12,
          })
        );
        const hh = 24 + (i % 4) * 14;
        const hotel = new THREE.Mesh(track(new THREE.BoxGeometry(36, hh, 58 + (i % 3) * 18)), hm);
        hotel.position.set(145 + (i % 2) * 52, hh * 0.5, -1350 + i * 185);
        hotel.castShadow = false;
        hotel.receiveShadow = true;
        lg.add(hotel);
      }
    }

    group.add(lg);
  });

  // ==================== 7. REALISTIC BANGLADESH CITIES, SKYLINES & HIGHWAYS ====================
  const glassMaps = createGlassTowerTextures(maxAnisotropy);
  const resMaps = createResidentialFacadeTextures(maxAnisotropy);
  const cityGroundMaps = createCityGroundTextures(maxAnisotropy);

  track(glassMaps.map);
  track(glassMaps.emissiveMap);
  track(resMaps.map);
  track(resMaps.emissiveMap);
  track(cityGroundMaps.map);
  track(cityGroundMaps.emissiveMap);
  track(cityGroundMaps.alphaMap);

  const glassTowerMat = track(
    new THREE.MeshStandardMaterial({
      map: glassMaps.map,
      emissive: 0xffd394,
      emissiveMap: glassMaps.emissiveMap,
      emissiveIntensity: 0,
      roughness: 0.22,
      metalness: 0.68,
    })
  );
  const resBldgMat = track(
    new THREE.MeshStandardMaterial({
      map: resMaps.map,
      emissive: 0xffc67a,
      emissiveMap: resMaps.emissiveMap,
      emissiveIntensity: 0,
      roughness: 0.84,
      metalness: 0.08,
    })
  );
  const roofMat = track(new THREE.MeshStandardMaterial({ color: 0x5c6469, roughness: 0.85, metalness: 0.2 }));
  const cityGroundMat = track(
    new THREE.MeshStandardMaterial({
      map: cityGroundMaps.map,
      emissive: 0xffc573,
      emissiveMap: cityGroundMaps.emissiveMap,
      emissiveIntensity: 0,
      alphaMap: cityGroundMaps.alphaMap,
      transparent: true,
      roughness: 0.94,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const beaconMat = track(new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
  const streetGlowMat = track(new THREE.MeshBasicMaterial({ color: 0xffca7a }));
  const roadAsphaltMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x262a2e,
      roughness: 0.88,
      metalness: 0.06,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );

  // Helper: oriented runway exclusion so Gulshan/Banani sit next to Dhaka airport realistically without blocking runway!
  const isNearRunwayCorridor = (bx: number, bz: number, padAlong: number, padCross: number): boolean => {
    for (const ap of AIRPORTS) {
      const apPos = latLonToWorld(ap.lat, ap.lon);
      const dx = bx - apPos.x;
      const dz = bz - apPos.z;
      if (dx * dx + dz * dz > 3400 * 3400) continue;
      const hRad = (ap.runwayHeadingDeg * Math.PI) / 180;
      const cosH = Math.cos(hRad);
      const sinH = Math.sin(hRad);
      const along = Math.abs(dx * sinH - dz * cosH);
      const cross = Math.abs(dx * cosH + dz * sinH);
      if (along < ap.runwayLengthM * 0.54 + padAlong && cross < padCross) {
        return true;
      }
    }
    return false;
  };

  // Pre-build shared unit geometries for high-FPS instancing
  const bldgGeo = track(new THREE.BoxGeometry(1, 1, 1));
  const crownGeo = track(new THREE.BoxGeometry(1, 1, 1));
  const beaconGeo = track(new THREE.SphereGeometry(2.4, 6, 6));
  const cityLampGeo = track(new THREE.SphereGeometry(2.6, 5, 5));
  const cityPadGeo = track(new THREE.PlaneGeometry(1, 1, 10, 10));
  cityPadGeo.rotateX(-Math.PI / 2);

  const glassMatrices: THREE.Matrix4[] = [];
  const glassColors: THREE.Color[] = [];
  const resMatrices: THREE.Matrix4[] = [];
  const resColors: THREE.Color[] = [];
  const crownMatrices: THREE.Matrix4[] = [];
  const beaconMatrices: THREE.Matrix4[] = [];
  const lampMatrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  const glassPalette = [0xa8cbe2, 0x8bb6d1, 0xbcd4e4, 0x7aa3bf, 0xc9dce8, 0x829fb0];
  const resPalette = [0xd8d3c8, 0xcfc4b4, 0xc8b29e, 0xd4cfc7, 0xadb5ba, 0xc5b8a8, 0xbec7be];

  let citySeed = 2026;
  const cRand = () => {
    citySeed = (citySeed * 1664525 + 1013904223) % 4294967296;
    return citySeed / 4294967296;
  };

  CITIES.forEach((city) => {
    const p = latLonToWorld(city.lat, city.lon);
    const isDhaka = city.name === 'Dhaka';
    const spread = isDhaka ? 2050 : city.size === 'major' ? 1480 : city.size === 'medium' ? 860 : 520;
    const padSize = spread * 2.15;
    const padY = getGroundHeight(p.x, p.z) + 0.55;

    // Terrain-hugging urban street-grid ground apron blended seamlessly into green fields
    const padGeo = track(cityPadGeo.clone());
    const pAttr = padGeo.attributes.position as THREE.BufferAttribute;
    for (let vi = 0; vi < pAttr.count; vi++) {
      const wx = p.x + pAttr.getX(vi) * padSize;
      const wz = p.z + pAttr.getZ(vi) * padSize;
      pAttr.setX(vi, pAttr.getX(vi) * padSize);
      pAttr.setZ(vi, pAttr.getZ(vi) * padSize);
      pAttr.setY(vi, getGroundHeight(wx, wz) + 0.9);
    }
    padGeo.computeVertexNormals();
    const pad = new THREE.Mesh(padGeo, cityGroundMat);
    pad.position.set(p.x, 0, p.z);
    pad.receiveShadow = false;
    group.add(pad);

    // Scenic urban lake (Hatirjheel) right inside central Dhaka
    if (isDhaka) {
      const hjGeo = track(new THREE.PlaneGeometry(460, 120));
      hjGeo.rotateX(-Math.PI / 2);
      const hj = new THREE.Mesh(hjGeo, waterMat);
      hj.position.set(p.x - 10, padY + 0.25, p.z + 180);
      hj.rotation.y = 0.28;
      group.add(hj);

      // Dhaka Elevated Expressway corridor connecting Hazrat Shahjalal (VGHS) into Dhaka CBD
      const dacPos = latLonToWorld(23.8433, 90.3978);
      const rx = (dacPos.x + p.x) * 0.5 + 185;
      const rz = (dacPos.z + p.z) * 0.5;
      const rLen = Math.hypot(p.x - dacPos.x, p.z - dacPos.z) + 650;
      const expGeo = track(new THREE.BoxGeometry(28, 3.2, rLen));
      const exp = new THREE.Mesh(expGeo, roadAsphaltMat);
      exp.position.set(rx, padY + 7.5, rz);
      exp.rotation.y = Math.atan2(p.x - dacPos.x, p.z - dacPos.z);
      exp.receiveShadow = true;
      group.add(exp);

      // Glowing amber expressway lamps along the corridor at night
      for (let s = -8; s <= 8; s++) {
        const t = (s + 8) / 16;
        const lx = THREE.MathUtils.lerp(dacPos.x + 220, p.x + 150, t);
        const lz = THREE.MathUtils.lerp(dacPos.z, p.z, t);
        dummy.position.set(lx, padY + 12.5, lz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        lampMatrices.push(dummy.matrix.clone());
      }
    }

    const totalCount = isDhaka ? 340 : city.size === 'major' ? 165 : city.size === 'medium' ? 78 : 34;
    const gridYaw = isDhaka ? 0.08 : (cRand() - 0.5) * 0.35;
    const cosG = Math.cos(gridYaw);
    const sinG = Math.sin(gridYaw);

    for (let i = 0; i < totalCount; i++) {
      const ang = cRand() * Math.PI * 2;
      const dist = Math.pow(cRand(), 0.72) * spread;
      // Snap buildings loosely onto an urban avenue grid for realistic aerial blocks
      const localX = Math.round((Math.cos(ang) * dist) / 56) * 56 + (cRand() - 0.5) * 14;
      const localZ = Math.round((Math.sin(ang) * dist) / 56) * 56 + (cRand() - 0.5) * 14;
      const bx = p.x + localX * cosG - localZ * sinG;
      const bz = p.z + localX * sinG + localZ * cosG;

      // Keep runways and approach paths strictly clear of skyscrapers!
      if (isNearRunwayCorridor(bx, bz, 480, 480)) continue;

      const by = getGroundHeight(bx, bz);
      const isCore = dist < (isDhaka ? 760 : 480);
      const isSkyscraper = city.hasSkyline && isCore && cRand() > (isDhaka ? 0.34 : 0.48);

      if (isSkyscraper) {
        const bw = 26 + cRand() * 34;
        const bd = 26 + cRand() * 34;
        const bh = (isDhaka ? 65 : 52) + cRand() * (isDhaka ? 155 : 95);

        dummy.position.set(bx, by + bh * 0.5 - 1, bz);
        dummy.rotation.set(0, gridYaw + (cRand() > 0.5 ? Math.PI * 0.5 : 0), 0);
        dummy.scale.set(bw, bh, bd);
        dummy.updateMatrix();
        glassMatrices.push(dummy.matrix.clone());
        glassColors.push(new THREE.Color(glassPalette[Math.floor(cRand() * glassPalette.length)]));

        // Stepped modern architectural penthouse crown on top of tall glass towers
        const ch = 10 + cRand() * 20;
        dummy.position.set(bx, by + bh + ch * 0.5 - 1.2, bz);
        dummy.scale.set(bw * 0.68, ch, bd * 0.68);
        dummy.updateMatrix();
        crownMatrices.push(dummy.matrix.clone());

        // Red aviation warning beacon atop tall Dhaka/Chattogram towers (visible at night/fog)
        if (bh > 110) {
          dummy.position.set(bx, by + bh + ch + 2, bz);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          beaconMatrices.push(dummy.matrix.clone());
        }
      } else {
        const bw = 20 + cRand() * 34;
        const bd = 18 + cRand() * 34;
        const bh =
          city.size === 'major'
            ? 14 + cRand() * (isCore ? 56 : 30)
            : 11 + cRand() * (city.size === 'medium' ? 28 : 18);

        dummy.position.set(bx, by + bh * 0.5 - 1, bz);
        dummy.rotation.set(0, gridYaw + (cRand() > 0.5 ? Math.PI * 0.5 : 0), 0);
        dummy.scale.set(bw, bh, bd);
        dummy.updateMatrix();
        resMatrices.push(dummy.matrix.clone());
        resColors.push(new THREE.Color(resPalette[Math.floor(cRand() * resPalette.length)]));

        // Rooftop parapet / elevator core on mid-rise concrete blocks
        if (bh > 24 && cRand() > 0.45) {
          dummy.position.set(bx + (cRand() - 0.5) * 4, by + bh + 2.2, bz + (cRand() - 0.5) * 4);
          dummy.scale.set(bw * 0.34, 5.2, bd * 0.34);
          dummy.updateMatrix();
          crownMatrices.push(dummy.matrix.clone());
        }
      }

      // Sparse warm streetlamp dots around the city for night atmosphere
      if (i % 7 === 0) {
        dummy.position.set(bx + 18, by + 5.5, bz + 18);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        lampMatrices.push(dummy.matrix.clone());
      }
    }
  });

  if (glassMatrices.length > 0) {
    const glassInst = new THREE.InstancedMesh(bldgGeo, glassTowerMat, glassMatrices.length);
    glassMatrices.forEach((m, i) => {
      glassInst.setMatrixAt(i, m);
      glassInst.setColorAt(i, glassColors[i]);
    });
    glassInst.instanceMatrix.needsUpdate = true;
    if (glassInst.instanceColor) glassInst.instanceColor.needsUpdate = true;
    glassInst.computeBoundingSphere();
    glassInst.castShadow = false;
    glassInst.receiveShadow = true;
    group.add(glassInst);
  }

  if (resMatrices.length > 0) {
    const resInst = new THREE.InstancedMesh(bldgGeo, resBldgMat, resMatrices.length);
    resMatrices.forEach((m, i) => {
      resInst.setMatrixAt(i, m);
      resInst.setColorAt(i, resColors[i]);
    });
    resInst.instanceMatrix.needsUpdate = true;
    if (resInst.instanceColor) resInst.instanceColor.needsUpdate = true;
    resInst.computeBoundingSphere();
    resInst.castShadow = false;
    resInst.receiveShadow = true;
    group.add(resInst);
  }

  if (crownMatrices.length > 0) {
    const crownInst = new THREE.InstancedMesh(crownGeo, roofMat, crownMatrices.length);
    crownMatrices.forEach((m, i) => crownInst.setMatrixAt(i, m));
    crownInst.instanceMatrix.needsUpdate = true;
    crownInst.computeBoundingSphere();
    group.add(crownInst);
  }

  if (beaconMatrices.length > 0) {
    const beaconInst = new THREE.InstancedMesh(beaconGeo, beaconMat, beaconMatrices.length);
    beaconMatrices.forEach((m, i) => beaconInst.setMatrixAt(i, m));
    beaconInst.instanceMatrix.needsUpdate = true;
    beaconInst.computeBoundingSphere();
    nightLightsGroup.add(beaconInst);
  }

  if (lampMatrices.length > 0) {
    const lampInst = new THREE.InstancedMesh(cityLampGeo, streetGlowMat, lampMatrices.length);
    lampMatrices.forEach((m, i) => lampInst.setMatrixAt(i, m));
    lampInst.instanceMatrix.needsUpdate = true;
    lampInst.computeBoundingSphere();
    nightLightsGroup.add(lampInst);
  }

  // ==================== 7B. LIVING BANGLADESH CITIES (METRO, STADIUMS, MOSQUES, PORT, BOATS, TRAFFIC) ====================
  const metroTrainGroup = new THREE.Group();
  const riverBoats: Array<{ mesh: THREE.Object3D; startX: number; startZ: number; endX: number; endZ: number; speed: number; phase: number; y: number }> = [];
  const trafficDots: Array<{ mesh: THREE.Mesh; t: number; dir: number; speed: number; x0: number; z0: number; x1: number; z1: number; y: number }> = [];

  const dhakaPos = latLonToWorld(23.7806, 90.4076);
  const dacAptPos = latLonToWorld(23.8433, 90.3978);
  const dhakaBaseY = getGroundHeight(dhakaPos.x, dhakaPos.z);

  // 1) Dhaka MRT-6 Elevated Metro Rail Viaduct & Moving Sleek Train
  const mrtStartX = dacAptPos.x - 190;
  const mrtStartZ = dacAptPos.z - 220;
  const mrtEndX = dhakaPos.x - 170;
  const mrtEndZ = dhakaPos.z + 520;
  const mrtLen = Math.hypot(mrtEndX - mrtStartX, mrtEndZ - mrtStartZ);
  const mrtYaw = Math.atan2(mrtEndX - mrtStartX, mrtEndZ - mrtStartZ);
  const mrtY = dhakaBaseY + 13.5;

  const viaductGeo = track(new THREE.BoxGeometry(11, 2.4, mrtLen));
  const viaduct = new THREE.Mesh(viaductGeo, concreteMat);
  viaduct.position.set((mrtStartX + mrtEndX) * 0.5, mrtY, (mrtStartZ + mrtEndZ) * 0.5);
  viaduct.rotation.y = mrtYaw;
  group.add(viaduct);

  // Elevated concrete piers along MRT-6 viaduct (instanced for minimal draw calls)
  const pierGeo = track(new THREE.CylinderGeometry(2.2, 2.8, 15, 8));
  const pierCount = 16;
  const pierInst = new THREE.InstancedMesh(pierGeo, concreteMat, pierCount);
  for (let i = 0; i < pierCount; i++) {
    const f = i / (pierCount - 1);
    const px = THREE.MathUtils.lerp(mrtStartX, mrtEndX, f);
    const pz = THREE.MathUtils.lerp(mrtStartZ, mrtEndZ, f);
    dummy.position.set(px, getGroundHeight(px, pz) + 7.2, pz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pierInst.setMatrixAt(i, dummy.matrix);
  }
  pierInst.instanceMatrix.needsUpdate = true;
  pierInst.computeBoundingSphere();
  group.add(pierInst);

  // Sleek white-and-emerald Dhaka Metro train cars
  const mrtBodyMat = track(new THREE.MeshStandardMaterial({ color: 0xeef3f6, roughness: 0.28, metalness: 0.25 }));
  const mrtStripeMat = track(new THREE.MeshStandardMaterial({ color: 0x0a7a58, roughness: 0.35, metalness: 0.15 }));
  const mrtRedMat = track(new THREE.MeshStandardMaterial({ color: 0xd6333f, roughness: 0.35, metalness: 0.15 }));
  const mrtCarGeo = track(new THREE.BoxGeometry(5.6, 5.2, 28));
  const mrtBandGeo = track(new THREE.BoxGeometry(5.8, 1.3, 28.1));
  for (let c = 0; c < 4; c++) {
    const car = new THREE.Mesh(mrtCarGeo, mrtBodyMat);
    car.position.set(0, 0, (c - 1.5) * 30);
    metroTrainGroup.add(car);
    const band = new THREE.Mesh(mrtBandGeo, c % 2 === 0 ? mrtStripeMat : mrtRedMat);
    band.position.set(0, -0.4, (c - 1.5) * 30);
    metroTrainGroup.add(band);
  }
  metroTrainGroup.position.set(mrtStartX, mrtY + 3.8, mrtStartZ);
  metroTrainGroup.rotation.y = mrtYaw;
  group.add(metroTrainGroup);

  // 2) Moving Highway Headlights & Taillights along Dhaka Elevated Expressway
  const carLightGeo = track(new THREE.SphereGeometry(2.0, 5, 5));
  const headlightMat = track(new THREE.MeshBasicMaterial({ color: 0xfff0c2 }));
  const taillightMat = track(new THREE.MeshBasicMaterial({ color: 0xff3b3b }));
  for (let i = 0; i < 16; i++) {
    const dir = i % 2 === 0 ? 1 : -1;
    const dot = new THREE.Mesh(carLightGeo, dir > 0 ? headlightMat : taillightMat);
    const laneOffset = dir * 6.5;
    trafficDots.push({
      mesh: dot,
      t: i / 16,
      dir,
      speed: 0.045 + (i % 4) * 0.012,
      x0: dacAptPos.x + 210 + laneOffset,
      z0: dacAptPos.z - 220,
      x1: dhakaPos.x + 150 + laneOffset,
      z1: dhakaPos.z + 240,
      y: dhakaBaseY + 10.5,
    });
    nightLightsGroup.add(dot);
  }

  // 3) Iconic Stadium Bowls with Emerald Pitch & Floodlight Towers (Dhaka & Chattogram)
  const stadiumTurfMat = track(new THREE.MeshStandardMaterial({ color: 0x2c7d3c, roughness: 0.9 }));
  const stadiumGlowMat = track(new THREE.MeshBasicMaterial({ color: 0xfff7dc }));
  const stadiumCoords = [
    { lat: 23.7279, lon: 90.4136, scale: 1.05 }, // Bangabandhu National Stadium, Dhaka
    { lat: 23.8069, lon: 90.3636, scale: 0.95 }, // Sher-e-Bangla Mirpur Stadium
    { lat: 22.3556, lon: 91.7975, scale: 0.85 }, // Chattogram Zahur Ahmed Stadium
  ];
  stadiumCoords.forEach((st) => {
    const sp = latLonToWorld(st.lat, st.lon);
    if (isNearRunwayCorridor(sp.x, sp.z, 380, 380)) return;
    const sy = getGroundHeight(sp.x, sp.z);
    const sg = new THREE.Group();
    sg.position.set(sp.x, sy, sp.z);
    const bowl = new THREE.Mesh(
      track(new THREE.TorusGeometry(62 * st.scale, 15 * st.scale, 8, 22)),
      concreteMat
    );
    bowl.rotation.x = Math.PI / 2;
    bowl.position.y = 14 * st.scale;
    sg.add(bowl);
    const turf = new THREE.Mesh(track(new THREE.CircleGeometry(52 * st.scale, 20)), stadiumTurfMat);
    turf.rotation.x = -Math.PI / 2;
    turf.position.y = 1.6;
    sg.add(turf);
    // 4 tall stadium floodlight masts glowing warmly at night
    const lampGeo = track(new THREE.BoxGeometry(11, 6, 4));
    for (let fl = 0; fl < 4; fl++) {
      const ang = (fl * Math.PI) / 2 + Math.PI / 4;
      const fx = Math.cos(ang) * 76 * st.scale;
      const fz = Math.sin(ang) * 76 * st.scale;
      const mast = new THREE.Mesh(track(new THREE.CylinderGeometry(1.6, 2.2, 58 * st.scale, 6)), steelMat);
      mast.position.set(fx, 29 * st.scale, fz);
      sg.add(mast);
      const lamp = new THREE.Mesh(lampGeo, stadiumGlowMat);
      lamp.position.set(sp.x + fx, sy + 58 * st.scale, sp.z + fz);
      lamp.lookAt(sp.x, sy + 10, sp.z);
      nightLightsGroup.add(lamp);
    }
    group.add(sg);
  });

  // 4) Iconic White Mosque Domes & Slender Minarets across major Bangladesh cities
  const domeGeo = track(new THREE.SphereGeometry(14, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52));
  const minaretGeo = track(new THREE.CylinderGeometry(1.6, 2.8, 52, 8));
  const mosqueBaseGeo = track(new THREE.BoxGeometry(44, 16, 44));
  const mosqueLocations = [
    { lat: 23.7294, lon: 90.4119 }, // Baitul Mukarram area, Dhaka
    { lat: 23.7605, lon: 90.3895 }, // Farmgate area
    { lat: 22.3452, lon: 91.8124 }, // Chattogram Anderkilla
    { lat: 24.9001, lon: 91.8682 }, // Sylhet Shah Jalal Dargah
    { lat: 24.369, lon: 88.618 },   // Rajshahi
    { lat: 22.825, lon: 89.55 },    // Khulna
    { lat: 22.704, lon: 90.365 },   // Barishal
  ];
  mosqueLocations.forEach((ml) => {
    const mp = latLonToWorld(ml.lat, ml.lon);
    if (isNearRunwayCorridor(mp.x, mp.z, 360, 360)) return;
    const my = getGroundHeight(mp.x, mp.z);
    const mg = new THREE.Group();
    mg.position.set(mp.x, my, mp.z);
    const base = new THREE.Mesh(mosqueBaseGeo, whiteMat);
    base.position.y = 8;
    mg.add(base);
    const dome = new THREE.Mesh(domeGeo, whiteMat);
    dome.position.y = 16;
    mg.add(dome);
    [-18, 18].forEach((mx) => {
      const min = new THREE.Mesh(minaretGeo, whiteMat);
      min.position.set(mx, 26, -18);
      mg.add(min);
    });
    group.add(mg);
  });

  // 5) Chattogram Seaport Iconic Red & White Container Gantry Cranes along Karnaphuli River
  const craneRedMat = track(new THREE.MeshStandardMaterial({ color: 0xc93a32, roughness: 0.45, metalness: 0.45 }));
  const portBase = latLonToWorld(22.307, 91.797);
  const portY = getGroundHeight(portBase.x, portBase.z);
  for (let i = 0; i < 6; i++) {
    const cx = portBase.x + i * 74 - 180;
    const cz = portBase.z + i * 24 - 60;
    const cg = new THREE.Group();
    cg.position.set(cx, portY, cz);
    const legs = new THREE.Mesh(track(new THREE.BoxGeometry(14, 52, 16)), craneRedMat);
    legs.position.y = 26;
    cg.add(legs);
    const boom = new THREE.Mesh(track(new THREE.BoxGeometry(6, 5, 76)), whiteMat);
    boom.position.set(0, 46, -24);
    cg.add(boom);
    group.add(cg);
  }

  // 6) Drifting River Cargo Barges & Traditional Country Boats on Padma / Buriganga / Karnaphuli
  const hullMat = track(new THREE.MeshStandardMaterial({ color: 0x3b2a22, roughness: 0.85 }));
  const bargeCargoMat = track(new THREE.MeshStandardMaterial({ color: 0x9e3b2e, roughness: 0.7 }));
  const boatCoords = [
    { lat0: 23.47, lon0: 90.22, lat1: 23.41, lon1: 90.34, speed: 0.015 }, // Padma River near Bridge
    { lat0: 23.43, lon0: 90.31, lat1: 23.48, lon1: 90.19, speed: 0.012 },
    { lat0: 23.70, lon0: 90.39, lat1: 23.64, lon1: 90.48, speed: 0.018 }, // Buriganga River
    { lat0: 22.30, lon0: 91.77, lat1: 22.25, lon1: 91.85, speed: 0.016 }, // Karnaphuli River
    { lat0: 22.26, lon0: 91.84, lat1: 22.31, lon1: 91.76, speed: 0.013 },
    { lat0: 21.40, lon0: 91.94, lat1: 21.28, lon1: 91.99, speed: 0.011 }, // Bay of Bengal near Cox's Bazar
  ];
  boatCoords.forEach((bc, idx) => {
    const p0 = latLonToWorld(bc.lat0, bc.lon0);
    const p1 = latLonToWorld(bc.lat1, bc.lon1);
    const bg = new THREE.Group();
    const hull = new THREE.Mesh(track(new THREE.BoxGeometry(10, 4, 34)), hullMat);
    hull.position.y = 2;
    bg.add(hull);
    const cargo = new THREE.Mesh(track(new THREE.BoxGeometry(7.5, 4.5, 19)), idx % 2 === 0 ? bargeCargoMat : whiteMat);
    cargo.position.set(0, 5.2, 2);
    bg.add(cargo);
    const lamp = new THREE.Mesh(track(new THREE.SphereGeometry(1.5, 5, 5)), stadiumGlowMat);
    lamp.position.set(0, 9.2, -10);
    bg.add(lamp);
    bg.rotation.y = Math.atan2(p1.x - p0.x, p1.z - p0.z);
    const by = Math.max(1.2, Math.min(getGroundHeight(p0.x, p0.z) + 1.0, 12));
    riverBoats.push({
      mesh: bg,
      startX: p0.x,
      startZ: p0.z,
      endX: p1.x,
      endZ: p1.z,
      speed: bc.speed,
      phase: idx * 0.17,
      y: by,
    });
    group.add(bg);
  });

  // 7) Iconic Dhaka Rooftop Concrete Water Tanks (instanced for ultra-fast aerial realism!)
  const tankGeo = track(new THREE.CylinderGeometry(3.2, 3.2, 4.2, 8));
  const tankMatrices: THREE.Matrix4[] = [];
  for (let i = 0; i < Math.min(220, resMatrices.length); i += 2) {
    const srcM = resMatrices[i];
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    srcM.decompose(p, q, s);
    dummy.position.set(p.x + (i % 3 - 1) * 3, p.y + s.y * 0.5 + 2.0, p.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    tankMatrices.push(dummy.matrix.clone());
  }
  if (tankMatrices.length > 0) {
    const tankInst = new THREE.InstancedMesh(tankGeo, concreteMat, tankMatrices.length);
    tankMatrices.forEach((m, i) => tankInst.setMatrixAt(i, m));
    tankInst.instanceMatrix.needsUpdate = true;
    tankInst.computeBoundingSphere();
    group.add(tankInst);
  }

  // ==================== 8. INSTANCED TREES & URBAN BOULEVARD GREENERY ====================
  const treeGeo = track(new THREE.ConeGeometry(16, 34, 6));
  const treeMat = track(new THREE.MeshStandardMaterial({ color: 0x3b6332, roughness: 0.94 }));
  const treeMatrices: THREE.Matrix4[] = [];
  const treeColors: THREE.Color[] = [];
  const treeCount = 650;
  for (let i = 0; i < treeCount; i++) {
    const tx = (Math.random() - 0.5) * 44000;
    const tz = (Math.random() - 0.5) * 48000;
    const ty = getGroundHeight(tx, tz);
    if (ty < 1.5) continue;
    let skip = false;
    for (const ap of AIRPORTS) {
      const apPos = latLonToWorld(ap.lat, ap.lon);
      if (Math.hypot(tx - apPos.x, tz - apPos.z) < 1050) {
        skip = true;
        break;
      }
    }
    if (skip) continue;
    const s = 0.75 + Math.random() * 1.1;
    dummy.position.set(tx, ty + 14 * s, tz);
    dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    treeMatrices.push(dummy.matrix.clone());
    treeColors.push(new THREE.Color().setHSL(0.28 + (Math.random() - 0.5) * 0.06, 0.35, 0.28 + Math.random() * 0.14));
  }
  const treeInst = new THREE.InstancedMesh(treeGeo, treeMat, treeMatrices.length);
  treeMatrices.forEach((m, i) => {
    treeInst.setMatrixAt(i, m);
    treeInst.setColorAt(i, treeColors[i]);
  });
  treeInst.instanceMatrix.needsUpdate = true;
  if (treeInst.instanceColor) treeInst.instanceColor.needsUpdate = true;
  treeInst.computeBoundingSphere();
  group.add(treeInst);

  // ==================== 9. DYNAMIC CLOUDS ====================
  const cloudGroup = new THREE.Group();
  const cloudTex = track(createCloudTexture());
  const cloudMat = track(
    new THREE.SpriteMaterial({
      map: cloudTex,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      color: 0xffffff,
    })
  );
  for (let i = 0; i < 65; i++) {
    const sprite = new THREE.Sprite(cloudMat);
    const scale = 650 + Math.random() * 900;
    sprite.scale.set(scale * 1.7, scale * 0.55, 1);
    sprite.position.set(
      (Math.random() - 0.5) * 28000,
      950 + Math.random() * 1450,
      (Math.random() - 0.5) * 28000
    );
    cloudGroup.add(sprite);
  }
  group.add(cloudGroup);

  // ==================== 10. RAIN PARTICLES ====================
  const rainCount = 900;
  const rainPositions = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i++) {
    rainPositions[i * 3] = (Math.random() - 0.5) * 260;
    rainPositions[i * 3 + 1] = Math.random() * 140 - 40;
    rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 260;
  }
  const rainGeo = track(new THREE.BufferGeometry());
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = track(
    new THREE.PointsMaterial({
      color: 0xcde1f5,
      size: 1.4,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    })
  );
  const rainPoints = new THREE.Points(rainGeo, rainMat);
  rainPoints.visible = false;
  rainPoints.frustumCulled = false;
  group.add(rainPoints);

  group.add(nightLightsGroup);
  scene.add(group);

  let currentTimePreset: TimeOfDayPreset = 'morning';
  let baseSunIntensity = SKY_PRESETS.morning.sunIntensity;
  let lightningTimer = 0;

  const applyEnvironment = (time: TimeOfDayPreset, weather: WeatherType) => {
    currentTimePreset = time;
    const p = SKY_PRESETS[time];
    const zenith = new THREE.Color(p.zenith);
    const horizon = new THREE.Color(p.horizon);
    const fogCol = new THREE.Color(p.fogColor);

    let fogDensity = 0.000048;
    let cloudOpacity = 0.5;
    let sunMul = 1.0;

    if (weather === 'cloudy') {
      fogDensity = 0.000072;
      cloudOpacity = 0.85;
      horizon.lerp(new THREE.Color(0x9ea8b2), 0.45);
      zenith.lerp(new THREE.Color(0x556270), 0.5);
      fogCol.copy(horizon);
      sunMul = 0.68;
    } else if (weather === 'rain') {
      fogDensity = 0.00014;
      cloudOpacity = 0.92;
      horizon.lerp(new THREE.Color(0x63707d), 0.65);
      zenith.lerp(new THREE.Color(0x36414c), 0.7);
      fogCol.copy(horizon);
      sunMul = 0.48;
    } else if (weather === 'thunderstorm') {
      fogDensity = 0.00018;
      cloudOpacity = 0.96;
      horizon.lerp(new THREE.Color(0x333c46), 0.78);
      zenith.lerp(new THREE.Color(0x181f26), 0.82);
      fogCol.copy(horizon);
      sunMul = 0.34;
    } else if (weather === 'fog') {
      fogDensity = 0.00042;
      cloudOpacity = 0.75;
      horizon.lerp(new THREE.Color(0xc5ced4), 0.5);
      fogCol.copy(horizon);
      sunMul = 0.55;
    } else if (weather === 'mist') {
      fogDensity = 0.00022;
      cloudOpacity = 0.62;
      sunMul = 0.8;
    } else if (weather === 'windy') {
      fogDensity = 0.000062;
      cloudOpacity = 0.68;
      sunMul = 0.92;
    }

    const elevRad = (p.sunElevDeg * Math.PI) / 180;
    const azimRad = (p.sunAzimDeg * Math.PI) / 180;
    const sunDir = new THREE.Vector3(
      Math.cos(elevRad) * Math.sin(azimRad),
      Math.sin(elevRad),
      -Math.cos(elevRad) * Math.cos(azimRad)
    ).normalize();

    skyUniforms.uZenith.value.copy(zenith);
    skyUniforms.uHorizon.value.copy(horizon);
    skyUniforms.uSunDir.value.copy(sunDir);
    skyUniforms.uSunColor.value.setHex(p.sunColor);

    baseSunIntensity = p.sunIntensity * sunMul;
    sunLight.color.setHex(p.sunColor);
    sunLight.intensity = baseSunIntensity;
    hemiLight.color.setHex(p.hemiSky);
    hemiLight.groundColor.setHex(p.hemiGround);
    hemiLight.intensity = p.hemiIntensity * (0.75 + 0.25 * sunMul);

    scene.fog = new THREE.FogExp2(fogCol.getHex(), fogDensity);
    scene.background = fogCol;

    cloudMat.opacity = cloudOpacity;
    cloudMat.color.setHex(weather === 'thunderstorm' ? 0x5d6772 : time === 'night' ? 0x263242 : time === 'sunset' ? 0xf7b999 : 0xffffff);
    starMat.opacity = weather === 'clear' || weather === 'windy' ? p.stars : p.stars * 0.2;
    const lightsActive = p.lightsOn || weather === 'fog' || weather === 'thunderstorm' || weather === 'rain';
    nightLightsGroup.visible = lightsActive;
    rainPoints.visible = weather === 'rain' || weather === 'thunderstorm';
    const cityGlow = time === 'night' ? 1.35 : time === 'sunset' ? 0.72 : time === 'sunrise' ? 0.55 : lightsActive ? 0.42 : 0.0;
    glassTowerMat.emissiveIntensity = cityGlow;
    resBldgMat.emissiveIntensity = cityGlow * 0.88;
    cityGroundMat.emissiveIntensity = time === 'night' ? 1.15 : time === 'sunset' ? 0.55 : time === 'sunrise' ? 0.35 : 0.0;
  };

  const updateDynamic = (_time: number, dt: number, aircraftPos: THREE.Vector3, weather: WeatherType) => {
    // Keep sky dome & stars centered on camera/aircraft so horizon never shifts
    skyMesh.position.copy(aircraftPos);
    starsPoints.position.copy(aircraftPos);

    // Move directional sun shadow frustum to follow player aircraft closely for crisp shadows
    const p = SKY_PRESETS[currentTimePreset];
    const elevRad = (p.sunElevDeg * Math.PI) / 180;
    const azimRad = (p.sunAzimDeg * Math.PI) / 180;
    sunLight.position.set(
      aircraftPos.x + Math.cos(elevRad) * Math.sin(azimRad) * 1600,
      aircraftPos.y + Math.sin(elevRad) * 1600,
      aircraftPos.z - Math.cos(elevRad) * Math.cos(azimRad) * 1600
    );
    sunLight.target.position.copy(aircraftPos);

    // Drift clouds gently with wind
    const driftSpeed = weather === 'thunderstorm' ? 45 : weather === 'windy' ? 32 : 12;
    for (let i = 0; i < cloudGroup.children.length; i++) {
      const sp = cloudGroup.children[i];
      sp.position.x += driftSpeed * dt;
      if (sp.position.x > aircraftPos.x + 15000) sp.position.x -= 30000;
      if (sp.position.x < aircraftPos.x - 15000) sp.position.x += 30000;
      if (sp.position.z > aircraftPos.z + 15000) sp.position.z -= 30000;
      if (sp.position.z < aircraftPos.z - 15000) sp.position.z += 30000;
    }

    // Rain streak fall centered around aircraft
    if (rainPoints.visible) {
      rainPoints.position.set(aircraftPos.x, aircraftPos.y, aircraftPos.z);
      const posArr = rainGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < rainCount; i++) {
        let py = posArr.getY(i) - 115 * dt;
        if (py < -45) py = 95;
        posArr.setY(i, py);
      }
      posArr.needsUpdate = true;
    }

    // Subtle lightning flash in thunderstorm
    if (weather === 'thunderstorm') {
      lightningTimer -= dt;
      if (lightningTimer <= 0 && Math.random() < dt * 0.16) {
        sunLight.intensity = 6.5;
        lightningTimer = 0.14;
      } else if (lightningTimer > 0) {
        sunLight.intensity = 4.2;
      } else {
        sunLight.intensity += (baseSunIntensity - sunLight.intensity) * Math.min(1, dt * 8);
      }
    }

    // Animate Dhaka MRT-6 Metro Rail train smoothly back & forth along elevated viaduct
    const mrtPhase = 0.5 + 0.5 * Math.sin(_time * 0.085);
    metroTrainGroup.position.set(
      THREE.MathUtils.lerp(mrtStartX, mrtEndX, mrtPhase),
      mrtY + 3.8,
      THREE.MathUtils.lerp(mrtStartZ, mrtEndZ, mrtPhase)
    );

    // Animate moving Dhaka Elevated Expressway traffic headlights & taillights
    for (let i = 0; i < trafficDots.length; i++) {
      const td = trafficDots[i];
      td.t = (td.t + td.speed * dt * td.dir + 1) % 1;
      td.mesh.position.set(
        THREE.MathUtils.lerp(td.x0, td.x1, td.t),
        td.y,
        THREE.MathUtils.lerp(td.z0, td.z1, td.t)
      );
    }

    // Animate drifting river cargo barges & country boats
    for (let i = 0; i < riverBoats.length; i++) {
      const rb = riverBoats[i];
      const f = (_time * rb.speed + rb.phase) % 1;
      rb.mesh.position.set(
        THREE.MathUtils.lerp(rb.startX, rb.endX, f),
        rb.y,
        THREE.MathUtils.lerp(rb.startZ, rb.endZ, f)
      );
    }

    // Subtle river/ocean animated ripple drift
    waterTex.offset.x += dt * 0.012;
    waterTex.offset.y += dt * 0.007;
    waterBump.offset.x += dt * 0.016;
    waterBump.offset.y -= dt * 0.009;
  };

  applyEnvironment('morning', 'clear');

  return {
    group,
    cloudGroup,
    nightLightsGroup,
    rainPoints,
    skyMesh,
    starsPoints,
    sunLight,
    hemiLight,
    fillLight,
    waterMat,
    applyEnvironment,
    updateDynamic,
    dispose: () => {
      scene.remove(group);
      disposables.forEach((d) => d.dispose());
    },
  };
}
