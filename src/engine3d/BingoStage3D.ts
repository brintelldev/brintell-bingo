import gsap from 'gsap';
import * as THREE from 'three';
import { formatBall } from '../../shared/bingo.js';
import { createBallCanvasTexture, getLetterColor } from './ballTexture.js';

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
  private readonly cageGroup: THREE.Group;
  private readonly rings: THREE.Mesh[] = [];
  private readonly innerBalls: Array<{ mesh: THREE.Mesh; angle: number; speed: number; radius: number; yPhase: number }> = [];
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
  private readonly animState = { spinBoost: 1 };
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

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    this.camera.position.set(0, 0.35, this.compact ? 6.2 : 6.8);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    container.appendChild(this.renderer.domElement);

    // Three-point Brintell lighting
    this.scene.add(new THREE.AmbientLight('#8BB8FF', 0.9));

    const keyLight = new THREE.DirectionalLight('#FFFFFF', 2.0);
    keyLight.position.set(5, 7, 6);
    this.scene.add(keyLight);

    const rimLight = new THREE.PointLight('#7C3AED', 4.5, 22);
    rimLight.position.set(-5, -3, -4);
    this.scene.add(rimLight);

    this.accentLight = new THREE.PointLight('#00D4FF', 5.5, 20);
    this.accentLight.position.set(3, 2, 4);
    this.scene.add(this.accentLight);

    // Holographic Geodesic Cage ("Brintell Data Core")
    this.cageGroup = new THREE.Group();
    this.scene.add(this.cageGroup);

    const outerCageGeo = new THREE.IcosahedronGeometry(2.15, 1);
    const outerCageMat = new THREE.MeshBasicMaterial({
      color: '#00D4FF',
      wireframe: true,
      transparent: true,
      opacity: 0.24,
    });
    this.cageGroup.add(new THREE.Mesh(outerCageGeo, outerCageMat));

    const innerShellGeo = new THREE.IcosahedronGeometry(1.75, 2);
    const innerShellMat = new THREE.MeshPhysicalMaterial({
      color: '#1E3A8A',
      emissive: '#0B2447',
      roughness: 0.2,
      metalness: 0.1,
      transparent: true,
      opacity: 0.16,
      wireframe: true,
    });
    this.cageGroup.add(new THREE.Mesh(innerShellGeo, innerShellMat));

    // Three orbital glowing rings
    const ringConfigs = [
      { radius: 2.52, tube: 0.025, color: '#00D4FF', tiltX: 1.2, tiltY: 0.2 },
      { radius: 2.78, tube: 0.018, color: '#3B82F6', tiltX: -0.7, tiltY: 0.85 },
      { radius: 3.02, tube: 0.014, color: '#7C3AED', tiltX: 0.35, tiltY: -1.1 },
    ];

    for (const cfg of ringConfigs) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(cfg.radius, cfg.tube, 12, 84),
        new THREE.MeshBasicMaterial({
          color: cfg.color,
          transparent: true,
          opacity: 0.65,
        }),
      );
      ring.rotation.set(cfg.tiltX, cfg.tiltY, 0);
      this.rings.push(ring);
      this.cageGroup.add(ring);
    }

    // Internal orbiting spheres inside cage
    const innerPalette = ['#00D4FF', '#3B82F6', '#8B5CF6', '#10B981', '#F59E0B'];
    const ballGeo = new THREE.SphereGeometry(0.19, 18, 18);
    const innerCount = this.compact ? 10 : 18;
    for (let i = 0; i < innerCount; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: innerPalette[i % innerPalette.length],
        metalness: 0.45,
        roughness: 0.2,
        emissive: innerPalette[i % innerPalette.length],
        emissiveIntensity: 0.2,
      });
      const mesh = new THREE.Mesh(ballGeo, mat);
      this.cageGroup.add(mesh);
      this.innerBalls.push({
        mesh,
        angle: (Math.PI * 2 * i) / innerCount,
        speed: 0.55 + (i % 5) * 0.18,
        radius: 0.72 + (i % 4) * 0.24,
        yPhase: i * 0.9,
      });
    }

    // Ambient data-node particle field
    const particleCount = this.compact ? 70 : 160;
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      const r = 3.2 + Math.random() * 4.2;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = r * Math.cos(phi);
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: '#38BDF8',
      size: this.compact ? 0.05 : 0.06,
      transparent: true,
      opacity: 0.65,
    });
    this.particles = new THREE.Points(particleGeo, particleMat);
    this.scene.add(this.particles);

    // Shockwave energy ring on draw reveal
    this.shockwave = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.12, 48),
      new THREE.MeshBasicMaterial({
        color: '#00D4FF',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
      }),
    );
    this.shockwave.position.z = 1.9;
    this.scene.add(this.shockwave);

    // Featured Drawn Ball
    this.featuredMaterial = new THREE.MeshPhysicalMaterial({
      color: '#FFFFFF',
      roughness: 0.14,
      metalness: 0.2,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    this.featuredBall = new THREE.Mesh(
      new THREE.SphereGeometry(1.08, 48, 48),
      this.featuredMaterial,
    );
    this.featuredBall.visible = false;
    this.featuredBall.position.set(0, 0, 2.05);
    this.scene.add(this.featuredBall);

    // Confetti container
    this.confettiGroup = new THREE.Group();
    this.scene.add(this.confettiGroup);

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
    (this.shockwave.material as THREE.MeshBasicMaterial).color.set(color);
  }

  setCurrentBall(ballNumber: number | null): void {
    if (this.disposed) return;
    this.drawTimeline?.kill();
    this.drawTimeline = null;
    this.isDrawing = false;

    if (ballNumber === null) {
      this.featuredBall.visible = false;
      this.accentLight.color.set('#00D4FF');
      return;
    }
    this.applyBallTexture(ballNumber);
    this.featuredBall.visible = true;
    this.featuredBall.scale.set(1, 1, 1);
    this.featuredBall.position.set(0, 0, 2.05);
    // Align front medallion straight to camera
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
    const baseZ = this.compact ? 6.2 : 6.8;
    const tl = gsap.timeline({
      onComplete: () => {
        this.isDrawing = false;
        this.drawTimeline = null;
      },
    });
    this.drawTimeline = tl;

    // 1. Energize the Brintell Data Core
    tl.to(this.animState, { spinBoost: 7.5, duration: 0.42, ease: 'power2.in' }, 0)
      .to(this.camera.position, { z: baseZ - 0.65, duration: 0.4, ease: 'power2.out' }, 0)
      // 2. Eject the drawn ball forward with dramatic spin
      .fromTo(
        this.featuredBall.scale,
        { x: 0.05, y: 0.05, z: 0.05 },
        { x: 1, y: 1, z: 1, duration: 0.72, ease: 'back.out(1.6)' },
        0.25,
      )
      .fromTo(
        this.featuredBall.position,
        { x: 0, y: -0.3, z: -0.4 },
        { x: 0, y: 0, z: 2.05, duration: 0.72, ease: 'power3.out' },
        0.25,
      )
      .fromTo(
        this.featuredBall.rotation,
        { x: 1.4, y: -Math.PI * 2.5, z: 0.25 },
        { x: 0, y: 0, z: 0, duration: 1.0, ease: 'power3.out' },
        0.25,
      )
      // 3. Shockwave energy ring
      .fromTo(
        this.shockwave.scale,
        { x: 0.4, y: 0.4, z: 1 },
        { x: 2.8, y: 2.8, z: 1, duration: 0.75, ease: 'power2.out' },
        0.35,
      )
      .fromTo(
        this.shockwave.material as THREE.MeshBasicMaterial,
        { opacity: 0.85 },
        { opacity: 0, duration: 0.75, ease: 'power2.out' },
        0.35,
      )
      // 4. Settle back smoothly
      .to(this.animState, { spinBoost: 1, duration: 0.9, ease: 'power2.out' }, 0.55)
      .to(this.camera.position, { z: baseZ, duration: 0.85, ease: 'power2.inOut' }, 0.65);
  }

  triggerCelebration(): void {
    if (this.disposed) return;

    this.clearConfetti();
    const palette = ['#00D4FF', '#3B82F6', '#8B5CF6', '#10B981', '#F59E0B', '#F8FAFC'];
    const pieceGeo = new THREE.BoxGeometry(0.14, 0.08, 0.02);
    this.confettiGeo = pieceGeo;
    this.confettiMaterials = palette.map(
      (color) =>
        new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: 0.45,
          metalness: 0.6,
          roughness: 0.2,
        }),
    );
    const count = this.compact ? 65 : 130;

    for (let i = 0; i < count; i++) {
      const mat = this.confettiMaterials[i % this.confettiMaterials.length];
      const mesh = new THREE.Mesh(pieceGeo, mat);
      mesh.position.set(0, 0, 1.5);

      const angle = Math.random() * Math.PI * 2;
      const speed = 2.2 + Math.random() * 4.8;
      const velocity = new THREE.Vector3(
        Math.cos(angle) * speed,
        1.8 + Math.random() * 4.5,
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
  }

  private animate = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;
    this.elapsed += dt;

    const boost = this.animState.spinBoost;

    this.cageGroup.rotation.y += dt * 0.28 * boost;
    this.cageGroup.rotation.x = Math.sin(this.elapsed * 0.4) * 0.14;

    this.rings[0].rotation.z += dt * 0.45 * boost;
    this.rings[1].rotation.x -= dt * 0.35 * boost;
    this.rings[2].rotation.y += dt * 0.52 * boost;

    for (const item of this.innerBalls) {
      item.angle += dt * item.speed * (0.65 + boost * 0.35);
      item.mesh.position.set(
        Math.cos(item.angle) * item.radius,
        Math.sin(this.elapsed * 1.4 + item.yPhase) * 0.88,
        Math.sin(item.angle) * item.radius,
      );
    }

    this.particles.rotation.y -= dt * 0.05;
    this.particles.rotation.x += dt * 0.02;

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

    this.camera.lookAt(0, 0, 0);
    this.renderer.render(this.scene, this.camera);
  };

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();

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

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
