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
      --ok: #059669;
      --err: #dc2626;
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
    .viewport-wrap { flex: 1; position: relative; min-width: 0; background: #dbe7f0; }
    #canvas-container { width: 100%; height: 100%; }
    .ruler-tooltip {
      position: absolute; pointer-events: none; transform: translate(-50%, -100%);
      background: rgba(15, 23, 42, 0.92); color: #f8fafc; padding: 6px 10px;
      border-radius: 8px; font-size: 12px; font-weight: 500; white-space: nowrap;
      display: none; z-index: 10; border: 1px solid rgba(255,255,255,0.16);
    }
    .hint-bar {
      position: absolute; left: 14px; bottom: 14px;
      background: rgba(255, 255, 255, 0.92); border: 1px solid var(--border);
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
        <div id="ruler-tooltip" class="ruler-tooltip">Đọc số tại 2 vạch gióng trên thước (1 vạch nhỏ = 1 mm)</div>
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
        <li><strong>Bước 1:</strong> Kéo thước kẻ xanh lá hoặc khối gỗ để đặt sát nhau. Dùng phím <strong>R</strong> (xoay ngang) và <strong>F</strong> (lật mặt) để đo đủ chiều dài <em>a</em>, chiều rộng <em>b</em>, chiều cao <em>c</em> (cm).</li>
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

    // Biến toàn cục phòng thí nghiệm (1 đơn vị Three.js = 1 cm)
    const TABLE_WIDTH = 48, TABLE_DEPTH = 30, TABLE_THICKNESS = 2.0, FLOOR_Y = -28;
    const SCALE_POS_X = 11.5, SCALE_POS_Z = -1.5, PAN_OFFSET_Z = -1.2, PAN_RADIUS = 5.2, PAN_BASE_TOP_Y = 4.35;

    let scene, camera, renderer, controls;
    let woodBlockGroup, woodMeshGroup, rulerGroup, scaleGroup, scalePanGroup, panHighlightRing;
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
    let dragTarget = null, isDragging = false, dragLiftY = 0, dragTargetLiftY = 0;

    let cameraAnimating = false;
    const cameraTargetPos = new THREE.Vector3(-3, 24, 30);
    const cameraTargetLook = new THREE.Vector3(1.5, 1.5, 0);
    let isMeasuringWithRuler = false;
    const rulerMidWorld = new THREE.Vector3();
    const trials = [];

    const container = document.getElementById('canvas-container');
    const rulerTooltip = document.getElementById('ruler-tooltip');

    // Khởi tạo cảnh 3D
    function initScene() {
      scene = new THREE.Scene();
      scene.background = new THREE.Color('#dbe7f0');
      scene.fog = new THREE.Fog('#dbe7f0', 55, 130);

      camera = new THREE.PerspectiveCamera(40, container.clientWidth / container.clientHeight, 0.5, 250);
      camera.position.copy(cameraTargetPos);

      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      renderer.setSize(container.clientWidth, container.clientHeight);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.domElement.style.touchAction = 'none';
      container.appendChild(renderer.domElement);

      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();

      controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.07;
      controls.target.copy(cameraTargetLook);
      controls.minDistance = 12;
      controls.maxDistance = 68;
      controls.maxPolarAngle = Math.PI * 0.47;
      controls.addEventListener('start', () => { cameraAnimating = false; });

      scene.add(new THREE.HemisphereLight('#f0f7ff', '#94a3b8', 0.72));
      const keyLight = new THREE.DirectionalLight('#fff8eb', 1.45);
      keyLight.position.set(22, 36, 20);
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(2048, 2048);
      keyLight.shadow.camera.left = -28; keyLight.shadow.camera.right = 28;
      keyLight.shadow.camera.top = 28; keyLight.shadow.camera.bottom = -28;
      keyLight.shadow.bias = -0.0005;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight('#bae6fd', 0.45);
      rimLight.position.set(-25, 18, -22);
      scene.add(rimLight);
    }

    // Tạo phòng và bàn thí nghiệm
    function createLabRoom() {
      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(160, 160),
        new THREE.MeshStandardMaterial({ color: '#dce4ec', roughness: 0.8 })
      );
      floor.rotation.x = -Math.PI / 2; floor.position.y = FLOOR_Y; floor.receiveShadow = true;
      scene.add(floor);

      const wall = new THREE.Mesh(
        new THREE.PlaneGeometry(160, 75),
        new THREE.MeshStandardMaterial({ color: '#edf2f7', roughness: 0.9 })
      );
      wall.position.set(0, FLOOR_Y + 37.5, -45);
      scene.add(wall);

      const tableTop = new THREE.Mesh(
        new THREE.BoxGeometry(TABLE_WIDTH, TABLE_THICKNESS, TABLE_DEPTH),
        new THREE.MeshStandardMaterial({ color: '#e5e0d5', roughness: 0.68 })
      );
      tableTop.position.y = -TABLE_THICKNESS / 2;
      tableTop.receiveShadow = true; tableTop.castShadow = true;
      scene.add(tableTop);

      const legMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.45, metalness: 0.5 });
      const legH = Math.abs(FLOOR_Y) - TABLE_THICKNESS;
      for (const [lx, lz] of [[-21, -12], [21, -12], [-21, 12], [21, 12]]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(2, legH, 2), legMat);
        leg.position.set(lx, -TABLE_THICKNESS - legH / 2, lz);
        leg.castShadow = true;
        scene.add(leg);
      }

      // Sổ ghi chép làm cảnh
      const nb = new THREE.Mesh(
        new THREE.BoxGeometry(8.8, 0.55, 11.4),
        new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.7 })
      );
      nb.position.set(-16.5, 0.275, -7.8); nb.rotation.y = 0.14; nb.castShadow = true;
      scene.add(nb);
      const paper = new THREE.Mesh(
        new THREE.BoxGeometry(8.1, 0.35, 10.7),
        new THREE.MeshStandardMaterial({ color: '#fcfaf2', roughness: 0.85 })
      );
      paper.position.set(-16.35, 0.58, -7.8); paper.rotation.y = 0.14;
      scene.add(paper);
    }

    // Tạo texture vân gỗ bằng canvas
    function makeWoodTexture(isEnd) {
      const c = document.createElement('canvas'); c.width = 512; c.height = 512;
      const ctx = c.getContext('2d');
      ctx.fillStyle = isEnd ? '#c48642' : '#cf944f';
      ctx.fillRect(0, 0, 512, 512);
      if (isEnd) {
        for (let r = 14; r < 360; r += 13) {
          ctx.beginPath(); ctx.ellipse(256, 270, r, r * 0.85, 0, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(102, 55, 16, 0.22)'; ctx.lineWidth = 2; ctx.stroke();
        }
      } else {
        for (let y = 0; y < 512; y += 3) {
          ctx.strokeStyle = 'rgba(110, 62, 18, 0.12)'; ctx.lineWidth = 1.6;
          ctx.beginPath();
          for (let x = 0; x <= 512; x += 24) {
            const dy = Math.sin(x * 0.02 + y * 0.03) * 4;
            if (x === 0) ctx.moveTo(x, y + dy); else ctx.lineTo(x, y + dy);
          }
          ctx.stroke();
        }
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    // Hàm createWoodBlock(): Tạo khối gỗ hình hộp chữ nhật kích thước ngẫu nhiên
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

      woodBlockGroup = new THREE.Group();
      woodMeshGroup = new THREE.Group();
      const sideMat = new THREE.MeshStandardMaterial({ map: makeWoodTexture(false), roughness: 0.72 });
      const endMat = new THREE.MeshStandardMaterial({ map: makeWoodTexture(true), roughness: 0.78 });
      const core = new THREE.Mesh(
        new THREE.BoxGeometry(lengthA, heightC, widthB),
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

    // Hàm createRuler(): Tạo thước kẻ nhựa xanh lá 0-10 cm
    function createRuler() {
      rulerGroup = new THREE.Group();
      const totalLen = 11.6, widthZ = 2.6, thickness = 0.24;
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(totalLen, thickness, widthZ),
        new THREE.MeshPhysicalMaterial({ color: '#16a34a', roughness: 0.26, clearcoat: 0.65, transparent: true, opacity: 0.9 })
      );
      body.position.y = thickness / 2; body.castShadow = true; body.receiveShadow = true;
      rulerGroup.add(body);

      const c = document.createElement('canvas'); c.width = 2048; c.height = 512;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#1ca650'; ctx.fillRect(0, 0, c.width, c.height);
      ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(0, 0, c.width, 190);
      const pxPerCm = c.width / 11.6;
      ctx.strokeStyle = '#fff'; ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      for (let mm = 0; mm <= 100; mm++) {
        const x = (0.8 + mm * 0.1) * pxPerCm;
        const isCm = mm % 10 === 0, isHalf = mm % 5 === 0 && !isCm;
        ctx.lineWidth = isCm ? 6 : isHalf ? 4.5 : 2.8;
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, isCm ? 115 : isHalf ? 82 : 52); ctx.stroke();
        if (isCm) { ctx.font = 'bold 64px sans-serif'; ctx.fillText(String(mm / 10), x, 126); }
      }
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const face = new THREE.Mesh(
        new THREE.PlaneGeometry(totalLen, widthZ),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35, polygonOffset: true, polygonOffsetFactor: -1 })
      );
      face.rotation.x = -Math.PI / 2; face.position.y = thickness + 0.008;
      rulerGroup.add(face);
      rulerGroup.position.set(-8.5, 0, 7.2);
      scene.add(rulerGroup);
    }

    // Hàm createScale(): Tạo cân điện tử vàng-cam, đĩa đỏ, 3 nút và màn hình LCD 7 đoạn
    function createScale() {
      scaleGroup = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(14.6, 1.55, 16.4), new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.45 }));
      base.position.y = 0.95; base.castShadow = true; base.receiveShadow = true; scaleGroup.add(base);

      const upper = new THREE.Mesh(new THREE.BoxGeometry(13.8, 1.85, 13.6), new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.36 }));
      upper.position.set(0, 2.6, -1.0); upper.castShadow = true; upper.receiveShadow = true; scaleGroup.add(upper);

      const consoleGroup = new THREE.Group();
      consoleGroup.position.set(0, 2.35, 6.55); consoleGroup.rotation.x = -0.38;
      consoleGroup.add(new THREE.Mesh(new THREE.BoxGeometry(13.6, 0.85, 3.6), new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.36 })));

      lcdCanvas = document.createElement('canvas'); lcdCanvas.width = 512; lcdCanvas.height = 176;
      lcdCtx = lcdCanvas.getContext('2d');
      lcdTexture = new THREE.CanvasTexture(lcdCanvas); lcdTexture.colorSpace = THREE.SRGBColorSpace;
      const lcd = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 1.75), new THREE.MeshStandardMaterial({ map: lcdTexture, roughness: 0.25 }));
      lcd.rotation.x = -Math.PI / 2; lcd.position.set(-2.35, 0.545, -0.38);
      consoleGroup.add(lcd);

      const makeBtn = (color, x, action) => {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 0.34, 24), new THREE.MeshStandardMaterial({ color, roughness: 0.32 }));
        b.position.set(x, 0.52, -0.35); b.userData = { scaleAction: action, baseY: 0.52 };
        consoleGroup.add(b); clickableButtons.push(b); return b;
      };
      btnTare = makeBtn('#dc2626', 1.85, 'tare');
      btnUnits = makeBtn('#2563eb', 3.55, 'units');
      btnOnOff = makeBtn('#eab308', 5.25, 'power');
      scaleGroup.add(consoleGroup);

      scalePanGroup = new THREE.Group();
      scalePanGroup.position.set(0, PAN_BASE_TOP_Y, PAN_OFFSET_Z);
      const pan = new THREE.Mesh(
        new THREE.CylinderGeometry(PAN_RADIUS, PAN_RADIUS * 0.94, 0.58, 48),
        new THREE.MeshPhysicalMaterial({ color: '#dc2626', roughness: 0.3, clearcoat: 0.45 })
      );
      pan.position.y = -0.29; pan.castShadow = true; pan.receiveShadow = true;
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

    // Vẽ đường gióng đứt nét khi đo cạnh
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
      if (!woodBlockGroup || !rulerGroup || isBlockOnScale) {
        guideLineLeft.visible = guideLineRight.visible = guideMarkerLeft.visible = guideMarkerRight.visible = false;
        isMeasuringWithRuler = false; rulerTooltip.style.display = 'none'; return;
      }
      const ext = getCurrentBlockExtents();
      const bx = woodBlockGroup.position.x, bz = woodBlockGroup.position.z;
      const rx = rulerGroup.position.x, rz = rulerGroup.position.z;
      let near = false;
      if (rulerYawStep % 2 === 0) {
        const edgeZ = rz - 1.3;
        const d1 = Math.abs(bz + ext.z / 2 - edgeZ), d2 = Math.abs(bz - ext.z / 2 - (rz + 1.3));
        if (bx + ext.x / 2 >= rx - 5.6 && bx - ext.x / 2 <= rx + 5.6 && Math.min(d1, d2) <= 3.6) {
          near = true;
          const bEdgeZ = d1 <= d2 ? bz + ext.z / 2 : bz - ext.z / 2;
          guideLineLeft.geometry.setFromPoints([new THREE.Vector3(bx - ext.x / 2, 0.28, bEdgeZ), new THREE.Vector3(bx - ext.x / 2, 0.28, edgeZ)]);
          guideLineLeft.computeLineDistances();
          guideLineRight.geometry.setFromPoints([new THREE.Vector3(bx + ext.x / 2, 0.28, bEdgeZ), new THREE.Vector3(bx + ext.x / 2, 0.28, edgeZ)]);
          guideLineRight.computeLineDistances();
          guideMarkerLeft.position.set(bx - ext.x / 2, 0.56, edgeZ + 0.08);
          guideMarkerRight.position.set(bx + ext.x / 2, 0.56, edgeZ + 0.08);
          rulerMidWorld.set(bx, 1.4, edgeZ);
        }
      } else {
        const edgeX = rx - 1.3;
        const d1 = Math.abs(bx + ext.x / 2 - edgeX), d2 = Math.abs(bx - ext.x / 2 - (rx + 1.3));
        if (bz + ext.z / 2 >= rz - 5.6 && bz - ext.z / 2 <= rz + 5.6 && Math.min(d1, d2) <= 3.6) {
          near = true;
          const bEdgeX = d1 <= d2 ? bx + ext.x / 2 : bx - ext.x / 2;
          guideLineLeft.geometry.setFromPoints([new THREE.Vector3(bEdgeX, 0.28, bz - ext.z / 2), new THREE.Vector3(edgeX, 0.28, bz - ext.z / 2)]);
          guideLineLeft.computeLineDistances();
          guideLineRight.geometry.setFromPoints([new THREE.Vector3(bEdgeX, 0.28, bz + ext.z / 2), new THREE.Vector3(edgeX, 0.28, bz + ext.z / 2)]);
          guideLineRight.computeLineDistances();
          guideMarkerLeft.position.set(edgeX + 0.08, 0.56, bz - ext.z / 2);
          guideMarkerRight.position.set(edgeX + 0.08, 0.56, bz + ext.z / 2);
          rulerMidWorld.set(edgeX, 1.4, bz);
        }
      }
      guideLineLeft.visible = guideLineRight.visible = guideMarkerLeft.visible = guideMarkerRight.visible = near;
      isMeasuringWithRuler = near;
      if (!near) rulerTooltip.style.display = 'none';
    }

    const SEG_MAP = {
      '0': [1,1,1,1,1,1,0], '1': [0,1,1,0,0,0,0], '2': [1,1,0,1,1,0,1], '3': [1,1,1,1,0,0,1],
      '4': [0,1,1,0,0,1,1], '5': [1,0,1,1,0,1,1], '6': [1,0,1,1,1,1,1], '7': [1,1,1,0,0,0,0],
      '8': [1,1,1,1,1,1,1], '9': [1,1,1,1,0,1,1], '-': [0,0,0,0,0,0,1], ' ': [0,0,0,0,0,0,0]
    };
    function drawSeg(ctx, x, y, w, h, ch) {
      const s = SEG_MAP[ch] || SEG_MAP[' '], t = 10, hh = h / 2;
      const hs = (sx, sy, sw, on) => {
        ctx.fillStyle = on ? '#14220a' : 'rgba(20,34,10,0.09)';
        ctx.fillRect(sx + 4, sy, sw - 8, t);
      };
      const vs = (sx, sy, sh, on) => {
        ctx.fillStyle = on ? '#14220a' : 'rgba(20,34,10,0.09)';
        ctx.fillRect(sx, sy + 4, t, sh - 8);
      };
      hs(x, y, w, s[0]); vs(x + w - t, y, hh, s[1]); vs(x + w - t, y + hh, hh, s[2]);
      hs(x, y + h - t, w, s[3]); vs(x, y + hh, hh, s[4]); vs(x, y, hh, s[5]); hs(x, y + hh - t / 2, w, s[6]);
    }

    // Hàm updateScaleDisplay(): Vẽ LCD xanh lá và số 7 đoạn
    function updateScaleDisplay() {
      const ctx = lcdCtx, w = lcdCanvas.width, h = lcdCanvas.height;
      if (!scaleOn) {
        ctx.fillStyle = '#4b5548'; ctx.fillRect(0, 0, w, h); lcdTexture.needsUpdate = true; return;
      }
      ctx.fillStyle = '#a3cc49'; ctx.fillRect(0, 0, w, h);
      let val = displayGrams - tareOffsetGrams, dec = 1;
      if (scaleUnit === 'kg') { val /= 1000; dec = 3; }
      else if (scaleUnit === 'oz') { val /= 28.3495; dec = 2; }
      if (Math.abs(val) < 0.0005) val = 0;

      ctx.fillStyle = '#1b2b10';
      ctx.font = 'bold 20px sans-serif'; ctx.textAlign = 'left';
      if (Math.abs(tareOffsetGrams) > 0.01) ctx.fillText('TARE', 22, 28);
      if (!isSettling) ctx.fillText('STABLE', 100, 28);

      const formatted = val.toFixed(dec), digits = formatted.replace('.', '').padStart(4, ' ');
      const dw = 54, dh = 92, gap = 16, rightX = 398, topY = 46;
      for (let i = 0; i < digits.length; i++) {
        const ch = digits[digits.length - 1 - i];
        const dx = rightX - (i + 1) * dw - i * gap;
        drawSeg(ctx, dx, topY, dw, dh, ch);
        if (i === dec) {
          ctx.fillStyle = '#14220a'; ctx.beginPath();
          ctx.arc(dx + dw + gap * 0.5, topY + dh - 6, 5.5, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.fillStyle = '#14220a'; ctx.font = 'bold 42px sans-serif'; ctx.textAlign = 'left';
      ctx.fillText(scaleUnit, 418, 128);
      lcdTexture.needsUpdate = true;
    }

    function triggerWeighing() {
      const noise = (Math.random() * 2 - 1) * 0.1;
      currentScaleTrialGrams = Number((blockSpecs.massTrue + noise).toFixed(1));
      isSettling = true; scaleSettleTimer = 0.72;
      return currentScaleTrialGrams;
    }

    // Hàm setupInteraction(): Raycaster kéo thả, bấm nút cân và phím tắt R/F/Q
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
          dragPlane.set(new THREE.Vector3(0, 1, 0), -woodBlockGroup.position.y);
          if (raycaster.ray.intersectPlane(dragPlane, intersectPt)) dragOffset.copy(woodBlockGroup.position).sub(intersectPt);
          dragTargetLiftY = 0.85;
          if (isBlockOnScale) { isBlockOnScale = false; panTargetDepression = 0; displayGrams = 0; isSettling = false; updateScaleDisplay(); }
        } else if (rd < Infinity) {
          dragTarget = 'ruler'; isDragging = true; controls.enabled = false;
          dragPlane.set(new THREE.Vector3(0, 1, 0), 0);
          if (raycaster.ray.intersectPlane(dragPlane, intersectPt)) dragOffset.copy(rulerGroup.position).sub(intersectPt);
          dragTargetLiftY = 0.35;
        }
      });

      window.addEventListener('pointermove', (e) => {
        if (!isDragging) return;
        updPtr(e); raycaster.setFromCamera(pointer, camera);
        if (raycaster.ray.intersectPlane(dragPlane, intersectPt)) {
          const nx = THREE.MathUtils.clamp(intersectPt.x + dragOffset.x, -20.5, 20.5);
          const nz = THREE.MathUtils.clamp(intersectPt.z + dragOffset.z, -11.5, 11.5);
          if (dragTarget === 'wood') {
            woodBlockGroup.position.x = nx; woodBlockGroup.position.z = nz;
            const over = Math.hypot(nx - SCALE_POS_X, nz - (SCALE_POS_Z + PAN_OFFSET_Z)) <= PAN_RADIUS + 1.1;
            panHighlightRing.material.opacity = over ? 0.72 : 0;
            woodBlockGroup.position.y = (over ? PAN_BASE_TOP_Y : 0) + dragLiftY;
            updateAlignmentGuides();
          } else {
            rulerGroup.position.x = nx; rulerGroup.position.z = nz; rulerGroup.position.y = dragLiftY;
            updateAlignmentGuides();
          }
        }
      });

      window.addEventListener('pointerup', () => {
        if (!isDragging) return;
        if (dragTarget === 'wood') {
          panHighlightRing.material.opacity = 0;
          const over = Math.hypot(woodBlockGroup.position.x - SCALE_POS_X, woodBlockGroup.position.z - (SCALE_POS_Z + PAN_OFFSET_Z)) <= PAN_RADIUS + 1.1;
          if (over) {
            woodBlockGroup.position.set(SCALE_POS_X, PAN_BASE_TOP_Y - 0.14, SCALE_POS_Z + PAN_OFFSET_Z);
            isBlockOnScale = true; panTargetDepression = 0.14;
            if (scaleOn) triggerWeighing();
          } else {
            woodBlockGroup.position.y = 0; isBlockOnScale = false; panTargetDepression = 0;
          }
          updateAlignmentGuides();
        } else {
          rulerGroup.position.y = 0; updateAlignmentGuides();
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
        camera.aspect = container.clientWidth / container.clientHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(container.clientWidth, container.clientHeight);
      });
    }

    // Giao diện Bảng số liệu & Kiểm tra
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
      isBlockOnScale = true; panTargetDepression = 0.14; scaleOn = true; tareOffsetGrams = 0; scaleUnit = 'g';
      const val = triggerWeighing();
      trials.push(val); renderTrials(); updateAlignmentGuides();
    };
    document.getElementById('btn-apply-avg').onclick = () => {
      if (!trials.length) return;
      const avg = trials.reduce((s, v) => s + v, 0) / trials.length;
      inpM.value = avg.toFixed(1); recalcTable();
    };

    // Khởi chạy toàn bộ mô phỏng
    initScene(); createLabRoom(); createRuler(); createScale(); createAlignmentGuides(); createWoodBlock(); setupInteraction();

    const clock = new THREE.Clock();
    function animate() {
      requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      if (isDragging) dragLiftY = THREE.MathUtils.damp(dragLiftY, dragTargetLiftY, 16, dt);
      panDepression = THREE.MathUtils.damp(panDepression, panTargetDepression, 14, dt);
      scalePanGroup.position.y = PAN_BASE_TOP_Y - panDepression;
      if (isBlockOnScale && !isDragging) woodBlockGroup.position.y = PAN_BASE_TOP_Y - panDepression;

      if (isSettling && scaleOn) {
        scaleSettleTimer -= dt;
        if (scaleSettleTimer > 0) {
          displayGrams = Math.max(0, currentScaleTrialGrams + (Math.random() - 0.5) * 8.5 * (scaleSettleTimer / 0.72));
        } else {
          isSettling = false; displayGrams = currentScaleTrialGrams;
        }
        updateScaleDisplay();
      }
      if (cameraAnimating) {
        camera.position.lerp(cameraTargetPos, 0.1);
        controls.target.lerp(cameraTargetLook, 0.1);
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
      renderer.render(scene, camera);
    }
    animate();
  </script>
</body>
</html>`;
}
