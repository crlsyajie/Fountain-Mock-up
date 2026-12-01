// Sheikh Zayed Fountain tower — interactive 3D model of the Live ALDAR screens (three.js r128, global THREE).
// Units: 1 = 1000 screen pixels (each LED face is modelled at its real pixel proportions).
// Build: tsc/transpile to tower.js; the page loads three.min.js + OrbitControls first, then fetches textures.json.

declare const THREE: any;

interface CreamVersion { key: string; title: string; img: string; thumb: string; }
interface Textures {
  cream: CreamVersion[];
  black: string; cap: string; download: string; stripTall: string; stripShort: string;
  photos: { Discover: string; Reward: string; Meal: string; Beach: string };
  content?: Record<string, string[]>;   // large previews of each screen file, keyed by guide number
  // content batches: per face (front, right, back, left) the cream panel and the photo card show the same photo
  batches?: {
    images: Array<{ cream: string[]; square: string[]; names: string[]; content: Record<string, string[]>; sameCream?: boolean }>;   // batch 1, batch 2, V2 (one cream on all 4 faces)
    videos: { cream: string[]; square: string[]; names: string[] };                                            // batch 3: looping videos (data URIs)
  };
}
const VIDEO = 99;   // batch id of the looping-video set
type ViewName = "street" | "front" | "aerial";

const PX = 1 / 1000;
// Real screen sizes (px) → model units
const SIZE = {
  cap: { w: 896, h: 768 },          // LED1B  green Live ALDAR caps
  black: { w: 1152, h: 1024 },      // LED2B  black "Elevating life." cards
  cream: { w: 1408, h: 5888 },      // LED3   tall cream panels (the 12 versions)
  photo: { w: 2304, h: 2304 },      // photo cards on the cube
  download: { w: 1024, h: 2304 },   // LED4A  download panels on the cube
  stripTall: { w: 384, h: 3328 },   // LED5   black LED pillars under the saucer
  stripShort: { w: 384, h: 3072 },
};
// Vertical stack (model units, ground = 0)
const Y = {
  slabH: 0.4,                       // thick white slab under the LED block (real structure)
  cubeBottom: 3.8,                  // legs ≈ 0.75 × block width tall, as in the site photo
  get cubeTop() { return this.cubeBottom + SIZE.photo.h * PX; },
  get creamBottom() { return this.cubeTop + 0.35; },
  get creamTop() { return this.creamBottom + SIZE.cream.h * PX; },
  get blackBottom() { return this.creamTop + 0.06; },
  get blackTop() { return this.blackBottom + SIZE.black.h * PX; },
  get capBottom() { return this.blackTop + 0.06; },
  get capTop() { return this.capBottom + SIZE.cap.h * PX; },
};
// The two metal rings cross the tall panels at ~52–62% and ~74–84% of their height (from the top)
const RING_FRACTIONS = [0.62, 0.82];   // from the front-view site photo

const VIEWS: Record<ViewName, { pos: [number, number, number]; target: [number, number, number] }> = {
  street: { pos: [21.5, 1.8, 27], target: [0, 5.1, 0] },
  front: { pos: [0.01, 5.4, 36], target: [0, 5.2, 0] },
  aerial: { pos: [23, 27, 23], target: [0, 4.8, 0] },
};

function loadTexture(src: string): Promise<any> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const t = new THREE.Texture(img);
      t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; t.needsUpdate = true;
      resolve(t);
    };
    img.onerror = () => reject(new Error("texture failed to load"));
    img.src = src;
  });
}
function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = reject; i.src = src; });
}

// A lit LED face: unlit material so the artwork reads at full brightness at night
function ledFace(tex: any, w: number, h: number): any {
  const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
}

// Four faces around a square column of side `w`, centred at height `cy`
function ring4(group: any, make: (i: number) => any, w: number, cy: number, inset = 0.002): any[] {
  const out: any[] = [];
  for (let i = 0; i < 4; i++) {
    const m = make(i), a = (i * Math.PI) / 2, d = w / 2 + inset;
    m.position.set(Math.sin(a) * d, cy, Math.cos(a) * d);
    m.rotation.y = a;
    group.add(m); out.push(m);
  }
  return out;
}

// LED ring content: a seamless scrolling ticker on brand green (white copy, lime "Download")
function tickerTexture(alt: boolean): any {
  const c = document.createElement("canvas"); c.width = 2048; c.height = 96;
  const g = c.getContext("2d")!;
  g.fillStyle = alt ? "#006242" : "#00330c"; g.fillRect(0, 0, c.width, c.height);
  g.font = '600 50px "Sora", "Inter", sans-serif'; g.textBaseline = "middle";
  const parts: Array<[string, string]> = [["Elevating life.", "#ffffff"], ["  •  ", "#bedb4b"], ["Download", "#bedb4b"], [" the app today.", "#ffffff"], ["  •  ", "#bedb4b"]];
  const unit = parts.reduce((w, [t]) => w + g.measureText(t).width, 0);
  const reps = Math.max(1, Math.floor(c.width / unit)), gap = (c.width - reps * unit) / reps;   // whole repeats that fit: seamless wrap
  let x = gap / 2;
  for (let i = 0; i < reps; i++) {
    for (const [t, col] of parts) { g.fillStyle = col; g.fillText(t, x, c.height / 2 + 2); x += g.measureText(t).width; }
    x += gap;
  }
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding; t.wrapS = THREE.RepeatWrapping; t.repeat.set(2, 1); t.anisotropy = 8;
  return t;
}

function beam(from: any, to: any, radius: number, mat: any): any {
  const dir = new THREE.Vector3().subVectors(to, from), len = dir.length();
  const m = new THREE.Mesh(new THREE.BoxGeometry(radius, len, radius), mat);
  m.position.copy(from).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return m;
}

class TowerApp {
  private renderer: any; private scene: any; private camera: any; private controls: any;
  private creamFaces: any[] = []; private creamTextures: any[] = [];
  private photoFaces: any[] = [];
  private batchTex: Array<{ cream: any[]; square: any[] }> = [];
  private videos: HTMLVideoElement[] = []; private videoTex: Array<{ cream: any[]; square: any[] }> | null = null;
  private videoSrc: { cream: string[]; square: string[] } | null = null;
  batch = 0;
  private ringTextures: Array<{ tex: any; speed: number }> = [];
  // screen guide: numbered labels, each pinned to whichever copy of that screen faces the camera
  private anchors: Array<{ n: number; pts: any[]; normals: any[]; ring?: { r: number; y: number }; el?: HTMLElement;
    line?: SVGLineElement; dot?: SVGCircleElement; ax?: number; ay?: number }> = [];

  showLabels = true;
  private shiftPx = 0;   // keeps the tower clear of the legend panel
  private clock = new THREE.Clock();
  private current = 0; private auto: boolean;
  private flight: { from: any; to: any; tFrom: any; tTo: any; t: number } | null = null;

  constructor(private host: HTMLElement) {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.auto = !reduce;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputEncoding = THREE.sRGBEncoding;
    host.appendChild(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x070b16, 30, 70);
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
    this.controls = new THREE.OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true; this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 5; this.controls.maxDistance = 48;
    this.controls.maxPolarAngle = Math.PI * 0.55;
    this.controls.autoRotateSpeed = 0.6;
    this.controls.addEventListener("start", () => { this.flight = null; });
    this.setView("street", true);
    window.addEventListener("resize", () => this.resize());
    this.resize();
  }

  private anchor(n: number, p: any, nrm: any): void {
    let g = this.anchors.find((a) => a.n === n && !a.ring);
    if (!g) { g = { n, pts: [], normals: [] }; this.anchors.push(g); }
    g.pts.push(p.clone()); g.normals.push(nrm.clone().normalize());
  }
  private faceAnchor(n: number, m: any, dy = 0): void {
    const p = m.position.clone(); p.y += dy;
    this.anchor(n, p, new THREE.Vector3(Math.sin(m.rotation.y), 0, Math.cos(m.rotation.y)));
  }
  attachLabels(layer: HTMLElement, onPick: (n: number) => void): void {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg") as SVGSVGElement; svg.setAttribute("class", "leaders"); svg.setAttribute("aria-hidden", "true");
    layer.appendChild(svg);
    for (const a of this.anchors) {
      const line = document.createElementNS(NS, "line") as SVGLineElement; const dot = document.createElementNS(NS, "circle") as SVGCircleElement;
      dot.setAttribute("r", "4"); svg.appendChild(line); svg.appendChild(dot); a.line = line; a.dot = dot;
      const el = document.createElement("button"); el.type = "button"; el.className = "tag"; el.textContent = String(a.n); el.hidden = true;
      el.setAttribute("aria-label", `Screen ${a.n}: show content`);
      el.addEventListener("click", () => onPick(a.n));
      layer.appendChild(el); a.el = el;
    }
  }
  /** Screen position of every label's anchor point on the tower (for the static placement map). */
  labelPositions(): Array<{ n: number; x: number; y: number }> {
    return this.anchors.filter((a) => a.el && !a.el.hidden).map((a) => ({ n: a.n, x: a.ax ?? 0, y: a.ay ?? 0 }));
  }
  /** The copy of a screen that faces `cam` most squarely (null when none faces it). */
  private bestPoint(a: { pts: any[]; normals: any[]; ring?: { r: number; y: number } }, cam: any): any {
    if (a.ring) {
      const d = new THREE.Vector3(cam.x, 0, cam.z).normalize();
      return new THREE.Vector3(d.x * a.ring.r, a.ring.y, d.z * a.ring.r);
    }
    let best = -2, bp: any = null;
    for (let i = 0; i < a.pts.length; i++) {
      const d = cam.clone().sub(a.pts[i]).normalize().dot(a.normals[i]);
      if (d > best) { best = d; bp = a.pts[i]; }
    }
    return best < 0.12 ? null : bp;
  }

  private updateLabels(): void {
    const w = this.host.clientWidth, h = this.host.clientHeight, cam = this.camera.position;
    const hide = (a: any) => { if (a.el) a.el.hidden = true; if (a.line) a.line.style.display = "none"; if (a.dot) a.dot.style.display = "none"; };
    const vis: Array<{ a: any; x: number; y: number }> = [];
    for (const a of this.anchors) {
      if (!a.el) continue;
      if (!this.showLabels) { hide(a); continue; }
      const bp = this.bestPoint(a, cam);
      if (!bp) { hide(a); continue; }
      const p = bp.clone().project(this.camera);
      if (p.z > 1) { hide(a); continue; }
      vis.push({ a, x: (p.x + 1) / 2 * w, y: (1 - p.y) / 2 * h });
    }
    if (!vis.length) return;
    // callouts like the printed map: numbers in a column either side of the tower, a leader line to the screen
    const cx = vis.reduce((s, v) => s + v.x, 0) / vis.length;
    const spread = Math.max(40, ...vis.map((v) => Math.abs(v.x - cx)));
    const colL = Math.max(22, cx - spread - 90), colR = Math.min(w - 22, cx + spread + 90);
    const sides: Record<string, number[]> = { L: [], R: [] }; const count = { L: 0, R: 0 };
    for (const v of vis.sort((p, q) => p.y - q.y)) {
      const near = Math.abs(v.x - cx) < spread * 0.2;
      const side = near ? (count.L <= count.R ? "L" : "R") : (v.x < cx ? "L" : "R");
      count[side as "L" | "R"]++;
      let by = v.y; for (const u of sides[side]) if (Math.abs(by - u) < 34) by = u + 34;
      sides[side].push(by);
      const bx = side === "L" ? colL : colR, a = v.a;
      a.ax = v.x; a.ay = v.y; a.el.hidden = false;
      a.el.style.transform = `translate(${bx.toFixed(1)}px, ${by.toFixed(1)}px)`;
      a.line.style.display = ""; a.dot.style.display = "";
      a.line.setAttribute("x1", (bx + (side === "L" ? 13 : -13)).toFixed(1)); a.line.setAttribute("y1", by.toFixed(1));
      a.line.setAttribute("x2", v.x.toFixed(1)); a.line.setAttribute("y2", v.y.toFixed(1));
      a.dot.setAttribute("cx", v.x.toFixed(1)); a.dot.setAttribute("cy", v.y.toFixed(1));
    }
  }

  async build(tex: Textures): Promise<void> {
    const s = this.scene;
    s.add(new THREE.HemisphereLight(0x8fa7d9, 0x0a0f1c, 0.55));
    const key = new THREE.DirectionalLight(0xc9d6ff, 0.5); key.position.set(10, 20, 8); s.add(key);

    const steel = new THREE.MeshStandardMaterial({ color: 0x9aa3b5, metalness: 0.85, roughness: 0.28 });
    const concrete = new THREE.MeshStandardMaterial({ color: 0x3a3f4b, metalness: 0.1, roughness: 0.85 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x0c1018, roughness: 0.9 });

    // ground: open plaza, the legs stand straight on it (no plinth or pool in the real structure)
    const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 64), new THREE.MeshStandardMaterial({ color: 0x05070d, roughness: 0.4, metalness: 0.3 }));
    ground.rotation.x = -Math.PI / 2; s.add(ground);
    const pad = new THREE.Mesh(new THREE.CircleGeometry(4.6, 64), new THREE.MeshStandardMaterial({ color: 0x07090f, roughness: 0.95, metalness: 0.0 }));
    pad.rotation.x = -Math.PI / 2; pad.position.y = 0.005; s.add(pad);
    void concrete;
    // people for scale: 1 unit ≈ 1.95 m (the 2304 px block is ≈ 4.5 m tall on site), so an adult ≈ 0.87 units
    {
      let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      const tones = [0x2a2f3a, 0x3b3530, 0xd9d6cf, 0x1d2129, 0x4a4f5c, 0xe8e4dc, 0x14161c];
      const skin = new THREE.MeshStandardMaterial({ color: 0x8a6a55, roughness: 0.9 });
      for (let i = 0; i < 90; i++) {
        const a = rnd() * Math.PI * 2, r = 3.0 + Math.sqrt(rnd()) * 7.5;
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        const h = (rnd() < 0.18 ? 0.62 : 0.84) + rnd() * 0.08;          // kids and adults
        const mat = new THREE.MeshStandardMaterial({ color: tones[Math.floor(rnd() * tones.length)], roughness: 0.95, emissive: 0x0b0d12 });
        const body = new THREE.Mesh(new THREE.CylinderGeometry(h * 0.12, h * 0.15, h * 0.84, 10), mat);
        body.position.set(x, h * 0.42, z); s.add(body);
        const head = new THREE.Mesh(new THREE.SphereGeometry(h * 0.075, 10, 8), rnd() < 0.5 ? skin : mat);
        head.position.set(x, h * 0.92, z); s.add(head);
      }
    }

    // octagon outline shared by the middle LED block and the saucer: a chamfered octagon — the 4 photo cards are the wide faces, the 4 download panels the angled corners
    const pw = SIZE.photo.w * PX, dw = SIZE.download.w * PX, cubeH = SIZE.photo.h * PX;
    const apo = pw / 2 + dw / Math.SQRT2;                       // axis -> wide face
    const cornerApo = (pw / 2 + apo) / Math.SQRT2;              // axis -> corner face
    const octo = (grow: number) => {                            // octagon outline in plan (x, z), optionally grown outward
      const a = pw / 2 + grow * 0.4142, b = apo + grow, pts: any[] = [];
      for (const [x, z] of [[a, b], [b, a], [b, -a], [a, -b], [-a, -b], [-b, -a], [-b, a], [-a, b]]) pts.push(new THREE.Vector2(x, z));
      return new THREE.Shape(pts);
    };
    const prism = (shape: any, h: number, mat: any, y0: number) => {
      const m = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false }), mat);
      m.rotation.x = Math.PI / 2; m.position.y = y0 + h; return m;   // shape plane -> horizontal, extruded downward from y0+h
    };

    // base, as in the site photo: a thick white slab under the block (slightly inset), then four blade-shaped pillars
    // under the angled corners — pale perforated panels with speaker grilles, leaning out a little toward the ground.
    const slabBottom = Y.cubeBottom - Y.slabH;
    const slabMat = new THREE.MeshStandardMaterial({ color: 0xe9edf4, emissive: 0x3a4152, roughness: 0.8, metalness: 0.05 });
    s.add(prism(octo(-0.12), Y.slabH - 0.004, slabMat, slabBottom));
    s.add(prism(octo(-0.10), 0.03, new THREE.MeshBasicMaterial({ color: 0xf2f5ff }), slabBottom - 0.034));   // lit lower edge
    // pillar panels: light grey perforated skin, two speaker-grille blocks on each wide face
    const grille = (() => {
      const c = document.createElement("canvas"); c.width = 256; c.height = 768; const g = c.getContext("2d")!;
      g.fillStyle = "#c3c7cf"; g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = "rgba(90,96,110,0.28)";
      for (let y = 4; y < c.height; y += 9) for (let x = (y / 9) % 2 ? 4 : 8.5; x < c.width; x += 9) { g.beginPath(); g.arc(x, y, 1.6, 0, 7); g.fill(); }
      g.fillStyle = "#1c1f27";
      for (const gy of [0.3, 0.62]) for (let r = 0; r < 2; r++) for (let k = 0; k < 6; k++) {
        g.beginPath(); g.arc(c.width * 0.27 + k * 22, c.height * gy + r * 22, 7, 0, 7); g.fill();
      }
      const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; return t;
    })();
    const legSide = new THREE.MeshStandardMaterial({ map: grille, emissive: 0x262a33, roughness: 0.9, metalness: 0.02 });
    const legEdge = new THREE.MeshStandardMaterial({ color: 0x14171e, roughness: 0.9 });
    const legMat = [legSide, legSide, legEdge, legEdge, legEdge, legEdge];   // box faces: ±X (wide, grilles), ±Y, ±Z (narrow, LED strips)
    // each leg gets its own frame: Y along the leg, X across it (horizontal), Z out of its outward face — the LED strips mount on ±Z
    const LEG_W = 0.44, LEG_D = 0.62;                    // blade: thin across, deep radially
    const LEAN = Math.tan((9 * Math.PI) / 180);          // legs splay out ~9° (the user's reference)
    const legs: Array<{ mid: any; basis: any; len: number }> = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const rTop = cornerApo - 0.12 - LEG_D / 2 - 0.02, hTop = slabBottom + 0.02, rFoot = rTop + hTop * LEAN;
      const d = new THREE.Vector3(sx, 0, sz).normalize();
      const foot = d.clone().multiplyScalar(rFoot), head = d.clone().multiplyScalar(rTop).setY(hTop);
      const yAx = new THREE.Vector3().subVectors(head, foot), len = yAx.length(); yAx.normalize();
      const out = new THREE.Vector3(sx, 0, sz).normalize();
      const xAx = new THREE.Vector3().crossVectors(yAx, out).normalize();
      const zAx = new THREE.Vector3().crossVectors(xAx, yAx).normalize();          // outward, tilted with the leg
      const basis = new THREE.Matrix4().makeBasis(xAx, yAx, zAx);
      const mid = new THREE.Vector3().addVectors(foot, head).multiplyScalar(0.5);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(LEG_W, len, LEG_D), legMat);
      leg.quaternion.setFromRotationMatrix(basis); leg.position.copy(mid); s.add(leg);
      legs.push({ mid, basis, len });
    }

    const [black, cap, stripTall, stripShort] = await Promise.all(
      [tex.black, tex.cap, tex.stripTall, tex.stripShort].map(loadTexture));
    this.creamTextures = await Promise.all(tex.cream.map((c) => loadTexture(c.img)));

    // middle LED block (outline defined above with the saucer)
    s.add(prism(octo(-0.01), cubeH - 0.01, dark, Y.cubeBottom));
    const [dlTex, ...photoTex] = await Promise.all([tex.download, tex.photos.Discover, tex.photos.Reward, tex.photos.Meal, tex.photos.Beach].map(loadTexture));
    const cyMid = Y.cubeBottom + cubeH / 2;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2, c = a + Math.PI / 4;
      const face = ledFace(photoTex[i], pw, cubeH);
      face.position.set(Math.sin(a) * (apo + 0.004), cyMid, Math.cos(a) * (apo + 0.004)); face.rotation.y = a; s.add(face);
      this.faceAnchor(5 + i, face); this.photoFaces.push(face);
      const corner = ledFace(dlTex, dw, cubeH);
      corner.position.set(Math.sin(c) * (cornerApo + 0.004), cyMid, Math.cos(c) * (cornerApo + 0.004)); corner.rotation.y = c; s.add(corner);
      this.faceAnchor(9, corner);
    }
    s.add(prism(octo(0.06), 0.08, steel, Y.cubeTop));          // octagonal top rim
    s.add(prism(octo(0.03), 0.05, steel, Y.cubeBottom - 0.05)); // and a thin bottom rim

    // black LED strips on the front (outward) and back (inward) faces of every leg, following its slope; the sides stay concrete
    for (const L of legs) {
      const faces: Array<[any, { w: number; h: number }, number, number]> = [   // texture, size, yaw in leg frame, face offset
        [stripTall, SIZE.stripTall, 0, LEG_D / 2], [stripShort, SIZE.stripShort, Math.PI, LEG_D / 2]];   // front + back only (no LED on the sides)
      for (const [t, sz, yaw, off] of faces) {
        let w = (yaw === 0 || yaw === Math.PI ? LEG_W : LEG_D) - 0.06;      // fill the narrow face, small border
        let h = w * sz.h / sz.w;                                           // keep the strip artwork's proportions
        const maxH = (L.len - 0.3) * sz.h / SIZE.stripTall.h;              // fit the leg (inner strip a little shorter)
        if (h > maxH) { h = maxH; w = h * sz.w / sz.h; }
        const g = new THREE.Group();                                       // leg frame
        const f = ledFace(t, w, h);
        f.rotation.y = yaw;
        f.position.set(Math.sin(yaw) * (off + 0.003), L.len / 2 - 0.18 - h / 2, Math.cos(yaw) * (off + 0.003));   // top 0.18 below the leg top
        g.add(f);
        g.quaternion.setFromRotationMatrix(L.basis); g.position.copy(L.mid);
        s.add(g);
        g.updateMatrixWorld(true);
        this.anchor(yaw === 0 ? 10 : 11, f.getWorldPosition(new THREE.Vector3()),
          new THREE.Vector3(0, 0, 1).applyQuaternion(f.getWorldQuaternion(new THREE.Quaternion())));
      }
    }

    // tall cream panels (the 12 versions) on a square shaft, rings + corner poles in front
    const cw = SIZE.cream.w * PX, ch = SIZE.cream.h * PX, cy = Y.creamBottom + ch / 2;
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(cw - 0.01, ch, cw - 0.01), dark); shaft.position.y = cy; s.add(shaft);
    this.creamFaces = ring4(s, () => ledFace(this.creamTextures[0], cw, ch), cw, cy);
    for (const m of this.creamFaces) this.faceAnchor(3, m, ch * 0.3);
    // LED rings: curved LED ribbons (open cylinders) with a scrolling ticker, thin steel lips top and bottom
    await document.fonts.ready;
    // Free-standing LED rings: round, set well clear of the vertical panels (gap all round), held by brackets from the corner poles
    const corner = (cw / 2) * Math.SQRT2;                 // panel corner distance from the axis
    RING_FRACTIONS.forEach((f, k) => {
      // free-standing hoop, as on site: glowing white LED band outside, silver inside, a flat silver underside
      // top ring hugs the shaft, bottom ring ~1.2x wider (site photos)
      const r = k === 0 ? corner + 0.1 : (corner + 0.1) * 1.19, h = 0.24, dep = 0.11, y = Y.creamTop - f * ch;
      const t = tickerTexture(k % 2 === 1);
      this.ringTextures.push({ tex: t, speed: k % 2 ? -0.018 : 0.022 });
      const band = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 128, 1, true),
        new THREE.MeshBasicMaterial({ map: t, side: THREE.FrontSide, toneMapped: false }));
      band.position.y = y; s.add(band);
      const hoopMat = new THREE.MeshStandardMaterial({ color: 0xb9bfcc, emissive: 0x3a3f4c, metalness: 0.6, roughness: 0.35, side: THREE.DoubleSide });
      const inner = new THREE.Mesh(new THREE.CylinderGeometry(r - dep, r - dep, h, 128, 1, true), hoopMat);
      inner.position.y = y; s.add(inner);
      for (const dy of [-h / 2, h / 2]) {               // flat top and underside of the hoop
        const face = new THREE.Mesh(new THREE.RingGeometry(r - dep, r, 128), hoopMat);
        face.rotation.x = -Math.PI / 2; face.position.y = y + dy; s.add(face);
      }
      this.anchors.push({ n: 4, pts: [], normals: [], ring: { r, y } });
      for (let c = 0; c < 4; c++) {                     // brackets: corner pole -> ring
        const a = Math.PI / 4 + (c * Math.PI) / 2;
        for (const dy of [0]) {
          s.add(beam(new THREE.Vector3(Math.sin(a) * corner, y + dy, Math.cos(a) * corner),
                     new THREE.Vector3(Math.sin(a) * (r - dep), y + dy, Math.cos(a) * (r - dep)), 0.025, steel));
        }
      }
    });
    const lightMat = new THREE.MeshBasicMaterial({ color: 0xf4f6ff });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      // corner poles run the height of the cream panels only (block top -> cream top); nothing sticks up past them
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, Y.creamTop - Y.cubeTop + 0.02, 10), steel);
      pole.position.set(sx * cw / 2, (Y.creamTop + Y.cubeTop) / 2, sz * cw / 2); s.add(pole);
      for (let y = Y.creamBottom + 0.3; y < Y.creamTop; y += 0.75) {
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), lightMat);
        dot.position.set(sx * (cw / 2 + 0.12), y, sz * (cw / 2 + 0.12)); s.add(dot);
      }
    }

    // black cards and green caps
    const bw = SIZE.black.w * PX, bh = SIZE.black.h * PX;
    const bBox = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.01, bh, bw - 0.01), dark); bBox.position.y = Y.blackBottom + bh / 2; s.add(bBox);
    for (const m of ring4(s, () => ledFace(black, bw, bh), bw, Y.blackBottom + bh / 2)) this.faceAnchor(2, m);
    const kw = SIZE.cap.w * PX, kh = SIZE.cap.h * PX;
    const kBox = new THREE.Mesh(new THREE.BoxGeometry(kw - 0.01, kh, kw - 0.01), dark); kBox.position.y = Y.capBottom + kh / 2; s.add(kBox);
    for (const m of ring4(s, () => ledFace(cap, kw, kh), kw, Y.capBottom + kh / 2)) this.faceAnchor(1, m);

    // dome: solid glowing blue sphere sitting on the top tier, bright LED meridians, thin spire
    const gr = 0.53, gy = Y.capTop + gr * 0.72;
    const globe = new THREE.Mesh(new THREE.SphereGeometry(gr, 48, 32), new THREE.MeshBasicMaterial({ color: 0x1f3fd6, toneMapped: false }));
    globe.position.y = gy; s.add(globe);
    const lines: number[] = [];
    for (let m = 0; m < 20; m++) {                       // meridians
      const a = (m / 20) * Math.PI * 2;
      for (let k = 0; k < 24; k++) {
        const p0 = (k / 24) * Math.PI, p1 = ((k + 1) / 24) * Math.PI, R = gr * 1.004;
        lines.push(Math.sin(p0) * Math.cos(a) * R, Math.cos(p0) * R, Math.sin(p0) * Math.sin(a) * R,
                   Math.sin(p1) * Math.cos(a) * R, Math.cos(p1) * R, Math.sin(p1) * Math.sin(a) * R);
      }
    }
    const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute(lines, 3));
    const mer = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xc9d8ff, toneMapped: false })); mer.position.y = gy; s.add(mer);
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.7, 6), steel); spire.position.y = gy + gr + 0.33; s.add(spire);
    const glow = new THREE.PointLight(0x6f8cff, 1.1, 10); glow.position.y = gy; s.add(glow);

    if (tex.batches) {
      for (const b of tex.batches.images)
        this.batchTex.push({ cream: await Promise.all(b.cream.map(loadTexture)), square: await Promise.all(b.square.map(loadTexture)) });
      this.videoSrc = tex.batches.videos;
    }
    this.loop();
  }

  /** Image batches (0 = batch 1, 1 = batch 2, 2 = V2) swap the still textures; VIDEO plays the looping videos, all started together and kept in sync. */
  async setBatch(n: number): Promise<void> {
    this.batch = n;
    if (n !== VIDEO) {
      for (const v of this.videos) v.pause();
      const t = this.batchTex[n]; if (!t) return;
      this.creamFaces.forEach((f, i) => { f.material.map = t.cream[i % t.cream.length]; f.material.needsUpdate = true; });
      this.photoFaces.forEach((f, i) => { f.material.map = t.square[i]; f.material.needsUpdate = true; });
      return;
    }
    if (!this.videoSrc) return;
    if (!this.videoTex) {
      const make = (src: string) => {
        const bin = atob(src.split(",")[1]); const buf = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
        const v = document.createElement("video");
        v.muted = true; v.loop = true; v.playsInline = true; v.preload = "auto"; v.setAttribute("muted", ""); v.setAttribute("playsinline", "");
        v.src = URL.createObjectURL(new Blob([buf], { type: "video/mp4" }));
        this.videos.push(v);
        const t = new THREE.VideoTexture(v); t.encoding = THREE.sRGBEncoding; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
        return t;
      };
      this.videoTex = [{ cream: this.videoSrc.cream.map(make), square: this.videoSrc.square.map(make) }];
    }
    const vt = this.videoTex[0];
    this.creamFaces.forEach((f, i) => { f.material.map = vt.cream[i]; f.material.needsUpdate = true; });
    this.photoFaces.forEach((f, i) => { f.material.map = vt.square[i]; f.material.needsUpdate = true; });
    // start every screen at 0 s together, once all of them can play
    await Promise.all(this.videos.map((v) => v.readyState >= 3 ? Promise.resolve() : new Promise((r) => v.addEventListener("canplay", r, { once: true }))));
    if (this.batch !== VIDEO) return;
    for (const v of this.videos) { v.pause(); v.currentTime = 0; }
    await Promise.all(this.videos.map((v) => v.play().catch(() => undefined)));
  }
  /** Current position of the synced videos (null when the video batch isn't showing). */
  videoClock(): { t: number; d: number } | null {
    if (this.batch !== VIDEO || !this.videos.length) return null;
    const m = this.videos[0]; return { t: m.currentTime, d: m.duration || 30 };
  }
  /** Keep every video on the first one's clock (corrects drift and loop wrap). */
  private syncVideos(): void {
    if (this.batch !== VIDEO || this.videos.length < 2) return;
    const m = this.videos[0]; if (m.paused || m.seeking) return;
    for (let i = 1; i < this.videos.length; i++) {
      const v = this.videos[i]; if (v.seeking) continue;
      if (v.paused) v.play().catch(() => undefined);
      let d = v.currentTime - m.currentTime; const D = m.duration || 30;
      if (d > D / 2) d -= D; if (d < -D / 2) d += D;
      if (Math.abs(d) > 0.1) v.currentTime = m.currentTime;
    }
  }

  setVersion(i: number): void {
    this.current = (i + this.creamTextures.length) % this.creamTextures.length;
    for (const f of this.creamFaces) { f.material.map = this.creamTextures[this.current]; f.material.needsUpdate = true; }
  }
  get version(): number { return this.current; }

  setAuto(on: boolean): void { this.auto = on; }
  get autoRotate(): boolean { return this.auto; }

  setView(v: ViewName, instant = false): void {
    const to = new THREE.Vector3(...VIEWS[v].pos), tTo = new THREE.Vector3(...VIEWS[v].target);
    if (instant) { this.camera.position.copy(to); this.controls.target.copy(tTo); this.controls.update(); return; }
    this.flight = { from: this.camera.position.clone(), to, tFrom: this.controls.target.clone(), tTo, t: 0 };
  }

  /** Shift the rendered tower left by `px` (half the legend width) so the panel doesn't cover it. */
  setShift(px: number): void { this.shiftPx = px; this.resize(); }
  private resize(): void {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h;
    this.camera.fov = w < 640 ? 46 : 38;
    if (this.shiftPx) this.camera.setViewOffset(w, h, this.shiftPx, 0, w, h); else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }

  private loop = (): void => {
    requestAnimationFrame(this.loop);
    if (this.flight) {
      const f = this.flight; f.t = Math.min(1, f.t + 0.025);
      const e = f.t < 0.5 ? 2 * f.t * f.t : 1 - Math.pow(-2 * f.t + 2, 2) / 2;
      this.camera.position.lerpVectors(f.from, f.to, e); this.controls.target.lerpVectors(f.tFrom, f.tTo, e);
      if (f.t >= 1) this.flight = null;
    }
    const dt = Math.min(this.clock.getDelta(), 0.1);
    if (this.auto) for (const r of this.ringTextures) r.tex.offset.x = (r.tex.offset.x + r.speed * dt * 4) % 1;   // ticker scrolls (pauses with Auto-rotate)
    this.controls.autoRotate = this.auto && !this.flight;
    this.controls.update();
    this.syncVideos();
    this.renderer.render(this.scene, this.camera);
    this.updateLabels();
  };
}

// ---------- page wiring ----------
// what goes where: number on the model -> content file in Screen-content/
const LEGEND: Array<[number, string, string, string]> = [
  [1, "Green cap", "896 × 768 px · 4 faces", "01_Cap_LED1B_896x768.png"],
  [2, "Black card", "1152 × 1024 px · 4 faces", "02_Black-card_LED2B_1152x1024.png"],
  [3, "Cream panel · V2", "1408 × 5888 px · 4 faces", "03_Cream-panel_V2_LED3_1408x5888.png"],
  [4, "LED rings (ticker)", "2048 × 96 px · 2 rings, lower and upper file", "04_LED-ring-ticker_lower / _upper_2048x96.png"],
  [5, "Photo card · Discover", "2304 × 2304 px · front", "05_Photo-card_Front_Discover_2304x2304.png"],
  [6, "Photo card · Get rewarded", "2304 × 2304 px · right", "06_Photo-card_Right_Get-rewarded_2304x2304.png"],
  [7, "Photo card · Every meal", "2304 × 2304 px · back", "07_Photo-card_Back_Every-meal_2304x2304.png"],
  [8, "Photo card · Beach days", "2304 × 2304 px · left", "08_Photo-card_Left_Beach-days_2304x2304.png"],
  [9, "Download panel", "1024 × 2304 px · 4 corners", "09_Download-panel_LED4A_1024x2304.png"],
  [10, "Leg strip · outer face", "384 × 3328 px · 4 legs", "10_Leg-strip-outer_LED5_384x3328.png"],
  [11, "Leg strip · inner face", "384 × 3072 px · 4 legs", "11_Leg-strip-inner_LED5_384x3072.png"],
];

const FACE = ["front", "right", "back", "left"];
function legendFor(tex: Textures, batch: number): Array<[number, string, string, string]> {
  const b = tex.batches; if (!b) return LEGEND;
  return LEGEND.map((r): [number, string, string, string] => {
    const [n] = r;
    if (batch !== VIDEO) {
      const im = b.images[batch], names = im.names;
      if (n === 3 && im.sameCream) return r;
      if (n === 3) return [3, `Cream panel · matches the photo card below`, "1408 × 5888 px · 4 faces, one per face", names.map((x, i) => `${FACE[i]}: Cream_V2_${x}`).join(" · ")];
      if (n >= 5 && n <= 8) return [n, `Photo card · ${names[n - 5]}`, `2304 × 2304 px · ${FACE[n - 5]}`, `${names[n - 5]}_2304x2304.png`];
    } else {
      const names = b.videos.names;
      if (n === 3) return [3, "Cream panel video · 30 s loop", "1408 × 5888 px · 4 faces, matches the card below", "Fountain_Vertical-cream_1408x5888_Col1–4_…_loop_30s.mp4"];
      if (n >= 5 && n <= 8) return [n, `Card video · ${names[n - 5]}`, `2304 × 2304 px · ${FACE[n - 5]} · 30 s loop`, `Fountain_Square-card_2304x2304_Col${n - 4}_…_loop_30s.mp4`];
    }
    return r;
  });
}

async function main(): Promise<void> {
  const stage = document.getElementById("stage")!;
  const status = document.getElementById("status")!;
  const autoBtn = document.getElementById("auto") as HTMLButtonElement;
  const labelBtn = document.getElementById("labels-toggle") as HTMLButtonElement;
  if (typeof THREE === "undefined" || !THREE.OrbitControls) { status.textContent = "3D library failed to load. Check the internet connection and reload."; return; }
  const app = new TowerApp(stage);
  (window as any).__app = app;
  let tex: Textures;
  const inline = (window as any).__TEX__ as Textures | undefined;
  try { tex = inline ?? await (await fetch("textures.json")).json(); }
  catch { status.textContent = "Screen artwork failed to load. Reload the page to try again."; return; }

  // viewer: the screen's content file, large, with its pixel size and file name
  const viewer = document.getElementById("viewer") as HTMLDialogElement;
  const vImgs = document.getElementById("v-imgs")!, vNum = document.getElementById("v-num")!;
  const vTitle = document.getElementById("v-title")!, vSize = document.getElementById("v-size")!, vFile = document.getElementById("v-file")!;
  let rows = LEGEND;
  const contentFor = (n: number): string[] => {
    const b = tex.batches, k = String(n);
    if (b && (n === 3 || (n >= 5 && n <= 8))) {
      if (app.batch !== VIDEO) return b.images[app.batch].content[k] ?? [];
      return [...(b.images[0].content[k] ?? []), ...(b.images[1].content[k] ?? [])];   // video: shows both photos it moves between
    }
    return tex.content?.[k] ?? [];
  };
  const open = (n: number) => {
    const row = rows.find((r) => r[0] === n); if (!row) return;
    const [, name, size, file] = row;
    const [dim, ...where] = size.split(" · ");
    vNum.textContent = String(n); vTitle.textContent = name; vSize.textContent = dim; vFile.textContent = file;
    document.getElementById("v-where")!.textContent = where.join(" · ");
    vImgs.innerHTML = "";
    vImgs.className = n === 4 ? "imgs wide" : "imgs";
    for (const src of contentFor(n)) {
      const img = document.createElement("img"); img.src = src; img.alt = `${name} content`; vImgs.appendChild(img);
    }
    if (!viewer.open) viewer.showModal();
  };
  document.getElementById("v-close")!.addEventListener("click", () => viewer.close());
  document.getElementById("v-x")!.addEventListener("click", () => viewer.close());
  viewer.addEventListener("click", (e) => { if (e.target === viewer) viewer.close(); });   // click the backdrop to close

  const list = document.getElementById("legend-list")!;
  const fillLegend = () => {
    rows = legendFor(tex, app.batch); list.innerHTML = "";
    for (const [n, name, size, file] of rows) {
      const li = document.createElement("li");
      li.innerHTML = `<button type="button" class="item"><span class="num">${n}</span><span class="txt"><b>${name}</b><small>${size}</small><code>${file}</code></span></button>`;
      li.querySelector("button")!.addEventListener("click", () => open(n));
      list.appendChild(li);
    }
  };
  fillLegend();
  document.querySelectorAll<HTMLButtonElement>("[data-view]").forEach((b) =>
    b.addEventListener("click", () => app.setView(b.dataset.view as ViewName)));
  autoBtn.setAttribute("aria-pressed", String(app.autoRotate));
  autoBtn.addEventListener("click", () => { app.setAuto(!app.autoRotate); autoBtn.setAttribute("aria-pressed", String(app.autoRotate)); });
  labelBtn.addEventListener("click", () => { app.showLabels = !app.showLabels; labelBtn.setAttribute("aria-pressed", String(app.showLabels)); });
  const legendBtn = document.getElementById("legend-toggle") as HTMLButtonElement, legend = document.getElementById("legend")!;
  const fit = () => app.setShift(!legend.hidden && !document.body.classList.contains("options-hidden") && innerWidth >= 720 ? Math.round(legend.getBoundingClientRect().width / 2) : 0);
  const setLegend = (open: boolean) => { legend.hidden = !open; legendBtn.setAttribute("aria-expanded", String(open)); fit(); };
  legendBtn.addEventListener("click", () => setLegend(legend.hidden));
  window.addEventListener("resize", fit);
  setLegend(innerWidth >= 720);
  await app.build(tex);
  app.attachLabels(document.getElementById("labels")!, open);
  app.setVersion(0);
  const batchBtns = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-batch]"));
  const pick = async (n: number) => {
    batchBtns.forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.batch! === n)));
    await app.setBatch(n); fillLegend();
  };
  batchBtns.forEach((b) => b.addEventListener("click", () => pick(+b.dataset.batch!)));
  // timer for the video batch: time / length, which photo is showing, progress bar
  const timer = document.getElementById("timer")!, tTime = document.getElementById("t-time")!, tPart = document.getElementById("t-part")!, tBar = document.getElementById("t-bar") as HTMLElement;
  const fmt = (x: number) => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, "0")}`;
  const tick = () => {
    const c = app.videoClock(); timer.hidden = !c;
    if (c) {
      tTime.textContent = `${fmt(c.t)} / ${fmt(c.d)}`;
      const sw = c.t >= 14.5 && c.t < 15.5, back = c.t >= c.d - 1;
      tPart.textContent = sw ? "Switching to Batch 2 photo" : back ? "Looping back to Batch 1" : c.t < 15 ? "Batch 1 photo · zoom in" : "Batch 2 photo · zoom out";
      timer.classList.toggle("switching", sw || back);
      tBar.style.transform = `scaleX(${(c.t / c.d).toFixed(4)})`;
    }
    requestAnimationFrame(tick);
  };
  tick();
  // burger: retract / show every option panel
  const menu = document.getElementById("menu") as HTMLButtonElement;
  menu.addEventListener("click", () => {
    const open = menu.getAttribute("aria-expanded") !== "true";
    menu.setAttribute("aria-expanded", String(open));
    document.body.classList.toggle("options-hidden", !open);
    fit();
  });
  if (tex.batches) await pick(2); else document.getElementById("batches")!.hidden = true;
  status.hidden = true;
}
main();
