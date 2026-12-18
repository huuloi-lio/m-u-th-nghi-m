// Tạo nội dung file HTML duy nhất chạy độc lập bằng Three.js từ CDN (không cần tài nguyên ngoài)

export function buildStandaloneLabHtml(): string {
  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Phòng thí nghiệm Vật lí 3D — Xác định khối lượng riêng</title>
  <style>
    :root {
      --bg: #f1f5f9;
      --panel: #ffffff;
      --border: #cbd5e1;
      --text: #0f172a;
      --muted: #475569;
      --accent: #0284c7;
      --accent-hover: #0369a1;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0; padding: 0; width: 100%; height: 100%;
      font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
      background: var(--bg); color: var(--text); overflow: hidden;
    }
    .app-shell { display: flex; flex-direction: column; height: 100vh; width: 100vw; }
    .topbar {
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
      padding: 10px 16px; background: var(--panel); border-bottom: 1px solid var(--border);
      flex-wrap: wrap; z-index: 20;
    }
    .brand { font-weight: 700; font-size: 16px; color: var(--text); white-space: nowrap; }
    .toolbar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    button {
      font-family: inherit; font-size: 13px; font-weight: 600;
      padding: 7px 12px; border-radius: 8px; border: 1px solid var(--border);
      background: #fff; color: var(--text); cursor: pointer; white-space: nowrap;
      transition: background 0.15s, border-color 0.15s;
    }
    button:hover { background: #f8fafc; border-color: #94a3b8; }
    button.primary { background: var(--accent); color: #fff; border-color: var(--accent); }
    button.primary:hover { background: var(--accent-hover); }
    .main-area { display: flex; flex: 1; min-height: 0; position: relative; }
    .viewport-wrap { flex: 1; position: relative; min-width: 0; background: #dce8f2; }
    #canvas-container { width: 100%; height: 100%; }
    .ruler-tooltip {
      position: absolute; pointer-events: none; transform: translate(-50%, -100%);
      background: rgba(6, 95, 70, 0.95); color: #f8fafc; padding: 6px 10px;
      border-radius: 8px; font-size: 12px; font-weight: 600; white-space: nowrap;
      display: none; z-index: 10; border: 1px solid rgba(110, 231, 183, 0.6);
    }
    .ruler-tooltip.warn {
      background: rgba(185, 28, 28, 0.95); border-color: rgba(252, 165, 165, 0.75);
    }
    .ruler-warning {
      position: absolute; top: 12px; left: 50%; transform: translateX(-50%);
      pointer-events: none; display: none; z-index: 12; max-width: 92%;
      background: rgba(254, 242, 242, 0.96); color: #7f1d1d; border: 1px solid #fca5a5;
      padding: 7px 12px; border-radius: 8px; font-size: 12px; font-weight: 600;
      box-shadow: 0 4px 12px rgba(15, 23, 42, 0.12);
    }
    .hint-bar {
      position: absolute; left: 14px; bottom: 14px;
      background: rgba(255, 255, 255, 0.94); border: 1px solid var(--border);
      padding: 7px 12px; border-radius: 8px; font-size: 12px; color: var(--muted);
      pointer-events: none;
    }
    .side-panel {
      width: 360px; max-width: 100%; background: var(--panel);
      border-left: 1px solid var(--border); padding: 16px; overflow-y: auto;
      display: flex; flex-direction: column; gap: 14px; z-index: 15;
    }
    .panel-title { font-size: 16px; font-weight: 700; margin: 0; }
    .sub-note { font-size: 12px; color: var(--muted); margin: 2px 0 0; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; font-weight: 600; color: var(--muted); }
    input[type="number"] {
      width: 100%; padding: 8px 10px; border-radius: 8px; border: 1px solid var(--border);
      font-size: 14px; font-variant-numeric: tabular-nums; color: var(--text);
    }
    .result-box {
      background: #f8fafc; border: 1px solid var(--border); border-radius: 10px;
      padding: 12px; display: flex; flex-direction: column; gap: 8px;
    }
    .result-row { display: flex; justify-content: space-between; font-size: 13px; }
    .result-val { font-weight: 700; font-variant-numeric: tabular-nums; }
    .trial-box {
      border: 1px solid var(--border); border-radius: 10px; padding: 10px;
      background: #fcfcfd; display: flex; flex-direction: column; gap: 8px;
    }
    .trial-table { width: 100%; border-collapse: collapse; font-size: 12px; }
    .trial-table th, .trial-table td {
      border-bottom: 1px solid #e2e8f0; padding: 5px 4px; text-align: left;
      font-variant-numeric: tabular-nums;
    }
    .feedback {
      border-radius: 10px; padding: 10px 12px; font-size: 12.5px; line-height: 1.45;
      border: 1px solid var(--border); display: none;
    }
    .feedback.ok { display: block; background: #ecfdf5; border-color: #6ee7b7; color: #065f46; }
    .feedback.err { display: block; background: #fef2f2; border-color: #fca5a5; color: #991b1b; }
    .modal-backdrop {
      position: fixed; inset: 0; background: rgba(15, 23, 42, 0.48);
      display: none; align-items: center; justify-content: center; padding: 16px; z-index: 50;
    }
    .modal-backdrop.open { display: flex; }
    .modal-card {
      background: #fff; border-radius: 14px; max-width: 540px; width: 100%;
      padding: 20px; border: 1px solid var(--border); max-height: 88vh; overflow-y: auto;
    }
    @media (max-width: 900px) {
      .main-area { flex-direction: column; }
      .viewport-wrap { min-height: 46vh; }
      .side-panel { width: 100%; height: 46vh; border-left: none; border-top: 1px solid var(--border); }
    }
  </style>
  <script type="importmap">
    {
      "imports": {
        "three": "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js",
        "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"
      }
    }
  </script>
</head>
<body>
  <div class="app-shell">
    <header class="topbar">
      <div class="brand">Thí nghiệm Vật lí 3D · Khối lượng riêng (D = m/V)</div>
      <div class="toolbar">
        <button id="btn-cam-default">Góc nhìn mặc định</button>
        <button id="btn-cam-top">Góc nhìn trên xuống</button>
        <button id="btn-rotate">Xoay khối (R)</button>
        <button id="btn-flip">Lật mặt (F)</button>
        <button id="btn-rotate-ruler">Xoay thước (Q)</button>
        <button id="btn-new-block" class="primary">Khối gỗ mới</button>
        <button id="btn-guide">Hướng dẫn</button>
      </div>
    </header>

    <div class="main-area">
      <div class="viewport-wrap">
        <div id="canvas-container"></div>
        <div id="ruler-warning" class="ruler-warning">⚠ Cảnh báo: Hãy canh mép đỏ của khối gỗ trùng vạch 0 cm trên thước để đo chính xác!</div>
        <div id="ruler-tooltip" class="ruler-tooltip">✓ Đã canh vạch 0 cm · Đọc số tại vạch xanh (1 vạch = 1 mm)</div>
        <div class="hint-bar">Kéo thả khối gỗ và thước trên bàn · Phím R: xoay khối · Phím F: lật mặt · Chuột phải: di chuyển góc nhìn</div>
      </div>

      <aside class="side-panel">
        <div>
          <h2 class="panel-title">Bảng số liệu</h2>
          <p class="sub-note">Đo kích thước bằng thước xanh, cân khối lượng bằng cân điện tử rồi nhập số liệu.</p>
        </div>

        <div class="grid-2">
          <label>Chiều dài a (cm)<input id="inp-a" type="number" step="0.1" min="0" placeholder="vd: 7.6" /></label>
          <label>Chiều rộng b (cm)<input id="inp-b" type="number" step="0.1" min="0" placeholder="vd: 4.4" /></label>
          <label>Chiều cao c (cm)<input id="inp-c" type="number" step="0.1" min="0" placeholder="vd: 2.8" /></label>
          <label>Khối lượng m (g)<input id="inp-m" type="number" step="0.1" min="0" placeholder="vd: 65.2" /></label>
        </div>

        <div class="result-box">
          <div class="result-row"><span>Thể tích V = a × b × c</span><span id="out-v" class="result-val">— cm³</span></div>
          <div class="result-row"><span>Khối lượng riêng D = m / V</span><span id="out-d" class="result-val">— g/cm³</span></div>
          <div class="result-row"><span>Đổi đơn vị (× 1000)</span><span id="out-dkg" class="result-val">— kg/m³</span></div>
        </div>

        <div style="display:flex; gap:8px;">
          <button id="btn-check" class="primary" style="flex:1;">Kiểm tra (±5%)</button>
          <button id="btn-3trials" style="flex:1;">Đo 3 lần lấy TB</button>
        </div>

        <div id="trials-panel" class="trial-box" style="display:none;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <strong style="font-size:13px;">Đo 3 lần (sai số ±0,1 g)</strong>
            <button id="btn-measure-once" style="padding:4px 8px; font-size:12px;">Cân lần tiếp</button>
          </div>
          <table class="trial-table">
            <thead><tr><th>Lần đo</th><th>Khối lượng m (g)</th></tr></thead>
            <tbody id="trials-body"></tbody>
          </table>
          <div style="display:flex; justify-content:space-between; align-items:center; font-size:12.5px;">
            <span>Trung bình m̄: <strong id="out-avg">—</strong></span>
            <button id="btn-apply-avg" style="padding:4px 8px; font-size:12px;">Điền vào ô m</button>
          </div>
        </div>

        <div id="feedback-box" class="feedback"></div>
      </aside>
    </div>
  </div>

  <div id="guide-modal" class="modal-backdrop">
    <div class="modal-card">
      <h3 style="margin-top:0;">Hướng dẫn thực hành (Hình 14.2 SGK)</h3>
      <ol style="padding-left:18px; line-height:1.6; font-size:14px;">
        <li><strong>Bước 1:</strong> Kéo thước kẻ xanh lá hoặc khối gỗ đặt sát nhau sao cho <strong>vạch đỏ trùng điểm 0 cm</strong> (vòng tròn mốc trên thước chuyển xanh lá). Dùng phím <strong>R</strong> (xoay ngang) và <strong>F</strong> (lật mặt) để đo đủ chiều dài <em>a</em>, chiều rộng <em>b</em>, chiều cao <em>c</em> (cm).</li>
        <li><strong>Bước 2:</strong> Nhập <em>a, b, c</em> vào Bảng số liệu để tính thể tích <em>V = a × b × c</em> (cm³).</li>
        <li><strong>Bước 3:</strong> Nhấn nút <strong>ON/OFF</strong> bật cân điện tử, kiểm tra đơn vị <strong>g</strong> (nhấn <strong>UNITS</strong> nếu cần) và nhấn <strong>TARE</strong> về 0,0. Kéo thả khối gỗ lên đĩa cân đỏ.</li>
        <li><strong>Bước 4:</strong> Chờ số trên màn hình LCD xanh ổn định rồi đọc khối lượng <em>m</em> (g). Có thể dùng tính năng <strong>Đo 3 lần lấy TB</strong> để quan sát sai số ngẫu nhiên ±0,1 g.</li>
        <li><strong>Bước 5:</strong> Tính <em>D = m / V</em> (g/cm³), đổi sang kg/m³ rồi nhấn <strong>Kiểm tra</strong>.</li>
      </ol>
      <div style="text-align:right;"><button id="btn-close-guide" class="primary">Đã hiểu</button></div>
    </div>
  </div>

  <script type="module">
    import * as THREE from 'three';
    import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
    import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
    import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
    import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
    import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
    import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
    import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
    import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
    import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

    const TABLE_WIDTH = 48, TABLE_DEPTH = 30, TABLE_THICKNESS = 2.0, FLOOR_Y = -28;
    const SCALE_POS_X = 11.5, SCALE_POS_Z = -1.5, PAN_OFFSET_Z = -1.6, PAN_RADIUS = 5.1, PAN_BASE_TOP_Y = 4.35;

    let scene, camera, renderer, controls, composer, ssaoPass, bloomPass, keyLight;
    let usePostProcessing = true, perfTier = 0, perfSampleFrames = 0, perfAccumMs = 0, maxAniso = 1;
    let woodBlockGroup, woodMeshGroup, rulerGroup, zeroAnchorRing, scaleGroup, scalePanGroup, panHighlightRing, lcdMaterial;
    let btnTare, btnUnits, btnOnOff;
    const clickableButtons = [];
    let guideLineLeft, guideLineRight, guideMarkerLeft, guideMarkerRight;
    let lcdCanvas, lcdCtx, lcdTexture;

    let blockSpecs = null;
    let blockFaceStep = 0, blockYawStep = 0, rulerYawStep = 0;
    let scaleOn = true, scaleUnit = 'g', tareOffsetGrams = 0, isBlockOnScale = false;
    let currentScaleTrialGrams = 0, displayGrams = 0, scaleSettleTimer = 0, isSettling = false;
    let panDepression = 0, panTargetDepression = 0;

    const raycaster = new THREE.Raycaster(), pointer = new THREE.Vector2();
    const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const dragOffset = new THREE.Vector3(), intersectPt = new THREE.Vector3();
    let dragTarget = null, isDragging = false, dragTargetX = 0, dragTargetZ = 0, dragLiftY = 0, dragTargetLiftY = 0;
    let woodBounceOffset = 0, woodBounceVel = 0, rulerBounceOffset = 0, rulerBounceVel = 0;

    let cameraAnimating = false;
    const cameraTargetPos = new THREE.Vector3(-3, 24, 30);
    const cameraTargetLook = new THREE.Vector3(1.5, 1.5, 0);
    let isMeasuringWithRuler = false, isRulerAlignedZero = false, isRulerOutOfBounds = false;
    const rulerMidWorld = new THREE.Vector3();
    const trials = [];

    const container = document.getElementById('canvas-container');
    const rulerTooltip = document.getElementById('ruler-tooltip');
    const rulerWarning = document.getElementById('ruler-warning');

    function initScene() {
      scene = new THREE.Scene();
      scene.background = new THREE.Color('#dce8f2');
      scene.fog = new THREE.Fog('#dce8f2', 125, 260);

      camera = new THREE.PerspectiveCamera(40, container.clientWidth / container.clientHeight, 0.5, 260);
      camera.position.copy(cameraTargetPos);

      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      renderer.setSize(container.clientWidth, container.clientHeight);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.0;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.domElement.style.touchAction = 'none';
      container.appendChild(renderer.domElement);
      maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environmentIntensity = 0.58;
      pmrem.dispose();

      controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.07;
      controls.target.copy(cameraTargetLook);
      controls.minDistance = 12;
      controls.maxDistance = 68;
      controls.maxPolarAngle = Math.PI * 0.47;
      controls.addEventListener('start', () => { cameraAnimating = false; });

      scene.add(new THREE.HemisphereLight('#f0f7ff', '#94a3b8', 0.55));
      keyLight = new THREE.DirectionalLight('#fff7e6', 1.28);
      keyLight.position.set(22, 36, 20);
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(2048, 2048);
      keyLight.shadow.camera.left = -29; keyLight.shadow.camera.right = 29;
      keyLight.shadow.camera.top = 29; keyLight.shadow.camera.bottom = -29;
      keyLight.shadow.bias = -0.00045; keyLight.shadow.normalBias = 0.02;
      scene.add(keyLight);

      const fillLight = new THREE.DirectionalLight('#cce6ff', 0.32);
      fillLight.position.set(-28, 18, -14);
      scene.add(fillLight);

      const w = container.clientWidth, h = container.clientHeight, pr = renderer.getPixelRatio();
      const rt = new THREE.WebGLRenderTarget(Math.floor(w * pr), Math.floor(h * pr), { type: THREE.HalfFloatType, samples: 4 });
      composer = new EffectComposer(renderer, rt);
      composer.setPixelRatio(pr); composer.setSize(w, h);
      composer.addPass(new RenderPass(scene, camera));
      ssaoPass = new SSAOPass(scene, camera, w, h, 16);
      ssaoPass.kernelRadius = 0.85; ssaoPass.minDistance = 0.0005; ssaoPass.maxDistance = 0.015;
      composer.addPass(ssaoPass);
      bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.14, 0.22, 1.45);
      composer.addPass(bloomPass);
      composer.addPass(new SMAAPass(w * pr, h * pr));
      composer.addPass(new OutputPass());
    }

    function createLabRoom() {
      const fc = document.createElement('canvas'), fr = document.createElement('canvas');
      fc.width = fr.width = 512; fc.height = fr.height = 512;
      const fctx = fc.getContext('2d'), rctx = fr.getContext('2d');
      fctx.fillStyle = '#dde5ee'; fctx.fillRect(0, 0, 512, 512);
      fctx.fillStyle = '#d7e0ea'; fctx.fillRect(0, 0, 256, 256); fctx.fillRect(256, 256, 256, 256);
      rctx.fillStyle = '#484848'; rctx.fillRect(0, 0, 512, 512);
      fctx.strokeStyle = '#b6c2cf'; fctx.lineWidth = 6; rctx.strokeStyle = '#e6e6e6'; rctx.lineWidth = 8;
      [fctx, rctx].forEach((c) => { c.strokeRect(0,0,256,256); c.strokeRect(256,0,256,256); c.strokeRect(0,256,256,256); c.strokeRect(256,256,256,256); });
      const fMap = new THREE.CanvasTexture(fc); fMap.colorSpace = THREE.SRGBColorSpace; fMap.wrapS = fMap.wrapT = THREE.RepeatWrapping; fMap.repeat.set(11, 11);
      const frMap = new THREE.CanvasTexture(fr); frMap.wrapS = frMap.wrapT = THREE.RepeatWrapping; frMap.repeat.set(11, 11);
      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(170, 170),
        new THREE.MeshPhysicalMaterial({ map: fMap, roughnessMap: frMap, roughness: 1.0, clearcoat: 0.22, clearcoatRoughness: 0.35 })
      );
      floor.rotation.x = -Math.PI / 2; floor.position.y = FLOOR_Y; floor.receiveShadow = true;
      scene.add(floor);

      const wallMat = new THREE.MeshStandardMaterial({ color: '#edf2f7', roughness: 0.92 });
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(170, 78), wallMat);
      wall.position.set(0, FLOOR_Y + 39, -45); scene.add(wall);
      const lWall = new THREE.Mesh(new THREE.PlaneGeometry(160, 78), wallMat);
      lWall.rotation.y = Math.PI / 2; lWall.position.set(-48, FLOOR_Y + 39, 0); scene.add(lWall);

      // Cửa sổ lấy ánh sáng tự nhiên
      const win = new THREE.Group();
      win.add(new THREE.Mesh(new THREE.PlaneGeometry(24, 18), new THREE.MeshStandardMaterial({ color: '#dbeafe', emissive: '#bfdbfe', emissiveIntensity: 0.55 })));
      const fm = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 });
      const tb = new THREE.Mesh(new THREE.BoxGeometry(25.2, 1, 1.2), fm); tb.position.y = 9.2;
      const bb = new THREE.Mesh(new THREE.BoxGeometry(26, 1.2, 2.2), fm); bb.position.y = -9.2;
      const mv = new THREE.Mesh(new THREE.BoxGeometry(0.6, 18, 0.9), fm);
      const mh = new THREE.Mesh(new THREE.BoxGeometry(24, 0.6, 0.9), fm); mh.position.y = 1.2;
      win.add(tb, bb, mv, mh); win.rotation.y = Math.PI / 2; win.position.set(-47.4, 12, -8);
      scene.add(win);

      // Bảng sau lưng
      const bc = document.createElement('canvas'); bc.width = 1024; bc.height = 512;
      const bctx = bc.getContext('2d');
      bctx.fillStyle = '#1f4d3b'; bctx.fillRect(0, 0, 1024, 512);
      bctx.fillStyle = '#f8fafc'; bctx.textAlign = 'center'; bctx.font = 'bold 44px sans-serif';
      bctx.fillText('THỰC HÀNH VẬT LÍ — HÌNH 14.2', 512, 120);
      bctx.fillStyle = '#fde047'; bctx.font = 'bold 64px sans-serif'; bctx.fillText('D = m / V', 512, 235);
      bctx.fillStyle = '#e2e8f0'; bctx.font = '32px sans-serif'; bctx.fillText('V = a × b × c   |   1 g/cm³ = 1000 kg/m³', 512, 345);
      const bTex = new THREE.CanvasTexture(bc); bTex.colorSpace = THREE.SRGBColorSpace;
      const board = new THREE.Mesh(new THREE.BoxGeometry(38, 19, 0.9), new THREE.MeshStandardMaterial({ map: bTex, roughness: 0.72 }));
      board.position.set(-2, 15.5, -44.2); scene.add(board);

      // Kệ có ống nghiệm & bình tam giác thủy tinh trong suốt
      const shelf = new THREE.Group();
      const wm = new THREE.MeshStandardMaterial({ color: '#b47b44', roughness: 0.62 });
      const glass = new THREE.MeshPhysicalMaterial({ color: '#f0f9ff', roughness: 0.06, transmission: 0.88, transparent: true, ior: 1.5, thickness: 0.6, clearcoat: 1.0 });
      shelf.add(new THREE.Mesh(new THREE.BoxGeometry(22, 0.8, 6.2), wm));
      const rack = new THREE.Group();
      rack.add(new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.45, 2.6), wm));
      ['#38bdf8', '#34d399', '#fbbf24', '#f87171'].forEach((col, i) => {
        const tx = -2.4 + i * 1.6;
        const t = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 4.4, 8, 18), glass); t.position.set(tx, 3.1, 0); rack.add(t);
        const l = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 2.1, 6, 14), new THREE.MeshPhysicalMaterial({ color: col, transparent: true, opacity: 0.78 }));
        l.position.set(tx, 2.0, 0); rack.add(l);
      });
      rack.position.set(-4.8, 0.4, 0.2); shelf.add(rack);
      const mkFlask = (sc, col) => {
        const fg = new THREE.Group();
        const pts = [new THREE.Vector2(0,0), new THREE.Vector2(1.9,0), new THREE.Vector2(2.1,0.35), new THREE.Vector2(0.75,3.6), new THREE.Vector2(0.72,5.2), new THREE.Vector2(0.92,5.45)];
        const fm2 = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), glass); fm2.scale.setScalar(sc); fg.add(fm2);
        const lpts = [new THREE.Vector2(0,0.15), new THREE.Vector2(1.72,0.15), new THREE.Vector2(1.85,0.4), new THREE.Vector2(1.18,2.1), new THREE.Vector2(0,2.1)];
        const lm = new THREE.Mesh(new THREE.LatheGeometry(lpts, 24), new THREE.MeshPhysicalMaterial({ color: col, transparent: true, opacity: 0.75 })); lm.scale.setScalar(sc); fg.add(lm);
        return fg;
      };
      const fl1 = mkFlask(0.92, '#0ea5e9'); fl1.position.set(3.2, 0.4, 0.3);
      const fl2 = mkFlask(0.74, '#a855f7'); fl2.position.set(7.4, 0.4, -0.2);
      shelf.add(fl1, fl2); shelf.position.set(27, 13.5, -41.4); scene.add(shelf);

      // Mặt bàn nhám cao có vân nhẹ
      const tc = document.createElement('canvas'); tc.width = tc.height = 512;
      const tctx = tc.getContext('2d'); tctx.fillStyle = '#e7e1d6'; tctx.fillRect(0, 0, 512, 512);
      for (let y = 0; y < 512; y += 3) { tctx.strokeStyle = 'rgba(170,158,138,0.06)'; tctx.beginPath(); tctx.moveTo(0,y); tctx.lineTo(512,y); tctx.stroke(); }
      const tTex = new THREE.CanvasTexture(tc); tTex.colorSpace = THREE.SRGBColorSpace;
      const tableTop = new THREE.Mesh(
        new THREE.BoxGeometry(TABLE_WIDTH, TABLE_THICKNESS, TABLE_DEPTH),
        new THREE.MeshPhysicalMaterial({ map: tTex, roughness: 0.84, clearcoat: 0.08, clearcoatRoughness: 0.85 })
      );
      tableTop.position.y = -TABLE_THICKNESS / 2; tableTop.receiveShadow = true; tableTop.castShadow = true;
      scene.add(tableTop);

      const legMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.42, metalness: 0.55 });
      const legH = Math.abs(FLOOR_Y) - TABLE_THICKNESS;
      for (const [lx, lz] of [[-21, -12], [21, -12], [-21, 12], [21, 12]]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(2, legH, 2), legMat);
        leg.position.set(lx, -TABLE_THICKNESS - legH / 2, lz); leg.castShadow = true; scene.add(leg);
      }

      const nb = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.55, 11.4), new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.65 }));
      nb.position.set(-16.5, 0.275, -7.8); nb.rotation.y = 0.14; nb.castShadow = true; scene.add(nb);
      const paper = new THREE.Mesh(new THREE.BoxGeometry(8.1, 0.35, 10.7), new THREE.MeshStandardMaterial({ color: '#fcfaf2', roughness: 0.86 }));
      paper.position.set(-16.35, 0.58, -7.8); paper.rotation.y = 0.14; scene.add(paper);
    }

    function makeWoodMaps(isEnd) {
      const s = 512, cc = document.createElement('canvas'), bc = document.createElement('canvas'), rc = document.createElement('canvas');
      cc.width = bc.width = rc.width = s; cc.height = bc.height = rc.height = s;
      const cCtx = cc.getContext('2d'), bCtx = bc.getContext('2d'), rCtx = rc.getContext('2d');
      cCtx.fillStyle = isEnd ? '#c1823c' : '#cf924a'; cCtx.fillRect(0, 0, s, s);
      bCtx.fillStyle = '#808080'; bCtx.fillRect(0, 0, s, s);
      rCtx.fillStyle = '#c2c2c2'; rCtx.fillRect(0, 0, s, s);
      if (isEnd) {
        for (let r = 12; r < 390; r += 12) {
          cCtx.beginPath(); cCtx.ellipse(256, 280, r, r * 0.85, 0, 0, Math.PI * 2); cCtx.strokeStyle = 'rgba(92,48,12,0.28)'; cCtx.lineWidth = 2.2; cCtx.stroke();
          bCtx.beginPath(); bCtx.ellipse(256, 280, r, r * 0.85, 0, 0, Math.PI * 2); bCtx.strokeStyle = 'rgba(70,70,70,0.45)'; bCtx.lineWidth = 2.0; bCtx.stroke();
        }
      } else {
        for (let y = 0; y < s; y += 2) {
          const tone = Math.sin(y * 0.095 + Math.sin(y * 0.048) * 1.9);
          const str = 0.08 + Math.max(0, tone) * 0.2;
          cCtx.strokeStyle = 'rgba(98,52,14,' + str.toFixed(3) + ')'; cCtx.lineWidth = 1.8;
          bCtx.strokeStyle = 'rgb(95,95,95)'; bCtx.lineWidth = 1.8;
          rCtx.strokeStyle = 'rgb(198,198,198)'; rCtx.lineWidth = 1.8;
          [cCtx, bCtx, rCtx].forEach((ctx) => {
            ctx.beginPath();
            for (let x = 0; x <= s; x += 16) {
              const dy = Math.sin(x * 0.016 + y * 0.032) * 4.5;
              if (x === 0) ctx.moveTo(x, y + dy); else ctx.lineTo(x, y + dy);
            }
            ctx.stroke();
          });
        }
      }
      const colorMap = new THREE.CanvasTexture(cc); colorMap.colorSpace = THREE.SRGBColorSpace; colorMap.anisotropy = maxAniso;
      const bumpMap = new THREE.CanvasTexture(bc); bumpMap.anisotropy = maxAniso;
      const roughnessMap = new THREE.CanvasTexture(rc); roughnessMap.anisotropy = maxAniso;
      return { colorMap, bumpMap, roughnessMap };
    }

    function createWoodBlock() {
      if (woodBlockGroup) scene.remove(woodBlockGroup);
      const randStep = (min, max, step) => Number((min + Math.floor(Math.random() * (Math.round((max - min) / step) + 1)) * step).toFixed(1));
      const lengthA = randStep(6.2, 9.6, 0.2);
      const widthB = randStep(3.6, Math.min(5.6, Number((lengthA - 1.2).toFixed(1))), 0.2);
      const heightC = randStep(2.2, Math.min(3.4, Number((widthB - 0.6).toFixed(1))), 0.2);
      const densityTrue = Number(randStep(0.54, 0.88, 0.02).toFixed(2));
      const volumeTrue = Number((lengthA * widthB * heightC).toFixed(3));
      const massTrue = Number((volumeTrue * densityTrue).toFixed(2));
      blockSpecs = { lengthA, widthB, heightC, densityTrue, volumeTrue, massTrue };

      blockFaceStep = 0; blockYawStep = 0; isBlockOnScale = false;
      panTargetDepression = 0; isSettling = false; currentScaleTrialGrams = 0;
      woodBounceOffset = 0; woodBounceVel = 0;

      woodBlockGroup = new THREE.Group();
      woodMeshGroup = new THREE.Group();
      const sMaps = makeWoodMaps(false), eMaps = makeWoodMaps(true);
      const sideMat = new THREE.MeshStandardMaterial({ map: sMaps.colorMap, bumpMap: sMaps.bumpMap, bumpScale: 0.045, roughnessMap: sMaps.roughnessMap, roughness: 0.92 });
      const endMat = new THREE.MeshStandardMaterial({ map: eMaps.colorMap, bumpMap: eMaps.bumpMap, bumpScale: 0.055, roughnessMap: eMaps.roughnessMap, roughness: 0.95 });
      const core = new THREE.Mesh(
        new RoundedBoxGeometry(lengthA, heightC, widthB, 2, 0.14),
        [endMat, endMat, sideMat, sideMat, sideMat, sideMat]
      );
      core.castShadow = true; core.receiveShadow = true;
      woodMeshGroup.add(core);
      woodBlockGroup.add(woodMeshGroup);
      applyWoodOrientation();
      woodBlockGroup.position.set(-8.5, 0, 1.2);
      scene.add(woodBlockGroup);
      updateAlignmentGuides();
      updateScaleDisplay();
    }

    function getCurrentBlockExtents() {
      const { lengthA: a, widthB: b, heightC: c } = blockSpecs;
      let dx = a, dy = c, dz = b;
      if (blockFaceStep === 1) { dx = a; dy = b; dz = c; }
      else if (blockFaceStep === 2) { dx = c; dy = a; dz = b; }
      return (blockYawStep % 2 === 1) ? { x: dz, y: dy, z: dx } : { x: dx, y: dy, z: dz };
    }

    function applyWoodOrientation() {
      const euler = new THREE.Euler(
        blockFaceStep === 1 ? Math.PI / 2 : 0,
        (blockYawStep * Math.PI) / 2,
        blockFaceStep === 2 ? Math.PI / 2 : 0,
        'YXZ'
      );
      woodMeshGroup.rotation.copy(euler);
      woodMeshGroup.position.y = getCurrentBlockExtents().y / 2;
    }

    function createRuler() {
      rulerGroup = new THREE.Group();
      const totalLen = 11.6, widthZ = 2.6, thickness = 0.24;
      const body = new THREE.Mesh(
        new RoundedBoxGeometry(totalLen, thickness, widthZ, 2, 0.05),
        new THREE.MeshPhysicalMaterial({ color: '#16a34a', roughness: 0.2, clearcoat: 0.85, clearcoatRoughness: 0.12, transparent: true, opacity: 0.9 })
      );
      body.position.y = thickness / 2; body.castShadow = true; body.receiveShadow = true;
      rulerGroup.add(body);

      const c = document.createElement('canvas'); c.width = 2048; c.height = 512;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#189e4b'; ctx.fillRect(0, 0, c.width, c.height);
      ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(0, 0, c.width, 196);
      const pxPerCm = c.width / 11.6;
      ctx.strokeStyle = '#fff'; ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      for (let mm = 0; mm <= 100; mm++) {
        const x = (0.8 + mm * 0.1) * pxPerCm;
        const isCm = mm % 10 === 0, isHalf = mm % 5 === 0 && !isCm;
        ctx.strokeStyle = mm === 0 ? '#fde047' : '#fff';
        ctx.lineWidth = mm === 0 ? 10 : isCm ? 7 : isHalf ? 5 : 3.2;
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, isCm ? 118 : isHalf ? 84 : 54); ctx.stroke();
        if (isCm) {
          if (mm === 0) {
            ctx.fillStyle = '#dc2626'; ctx.beginPath(); ctx.arc(x, 154, 28, 0, Math.PI * 2); ctx.fill();
          }
          ctx.fillStyle = '#fff'; ctx.font = 'bold 68px sans-serif'; ctx.fillText(String(mm / 10), x, 125);
        }
      }
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
      const face = new THREE.Mesh(
        new THREE.PlaneGeometry(totalLen, widthZ),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.3, polygonOffset: true, polygonOffsetFactor: -1 })
      );
      face.rotation.x = -Math.PI / 2; face.position.y = thickness + 0.008;
      rulerGroup.add(face);

      zeroAnchorRing = new THREE.Mesh(
        new THREE.RingGeometry(0.18, 0.34, 24),
        new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide, transparent: true, opacity: 0.65 })
      );
      zeroAnchorRing.rotation.x = -Math.PI / 2;
      zeroAnchorRing.position.set(-5.0, thickness + 0.02, -1.25);
      rulerGroup.add(zeroAnchorRing);

      rulerGroup.position.set(-8.5, 0, 7.2);
      scene.add(rulerGroup);
    }

    function createScale() {
      scaleGroup = new THREE.Group();
      const base = new THREE.Mesh(
        new RoundedBoxGeometry(14.8, 1.45, 16.8, 3, 0.24),
        new THREE.MeshPhysicalMaterial({ color: '#ea580c', roughness: 0.24, clearcoat: 0.78, clearcoatRoughness: 0.18 })
      );
      base.position.set(0, 0.92, 0); base.castShadow = true; base.receiveShadow = true; scaleGroup.add(base);

      const footMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85 });
      const footGeo = new THREE.CylinderGeometry(0.65, 0.72, 0.24, 16);
      [[-6,-7],[6,-7],[-6,7],[6,7]].forEach(([fx, fz]) => {
        const foot = new THREE.Mesh(footGeo, footMat); foot.position.set(fx, 0.12, fz); scaleGroup.add(foot);
      });

      const yellowMat = new THREE.MeshPhysicalMaterial({ color: '#facc15', roughness: 0.22, clearcoat: 0.82, clearcoatRoughness: 0.15 });
      const upper = new THREE.Mesh(new RoundedBoxGeometry(13.8, 1.95, 11.8, 3, 0.22), yellowMat);
      upper.position.set(0, 2.55, -2.0); upper.castShadow = true; upper.receiveShadow = true; scaleGroup.add(upper);

      // Mặt điều khiển nghiêng VỀ PHÍA NGƯỜI DÙNG (+0.35 rad) để màn hình LCD hướng đúng chiều
      const consoleGroup = new THREE.Group();
      consoleGroup.position.set(0, 2.05, 5.55); consoleGroup.rotation.x = 0.35;
      const cBox = new THREE.Mesh(new RoundedBoxGeometry(13.8, 1.5, 4.4, 3, 0.2), yellowMat);
      cBox.castShadow = true; cBox.receiveShadow = true; consoleGroup.add(cBox);

      const bezel = new THREE.Mesh(
        new RoundedBoxGeometry(7.0, 0.16, 2.45, 2, 0.06),
        new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.38, metalness: 0.18 })
      );
      bezel.position.set(-2.5, 0.74, -0.1); consoleGroup.add(bezel);

      lcdCanvas = document.createElement('canvas'); lcdCanvas.width = 768; lcdCanvas.height = 256;
      lcdCtx = lcdCanvas.getContext('2d');
      lcdTexture = new THREE.CanvasTexture(lcdCanvas); lcdTexture.colorSpace = THREE.SRGBColorSpace; lcdTexture.anisotropy = maxAniso;
      lcdMaterial = new THREE.MeshStandardMaterial({ map: lcdTexture, roughness: 0.18, emissive: '#a3e635', emissiveMap: lcdTexture, emissiveIntensity: 1.6 });
      const lcd = new THREE.Mesh(new THREE.PlaneGeometry(6.35, 1.88), lcdMaterial);
      lcd.rotation.x = -Math.PI / 2; lcd.position.set(-2.5, 0.835, -0.1);
      consoleGroup.add(lcd);

      const lc = document.createElement('canvas'); lc.width = 512; lc.height = 128;
      const lctx = lc.getContext('2d'); lctx.fillStyle = '#facc15'; lctx.fillRect(0, 0, 512, 128);
      lctx.font = 'bold 34px sans-serif'; lctx.textAlign = 'center'; lctx.textBaseline = 'middle';
      [{t:'TARE',x:96,c:'#991b1b'},{t:'UNITS',x:256,c:'#1e3a8a'},{t:'ON/OFF',x:416,c:'#713f12'}].forEach((it) => {
        lctx.fillStyle = it.c; lctx.fillText(it.t, it.x, 64);
      });
      const lTex = new THREE.CanvasTexture(lc); lTex.colorSpace = THREE.SRGBColorSpace; lTex.anisotropy = maxAniso;
      const lStrip = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 0.96), new THREE.MeshStandardMaterial({ map: lTex, roughness: 0.35 }));
      lStrip.rotation.x = -Math.PI / 2; lStrip.position.set(3.65, 0.76, 0.9); consoleGroup.add(lStrip);

      const ringMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.45, metalness: 0.4 });
      const makeBtn = (color, x, action) => {
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.76, 0.12, 24), ringMat);
        collar.position.set(x, 0.75, -0.35); consoleGroup.add(collar);
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.64, 0.34, 24), new THREE.MeshPhysicalMaterial({ color, roughness: 0.25, clearcoat: 0.65 }));
        b.position.set(x, 0.88, -0.35); b.castShadow = true; b.userData = { scaleAction: action, baseY: 0.88 };
        consoleGroup.add(b); clickableButtons.push(b); return b;
      };
      btnTare = makeBtn('#dc2626', 1.85, 'tare');
      btnUnits = makeBtn('#2563eb', 3.65, 'units');
      btnOnOff = makeBtn('#eab308', 5.45, 'power');
      scaleGroup.add(consoleGroup);

      const well = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.5, 0.24, 32), new THREE.MeshStandardMaterial({ color: '#ca8a04', roughness: 0.45 }));
      well.position.set(0, 3.55, PAN_OFFSET_Z); scaleGroup.add(well);

      scalePanGroup = new THREE.Group();
      scalePanGroup.position.set(0, PAN_BASE_TOP_Y, PAN_OFFSET_Z);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.9, 24), new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.9, roughness: 0.2 }));
      stem.position.y = -0.6; scalePanGroup.add(stem);

      const pan = new THREE.Mesh(
        new THREE.CylinderGeometry(PAN_RADIUS, PAN_RADIUS * 0.94, 0.56, 48),
        new THREE.MeshPhysicalMaterial({ color: '#dc2626', metalness: 0.66, roughness: 0.2, clearcoat: 0.58, clearcoatRoughness: 0.14 })
      );
      pan.position.y = -0.28; pan.castShadow = true; pan.receiveShadow = true;
      scalePanGroup.add(pan);

      panHighlightRing = new THREE.Mesh(
        new THREE.RingGeometry(PAN_RADIUS * 0.78, PAN_RADIUS * 0.92, 48),
        new THREE.MeshBasicMaterial({ color: '#fde047', side: THREE.DoubleSide, transparent: true, opacity: 0 })
      );
      panHighlightRing.rotation.x = -Math.PI / 2; panHighlightRing.position.y = 0.025;
      scalePanGroup.add(panHighlightRing);

      scaleGroup.add(scalePanGroup);
      scaleGroup.position.set(SCALE_POS_X, 0, SCALE_POS_Z);
      scene.add(scaleGroup);
    }

    function createAlignmentGuides() {
      const mkLine = (c) => {
        const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0,0,1)]), new THREE.LineDashedMaterial({ color: c, dashSize: 0.3, gapSize: 0.18 }));
        l.visible = false; scene.add(l); return l;
      };
      const mkCone = (c) => {
        const m = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.48, 12), new THREE.MeshStandardMaterial({ color: c }));
        m.rotation.x = Math.PI; m.visible = false; scene.add(m); return m;
      };
      guideLineLeft = mkLine('#dc2626'); guideLineRight = mkLine('#2563eb');
      guideMarkerLeft = mkCone('#dc2626'); guideMarkerRight = mkCone('#2563eb');
    }

    function updateAlignmentGuides() {
      const ringMat = zeroAnchorRing ? zeroAnchorRing.material : null;
      if (!woodBlockGroup || !rulerGroup || isBlockOnScale) {
        guideLineLeft.visible = guideLineRight.visible = guideMarkerLeft.visible = guideMarkerRight.visible = false;
        isMeasuringWithRuler = false; isRulerAlignedZero = false; isRulerOutOfBounds = false;
        rulerTooltip.style.display = 'none'; rulerWarning.style.display = 'none';
        if (ringMat) { ringMat.color.set('#facc15'); ringMat.opacity = 0.55; }
        return;
      }
      const ext = getCurrentBlockExtents();
      const bx = woodBlockGroup.position.x, bz = woodBlockGroup.position.z;
      const rx = rulerGroup.position.x, rz = rulerGroup.position.z;
      let near = false, alignedZero = false, outOfBounds = false;
      if (rulerYawStep % 2 === 0) {
        const edgeZ = rz - 1.3;
        const d1 = Math.abs(bz + ext.z / 2 - edgeZ), d2 = Math.abs(bz - ext.z / 2 - (rz + 1.3));
        if (bx + ext.x / 2 >= rx - 5.8 && bx - ext.x / 2 <= rx + 5.8 && Math.min(d1, d2) <= 3.6) {
          near = true;
          const leftX = bx - ext.x / 2, rightX = bx + ext.x / 2;
          const zeroX = rx - 5.0, tenX = rx + 5.0;
          outOfBounds = leftX < zeroX - 0.18 || rightX > tenX + 0.18;
          alignedZero = !outOfBounds && Math.abs(leftX - zeroX) <= 0.22;
          const bEdgeZ = d1 <= d2 ? bz + ext.z / 2 : bz - ext.z / 2;
          guideLineLeft.geometry.setFromPoints([new THREE.Vector3(leftX, 0.28, bEdgeZ), new THREE.Vector3(leftX, 0.28, edgeZ)]);
          guideLineLeft.computeLineDistances();
          guideLineRight.geometry.setFromPoints([new THREE.Vector3(rightX, 0.28, bEdgeZ), new THREE.Vector3(rightX, 0.28, edgeZ)]);
          guideLineRight.computeLineDistances();
          guideMarkerLeft.position.set(leftX, 0.56, edgeZ + 0.08);
          guideMarkerRight.position.set(rightX, 0.56, edgeZ + 0.08);
          rulerMidWorld.set(bx, 1.4, edgeZ);
        }
      } else {
        const edgeX = rx - 1.3;
        const d1 = Math.abs(bx + ext.x / 2 - edgeX), d2 = Math.abs(bx - ext.x / 2 - (rx + 1.3));
        if (bz + ext.z / 2 >= rz - 5.8 && bz - ext.z / 2 <= rz + 5.8 && Math.min(d1, d2) <= 3.6) {
          near = true;
          const botZ = bz + ext.z / 2, topZ = bz - ext.z / 2;
          const zeroZ = rz + 5.0, tenZ = rz - 5.0;
          outOfBounds = botZ > zeroZ + 0.18 || topZ < tenZ - 0.18;
          alignedZero = !outOfBounds && Math.abs(botZ - zeroZ) <= 0.22;
          const bEdgeX = d1 <= d2 ? bx + ext.x / 2 : bx - ext.x / 2;
          guideLineLeft.geometry.setFromPoints([new THREE.Vector3(bEdgeX, 0.28, botZ), new THREE.Vector3(edgeX, 0.28, botZ)]);
          guideLineLeft.computeLineDistances();
          guideLineRight.geometry.setFromPoints([new THREE.Vector3(bEdgeX, 0.28, topZ), new THREE.Vector3(edgeX, 0.28, topZ)]);
          guideLineRight.computeLineDistances();
          guideMarkerLeft.position.set(edgeX + 0.08, 0.56, botZ);
          guideMarkerRight.position.set(edgeX + 0.08, 0.56, topZ);
          rulerMidWorld.set(edgeX, 1.4, bz);
        }
      }
      guideLineLeft.visible = guideLineRight.visible = guideMarkerLeft.visible = guideMarkerRight.visible = near;
      isMeasuringWithRuler = near; isRulerAlignedZero = alignedZero; isRulerOutOfBounds = outOfBounds;
      if (ringMat) {
        if (!near) { ringMat.color.set('#facc15'); ringMat.opacity = 0.55; }
        else if (alignedZero) { ringMat.color.set('#22c55e'); ringMat.opacity = 0.95; }
        else { ringMat.color.set('#ef4444'); ringMat.opacity = 0.95; }
      }
      if (!near) {
        rulerTooltip.style.display = 'none';
        rulerWarning.style.display = 'none';
      } else {
        rulerWarning.style.display = alignedZero ? 'none' : 'block';
        rulerWarning.textContent = outOfBounds
          ? '⚠ Cảnh báo: Khối gỗ bị lệch ra ngoài thang đo 0–10 cm. Hãy dời mép đỏ về đúng vạch 0 cm!'
          : '⚠ Cảnh báo: Hãy canh mép đỏ của khối gỗ trùng vạch 0 cm trên thước để đo chính xác!';
        rulerTooltip.className = alignedZero ? 'ruler-tooltip' : 'ruler-tooltip warn';
        rulerTooltip.textContent = alignedZero
          ? '✓ Đã canh vạch 0 cm · Đọc số tại vạch xanh (1 vạch = 1 mm)'
          : outOfBounds
            ? '⚠ Vượt ngoài thang 0–10 cm · Kéo mép đỏ về vạch 0 cm'
            : '⚠ Chưa đúng điểm 0 cm · Canh mép đỏ trùng vạch 0 cm';
      }
    }

    const SEG_MAP = {
      '0': [1,1,1,1,1,1,0], '1': [0,1,1,0,0,0,0], '2': [1,1,0,1,1,0,1], '3': [1,1,1,1,0,0,1],
      '4': [0,1,1,0,0,1,1], '5': [1,0,1,1,0,1,1], '6': [1,0,1,1,1,1,1], '7': [1,1,1,0,0,0,0],
      '8': [1,1,1,1,1,1,1], '9': [1,1,1,1,0,1,1], '-': [0,0,0,0,0,0,1], ' ': [0,0,0,0,0,0,0]
    };
    function drawSeg(ctx, x, y, w, h, ch) {
      const s = SEG_MAP[ch] || SEG_MAP[' '], t = 15, hh = h / 2;
      const hs = (sx, sy, sw, on) => { ctx.fillStyle = on ? '#091303' : 'rgba(15,28,6,0.08)'; ctx.fillRect(sx + 6, sy, sw - 12, t); };
      const vs = (sx, sy, sh, on) => { ctx.fillStyle = on ? '#091303' : 'rgba(15,28,6,0.08)'; ctx.fillRect(sx, sy + 6, t, sh - 12); };
      hs(x, y, w, s[0]); vs(x + w - t, y, hh, s[1]); vs(x + w - t, y + hh, hh, s[2]);
      hs(x, y + h - t, w, s[3]); vs(x, y + hh, hh, s[4]); vs(x, y, hh, s[5]); hs(x, y + hh - t / 2, w, s[6]);
    }

    function updateScaleDisplay() {
      const ctx = lcdCtx, w = lcdCanvas.width, h = lcdCanvas.height;
      if (!scaleOn) {
        ctx.fillStyle = '#434d40'; ctx.fillRect(0, 0, w, h); lcdMaterial.emissiveIntensity = 0; lcdTexture.needsUpdate = true; return;
      }
      lcdMaterial.emissiveIntensity = 1.6;
      ctx.fillStyle = '#9fd13b'; ctx.fillRect(0, 0, w, h);
      let val = displayGrams - tareOffsetGrams, dec = 1;
      if (scaleUnit === 'kg') { val /= 1000; dec = 3; }
      else if (scaleUnit === 'oz') { val /= 28.3495; dec = 2; }
      if (Math.abs(val) < 0.0005) val = 0;

      ctx.fillStyle = '#0f1c06';
      ctx.font = 'bold 28px sans-serif'; ctx.textAlign = 'left';
      if (Math.abs(tareOffsetGrams) > 0.01) ctx.fillText('TARE', 30, 42);
      if (!isSettling) ctx.fillText('STABLE', 142, 42);

      const formatted = val.toFixed(dec), digits = formatted.replace('.', '').padStart(4, ' ');
      const dw = 82, dh = 136, gap = 24, rightX = 602, topY = 68;
      for (let i = 0; i < digits.length; i++) {
        const ch = digits[digits.length - 1 - i];
        const dx = rightX - (i + 1) * dw - i * gap;
        drawSeg(ctx, dx, topY, dw, dh, ch);
        if (i === dec) {
          ctx.fillStyle = '#091303'; ctx.beginPath();
          ctx.arc(dx + dw + gap * 0.5, topY + dh - 9, 8.5, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.fillStyle = '#091303'; ctx.font = 'bold 64px sans-serif'; ctx.textAlign = 'left';
      ctx.fillText(scaleUnit, 634, 188);
      lcdTexture.needsUpdate = true;
    }

    function triggerWeighing() {
      const noise = (Math.random() * 2 - 1) * 0.1;
      currentScaleTrialGrams = Number((blockSpecs.massTrue + noise).toFixed(1));
      isSettling = true; scaleSettleTimer = 0.72;
      return currentScaleTrialGrams;
    }

    function setupInteraction() {
      const dom = renderer.domElement;
      const updPtr = (e) => {
        const rect = dom.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      };
      dom.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        updPtr(e); raycaster.setFromCamera(pointer, camera);
        const btns = raycaster.intersectObjects(clickableButtons, false);
        if (btns.length > 0) {
          const act = btns[0].object.userData.scaleAction;
          if (act === 'power') { scaleOn = !scaleOn; if (scaleOn && isBlockOnScale) triggerWeighing(); else displayGrams = 0; }
          if (act === 'tare' && scaleOn) { tareOffsetGrams = isBlockOnScale ? currentScaleTrialGrams : 0; }
          if (act === 'units' && scaleOn) { const o = ['g', 'kg', 'oz']; scaleUnit = o[(o.indexOf(scaleUnit) + 1) % 3]; }
          updateScaleDisplay(); return;
        }
        const wh = raycaster.intersectObject(woodBlockGroup, true);
        const rh = raycaster.intersectObject(rulerGroup, true);
        const wd = wh.length ? wh[0].distance : Infinity, rd = rh.length ? rh[0].distance : Infinity;
        if (wd < rd && wd < Infinity) {
          dragTarget = 'wood'; isDragging = true; controls.enabled = false;
          woodBounceOffset = woodBounceVel = 0;
          dragTargetX = woodBlockGroup.position.x; dragTargetZ = woodBlockGroup.position.z;
          dragPlane.set(new THREE.Vector3(0, 1, 0), -woodBlockGroup.position.y);
          if (raycaster.ray.intersectPlane(dragPlane, intersectPt)) dragOffset.copy(woodBlockGroup.position).sub(intersectPt);
          dragTargetLiftY = 0.85;
          if (isBlockOnScale) { isBlockOnScale = false; panTargetDepression = 0; displayGrams = 0; isSettling = false; updateScaleDisplay(); }
        } else if (rd < Infinity) {
          dragTarget = 'ruler'; isDragging = true; controls.enabled = false;
          rulerBounceOffset = rulerBounceVel = 0;
          dragTargetX = rulerGroup.position.x; dragTargetZ = rulerGroup.position.z;
          dragPlane.set(new THREE.Vector3(0, 1, 0), 0);
          if (raycaster.ray.intersectPlane(dragPlane, intersectPt)) dragOffset.copy(rulerGroup.position).sub(intersectPt);
          dragTargetLiftY = 0.35;
        }
      });

      window.addEventListener('pointermove', (e) => {
        if (!isDragging) return;
        updPtr(e); raycaster.setFromCamera(pointer, camera);
        if (raycaster.ray.intersectPlane(dragPlane, intersectPt)) {
          dragTargetX = THREE.MathUtils.clamp(intersectPt.x + dragOffset.x, -20.5, 20.5);
          dragTargetZ = THREE.MathUtils.clamp(intersectPt.z + dragOffset.z, -11.5, 11.5);
        }
      });

      window.addEventListener('pointerup', () => {
        if (!isDragging) return;
        if (dragTarget === 'wood') {
          panHighlightRing.material.opacity = 0;
          const over = Math.hypot(dragTargetX - SCALE_POS_X, dragTargetZ - (SCALE_POS_Z + PAN_OFFSET_Z)) <= PAN_RADIUS + 1.1;
          if (over) {
            woodBlockGroup.position.set(SCALE_POS_X, PAN_BASE_TOP_Y - 0.14, SCALE_POS_Z + PAN_OFFSET_Z);
            isBlockOnScale = true; panTargetDepression = 0.14;
            woodBounceOffset = 0.55; woodBounceVel = -5.8;
            if (scaleOn) triggerWeighing();
          } else {
            let fx = dragTargetX, fz = dragTargetZ;
            const ext = getCurrentBlockExtents();
            const rx = rulerGroup.position.x, rz = rulerGroup.position.z;
            if (rulerYawStep % 2 === 0) {
              const nearZ = Math.min(Math.abs(fz + ext.z / 2 - (rz - 1.3)), Math.abs(fz - ext.z / 2 - (rz + 1.3))) <= 3.6;
              if (nearZ && Math.abs(fx - ext.x / 2 - (rx - 5.0)) <= 0.22) fx = rx - 5.0 + ext.x / 2;
            } else {
              const nearX = Math.min(Math.abs(fx + ext.x / 2 - (rx - 1.3)), Math.abs(fx - ext.x / 2 - (rx + 1.3))) <= 3.6;
              if (nearX && Math.abs(fz + ext.z / 2 - (rz + 5.0)) <= 0.22) fz = rz + 5.0 - ext.z / 2;
            }
            woodBlockGroup.position.set(fx, 0, fz); isBlockOnScale = false; panTargetDepression = 0;
            woodBounceOffset = 0.45; woodBounceVel = -5.2;
          }
          updateAlignmentGuides();
        } else {
          let frx = dragTargetX, frz = dragTargetZ;
          if (!isBlockOnScale) {
            const ext = getCurrentBlockExtents(), bx = woodBlockGroup.position.x, bz = woodBlockGroup.position.z;
            if (rulerYawStep % 2 === 0) {
              const nearZ = Math.min(Math.abs(bz + ext.z / 2 - (frz - 1.3)), Math.abs(bz - ext.z / 2 - (frz + 1.3))) <= 3.6;
              if (nearZ && Math.abs(bx - ext.x / 2 - (frx - 5.0)) <= 0.22) frx = bx - ext.x / 2 + 5.0;
            } else {
              const nearX = Math.min(Math.abs(bx + ext.x / 2 - (frx - 1.3)), Math.abs(bx - ext.x / 2 - (frx + 1.3))) <= 3.6;
              if (nearX && Math.abs(bz + ext.z / 2 - (frz + 5.0)) <= 0.22) frz = bz + ext.z / 2 - 5.0;
            }
          }
          rulerGroup.position.set(frx, 0, frz);
          rulerBounceOffset = 0.25; rulerBounceVel = -3.8;
          updateAlignmentGuides();
        }
        isDragging = false; dragTarget = null; dragLiftY = 0; dragTargetLiftY = 0; controls.enabled = true;
      });

      window.addEventListener('keydown', (e) => {
        if (e.target.tagName === 'INPUT') return;
        if (e.key === 'r' || e.key === 'R') { blockYawStep = (blockYawStep + 1) % 4; applyWoodOrientation(); updateAlignmentGuides(); }
        if (e.key === 'f' || e.key === 'F') { blockFaceStep = (blockFaceStep + 1) % 3; applyWoodOrientation(); updateAlignmentGuides(); }
        if (e.key === 'q' || e.key === 'Q') { rulerYawStep = (rulerYawStep + 1) % 2; rulerGroup.rotation.y = rulerYawStep ? Math.PI / 2 : 0; updateAlignmentGuides(); }
      });

      window.addEventListener('resize', () => {
        const w = container.clientWidth, h = container.clientHeight;
        camera.aspect = w / h; camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        if (composer) composer.setSize(w, h);
        if (ssaoPass) ssaoPass.setSize(w, h);
        if (bloomPass) bloomPass.resolution.set(w, h);
      });
    }

    const inpA = document.getElementById('inp-a'), inpB = document.getElementById('inp-b');
    const inpC = document.getElementById('inp-c'), inpM = document.getElementById('inp-m');
    const outV = document.getElementById('out-v'), outD = document.getElementById('out-d'), outDkg = document.getElementById('out-dkg');
    const feedbackBox = document.getElementById('feedback-box');

    function recalcTable() {
      const a = parseFloat(inpA.value), b = parseFloat(inpB.value), c = parseFloat(inpC.value), m = parseFloat(inpM.value);
      const validV = a > 0 && b > 0 && c > 0;
      const V = validV ? a * b * c : NaN;
      outV.textContent = validV ? V.toFixed(2) + ' cm³' : '— cm³';
      if (validV && m > 0) {
        const D = m / V;
        outD.textContent = D.toFixed(2) + ' g/cm³';
        outDkg.textContent = Math.round(D * 1000) + ' kg/m³';
      } else {
        outD.textContent = '— g/cm³'; outDkg.textContent = '— kg/m³';
      }
    }
    [inpA, inpB, inpC, inpM].forEach((el) => el.addEventListener('input', recalcTable));

    document.getElementById('btn-cam-default').onclick = () => { cameraTargetPos.set(-3, 24, 30); cameraTargetLook.set(1.5, 1.5, 0); cameraAnimating = true; };
    document.getElementById('btn-cam-top').onclick = () => { cameraTargetPos.set(-4, 36, 3.2); cameraTargetLook.set(-4, 0, 2.2); cameraAnimating = true; };
    document.getElementById('btn-rotate').onclick = () => { blockYawStep = (blockYawStep + 1) % 4; applyWoodOrientation(); updateAlignmentGuides(); };
    document.getElementById('btn-flip').onclick = () => { blockFaceStep = (blockFaceStep + 1) % 3; applyWoodOrientation(); updateAlignmentGuides(); };
    document.getElementById('btn-rotate-ruler').onclick = () => { rulerYawStep = (rulerYawStep + 1) % 2; rulerGroup.rotation.y = rulerYawStep ? Math.PI / 2 : 0; updateAlignmentGuides(); };
    document.getElementById('btn-new-block').onclick = () => {
      createWoodBlock(); inpA.value = inpB.value = inpC.value = inpM.value = '';
      trials.length = 0; renderTrials(); feedbackBox.className = 'feedback'; recalcTable();
    };
    document.getElementById('btn-guide').onclick = () => document.getElementById('guide-modal').classList.add('open');
    document.getElementById('btn-close-guide').onclick = () => document.getElementById('guide-modal').classList.remove('open');

    document.getElementById('btn-check').onclick = () => {
      const a = parseFloat(inpA.value), b = parseFloat(inpB.value), c = parseFloat(inpC.value), m = parseFloat(inpM.value);
      if (!(a > 0 && b > 0 && c > 0 && m > 0)) {
        feedbackBox.className = 'feedback err';
        feedbackBox.innerHTML = '<strong>Chưa đủ số liệu:</strong> Hãy nhập đầy đủ <em>a, b, c, m</em> trước khi kiểm tra.';
        return;
      }
      const dimsSorted = [a, b, c].sort((x, y) => y - x);
      const trueSorted = [blockSpecs.lengthA, blockSpecs.widthB, blockSpecs.heightC].sort((x, y) => y - x);
      const within5 = (v, t) => Math.abs(v - t) / t <= 0.05;
      const errs = [];
      if (!within5(dimsSorted[0], trueSorted[0]) || !within5(dimsSorted[1], trueSorted[1]) || !within5(dimsSorted[2], trueSorted[2])) {
        errs.push('Kích thước (a, b, c) còn lệch quá 5%: hãy đặt khối gỗ sát mép thước xanh, xoay/lật khối (R/F) và đọc lại từ vạch chia.');
      }
      if (!within5(m, blockSpecs.massTrue)) {
        errs.push('Khối lượng m chưa khớp (±5%): hãy bật cân (ON/OFF), chọn đơn vị g, bấm TARE về 0,0 rồi đặt khối gỗ lên đĩa đỏ.');
      }
      const D = m / (a * b * c);
      if (!within5(D, blockSpecs.densityTrue)) {
        errs.push('Khối lượng riêng D chưa đạt sai số ±5%.');
      }
      if (errs.length === 0) {
        feedbackBox.className = 'feedback ok';
        feedbackBox.innerHTML = '<strong>Chính xác!</strong> Kết quả đo của bạn nằm trong sai số cho phép ±5%. Khối lượng riêng D ≈ ' + D.toFixed(2) + ' g/cm³ (' + Math.round(D * 1000) + ' kg/m³).';
      } else {
        feedbackBox.className = 'feedback err';
        feedbackBox.innerHTML = '<strong>Cần đọc lại:</strong><br>' + errs.join('<br>');
      }
    };

    const trialsPanel = document.getElementById('trials-panel');
    function renderTrials() {
      const tbody = document.getElementById('trials-body');
      tbody.innerHTML = [0, 1, 2].map((i) => '<tr><td>Lần ' + (i + 1) + '</td><td>' + (trials[i] !== undefined ? trials[i].toFixed(1) + ' g' : '—') + '</td></tr>').join('');
      const avg = trials.length ? trials.reduce((s, v) => s + v, 0) / trials.length : null;
      document.getElementById('out-avg').textContent = avg !== null ? avg.toFixed(2) + ' g' : '—';
    }
    document.getElementById('btn-3trials').onclick = () => {
      trialsPanel.style.display = trialsPanel.style.display === 'none' ? 'flex' : 'none';
      renderTrials();
    };
    document.getElementById('btn-measure-once').onclick = () => {
      if (trials.length >= 3) trials.length = 0;
      woodBlockGroup.position.set(SCALE_POS_X, PAN_BASE_TOP_Y - 0.14, SCALE_POS_Z + PAN_OFFSET_Z);
      woodBounceOffset = 0.5; woodBounceVel = -5.5;
      isBlockOnScale = true; panTargetDepression = 0.14; scaleOn = true; tareOffsetGrams = 0; scaleUnit = 'g';
      const val = triggerWeighing();
      trials.push(val); renderTrials(); updateAlignmentGuides();
    };
    document.getElementById('btn-apply-avg').onclick = () => {
      if (!trials.length) return;
      const avg = trials.reduce((s, v) => s + v, 0) / trials.length;
      inpM.value = avg.toFixed(1); recalcTable();
    };

    function stepBounce(off, vel, dt) {
      if (off <= 0.001 && Math.abs(vel) <= 0.01) return [0, 0];
      let nv = vel - 42 * dt, no = off + nv * dt;
      if (no <= 0) { no = 0; nv = Math.abs(nv) * 0.36; if (nv < 0.35) nv = 0; }
      return [no, nv];
    }

    initScene(); createLabRoom(); createRuler(); createScale(); createAlignmentGuides(); createWoodBlock(); setupInteraction();

    const clock = new THREE.Clock();
    function animate() {
      requestAnimationFrame(animate);
      const t0 = performance.now();
      const dt = Math.min(0.05, clock.getDelta());
      if (isDragging) {
        dragLiftY = THREE.MathUtils.damp(dragLiftY, dragTargetLiftY, 18, dt);
        if (dragTarget === 'wood') {
          woodBlockGroup.position.x = THREE.MathUtils.damp(woodBlockGroup.position.x, dragTargetX, 24, dt);
          woodBlockGroup.position.z = THREE.MathUtils.damp(woodBlockGroup.position.z, dragTargetZ, 24, dt);
          const over = Math.hypot(woodBlockGroup.position.x - SCALE_POS_X, woodBlockGroup.position.z - (SCALE_POS_Z + PAN_OFFSET_Z)) <= PAN_RADIUS + 1.1;
          panHighlightRing.material.opacity = over ? 0.72 : 0;
          woodBlockGroup.position.y = (over ? PAN_BASE_TOP_Y : 0) + dragLiftY;
          updateAlignmentGuides();
        } else {
          rulerGroup.position.x = THREE.MathUtils.damp(rulerGroup.position.x, dragTargetX, 24, dt);
          rulerGroup.position.z = THREE.MathUtils.damp(rulerGroup.position.z, dragTargetZ, 24, dt);
          rulerGroup.position.y = dragLiftY;
          updateAlignmentGuides();
        }
      } else {
        [woodBounceOffset, woodBounceVel] = stepBounce(woodBounceOffset, woodBounceVel, dt);
        [rulerBounceOffset, rulerBounceVel] = stepBounce(rulerBounceOffset, rulerBounceVel, dt);
        rulerGroup.position.y = rulerBounceOffset;
      }

      panDepression = THREE.MathUtils.damp(panDepression, panTargetDepression, 14, dt);
      scalePanGroup.position.y = PAN_BASE_TOP_Y - panDepression;
      if (!isDragging) woodBlockGroup.position.y = (isBlockOnScale ? PAN_BASE_TOP_Y - panDepression : 0) + woodBounceOffset;

      if (isSettling && scaleOn) {
        scaleSettleTimer -= dt;
        if (scaleSettleTimer > 0) displayGrams = Math.max(0, currentScaleTrialGrams + (Math.random() - 0.5) * 8.5 * (scaleSettleTimer / 0.72));
        else { isSettling = false; displayGrams = currentScaleTrialGrams; }
        updateScaleDisplay();
      }
      if (cameraAnimating) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, cameraTargetPos.x, 7, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, cameraTargetPos.y, 7, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, cameraTargetPos.z, 7, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, cameraTargetLook.x, 7, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, cameraTargetLook.y, 7, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, cameraTargetLook.z, 7, dt);
        if (camera.position.distanceTo(cameraTargetPos) < 0.08) cameraAnimating = false;
      }
      if (isMeasuringWithRuler) {
        const p = rulerMidWorld.clone().project(camera);
        if (p.z < 1) {
          rulerTooltip.style.left = ((p.x + 1) / 2) * container.clientWidth + 'px';
          rulerTooltip.style.top = (-(p.y - 1) / 2) * container.clientHeight - 16 + 'px';
          rulerTooltip.style.display = 'block';
        }
      }
      controls.update();
      if (usePostProcessing && composer) composer.render();
      else renderer.render(scene, camera);

      if (perfTier < 2) {
        perfSampleFrames++; perfAccumMs += performance.now() - t0;
        if (perfSampleFrames >= 48) {
          const avg = perfAccumMs / perfSampleFrames;
          perfSampleFrames = 0; perfAccumMs = 0;
          if (avg > 27.5) {
            if (perfTier === 0 && ssaoPass) { perfTier = 1; ssaoPass.enabled = false; }
            else { perfTier = 2; usePostProcessing = false; renderer.setPixelRatio(1); keyLight.shadow.mapSize.set(1024, 1024); }
          }
        }
      }
    }
    animate();
  </script>
</body>
</html>`;
}
