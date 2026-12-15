# Ponytail Engineering Rules (Brintell Bingo 3D)

> *"The best code is the code you never wrote."*

Before adding any file, dependency, or abstraction, climb the **Decision Ladder**:

1. **YAGNI:** Does this feature serve the Classic 1–75 live company bingo? If not, skip it.
2. **Codebase Reuse:** Share pure logic in `shared/` between server and client instead of duplicating rules.
3. **Standard Library:** Prefer Node.js built-ins (`node:sqlite`, `node:crypto`, `node:fs`) over third-party packages.
4. **Native Platform Features:** Prefer Web Audio API (procedural synth), `THREE.CanvasTexture` (procedural 75 balls), and CSS custom properties over heavy external assets or wrappers.
5. **Existing Dependencies:** Never add a dependency for something already solved by React, Three.js, GSAP, Socket.IO, or Tailwind.
6. **Minimum Viable Code:** Keep modules small, focused, and strictly typed—never skip validation, error handling, WebGL cleanup, or accessibility.
