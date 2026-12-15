import * as THREE from 'three';

export interface QuantumChamberRig {
  root: THREE.Group;
  outerGimbal: THREE.Group;
  middleGimbal: THREE.Group;
  innerGimbal: THREE.Group;
  telemetryRing: THREE.Mesh;
  coreEnergyRing: THREE.Mesh;
  fresnelMaterial: THREE.ShaderMaterial;
  accentMaterials: THREE.MeshStandardMaterial[];
  innerBalls: Array<{
    mesh: THREE.Mesh;
    angle: number;
    speed: number;
    radius: number;
    yPhase: number;
    yAmp: number;
  }>;
  setAccentColor: (hex: string) => void;
}

/**
 * Generates a high-contrast dark cyber-studio environment map via PMREMGenerator
 * so brushed titanium chamfers and optical glass gleam with realistic reflections.
 */
export function createStudioEnvironment(
  renderer: THREE.WebGLRenderer,
): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#050814');

  const panelGeo = new THREE.PlaneGeometry(1, 1);

  const addLightPanel = (
    color: string,
    intensity: number,
    pos: [number, number, number],
    scale: [number, number],
  ) => {
    const c = new THREE.Color(color).multiplyScalar(intensity);
    const mat = new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(panelGeo, mat);
    mesh.position.set(...pos);
    mesh.scale.set(scale[0], scale[1], 1);
    mesh.lookAt(0, 0, 0);
    envScene.add(mesh);
  };

  // Overhead crisp white softbox
  addLightPanel('#E0F2FE', 3.4, [0, 7, 2], [8, 3.5]);
  // Left Brintell Cyan key strip
  addLightPanel('#00D4FF', 4.0, [-7, 2, 3], [2.2, 8]);
  // Right Electric Blue fill strip
  addLightPanel('#3B82F6', 3.2, [7, 1, 2], [2.4, 7]);
  // Back AI Violet rim accent
  addLightPanel('#8B5CF6', 3.5, [0, -2, -7], [9, 2.5]);
  // Subtle floor bounce
  addLightPanel('#0EA5E9', 1.2, [0, -7, 1], [6, 6]);

  const rt = pmrem.fromScene(envScene, 0.035);
  panelGeo.dispose();
  envScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      (obj.material as THREE.Material).dispose();
    }
  });
  pmrem.dispose();
  return rt.texture;
}

/**
 * Builds a precision beveled arc segment using ExtrudeGeometry for a machined aerospace look.
 */
function createBeveledArcSegment(
  innerR: number,
  outerR: number,
  startAngle: number,
  endAngle: number,
  depth: number,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outerR, startAngle, endAngle, false);
  shape.absarc(0, 0, innerR, endAngle, startAngle, true);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.018,
    bevelSegments: 3,
    curveSegments: 28,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

/**
 * Generates a crisp circular holographic telemetry HUD ring texture.
 */
function createTelemetryRingTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Outer fine guide circle
  ctx.strokeStyle = 'rgba(0, 212, 255, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 465, 0, Math.PI * 2);
  ctx.stroke();

  // Inner dashed circle
  ctx.save();
  ctx.setLineDash([12, 16]);
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 408, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // 72 precision degree tick marks
  for (let i = 0; i < 72; i++) {
    const angle = (i / 72) * Math.PI * 2;
    const isMajor = i % 6 === 0;
    const r0 = isMajor ? 416 : 434;
    const r1 = 458;
    ctx.strokeStyle = isMajor
      ? 'rgba(0, 212, 255, 0.95)'
      : 'rgba(148, 163, 184, 0.42)';
    ctx.lineWidth = isMajor ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * r0, cy + Math.sin(angle) * r0);
    ctx.lineTo(cx + Math.cos(angle) * r1, cy + Math.sin(angle) * r1);
    ctx.stroke();
  }

  // Glowing data arcs
  const arcs: Array<[number, number, string]> = [
    [0.15, 0.85, 'rgba(0, 212, 255, 0.9)'],
    [2.1, 2.8, 'rgba(59, 130, 246, 0.85)'],
    [4.2, 4.95, 'rgba(139, 92, 246, 0.85)'],
  ];
  for (const [a0, a1, color] of arcs) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(cx, cy, 480, a0, a1);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function createQuantumChamber(compact: boolean): QuantumChamberRig {
  const root = new THREE.Group();

  // Shared luxury aerospace materials
  const darkTitaniumMat = new THREE.MeshStandardMaterial({
    color: '#111827',
    metalness: 0.92,
    roughness: 0.22,
    envMapIntensity: 1.5,
  });

  const brushedSteelMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    metalness: 0.95,
    roughness: 0.16,
    envMapIntensity: 1.7,
  });

  const accentMaterials: THREE.MeshStandardMaterial[] = [];
  const createNeonMat = (hex: string, intensity = 2.2) => {
    const mat = new THREE.MeshStandardMaterial({
      color: hex,
      emissive: hex,
      emissiveIntensity: intensity,
      roughness: 0.2,
      metalness: 0.1,
      toneMapped: false,
    });
    accentMaterials.push(mat);
    return mat;
  };

  const primaryNeonMat = createNeonMat('#00D4FF', 2.3);
  const secondaryNeonMat = createNeonMat('#3B82F6', 1.9);

  // 1. Optical Containment Glass Sphere + Custom Fresnel Edge Glow Shader
  const glassGeo = new THREE.SphereGeometry(1.78, 48, 48);
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#0B1B3A',
    metalness: 0.08,
    roughness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 1.0,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    envMapIntensity: 2.0,
  });
  const glassSphere = new THREE.Mesh(glassGeo, glassMat);
  root.add(glassSphere);

  const fresnelMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color('#00D4FF') },
      uIntensity: { value: 1.55 },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float fresnel = pow(1.0 - max(dot(vNormal, vViewDir), 0.0), 3.4);
        gl_FragColor = vec4(uColor * uIntensity, fresnel * 0.78);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const fresnelShell = new THREE.Mesh(
    new THREE.SphereGeometry(1.81, 48, 48),
    fresnelMaterial,
  );
  root.add(fresnelShell);

  // 2. Outer Machined Titanium Gimbal (4 beveled aerospace arcs + glowing conduits + clamp nodes)
  const outerGimbal = new THREE.Group();
  const outerSegCount = 4;
  const outerGap = 0.12;
  for (let i = 0; i < outerSegCount; i++) {
    const a0 = (i / outerSegCount) * Math.PI * 2 + outerGap;
    const a1 = ((i + 1) / outerSegCount) * Math.PI * 2 - outerGap;
    const segMesh = new THREE.Mesh(
      createBeveledArcSegment(2.36, 2.54, a0, a1, 0.12),
      darkTitaniumMat,
    );
    outerGimbal.add(segMesh);

    // Clamp bracket at joint
    const jointAngle = (i / outerSegCount) * Math.PI * 2;
    const clamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.28, 0.24),
      brushedSteelMat,
    );
    clamp.position.set(Math.cos(jointAngle) * 2.45, Math.sin(jointAngle) * 2.45, 0);
    clamp.rotation.z = jointAngle + Math.PI / 2;
    outerGimbal.add(clamp);

    // Precision LED pin on each clamp
    const pin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.28, 12),
      primaryNeonMat,
    );
    pin.rotation.x = Math.PI / 2;
    pin.position.set(Math.cos(jointAngle) * 2.45, Math.sin(jointAngle) * 2.45, 0);
    outerGimbal.add(pin);
  }
  const outerConduit = new THREE.Mesh(
    new THREE.TorusGeometry(2.33, 0.018, 12, 96),
    primaryNeonMat,
  );
  outerGimbal.add(outerConduit);
  outerGimbal.rotation.set(0.45, 0.25, 0);
  root.add(outerGimbal);

  // 3. Middle Gyroscope Gimbal (3 sculpted arcs + steel spine + violet/blue glow)
  const middleGimbal = new THREE.Group();
  const midSegCount = 3;
  for (let i = 0; i < midSegCount; i++) {
    const a0 = (i / midSegCount) * Math.PI * 2 + 0.14;
    const a1 = ((i + 1) / midSegCount) * Math.PI * 2 - 0.14;
    const segMesh = new THREE.Mesh(
      createBeveledArcSegment(2.06, 2.2, a0, a1, 0.09),
      brushedSteelMat,
    );
    middleGimbal.add(segMesh);
  }
  const middleConduit = new THREE.Mesh(
    new THREE.TorusGeometry(2.03, 0.015, 12, 96),
    secondaryNeonMat,
  );
  middleGimbal.add(middleConduit);
  middleGimbal.rotation.set(-0.85, 0.65, 0.2);
  root.add(middleGimbal);

  // 4. Inner Precision Stabilizer Ring (tight around glass chamber)
  const innerGimbal = new THREE.Group();
  const innerRim = new THREE.Mesh(
    new THREE.TorusGeometry(1.88, 0.032, 16, 96),
    darkTitaniumMat,
  );
  innerGimbal.add(innerRim);

  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2;
    const node = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.1, 0.08),
      i % 3 === 0 ? primaryNeonMat : brushedSteelMat,
    );
    node.position.set(Math.cos(angle) * 1.88, Math.sin(angle) * 1.88, 0);
    node.rotation.z = angle;
    innerGimbal.add(node);
  }
  innerGimbal.rotation.set(Math.PI / 2, 0.35, 0);
  root.add(innerGimbal);

  // 5. Holographic Telemetry Dial Ring
  const telemetryGeo = new THREE.RingGeometry(2.58, 3.18, 72);
  const telemetryMat = new THREE.MeshBasicMaterial({
    map: createTelemetryRingTexture(),
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const telemetryRing = new THREE.Mesh(telemetryGeo, telemetryMat);
  telemetryRing.rotation.x = Math.PI / 2 - 0.32;
  root.add(telemetryRing);

  // 6. Magnetic Levitation Base Pedestal (grounds the sculpture like flagship tech hardware)
  const baseGroup = new THREE.Group();
  baseGroup.position.set(0, -2.32, 0);

  const baseOuter = new THREE.Mesh(
    new THREE.TorusGeometry(1.52, 0.075, 20, 72),
    darkTitaniumMat,
  );
  baseOuter.rotation.x = Math.PI / 2;
  baseGroup.add(baseOuter);

  const baseInner = new THREE.Mesh(
    new THREE.TorusGeometry(1.12, 0.045, 16, 64),
    brushedSteelMat,
  );
  baseInner.rotation.x = Math.PI / 2;
  baseInner.position.y = 0.08;
  baseGroup.add(baseInner);

  const coreEnergyRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.32, 0.02, 12, 72),
    primaryNeonMat,
  );
  coreEnergyRing.rotation.x = Math.PI / 2;
  coreEnergyRing.position.y = 0.06;
  baseGroup.add(coreEnergyRing);

  // Upward holographic projection cone
  const beamGeo = new THREE.CylinderGeometry(1.5, 1.05, 1.35, 48, 1, true);
  const beamMat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color('#00D4FF') },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        float fade = pow(1.0 - vUv.y, 2.2) * 0.22;
        gl_FragColor = vec4(uColor, fade);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.y = 0.72;
  baseGroup.add(beam);
  root.add(baseGroup);

  // 7. Internal Tumbling Glossy Metallic Bingo Balls
  const innerBalls: QuantumChamberRig['innerBalls'] = [];
  const ballPalette = ['#00D4FF', '#3B82F6', '#8B5CF6', '#10B981', '#F59E0B'];
  const ballGeo = new THREE.SphereGeometry(0.185, 24, 24);
  const ballMaterials = ballPalette.map(
    (hex) =>
      new THREE.MeshPhysicalMaterial({
        color: hex,
        metalness: 0.35,
        roughness: 0.14,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        envMapIntensity: 1.6,
      }),
  );

  const innerCount = compact ? 14 : 24;
  for (let i = 0; i < innerCount; i++) {
    const mesh = new THREE.Mesh(ballGeo, ballMaterials[i % ballMaterials.length]);
    root.add(mesh);
    innerBalls.push({
      mesh,
      angle: (Math.PI * 2 * i) / innerCount,
      speed: 0.65 + (i % 5) * 0.22,
      radius: 0.42 + (i % 5) * 0.22,
      yPhase: i * 1.05,
      yAmp: 0.45 + (i % 4) * 0.2,
    });
  }

  const setAccentColor = (hex: string) => {
    const color = new THREE.Color(hex);
    fresnelMaterial.uniforms.uColor.value.copy(color);
    beamMat.uniforms.uColor.value.copy(color);
    primaryNeonMat.color.copy(color);
    primaryNeonMat.emissive.copy(color);
  };

  return {
    root,
    outerGimbal,
    middleGimbal,
    innerGimbal,
    telemetryRing,
    coreEnergyRing,
    fresnelMaterial,
    accentMaterials,
    innerBalls,
    setAccentColor,
  };
}
