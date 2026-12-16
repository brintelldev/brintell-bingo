import gsap from 'gsap';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { formatBall } from '../../shared/bingo.js';
import { createBallCanvasTexture, getLetterColor } from './ballTexture.js';
import {
  createQuantumChamber,
  createStudioEnvironment,
  type QuantumChamberRig,
} from './quantumChamber.js';

interface ConfettiPiece {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  spin: THREE.Vector3;
  life: number;
}

export class BingoStage3D {
  private readonly container: HTMLElement;
  private readonly compact: boolean;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly envTexture: THREE.Texture;
  private readonly chamber: QuantumChamberRig;
  private readonly particles: THREE.Points;
  private readonly shockwave: THREE.Mesh;
  private readonly featuredBall: THREE.Mesh;
  private readonly featuredMaterial: THREE.MeshPhysicalMaterial;
  private featuredTexture: THREE.CanvasTexture | null = null;
  private readonly confettiGroup: THREE.Group;
  private confettiGeo: THREE.BoxGeometry | null = null;
  private confettiMaterials: THREE.MeshStandardMaterial[] = [];
  private confettiPieces: ConfettiPiece[] = [];
  private readonly accentLight: THREE.PointLight;
  private readonly resizeObserver: ResizeObserver;
  private readonly animState = { spinBoost: 1, bloomStrength: 0.62 };
  private readonly pointerTarget = { x: 0, y: 0 };
  private readonly pointerCurrent = { x: 0, y: 0 };
  private readonly onPointerMove: (e: PointerEvent) => void;
  private drawTimeline: gsap.core.Timeline | null = null;
  private isDrawing = false;
  private rafId = 0;
  private elapsed = 0;
  private lastTime = 0;
  private disposed = false;

  static isWebGLAvailable(): boolean {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return false;
    }
    try {
      const canvas = document.createElement('canvas');
      const gl = window.WebGLRenderingContext
        ? canvas.getContext('webgl2') || canvas.getContext('webgl')
        : null;
      if (!gl) return false;
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return true;
    } catch {
      return false;
    }
  }

  constructor(container: HTMLElement, options?: { compact?: boolean }) {
    this.container = container;
    this.compact = Boolean(options?.compact);

    const width = Math.max(container.clientWidth, 300);
    const height = Math.max(container.clientHeight, 220);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#070B17');
    this.scene.fog = new THREE.FogExp2('#070B17', 0.045);

    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    this.camera.position.set(0, 0.35, this.compact ? 7.2 : 7.8);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    // Studio PBR environment reflections
    this.envTexture = createStudioEnvironment(this.renderer);
    this.scene.environment = this.envTexture;

    // Cinematic Post-Processing (Selective HDR Bloom: keeps ball text razor-sharp!)
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      this.compact ? 0.45 : 0.62,
      0.55,
      0.86,
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    // Sculpted studio lighting
    this.scene.add(new THREE.AmbientLight('#6E9FFF', 0.55));

    const keyLight = new THREE.DirectionalLight('#FFFFFF', 2.1);
    keyLight.position.set(5, 8, 7);
    this.scene.add(keyLight);

    const rimLight = new THREE.PointLight('#7C3AED', 5.5, 24);
    rimLight.position.set(-5.5, -2.5, -4.5);
    this.scene.add(rimLight);

    this.accentLight = new THREE.PointLight('#00D4FF', 6.0, 22);
    this.accentLight.position.set(3.2, 2.2, 4.5);
    this.scene.add(this.accentLight);

    // Brintell Quantum Gyro-Chamber (sculpted PBR titanium + optical glass + telemetry HUD)
    this.chamber = createQuantumChamber(this.compact);
    this.scene.add(this.chamber.root);

    // Ambient floating data-node particles
    const particleCount = this.compact ? 70 : 150;
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      const r = 3.5 + Math.random() * 4.5;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = r * Math.cos(phi);
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: '#7DD3FC',
      size: this.compact ? 0.045 : 0.055,
      transparent: true,
      opacity: 0.6,
    });
    this.particles = new THREE.Points(particleGeo, particleMat);
    this.scene.add(this.particles);

    // HDR Energy Shockwave Ring on draw reveal
    this.shockwave = new THREE.Mesh(
      new THREE.RingGeometry(0.98, 1.15, 64),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#00D4FF').multiplyScalar(2.1),
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        toneMapped: false,
      }),
    );
    this.shockwave.position.z = 2.35;
    this.scene.add(this.shockwave);

    // Featured Drawn Ball (stunning glossy clearcoat, stays crisp below bloom threshold)
    this.featuredMaterial = new THREE.MeshPhysicalMaterial({
      color: '#FFFFFF',
      roughness: 0.12,
      metalness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.35,
    });
    this.featuredBall = new THREE.Mesh(
      new THREE.SphereGeometry(1.16, 48, 48),
      this.featuredMaterial,
    );
    this.featuredBall.visible = false;
    this.featuredBall.position.set(0, 0, 2.45);
    this.scene.add(this.featuredBall);

    // Confetti container
    this.confettiGroup = new THREE.Group();
    this.scene.add(this.confettiGroup);

    // Subtle pointer parallax so titanium reflections gleam interactively on desktop
    this.onPointerMove = (e: PointerEvent) => {
      if (this.compact) return;
      const rect = this.container.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      this.pointerTarget.x = ((e.clientX - rect.left) / rect.width - 0.5) * 0.9;
      this.pointerTarget.y = -((e.clientY - rect.top) / rect.height - 0.5) * 0.55;
    };
    if (!this.compact) {
      container.addEventListener('pointermove', this.onPointerMove);
    }

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);

    this.lastTime = performance.now();
    this.animate(this.lastTime);
  }

  private applyBallTexture(ballNumber: number): void {
    const { letter } = formatBall(ballNumber);
    const color = getLetterColor(letter);

    this.featuredTexture?.dispose();
    this.featuredTexture = createBallCanvasTexture(ballNumber);
    this.featuredMaterial.map = this.featuredTexture;
    this.featuredMaterial.needsUpdate = true;

    this.accentLight.color.set(color);
    this.chamber.setAccentColor(color);
    (this.shockwave.material as THREE.MeshBasicMaterial).color
      .set(color)
      .multiplyScalar(2.1);
  }

  setCurrentBall(ballNumber: number | null): void {
    if (this.disposed) return;
    this.drawTimeline?.kill();
    this.drawTimeline = null;
    this.isDrawing = false;

    if (ballNumber === null) {
      this.featuredBall.visible = false;
      this.accentLight.color.set('#00D4FF');
      this.chamber.setAccentColor('#00D4FF');
      return;
    }
    this.applyBallTexture(ballNumber);
    this.featuredBall.visible = true;
    this.featuredBall.scale.set(1, 1, 1);
    this.featuredBall.position.set(0, 0, 2.45);
    this.featuredBall.rotation.set(0, 0, 0);
  }

  triggerDraw(ballNumber: number): void {
    if (this.disposed) return;

    this.applyBallTexture(ballNumber);
    this.featuredBall.visible = true;

    this.drawTimeline?.kill();
    gsap.killTweensOf(this.animState);
    gsap.killTweensOf(this.camera.position);
    gsap.killTweensOf(this.featuredBall.scale);
    gsap.killTweensOf(this.featuredBall.position);
    gsap.killTweensOf(this.featuredBall.rotation);
    gsap.killTweensOf(this.shockwave.scale);
    gsap.killTweensOf(this.shockwave.material);

    this.isDrawing = true;
    const baseZ = this.compact ? 7.2 : 7.8;
    const baseBloom = this.compact ? 0.45 : 0.62;

    const tl = gsap.timeline({
      onComplete: () => {
        this.isDrawing = false;
        this.drawTimeline = null;
      },
    });
    this.drawTimeline = tl;

    // 1. Turbine spin-up + Bloom energy surge + camera push-in
    tl.to(
      this.animState,
      { spinBoost: 8.5, bloomStrength: baseBloom + 0.55, duration: 0.45, ease: 'power2.in' },
      0,
    )
      .to(this.camera.position, { z: baseZ - 0.85, duration: 0.42, ease: 'power2.out' }, 0)
      // 2. Launch drawn ball out of the optical chamber with elastic reveal
      .fromTo(
        this.featuredBall.scale,
        { x: 0.05, y: 0.05, z: 0.05 },
        { x: 1, y: 1, z: 1, duration: 0.72, ease: 'back.out(1.65)' },
        0.26,
      )
      .fromTo(
        this.featuredBall.position,
        { x: 0, y: -0.25, z: -0.2 },
        { x: 0, y: 0, z: 2.45, duration: 0.72, ease: 'power3.out' },
        0.26,
      )
      .fromTo(
        this.featuredBall.rotation,
        { x: 1.35, y: -Math.PI * 2.5, z: 0.22 },
        { x: 0, y: 0, z: 0, duration: 1.0, ease: 'power3.out' },
        0.26,
      )
      // 3. Expanding HDR energy aperture ring
      .fromTo(
        this.shockwave.scale,
        { x: 0.35, y: 0.35, z: 1 },
        { x: 3.1, y: 3.1, z: 1, duration: 0.78, ease: 'power2.out' },
        0.34,
      )
      .fromTo(
        this.shockwave.material as THREE.MeshBasicMaterial,
        { opacity: 0.9 },
        { opacity: 0, duration: 0.78, ease: 'power2.out' },
        0.34,
      )
      // 4. Smooth deceleration back to hover
      .to(
        this.animState,
        { spinBoost: 1, bloomStrength: baseBloom, duration: 0.95, ease: 'power2.out' },
        0.55,
      )
      .to(this.camera.position, { z: baseZ, duration: 0.9, ease: 'power2.inOut' }, 0.65);
  }

  triggerCelebration(): void {
    if (this.disposed) return;

    this.clearConfetti();
    const palette = ['#00D4FF', '#3B82F6', '#8B5CF6', '#10B981', '#F59E0B', '#F8FAFC'];
    const pieceGeo = new THREE.BoxGeometry(0.15, 0.08, 0.02);
    this.confettiGeo = pieceGeo;
    this.confettiMaterials = palette.map(
      (color) =>
        new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: 1.4,
          metalness: 0.7,
          roughness: 0.18,
          toneMapped: false,
        }),
    );
    const count = this.compact ? 65 : 130;

    for (let i = 0; i < count; i++) {
      const mat = this.confettiMaterials[i % this.confettiMaterials.length];
      const mesh = new THREE.Mesh(pieceGeo, mat);
      mesh.position.set(0, 0, 1.8);

      const angle = Math.random() * Math.PI * 2;
      const speed = 2.4 + Math.random() * 5.0;
      const velocity = new THREE.Vector3(
        Math.cos(angle) * speed,
        2.0 + Math.random() * 4.8,
        (Math.random() - 0.35) * 4.5,
      );
      const spin = new THREE.Vector3(
        (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 10,
      );

      this.confettiGroup.add(mesh);
      this.confettiPieces.push({ mesh, velocity, spin, life: 4.5 });
    }
  }

  private clearConfetti(): void {
    for (const piece of this.confettiPieces) {
      this.confettiGroup.remove(piece.mesh);
    }
    this.confettiPieces = [];
    this.confettiGeo?.dispose();
    this.confettiGeo = null;
    for (const mat of this.confettiMaterials) {
      mat.dispose();
    }
    this.confettiMaterials = [];
  }

  resize(): void {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.composer.setSize(width, height);
    this.bloomPass.setSize(width, height);
  }

  private animate = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);
    if (typeof document !== 'undefined' && document.hidden) {
      this.lastTime = now;
      return;
    }

    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;
    this.elapsed += dt;

    const boost = this.animState.spinBoost;
    this.bloomPass.strength = this.animState.bloomStrength;

    // Precision multi-axis gyroscopic motion
    this.chamber.outerGimbal.rotation.y += dt * 0.24 * boost;
    this.chamber.outerGimbal.rotation.z += dt * 0.14 * boost;

    this.chamber.middleGimbal.rotation.x -= dt * 0.36 * boost;
    this.chamber.middleGimbal.rotation.y += dt * 0.28 * boost;

    this.chamber.innerGimbal.rotation.z += dt * 0.55 * boost;
    this.chamber.innerGimbal.rotation.x = Math.PI / 2 + Math.sin(this.elapsed * 0.65) * 0.22;

    this.chamber.telemetryRing.rotation.z -= dt * 0.18 * (0.7 + boost * 0.3);
    this.chamber.coreEnergyRing.rotation.z += dt * 0.6 * boost;

    // Vortex swirl for internal metallic bingo spheres
    for (const item of this.chamber.innerBalls) {
      item.angle += dt * item.speed * (0.65 + boost * 0.45);
      const vortexLift = boost > 1.5 ? 1.15 : 1;
      item.mesh.position.set(
        Math.cos(item.angle) * item.radius,
        Math.sin(this.elapsed * 1.5 + item.yPhase) * item.yAmp * vortexLift,
        Math.sin(item.angle) * item.radius,
      );
      item.mesh.rotation.x += dt * 1.2 * boost;
      item.mesh.rotation.y += dt * 0.9 * boost;
    }

    this.particles.rotation.y -= dt * 0.045;
    this.particles.rotation.x += dt * 0.015;

    if (this.featuredBall.visible && !this.isDrawing) {
      this.featuredBall.position.y = Math.sin(this.elapsed * 2.2) * 0.07;
      this.featuredBall.rotation.y = Math.sin(this.elapsed * 1.1) * 0.28;
    }

    if (this.confettiPieces.length > 0) {
      for (let i = this.confettiPieces.length - 1; i >= 0; i--) {
        const p = this.confettiPieces[i];
        p.life -= dt;
        p.velocity.y -= 5.8 * dt;
        p.mesh.position.addScaledVector(p.velocity, dt);
        p.mesh.rotation.x += p.spin.x * dt;
        p.mesh.rotation.y += p.spin.y * dt;
        p.mesh.rotation.z += p.spin.z * dt;
        if (p.life <= 0) {
          this.confettiGroup.remove(p.mesh);
          this.confettiPieces.splice(i, 1);
        }
      }
      if (this.confettiPieces.length === 0) {
        this.clearConfetti();
      }
    }

    // Smooth camera parallax
    this.pointerCurrent.x += (this.pointerTarget.x - this.pointerCurrent.x) * Math.min(dt * 4, 1);
    this.pointerCurrent.y += (this.pointerTarget.y - this.pointerCurrent.y) * Math.min(dt * 4, 1);
    this.camera.position.x = this.pointerCurrent.x;
    this.camera.position.y = 0.35 + this.pointerCurrent.y;
    this.camera.lookAt(0, -0.1, 0);

    this.composer.render();
  };

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.container.removeEventListener('pointermove', this.onPointerMove);

    this.drawTimeline?.kill();
    this.drawTimeline = null;
    gsap.killTweensOf(this.animState);
    gsap.killTweensOf(this.camera.position);
    gsap.killTweensOf(this.featuredBall.scale);
    gsap.killTweensOf(this.featuredBall.position);
    gsap.killTweensOf(this.featuredBall.rotation);
    gsap.killTweensOf(this.shockwave.scale);
    gsap.killTweensOf(this.shockwave.material);

    this.clearConfetti();
    this.featuredTexture?.dispose();
    this.envTexture.dispose();

    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        if (!disposedGeos.has(obj.geometry)) {
          obj.geometry.dispose();
          disposedGeos.add(obj.geometry);
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (!disposedMats.has(m)) {
            if ('map' in m && m.map instanceof THREE.Texture) {
              m.map.dispose();
            }
            m.dispose();
            disposedMats.add(m);
          }
        }
      }
    });

    this.composer.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
