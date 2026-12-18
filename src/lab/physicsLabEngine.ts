import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

// ============================================================================
// KIỂU DỮ LIỆU & TRẠNG THÁI MÔ PHỎNG PHÒNG THÍ NGHIỆM
// ============================================================================

export type ScaleUnit = 'g' | 'kg' | 'oz';

export interface WoodBlockSpecs {
  lengthA: number;     // Chiều dài thật a (cm)
  widthB: number;      // Chiều rộng thật b (cm)
  heightC: number;     // Chiều cao thật c (cm)
  densityTrue: number; // Khối lượng riêng thật (g/cm³)
  massTrue: number;    // Khối lượng thật m = a * b * c * D (g)
  volumeTrue: number;  // Thể tích thật V = a * b * c (cm³)
}

export interface LabUiState {
  scaleOn: boolean;
  scaleUnit: ScaleUnit;
  scaleReadingText: string;
  isBlockOnScale: boolean;
  isMeasuringWithRuler: boolean;
  rulerTooltipPos: { x: number; y: number; visible: boolean };
  blockSpecs: WoodBlockSpecs;
  lastMeasuredGrams: number | null;
}

export interface LabEngineCallbacks {
  onStateChange: (state: LabUiState) => void;
}

// Hằng số kích thước bàn thí nghiệm (1 đơn vị Three.js = 1 cm)
const TABLE_WIDTH = 48;
const TABLE_DEPTH = 30;
const TABLE_THICKNESS = 2.0;
const FLOOR_Y = -28;

// Vị trí đặt cân điện tử trên mặt bàn
const SCALE_POS_X = 11.5;
const SCALE_POS_Z = -1.5;
const PAN_OFFSET_Z = -1.2; // Tâm đĩa cân hơi lệch về phía sau thân cân
const PAN_RADIUS = 5.2;
const PAN_BASE_TOP_Y = 4.35;

// ============================================================================
// CÁC HÀM TẠO TEXTURE BẰNG CANVAS (KHÔNG CẦN TÀI NGUYÊN NGOÀI)
// ============================================================================

/**
 * Tạo texture vân gỗ mặt bên cho khối gỗ (nâu vàng giống hình minh họa SGK)
 */
function createWoodSideTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Nền gỗ nâu vàng ấm
  ctx.fillStyle = '#cf944f';
  ctx.fillRect(0, 0, 512, 512);

  // Vẽ các dải vân gỗ lượn sóng nhẹ
  for (let y = 0; y < 512; y += 2) {
    const wave = Math.sin(y * 0.045) * 14 + Math.cos(y * 0.13) * 5;
    const tone = Math.sin(y * 0.09 + wave * 0.12);
    const alpha = 0.05 + Math.max(0, tone) * 0.12;
    ctx.strokeStyle = `rgba(110, 62, 18, ${alpha.toFixed(3)})`;
    ctx.lineWidth = 1.5 + (y % 5 === 0 ? 1 : 0);
    ctx.beginPath();
    for (let x = 0; x <= 512; x += 16) {
      const dy = Math.sin(x * 0.015 + y * 0.03) * 4;
      if (x === 0) ctx.moveTo(x, y + dy);
      else ctx.lineTo(x, y + dy);
    }
    ctx.stroke();
  }

  // Thêm mắt gỗ nhỏ tự nhiên
  const drawKnot = (kx: number, ky: number, rx: number, ry: number) => {
    for (let r = 5; r >= 1; r--) {
      ctx.beginPath();
      ctx.ellipse(kx, ky, rx * (r / 5), ry * (r / 5), 0.1, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(98, 52, 15, ${(0.18 - r * 0.025).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  };
  drawKnot(150, 180, 26, 10);
  drawKnot(380, 360, 20, 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Tạo texture vân cắt đầu thớ gỗ (vòng tròn đồng tâm)
 */
function createWoodEndTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#c48642';
  ctx.fillRect(0, 0, 512, 512);

  const cx = 256;
  const cy = 280;
  for (let r = 14; r < 380; r += 13) {
    ctx.beginPath();
    for (let a = 0; a <= Math.PI * 2 + 0.1; a += 0.15) {
      const wobble = Math.sin(a * 4 + r * 0.04) * 3.5;
      const px = cx + Math.cos(a) * (r + wobble);
      const py = cy + Math.sin(a) * (r * 0.85 + wobble);
      if (a === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = 'rgba(102, 55, 16, 0.22)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Tạo texture mặt thước kẻ 0 - 10 cm (vạch mm, nửa cm và số rõ nét)
 */
function createRulerScaleTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Nền nhựa xanh lá tươi sáng
  ctx.fillStyle = '#1ca650';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Dải vạch trắng mờ nhẹ dọc mép chia để dễ đọc số như thước thật
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.fillRect(0, 0, canvas.width, 190);

  // Chiều dài tổng thước là 11.6 cm (gồm lề trái 0.8 cm + 10 cm + lề phải 0.8 cm)
  const totalCm = 11.6;
  const startMarginCm = 0.8;
  const pxPerCm = canvas.width / totalCm;

  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';

  // Vẽ 101 vạch chia (0 mm đến 100 mm) dọc theo mép trên (tương ứng cạnh -Z)
  for (let mm = 0; mm <= 100; mm++) {
    const x = (startMarginCm + mm * 0.1) * pxPerCm;
    const isCm = mm % 10 === 0;
    const isHalfCm = mm % 5 === 0 && !isCm;

    ctx.lineWidth = isCm ? 6 : isHalfCm ? 4.5 : 2.8;
    const tickLen = isCm ? 115 : isHalfCm ? 82 : 52;

    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, tickLen);
    ctx.stroke();

    if (isCm) {
      const cmVal = mm / 10;
      ctx.font = 'bold 64px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(String(cmVal), x, 126);
    }
  }

  // Nhãn đơn vị "cm" và tên thước
  ctx.font = 'bold 50px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('cm', canvas.width - 36, 134);

  ctx.font = '600 34px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.fillText('THƯỚC ĐO ĐỘ DÀI (ĐCNN: 1 mm)', canvas.width / 2, 360);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Tạo texture bảng nhãn chữ cho 3 nút trên cân điện tử
 */
function createScaleLabelsTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 512, 128);

  const labels = [
    { text: 'TARE', x: 96, color: '#991b1b' },
    { text: 'UNITS', x: 256, color: '#1e3a8a' },
    { text: 'ON/OFF', x: 416, color: '#713f12' },
  ];

  ctx.font = 'bold 34px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (const item of labels) {
    ctx.fillStyle = item.color;
    ctx.fillText(item.text, item.x, 64);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Tạo texture trang sổ ghi chép thực hành Vật lí đặt trên bàn
 */
function createNotebookPageTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 680;
  const ctx = canvas.getContext('2d')!;

  // Giấy trắng ngà
  ctx.fillStyle = '#fcfaf2';
  ctx.fillRect(0, 0, 512, 680);

  // Dòng kẻ ngang
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  for (let y = 110; y < 650; y += 34) {
    ctx.beginPath();
    ctx.moveTo(48, y);
    ctx.lineTo(480, y);
    ctx.stroke();
  }

  // Lề đỏ dọc
  ctx.strokeStyle = '#f87171';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(76, 30);
  ctx.lineTo(76, 660);
  ctx.stroke();

  // Tiêu đề viết tay gọn gàng
  ctx.fillStyle = '#1e3a8a';
  ctx.font = 'bold 28px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('PHIẾU THỰC HÀNH', 95, 58);

  ctx.fillStyle = '#334155';
  ctx.font = 'bold 22px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('Bài 14: Khối lượng riêng', 95, 92);

  ctx.fillStyle = '#0f172a';
  ctx.font = '21px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('Công thức:  D = m / V', 95, 168);
  ctx.fillText('Thể tích:    V = a × b × c', 95, 202);
  ctx.fillText('Đo lần 1:    m₁ = ..... g', 95, 270);
  ctx.fillText('Đo lần 2:    m₂ = ..... g', 95, 304);
  ctx.fillText('Đo lần 3:    m₃ = ..... g', 95, 338);
  ctx.fillText('Trung bình:  m = ..... g', 95, 372);

  // Vẽ khung bảng nhỏ
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(95, 420, 355, 165);
  ctx.beginPath();
  ctx.moveTo(95, 475);
  ctx.lineTo(450, 475);
  ctx.moveTo(215, 420);
  ctx.lineTo(215, 585);
  ctx.moveTo(335, 420);
  ctx.lineTo(335, 585);
  ctx.stroke();

  ctx.font = 'bold 18px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('a (cm)', 130, 454);
  ctx.fillText('b (cm)', 248, 454);
  ctx.fillText('c (cm)', 365, 454);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Tạo texture bảng treo tường phòng thí nghiệm
 */
function createWallPosterTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Bảng xanh lá lớp học truyền thống
  ctx.fillStyle = '#1e4d3b';
  ctx.fillRect(0, 0, 1024, 512);

  // Viền khung gỗ
  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = 24;
  ctx.strokeRect(12, 12, 1000, 488);

  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.font = 'bold 46px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('THỰC HÀNH VẬT LÍ', 512, 120);

  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 54px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('D = m / V', 512, 235);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '32px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('V = a × b × c   |   1 g/cm³ = 1000 kg/m³', 512, 345);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Tạo texture mặt sàn phòng thí nghiệm nhẹ nhàng
 */
function createFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 4;
  ctx.strokeRect(0, 0, 256, 256);
  ctx.strokeRect(256, 0, 256, 256);
  ctx.strokeRect(0, 256, 256, 256);
  ctx.strokeRect(256, 256, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 10);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

// ============================================================================
// HÀM VẼ SỐ LED 7 ĐOẠN CHO MÀN HÌNH LCD CÂN ĐIỆN TỬ
// ============================================================================

const SEVEN_SEG_MAP: Record<string, number[]> = {
  '0': [1, 1, 1, 1, 1, 1, 0],
  '1': [0, 1, 1, 0, 0, 0, 0],
  '2': [1, 1, 0, 1, 1, 0, 1],
  '3': [1, 1, 1, 1, 0, 0, 1],
  '4': [0, 1, 1, 0, 0, 1, 1],
  '5': [1, 0, 1, 1, 0, 1, 1],
  '6': [1, 0, 1, 1, 1, 1, 1],
  '7': [1, 1, 1, 0, 0, 0, 0],
  '8': [1, 1, 1, 1, 1, 1, 1],
  '9': [1, 1, 1, 1, 0, 1, 1],
  '-': [0, 0, 0, 0, 0, 0, 1],
  ' ': [0, 0, 0, 0, 0, 0, 0],
};

function drawSevenSegDigit(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  char: string,
  litColor: string,
  ghostColor: string
) {
  const segs = SEVEN_SEG_MAP[char] || SEVEN_SEG_MAP[' '];
  const t = Math.max(4, w * 0.2); // Độ dày thanh đoạn
  const halfH = h / 2;

  const drawHSeg = (sx: number, sy: number, sw: number, active: boolean) => {
    ctx.fillStyle = active ? litColor : ghostColor;
    ctx.beginPath();
    ctx.moveTo(sx + t * 0.5, sy);
    ctx.lineTo(sx + sw - t * 0.5, sy);
    ctx.lineTo(sx + sw, sy + t * 0.5);
    ctx.lineTo(sx + sw - t * 0.5, sy + t);
    ctx.lineTo(sx + t * 0.5, sy + t);
    ctx.lineTo(sx, sy + t * 0.5);
    ctx.closePath();
    ctx.fill();
  };

  const drawVSeg = (sx: number, sy: number, sh: number, active: boolean) => {
    ctx.fillStyle = active ? litColor : ghostColor;
    ctx.beginPath();
    ctx.moveTo(sx + t * 0.5, sy);
    ctx.lineTo(sx + t, sy + t * 0.5);
    ctx.lineTo(sx + t, sy + sh - t * 0.5);
    ctx.lineTo(sx + t * 0.5, sy + sh);
    ctx.lineTo(sx, sy + sh - t * 0.5);
    ctx.lineTo(sx, sy + t * 0.5);
    ctx.closePath();
    ctx.fill();
  };

  // A (trên), B (phải-trên), C (phải-dưới), D (dưới), E (trái-dưới), F (trái-trên), G (giữa)
  drawHSeg(x + t * 0.35, y, w - t * 0.7, segs[0] === 1);
  drawVSeg(x + w - t, y + t * 0.35, halfH - t * 0.6, segs[1] === 1);
  drawVSeg(x + w - t, y + halfH + t * 0.25, halfH - t * 0.6, segs[2] === 1);
  drawHSeg(x + t * 0.35, y + h - t, w - t * 0.7, segs[3] === 1);
  drawVSeg(x, y + halfH + t * 0.25, halfH - t * 0.6, segs[4] === 1);
  drawVSeg(x, y + t * 0.35, halfH - t * 0.6, segs[5] === 1);
  drawHSeg(x + t * 0.35, y + halfH - t * 0.5, w - t * 0.7, segs[6] === 1);
}

// ============================================================================
// LỚP QUẢN LÝ TOÀN BỘ PHÒNG THÍ NGHIỆM 3D
// ============================================================================

export class PhysicsLabEngine {
  private container: HTMLElement;
  private callbacks: LabEngineCallbacks;

  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private renderer!: THREE.WebGLRenderer;
  private controls!: OrbitControls;
  private isSoftwareGl = false;
  private maxAnisotropy = 1;

  // Các đối tượng 3D chính
  private woodBlockGroup!: THREE.Group;
  private woodMeshGroup!: THREE.Group;
  private rulerGroup!: THREE.Group;
  private scaleGroup!: THREE.Group;
  private scalePanGroup!: THREE.Group;
  private panHighlightRing!: THREE.Mesh;

  // Các nút bấm trên cân
  private btnTare!: THREE.Mesh;
  private btnUnits!: THREE.Mesh;
  private btnOnOff!: THREE.Mesh;
  private clickableButtons: THREE.Object3D[] = [];

  // Đường gióng đứt nét khi đo bằng thước
  private guideLineLeft!: THREE.Line;
  private guideLineRight!: THREE.Line;
  private guideMarkerLeft!: THREE.Mesh;
  private guideMarkerRight!: THREE.Mesh;

  // Canvas màn hình LCD cân điện tử
  private lcdCanvas!: HTMLCanvasElement;
  private lcdCtx!: CanvasRenderingContext2D;
  private lcdTexture!: THREE.CanvasTexture;

  // Trạng thái khối gỗ & tư thế xoay/lật
  private blockSpecs!: WoodBlockSpecs;
  private blockFaceStep = 0; // 0: nằm ngang, 1: nghiêng cạnh bên, 2: dựng đứng
  private blockYawStep = 0;  // 0..3: xoay 90° quanh trục Y
  private rulerYawStep = 0;  // 0: thước nằm ngang trục X, 1: thước dọc trục Z

  // Trạng thái cân điện tử
  private scaleOn = true;
  private scaleUnit: ScaleUnit = 'g';
  private tareOffsetGrams = 0;
  private isBlockOnScale = false;
  private currentScaleTrialGrams = 0;
  private displayGrams = 0;
  private scaleSettleTimer = 0;
  private isSettling = false;
  private panDepression = 0;
  private panTargetDepression = 0;

  // Biến tương tác kéo thả (Raycaster)
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private dragTarget: 'wood' | 'ruler' | null = null;
  private dragOffset = new THREE.Vector3();
  private isDragging = false;
  private dragLiftY = 0;
  private dragTargetLiftY = 0;

  // Chuyển động camera mượt (exponential damping)
  private cameraAnimating = false;
  private cameraTargetPos = new THREE.Vector3(-3, 24, 30);
  private cameraTargetLook = new THREE.Vector3(1.5, 1.5, 0);

  // Đo bằng thước
  private isMeasuringWithRuler = false;
  private rulerMidWorld = new THREE.Vector3();

  // Vòng lặp animation
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;

  // Vector dùng lại trong loop để tránh tạo rác bộ nhớ (Zero GC)
  private readonly _tmpVec3 = new THREE.Vector3();
  private readonly _intersectPt = new THREE.Vector3();

  constructor(container: HTMLElement, callbacks: LabEngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.initScene();
    this.createLabRoom();
    this.createNotebook();
    this.createRuler();
    this.createScale();
    this.createAlignmentGuides();
    this.createWoodBlock();
    this.setupInteraction();

    this.updateScaleDisplay();
    this.emitState();
    this.startLoop();
  }

  // --------------------------------------------------------------------------
  // 1. KHỞI TẠO CẢNH 3D, ÁNH SÁNG VÀ CAMERA
  // --------------------------------------------------------------------------
  private initScene() {
    // Phát hiện WebGL phần mềm (SwiftShader/llvmpipe) để tối ưu hiệu năng mà vẫn giữ nguyên nội dung
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);

    this.scene = new THREE.Scene();
    const bgColor = new THREE.Color('#dbe7f0');
    this.scene.background = bgColor;
    this.scene.fog = new THREE.Fog(bgColor, 55, 130);

    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.5, 250);
    this.camera.position.copy(this.cameraTargetPos);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.style.display = 'block';
    this.container.appendChild(this.renderer.domElement);

    this.maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    // Môi trường phản xạ studio không cần tài nguyên ngoài
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Điều khiển OrbitControls: xoay, zoom, kéo chuột phải để di chuyển
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.target.copy(this.cameraTargetLook);
    this.controls.minDistance = 12;
    this.controls.maxDistance = 68;
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.controls.minPolarAngle = 0.06;
    this.controls.addEventListener('start', () => {
      this.cameraAnimating = false;
    });

    // Hệ thống ánh sáng 3 điểm ấm - lạnh dịu mắt có đổ bóng mềm
    const hemiLight = new THREE.HemisphereLight('#f0f7ff', '#94a3b8', 0.72);
    hemiLight.position.set(0, 45, 0);
    this.scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff8eb', 1.45);
    keyLight.position.set(22, 36, 20);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 5;
    keyLight.shadow.camera.far = 95;
    const d = 28;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#bae6fd', 0.45);
    rimLight.position.set(-25, 18, -22);
    this.scene.add(rimLight);
  }

  // --------------------------------------------------------------------------
  // 2. TẠO KHÔNG GIAN PHÒNG THÍ NGHIỆM VÀ BÀN THÍ NGHIỆM
  // --------------------------------------------------------------------------
  private createLabRoom() {
    // Sàn phòng thí nghiệm
    const floorGeo = new THREE.PlaneGeometry(160, 160);
    const floorMat = new THREE.MeshStandardMaterial({
      map: createFloorTexture(this.maxAnisotropy),
      roughness: 0.75,
      metalness: 0.05,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = FLOOR_Y;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Tường sáng phía sau và hai bên
    const wallMat = new THREE.MeshStandardMaterial({
      color: '#edf2f7',
      roughness: 0.9,
      metalness: 0.0,
    });
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(160, 75), wallMat);
    backWall.position.set(0, FLOOR_Y + 37.5, -45);
    this.scene.add(backWall);

    // Len chân tường trang nhã
    const baseboardMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.7 });
    const baseboard = new THREE.Mesh(new THREE.BoxGeometry(160, 3.5, 0.8), baseboardMat);
    baseboard.position.set(0, FLOOR_Y + 1.75, -44.6);
    this.scene.add(baseboard);

    // Bảng lớp học treo trên tường sau
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(38, 19, 0.8),
      new THREE.MeshStandardMaterial({
        map: createWallPosterTexture(this.maxAnisotropy),
        roughness: 0.65,
      })
    );
    board.position.set(0, 16, -44.4);
    this.scene.add(board);

    // Bàn thí nghiệm lớn ở giữa phòng (mặt trên bàn đúng ở y = 0)
    const tableGroup = new THREE.Group();

    // Mặt bàn sáng nhám sạch sẽ giúp các vật dụng nổi bật
    const topGeo = new THREE.BoxGeometry(TABLE_WIDTH, TABLE_THICKNESS, TABLE_DEPTH);
    const topMat = new THREE.MeshStandardMaterial({
      color: '#e5e0d5',
      roughness: 0.68,
      metalness: 0.02,
    });
    const tableTop = new THREE.Mesh(topGeo, topMat);
    tableTop.position.y = -TABLE_THICKNESS / 2;
    tableTop.receiveShadow = true;
    tableTop.castShadow = true;
    tableGroup.add(tableTop);

    // Viền bo cạnh bàn màu gỗ sậm nhẹ
    const trimMat = new THREE.MeshStandardMaterial({ color: '#8c6239', roughness: 0.55 });
    const frontTrim = new THREE.Mesh(new THREE.BoxGeometry(TABLE_WIDTH + 0.4, 2.2, 0.5), trimMat);
    frontTrim.position.set(0, -1.0, TABLE_DEPTH / 2 + 0.15);
    tableGroup.add(frontTrim);

    const backTrim = frontTrim.clone();
    backTrim.position.z = -TABLE_DEPTH / 2 - 0.15;
    tableGroup.add(backTrim);

    const sideTrimGeo = new THREE.BoxGeometry(0.5, 2.2, TABLE_DEPTH + 0.6);
    const leftTrim = new THREE.Mesh(sideTrimGeo, trimMat);
    leftTrim.position.set(-TABLE_WIDTH / 2 - 0.15, -1.0, 0);
    tableGroup.add(leftTrim);
    const rightTrim = leftTrim.clone();
    rightTrim.position.x = TABLE_WIDTH / 2 + 0.15;
    tableGroup.add(rightTrim);

    // 4 chân bàn thép sơn tĩnh điện
    const legMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.45, metalness: 0.5 });
    const legHeight = Math.abs(FLOOR_Y) - TABLE_THICKNESS;
    const legGeo = new THREE.BoxGeometry(2.0, legHeight, 2.0);
    const legPositions: [number, number][] = [
      [-TABLE_WIDTH / 2 + 3, -TABLE_DEPTH / 2 + 3],
      [TABLE_WIDTH / 2 - 3, -TABLE_DEPTH / 2 + 3],
      [-TABLE_WIDTH / 2 + 3, TABLE_DEPTH / 2 - 3],
      [TABLE_WIDTH / 2 - 3, TABLE_DEPTH / 2 - 3],
    ];
    for (const [lx, lz] of legPositions) {
      const leg = new THREE.Mesh(legGeo, legMat);
      leg.position.set(lx, -TABLE_THICKNESS - legHeight / 2, lz);
      leg.castShadow = true;
      tableGroup.add(leg);
    }

    // Khung giằng dưới mặt bàn
    const apron = new THREE.Mesh(
      new THREE.BoxGeometry(TABLE_WIDTH - 6, 2.4, TABLE_DEPTH - 6),
      new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.6, metalness: 0.2 })
    );
    apron.position.y = -TABLE_THICKNESS - 1.2;
    tableGroup.add(apron);

    this.scene.add(tableGroup);
  }

  // --------------------------------------------------------------------------
  // 3. TẠO CUỐN SỔ GHI CHÉP / PHIẾU THỰC HÀNH TRÊN BÀN
  // --------------------------------------------------------------------------
  private createNotebook() {
    const nbGroup = new THREE.Group();

    // Bìa cứng xanh dương đậm
    const cover = new THREE.Mesh(
      new THREE.BoxGeometry(9.2, 0.35, 11.8),
      new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.7 })
    );
    cover.position.y = 0.175;
    cover.castShadow = true;
    cover.receiveShadow = true;
    nbGroup.add(cover);

    // Tập giấy trắng
    const pages = new THREE.Mesh(
      new THREE.BoxGeometry(8.6, 0.45, 11.2),
      new THREE.MeshStandardMaterial({
        map: createNotebookPageTexture(this.maxAnisotropy),
        roughness: 0.85,
      })
    );
    pages.position.set(0.15, 0.42, 0);
    pages.castShadow = true;
    pages.receiveShadow = true;
    nbGroup.add(pages);

    // Gáy lò xo kim loại
    const coilMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.8, roughness: 0.25 });
    for (let i = -4.8; i <= 4.8; i += 0.96) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.05, 8, 16), coilMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(-4.2, 0.55, i);
      nbGroup.add(ring);
    }

    // Cây bút chì đặt cạnh sổ cho sinh động
    const pencilGroup = new THREE.Group();
    const pencilBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 8.2, 6),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.45 })
    );
    pencilBody.rotation.z = Math.PI / 2;
    pencilBody.castShadow = true;
    pencilGroup.add(pencilBody);

    const pencilTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.22, 0.8, 12),
      new THREE.MeshStandardMaterial({ color: '#fde68a', roughness: 0.7 })
    );
    pencilTip.rotation.z = -Math.PI / 2;
    pencilTip.position.x = 4.5;
    pencilGroup.add(pencilTip);

    const leadTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.08, 0.3, 10),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5 })
    );
    leadTip.rotation.z = -Math.PI / 2;
    leadTip.position.x = 4.82;
    pencilGroup.add(leadTip);

    pencilGroup.position.set(1.2, 0.87, 3.8);
    pencilGroup.rotation.y = 0.22;
    nbGroup.add(pencilGroup);

    nbGroup.position.set(-16.5, 0, -7.8);
    nbGroup.rotation.y = 0.14;
    this.scene.add(nbGroup);
  }

  // --------------------------------------------------------------------------
  // 4. HÀM createWoodBlock(): TẠO KHỐI GỖ HÌNH HỘP CHỮ NHẬT NGẪU NHIÊN
  // --------------------------------------------------------------------------
  public createWoodBlock() {
    // Xóa khối gỗ cũ nếu đã tồn tại
    if (this.woodBlockGroup) {
      this.scene.remove(this.woodBlockGroup);
      this.woodBlockGroup.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry.dispose();
          if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
          else mesh.material.dispose();
        }
      });
    }

    // Sinh kích thước ngẫu nhiên theo đề bài (làm tròn 0.2 cm để dễ đọc chính xác trên thước mm)
    const randStep = (min: number, max: number, step: number) => {
      const steps = Math.round((max - min) / step);
      return Number((min + Math.floor(Math.random() * (steps + 1)) * step).toFixed(1));
    };

    const lengthA = randStep(6.2, 9.6, 0.2);
    const widthB = randStep(3.6, Math.min(5.6, Number((lengthA - 1.2).toFixed(1))), 0.2);
    const heightC = randStep(2.2, Math.min(3.4, Number((widthB - 0.6).toFixed(1))), 0.2);
    const densityTrue = Number(randStep(0.54, 0.88, 0.02).toFixed(2));
    const volumeTrue = Number((lengthA * widthB * heightC).toFixed(3));
    const massTrue = Number((volumeTrue * densityTrue).toFixed(2));

    this.blockSpecs = {
      lengthA,
      widthB,
      heightC,
      densityTrue,
      massTrue,
      volumeTrue,
    };

    // Đặt lại trạng thái vị trí và cân
    this.blockFaceStep = 0;
    this.blockYawStep = 0;
    this.isBlockOnScale = false;
    this.panTargetDepression = 0;
    this.isSettling = false;
    this.currentScaleTrialGrams = 0;

    this.woodBlockGroup = new THREE.Group();
    this.woodMeshGroup = new THREE.Group();

    const sideTex = createWoodSideTexture(this.maxAnisotropy);
    const endTex = createWoodEndTexture(this.maxAnisotropy);

    const sideMat = new THREE.MeshStandardMaterial({
      map: sideTex,
      roughness: 0.72,
      metalness: 0.02,
    });
    const endMat = new THREE.MeshStandardMaterial({
      map: endTex,
      roughness: 0.78,
      metalness: 0.02,
    });
    const edgeMat = new THREE.MeshStandardMaterial({
      color: '#a86f32',
      roughness: 0.6,
      metalness: 0.02,
    });

    // Thân khối gỗ chính (tạo 6 mặt với thớ gỗ dọc và thớ đầu gỗ chân thực)
    const coreGeo = new THREE.BoxGeometry(lengthA, heightC, widthB);
    const coreMesh = new THREE.Mesh(coreGeo, [
      endMat,  // +X
      endMat,  // -X
      sideMat, // +Y
      sideMat, // -Y
      sideMat, // +Z
      sideMat, // -Z
    ]);
    coreMesh.castShadow = true;
    coreMesh.receiveShadow = true;
    this.woodMeshGroup.add(coreMesh);

    // Tạo các thanh nẹp vát cạnh tinh tế tạo cảm giác đa phần (composite) sắc nét
    const bevel = 0.07;
    const edgePositions: Array<{ size: [number, number, number]; pos: [number, number, number] }> = [
      { size: [lengthA, bevel, bevel], pos: [0, heightC / 2 - bevel / 2, widthB / 2 - bevel / 2] },
      { size: [lengthA, bevel, bevel], pos: [0, heightC / 2 - bevel / 2, -widthB / 2 + bevel / 2] },
      { size: [lengthA, bevel, bevel], pos: [0, -heightC / 2 + bevel / 2, widthB / 2 - bevel / 2] },
      { size: [lengthA, bevel, bevel], pos: [0, -heightC / 2 + bevel / 2, -widthB / 2 + bevel / 2] },
      { size: [bevel, bevel, widthB], pos: [lengthA / 2 - bevel / 2, heightC / 2 - bevel / 2, 0] },
      { size: [bevel, bevel, widthB], pos: [-lengthA / 2 + bevel / 2, heightC / 2 - bevel / 2, 0] },
    ];
    for (const edge of edgePositions) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(...edge.size), edgeMat);
      m.position.set(...edge.pos);
      this.woodMeshGroup.add(m);
    }

    this.woodBlockGroup.add(this.woodMeshGroup);
    this.applyWoodOrientation();

    // Đặt khối gỗ ở vị trí mặc định bên trái bàn, gần thước kẻ
    this.woodBlockGroup.position.set(-8.5, 0, 1.2);
    this.scene.add(this.woodBlockGroup);

    this.updateAlignmentGuides();
    this.updateScaleDisplay();
    this.emitState();
  }

  /**
   * Tính kích thước bao (bounding box) theo hướng xoay/lật hiện tại của khối gỗ
   */
  private getCurrentBlockExtents(): { x: number; y: number; z: number } {
    const { lengthA: a, widthB: b, heightC: c } = this.blockSpecs;
    let dx = a;
    let dy = c;
    let dz = b;
    if (this.blockFaceStep === 1) {
      // Lật nằm nghiêng để đo cạnh c nằm ngang theo chiều Z hoặc X
      dx = a;
      dy = b;
      dz = c;
    } else if (this.blockFaceStep === 2) {
      // Dựng đứng khối gỗ
      dx = c;
      dy = a;
      dz = b;
    }
    if (this.blockYawStep % 2 === 1) {
      return { x: dz, y: dy, z: dx };
    }
    return { x: dx, y: dy, z: dz };
  }

  /**
   * Cập nhật ma trận xoay cho khối gỗ sao cho đáy luôn chạm phẳng mặt bàn hoặc đĩa cân
   */
  private applyWoodOrientation() {
    this.woodMeshGroup.rotation.set(0, 0, 0);

    // Áp dụng góc lật mặt (faceStep) trước rồi mới xoay ngang (yawStep) bằng Euler YXZ
    const euler = new THREE.Euler(0, 0, 0, 'YXZ');
    euler.y = (this.blockYawStep * Math.PI) / 2;
    if (this.blockFaceStep === 1) {
      euler.x = Math.PI / 2;
    } else if (this.blockFaceStep === 2) {
      euler.z = Math.PI / 2;
    }
    this.woodMeshGroup.rotation.copy(euler);

    const ext = this.getCurrentBlockExtents();
    this.woodMeshGroup.position.y = ext.y / 2;
  }

  public rotateWoodBlock() {
    this.blockYawStep = (this.blockYawStep + 1) % 4;
    this.applyWoodOrientation();
    this.updateAlignmentGuides();
    this.emitState();
  }

  public flipWoodBlock() {
    this.blockFaceStep = (this.blockFaceStep + 1) % 3;
    this.applyWoodOrientation();
    this.updateAlignmentGuides();
    this.emitState();
  }

  // --------------------------------------------------------------------------
  // 5. HÀM createRuler(): TẠO THƯỚC KẺ NHỰA XANH LÁ (0 - 10 CM)
  // --------------------------------------------------------------------------
  public createRuler() {
    this.rulerGroup = new THREE.Group();

    const totalLen = 11.6;
    const widthZ = 2.6;
    const thickness = 0.24;

    // Thân thước nhựa xanh lá trong nhẹ (bóng mờ như thước học sinh)
    const bodyGeo = new THREE.BoxGeometry(totalLen, thickness, widthZ);
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: '#16a34a',
      roughness: 0.26,
      metalness: 0.02,
      clearcoat: 0.65,
      clearcoatRoughness: 0.2,
      transparent: true,
      opacity: 0.9,
    });
    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    bodyMesh.position.y = thickness / 2;
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    this.rulerGroup.add(bodyMesh);

    // Mặt in vạch chia 0 - 10 cm và vạch mm sắc nét
    const scaleTex = createRulerScaleTexture(this.maxAnisotropy);
    const scaleFaceGeo = new THREE.PlaneGeometry(totalLen, widthZ);
    const scaleFaceMat = new THREE.MeshStandardMaterial({
      map: scaleTex,
      roughness: 0.35,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const scaleFace = new THREE.Mesh(scaleFaceGeo, scaleFaceMat);
    scaleFace.rotation.x = -Math.PI / 2;
    scaleFace.position.y = thickness + 0.008;
    scaleFace.receiveShadow = true;
    this.rulerGroup.add(scaleFace);

    // Gờ cầm tay ở giữa thước tạo khối 3D nổi bật
    const gripMesh = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 0.14, 0.42),
      new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.35 })
    );
    gripMesh.position.set(0, thickness + 0.07, 0.42);
    gripMesh.castShadow = true;
    this.rulerGroup.add(gripMesh);

    // Đặt thước ở phía trước bên trái bàn thí nghiệm
    this.rulerGroup.position.set(-8.5, 0, 7.2);
    this.scene.add(this.rulerGroup);
  }

  public rotateRuler() {
    this.rulerYawStep = (this.rulerYawStep + 1) % 2;
    this.rulerGroup.rotation.y = this.rulerYawStep === 1 ? Math.PI / 2 : 0;
    this.updateAlignmentGuides();
    this.emitState();
  }

  // --------------------------------------------------------------------------
  // 6. HÀM createScale(): TẠO CÂN ĐIỆN TỬ (VÀNG - CAM - ĐĨA ĐỎ - LCD XANH)
  // --------------------------------------------------------------------------
  public createScale() {
    this.scaleGroup = new THREE.Group();

    // 1) Phần đế dưới màu cam
    const baseMat = new THREE.MeshStandardMaterial({
      color: '#ea580c',
      roughness: 0.45,
      metalness: 0.05,
    });
    const baseMesh = new THREE.Mesh(new THREE.BoxGeometry(14.6, 1.55, 16.4), baseMat);
    baseMesh.position.y = 0.95;
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    this.scaleGroup.add(baseMesh);

    // 4 chân cao su chống trượt ở đáy cân
    const footMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85 });
    const footGeo = new THREE.CylinderGeometry(0.65, 0.72, 0.25, 16);
    for (const [fx, fz] of [
      [-6.0, -6.8],
      [6.0, -6.8],
      [-6.0, 6.8],
      [6.0, 6.8],
    ]) {
      const foot = new THREE.Mesh(footGeo, footMat);
      foot.position.set(fx, 0.125, fz);
      this.scaleGroup.add(foot);
    }

    // 2) Thân trên màu vàng tươi
    const yellowMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      roughness: 0.36,
      metalness: 0.05,
    });
    const upperBody = new THREE.Mesh(new THREE.BoxGeometry(13.8, 1.85, 13.6), yellowMat);
    upperBody.position.set(0, 2.6, -1.0);
    upperBody.castShadow = true;
    upperBody.receiveShadow = true;
    this.scaleGroup.add(upperBody);

    // Bảng điều khiển nghiêng ở mặt trước cân
    const consoleGroup = new THREE.Group();
    consoleGroup.position.set(0, 2.35, 6.55);
    consoleGroup.rotation.x = -0.38;

    const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(13.6, 0.85, 3.6), yellowMat);
    consoleBox.castShadow = true;
    consoleBox.receiveShadow = true;
    consoleGroup.add(consoleBox);

    // Khung viền màn hình LCD
    const lcdBezel = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 0.22, 2.25),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5 })
    );
    lcdBezel.position.set(-2.35, 0.42, -0.38);
    consoleGroup.add(lcdBezel);

    // Màn hình LCD xanh lá hiển thị 7 đoạn (CanvasTexture cập nhật động)
    this.lcdCanvas = document.createElement('canvas');
    this.lcdCanvas.width = 512;
    this.lcdCanvas.height = 176;
    this.lcdCtx = this.lcdCanvas.getContext('2d')!;
    this.lcdTexture = new THREE.CanvasTexture(this.lcdCanvas);
    this.lcdTexture.colorSpace = THREE.SRGBColorSpace;
    this.lcdTexture.anisotropy = this.maxAnisotropy;

    const lcdScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(6.6, 1.75),
      new THREE.MeshStandardMaterial({
        map: this.lcdTexture,
        roughness: 0.25,
        emissive: '#4d7c0f',
        emissiveMap: this.lcdTexture,
        emissiveIntensity: 0.22,
      })
    );
    lcdScreen.rotation.x = -Math.PI / 2;
    lcdScreen.position.set(-2.35, 0.545, -0.38);
    consoleGroup.add(lcdScreen);

    // Nhãn tên 3 nút bấm (TARE, UNITS, ON/OFF)
    const labelStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(6.0, 1.0),
      new THREE.MeshStandardMaterial({
        map: createScaleLabelsTexture(this.maxAnisotropy),
        roughness: 0.5,
      })
    );
    labelStrip.rotation.x = -Math.PI / 2;
    labelStrip.position.set(3.55, 0.435, 0.72);
    consoleGroup.add(labelStrip);

    // 3 nút bấm vật lý tương tác được: TARE (đỏ), UNITS (xanh dương), ON/OFF (vàng)
    const makeScaleButton = (color: string, x: number, actionName: string) => {
      const btnGeo = new THREE.CylinderGeometry(0.62, 0.68, 0.34, 24);
      const btnMat = new THREE.MeshStandardMaterial({
        color,
        roughness: 0.32,
        metalness: 0.08,
      });
      const btn = new THREE.Mesh(btnGeo, btnMat);
      btn.position.set(x, 0.52, -0.35);
      btn.castShadow = true;
      btn.userData = { scaleAction: actionName, baseY: 0.52 };
      consoleGroup.add(btn);
      this.clickableButtons.push(btn);
      return btn;
    };

    this.btnTare = makeScaleButton('#dc2626', 1.85, 'tare');
    this.btnUnits = makeScaleButton('#2563eb', 3.55, 'units');
    this.btnOnOff = makeScaleButton('#eab308', 5.25, 'power');

    this.scaleGroup.add(consoleGroup);

    // 3) Trụ cảm biến và đĩa cân tròn màu đỏ có thể lún nhẹ khi đặt vật
    const wellMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(2.3, 2.5, 0.25, 32),
      new THREE.MeshStandardMaterial({ color: '#ca8a04', roughness: 0.5 })
    );
    wellMesh.position.set(0, 3.55, PAN_OFFSET_Z);
    this.scaleGroup.add(wellMesh);

    this.scalePanGroup = new THREE.Group();
    this.scalePanGroup.position.set(0, PAN_BASE_TOP_Y, PAN_OFFSET_Z);

    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.15, 0.9, 24),
      new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.85, roughness: 0.25 })
    );
    stem.position.y = -0.6;
    this.scalePanGroup.add(stem);

    const panMat = new THREE.MeshPhysicalMaterial({
      color: '#dc2626',
      roughness: 0.3,
      metalness: 0.08,
      clearcoat: 0.45,
    });
    const panDisk = new THREE.Mesh(new THREE.CylinderGeometry(PAN_RADIUS, PAN_RADIUS * 0.94, 0.58, 48), panMat);
    panDisk.position.y = -0.29;
    panDisk.castShadow = true;
    panDisk.receiveShadow = true;
    this.scalePanGroup.add(panDisk);

    // Vòng gờ trang trí trên đĩa cân
    const innerRing = new THREE.Mesh(
      new THREE.TorusGeometry(PAN_RADIUS * 0.72, 0.055, 12, 48),
      new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.4 })
    );
    innerRing.rotation.x = Math.PI / 2;
    innerRing.position.y = 0.01;
    this.scalePanGroup.add(innerRing);

    // Vòng sáng báo vùng đặt khối gỗ khi đang kéo gần đĩa cân
    this.panHighlightRing = new THREE.Mesh(
      new THREE.RingGeometry(PAN_RADIUS * 0.78, PAN_RADIUS * 0.92, 48),
      new THREE.MeshBasicMaterial({
        color: '#fde047',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.0,
      })
    );
    this.panHighlightRing.rotation.x = -Math.PI / 2;
    this.panHighlightRing.position.y = 0.025;
    this.scalePanGroup.add(this.panHighlightRing);

    this.scaleGroup.add(this.scalePanGroup);
    this.scaleGroup.position.set(SCALE_POS_X, 0, SCALE_POS_Z);
    this.scene.add(this.scaleGroup);
  }

  // --------------------------------------------------------------------------
  // 7. ĐƯỜNG GIÓNG ĐỨT NÉT VÀ MŨI TÊN CHỈ VẠCH TRÊN THƯỚC
  // --------------------------------------------------------------------------
  private createAlignmentGuides() {
    const makeDashedLine = (color: string) => {
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0.3, 0),
        new THREE.Vector3(0, 0.3, 1),
      ]);
      const mat = new THREE.LineDashedMaterial({
        color,
        dashSize: 0.3,
        gapSize: 0.18,
      });
      const line = new THREE.Line(geo, mat);
      line.computeLineDistances();
      line.visible = false;
      this.scene.add(line);
      return line;
    };

    const makeMarker = (color: string) => {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(0.18, 0.48, 12),
        new THREE.MeshStandardMaterial({ color, roughness: 0.35 })
      );
      cone.rotation.x = Math.PI; // Mũi nhọn chỉ thẳng xuống vạch mm trên thước
      cone.visible = false;
      this.scene.add(cone);
      return cone;
    };

    this.guideLineLeft = makeDashedLine('#dc2626');
    this.guideLineRight = makeDashedLine('#2563eb');
    this.guideMarkerLeft = makeMarker('#dc2626');
    this.guideMarkerRight = makeMarker('#2563eb');
  }

  /**
   * Kiểm tra khoảng cách khối gỗ và thước kẻ: nếu đặt sát nhau, vẽ đường gióng chỉ vạch thước
   * (Không tự hiển thị số đo chiều dài để học sinh tự quan sát và đọc vạch)
   */
  private updateAlignmentGuides() {
    if (!this.woodBlockGroup || !this.rulerGroup) return;

    if (this.isBlockOnScale) {
      this.guideLineLeft.visible = false;
      this.guideLineRight.visible = false;
      this.guideMarkerLeft.visible = false;
      this.guideMarkerRight.visible = false;
      this.isMeasuringWithRuler = false;
      return;
    }

    const ext = this.getCurrentBlockExtents();
    const bx = this.woodBlockGroup.position.x;
    const bz = this.woodBlockGroup.position.z;
    const rx = this.rulerGroup.position.x;
    const rz = this.rulerGroup.position.z;

    const rulerVertical = this.rulerYawStep % 2 === 1;
    let near = false;

    if (!rulerVertical) {
      // Thước nằm ngang dọc trục X; mép vạch chia 0-10 cm ở phía -Z của thước (rz - 1.3)
      const scaleEdgeZ = rz - 1.3;
      const distZ = Math.abs(bz + ext.z / 2 - scaleEdgeZ);
      const distZAlt = Math.abs(bz - ext.z / 2 - (rz + 1.3));
      const withinX = bx + ext.x / 2 >= rx - 5.6 && bx - ext.x / 2 <= rx + 5.6;

      if (withinX && Math.min(distZ, distZAlt) <= 3.6) {
        near = true;
        const leftX = bx - ext.x / 2;
        const rightX = bx + ext.x / 2;
        const blockEdgeZ = distZ <= distZAlt ? bz + ext.z / 2 : bz - ext.z / 2;
        const yLine = 0.28;

        this.guideLineLeft.geometry.setFromPoints([
          new THREE.Vector3(leftX, yLine, blockEdgeZ),
          new THREE.Vector3(leftX, yLine, scaleEdgeZ),
        ]);
        this.guideLineLeft.computeLineDistances();

        this.guideLineRight.geometry.setFromPoints([
          new THREE.Vector3(rightX, yLine, blockEdgeZ),
          new THREE.Vector3(rightX, yLine, scaleEdgeZ),
        ]);
        this.guideLineRight.computeLineDistances();

        this.guideMarkerLeft.position.set(leftX, 0.56, scaleEdgeZ + 0.08);
        this.guideMarkerRight.position.set(rightX, 0.56, scaleEdgeZ + 0.08);
        this.rulerMidWorld.set(bx, 1.4, scaleEdgeZ);
      }
    } else {
      // Thước xoay dọc theo trục Z
      const scaleEdgeX = rx - 1.3;
      const distX = Math.abs(bx + ext.x / 2 - scaleEdgeX);
      const distXAlt = Math.abs(bx - ext.x / 2 - (rx + 1.3));
      const withinZ = bz + ext.z / 2 >= rz - 5.6 && bz - ext.z / 2 <= rz + 5.6;

      if (withinZ && Math.min(distX, distXAlt) <= 3.6) {
        near = true;
        const topZ = bz - ext.z / 2;
        const botZ = bz + ext.z / 2;
        const blockEdgeX = distX <= distXAlt ? bx + ext.x / 2 : bx - ext.x / 2;
        const yLine = 0.28;

        this.guideLineLeft.geometry.setFromPoints([
          new THREE.Vector3(blockEdgeX, yLine, topZ),
          new THREE.Vector3(scaleEdgeX, yLine, topZ),
        ]);
        this.guideLineLeft.computeLineDistances();

        this.guideLineRight.geometry.setFromPoints([
          new THREE.Vector3(blockEdgeX, yLine, botZ),
          new THREE.Vector3(scaleEdgeX, yLine, botZ),
        ]);
        this.guideLineRight.computeLineDistances();

        this.guideMarkerLeft.position.set(scaleEdgeX + 0.08, 0.56, topZ);
        this.guideMarkerRight.position.set(scaleEdgeX + 0.08, 0.56, botZ);
        this.rulerMidWorld.set(scaleEdgeX, 1.4, bz);
      }
    }

    this.guideLineLeft.visible = near;
    this.guideLineRight.visible = near;
    this.guideMarkerLeft.visible = near;
    this.guideMarkerRight.visible = near;
    this.isMeasuringWithRuler = near;
  }

  // --------------------------------------------------------------------------
  // 8. HÀM updateScaleDisplay(): CẬP NHẬT MÀN HÌNH LCD 7 ĐOẠN CỦA CÂN
  // --------------------------------------------------------------------------
  public updateScaleDisplay(): string {
    const ctx = this.lcdCtx;
    const w = this.lcdCanvas.width;
    const h = this.lcdCanvas.height;

    if (!this.scaleOn) {
      // Khi cân TẮT: màn hình LCD xám xanh tối, không hiện số
      ctx.fillStyle = '#4b5548';
      ctx.fillRect(0, 0, w, h);
      this.lcdTexture.needsUpdate = true;
      return '---';
    }

    // Nền LCD xanh lá sáng cổ điển
    ctx.fillStyle = '#a3cc49';
    ctx.fillRect(0, 0, w, h);

    // Chữ báo TARE / STABLE ở góc trên LCD
    ctx.fillStyle = '#1b2b10';
    ctx.font = 'bold 20px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'left';
    if (Math.abs(this.tareOffsetGrams) > 0.01) {
      ctx.fillText('TARE', 22, 28);
    }
    if (!this.isSettling) {
      ctx.fillText('STABLE', 100, 28);
    }

    // Đổi đơn vị hiển thị
    let val = this.displayGrams - this.tareOffsetGrams;
    let decimals = 1;
    if (this.scaleUnit === 'kg') {
      val = val / 1000;
      decimals = 3;
    } else if (this.scaleUnit === 'oz') {
      val = val / 28.3495;
      decimals = 2;
    }

    // Tránh hiển thị "-0.0"
    if (Math.abs(val) < Math.pow(10, -decimals) * 0.5) val = 0;

    const formatted = val.toFixed(decimals);
    const digitsOnly = formatted.replace('.', '');
    const dotIndexFromRight = decimals;

    // Vẽ tối đa 5 ô số 7 đoạn từ phải sang trái
    const digitW = 54;
    const digitH = 92;
    const gap = 16;
    const startRightX = 398;
    const topY = 46;

    const padded = digitsOnly.padStart(4, ' ');
    const count = padded.length;
    for (let i = 0; i < count; i++) {
      const ch = padded[count - 1 - i];
      const dx = startRightX - (i + 1) * digitW - i * gap;
      drawSevenSegDigit(
        ctx,
        dx,
        topY,
        digitW,
        digitH,
        ch,
        '#14220a',
        'rgba(20, 34, 10, 0.09)'
      );
      // Vẽ dấu chấm thập phân
      if (i === dotIndexFromRight) {
        ctx.fillStyle = '#14220a';
        ctx.beginPath();
        ctx.arc(dx + digitW + gap * 0.5, topY + digitH - 6, 5.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Vẽ đơn vị bên phải LCD
    ctx.fillStyle = '#14220a';
    ctx.font = 'bold 42px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(this.scaleUnit, 418, 128);

    this.lcdTexture.needsUpdate = true;
    return `${formatted} ${this.scaleUnit}`;
  }

  // --------------------------------------------------------------------------
  // 9. XỬ LÝ TƯƠNG TÁC CÂN ĐIỆN TỬ (ON/OFF, TARE, UNITS, ĐẶT KHỐI GỖ)
  // --------------------------------------------------------------------------
  public toggleScalePower() {
    this.scaleOn = !this.scaleOn;
    this.animateScaleButton(this.btnOnOff);
    if (this.scaleOn) {
      this.tareOffsetGrams = 0;
      if (this.isBlockOnScale) {
        this.triggerWeighingMeasurement();
      } else {
        this.displayGrams = 0;
      }
    }
    this.emitState();
  }

  public tareScale() {
    if (!this.scaleOn) return;
    this.animateScaleButton(this.btnTare);
    this.tareOffsetGrams = this.isBlockOnScale ? this.currentScaleTrialGrams : 0;
    this.emitState();
  }

  public cycleScaleUnit() {
    if (!this.scaleOn) return;
    this.animateScaleButton(this.btnUnits);
    const order: ScaleUnit[] = ['g', 'kg', 'oz'];
    const idx = order.indexOf(this.scaleUnit);
    this.scaleUnit = order[(idx + 1) % order.length];
    this.emitState();
  }

  /**
   * Thực hiện một phép cân mới với dao động sai số ngẫu nhiên nhỏ (±0.1 g)
   */
  public triggerWeighingMeasurement(): number {
    const noise = (Math.random() * 2 - 1) * 0.1; // Sai số ngẫu nhiên [-0.1, +0.1] g
    this.currentScaleTrialGrams = Number((this.blockSpecs.massTrue + noise).toFixed(1));
    this.isSettling = true;
    this.scaleSettleTimer = 0.72;
    this.emitState();
    return this.currentScaleTrialGrams;
  }

  /**
   * Đặt khối gỗ trực tiếp lên đĩa cân (hoặc lấy xuống) phục vụ nút bấm nhanh / đo 3 lần
   */
  public placeBlockOnScaleAndWeigh(): number {
    this.isBlockOnScale = true;
    this.woodBlockGroup.position.set(SCALE_POS_X, PAN_BASE_TOP_Y - 0.14, SCALE_POS_Z + PAN_OFFSET_Z);
    this.panTargetDepression = 0.14;
    if (!this.scaleOn) this.scaleOn = true;
    const measured = this.triggerWeighingMeasurement();
    this.updateAlignmentGuides();
    return measured;
  }

  private animateScaleButton(btn: THREE.Mesh) {
    const baseY = (btn.userData.baseY as number) || 0.52;
    btn.position.y = baseY - 0.12;
    window.setTimeout(() => {
      if (!this.disposed) btn.position.y = baseY;
    }, 140);
  }

  // --------------------------------------------------------------------------
  // 10. HÀM setupInteraction(): KÉO THẢ RAYCASTER & BÀN PHÍM R / F
  // --------------------------------------------------------------------------
  public setupInteraction() {
    const dom = this.renderer.domElement;

    const updatePointer = (e: PointerEvent) => {
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      updatePointer(e);
      this.raycaster.setFromCamera(this.pointer, this.camera);

      // 1) Kiểm tra bấm vào 3 nút trên cân điện tử
      const btnHits = this.raycaster.intersectObjects(this.clickableButtons, false);
      if (btnHits.length > 0) {
        const action = btnHits[0].object.userData.scaleAction as string;
        if (action === 'tare') this.tareScale();
        else if (action === 'units') this.cycleScaleUnit();
        else if (action === 'power') this.toggleScalePower();
        return;
      }

      // 2) Kiểm tra chọn khối gỗ hoặc thước kẻ để kéo thả trên bàn
      const woodHits = this.raycaster.intersectObject(this.woodBlockGroup, true);
      const rulerHits = this.raycaster.intersectObject(this.rulerGroup, true);

      const hitWoodDist = woodHits.length > 0 ? woodHits[0].distance : Infinity;
      const hitRulerDist = rulerHits.length > 0 ? rulerHits[0].distance : Infinity;

      if (hitWoodDist < hitRulerDist && hitWoodDist < Infinity) {
        this.dragTarget = 'wood';
        this.isDragging = true;
        this.controls.enabled = false;
        this.dragPlane.set(new THREE.Vector3(0, 1, 0), -this.woodBlockGroup.position.y);
        if (this.raycaster.ray.intersectPlane(this.dragPlane, this._intersectPt)) {
          this.dragOffset.copy(this.woodBlockGroup.position).sub(this._intersectPt);
        }
        this.dragTargetLiftY = 0.85;
        if (this.isBlockOnScale) {
          this.isBlockOnScale = false;
          this.panTargetDepression = 0;
          this.displayGrams = 0;
          this.isSettling = false;
          this.emitState();
        }
        dom.style.cursor = 'grabbing';
      } else if (hitRulerDist < Infinity) {
        this.dragTarget = 'ruler';
        this.isDragging = true;
        this.controls.enabled = false;
        this.dragPlane.set(new THREE.Vector3(0, 1, 0), 0);
        if (this.raycaster.ray.intersectPlane(this.dragPlane, this._intersectPt)) {
          this.dragOffset.copy(this.rulerGroup.position).sub(this._intersectPt);
        }
        this.dragTargetLiftY = 0.35;
        dom.style.cursor = 'grabbing';
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      updatePointer(e);
      this.raycaster.setFromCamera(this.pointer, this.camera);

      if (!this.isDragging) {
        // Cập nhật con trỏ chuột khi di qua vật tương tác được
        const hits = this.raycaster.intersectObjects(
          [...this.clickableButtons, this.woodBlockGroup, this.rulerGroup],
          true
        );
        dom.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
        return;
      }

      if (this.raycaster.ray.intersectPlane(this.dragPlane, this._intersectPt)) {
        const nextX = THREE.MathUtils.clamp(
          this._intersectPt.x + this.dragOffset.x,
          -TABLE_WIDTH / 2 + 3.5,
          TABLE_WIDTH / 2 - 3.5
        );
        const nextZ = THREE.MathUtils.clamp(
          this._intersectPt.z + this.dragOffset.z,
          -TABLE_DEPTH / 2 + 3.5,
          TABLE_DEPTH / 2 - 3.5
        );

        if (this.dragTarget === 'wood') {
          this.woodBlockGroup.position.x = nextX;
          this.woodBlockGroup.position.z = nextZ;

          // Kiểm tra vùng đĩa cân để bật vòng sáng gợi ý thả
          const distToPan = Math.hypot(
            nextX - SCALE_POS_X,
            nextZ - (SCALE_POS_Z + PAN_OFFSET_Z)
          );
          const overPan = distToPan <= PAN_RADIUS + 1.1;
          (this.panHighlightRing.material as THREE.MeshBasicMaterial).opacity = overPan ? 0.72 : 0.0;
          this.woodBlockGroup.position.y = (overPan ? PAN_BASE_TOP_Y : 0) + this.dragLiftY;
          this.updateAlignmentGuides();
        } else if (this.dragTarget === 'ruler') {
          this.rulerGroup.position.x = nextX;
          this.rulerGroup.position.z = nextZ;
          this.rulerGroup.position.y = this.dragLiftY;
          this.updateAlignmentGuides();
        }
      }
    };

    const onPointerUp = () => {
      if (!this.isDragging) return;

      if (this.dragTarget === 'wood') {
        const bx = this.woodBlockGroup.position.x;
        const bz = this.woodBlockGroup.position.z;
        const panX = SCALE_POS_X;
        const panZ = SCALE_POS_Z + PAN_OFFSET_Z;
        const distToPan = Math.hypot(bx - panX, bz - panZ);

        (this.panHighlightRing.material as THREE.MeshBasicMaterial).opacity = 0;

        if (distToPan <= PAN_RADIUS + 1.1) {
          // Tự động hút (snap) khối gỗ vào giữa đĩa cân đỏ
          this.woodBlockGroup.position.set(panX, PAN_BASE_TOP_Y - 0.14, panZ);
          this.isBlockOnScale = true;
          this.panTargetDepression = 0.14;
          if (this.scaleOn) {
            this.triggerWeighingMeasurement();
          }
        } else {
          // Đặt khối gỗ xuống mặt bàn (tránh chồng lên thân cân)
          const inScaleBody =
            bx > SCALE_POS_X - 8.5 &&
            bx < SCALE_POS_X + 8.5 &&
            bz > SCALE_POS_Z - 9.5 &&
            bz < SCALE_POS_Z + 9.5;
          if (inScaleBody) {
            this.woodBlockGroup.position.x = SCALE_POS_X - 10.5;
          }
          this.woodBlockGroup.position.y = 0;
          this.isBlockOnScale = false;
          this.panTargetDepression = 0;
        }
        this.updateAlignmentGuides();
      } else if (this.dragTarget === 'ruler') {
        this.rulerGroup.position.y = 0;
        this.updateAlignmentGuides();
      }

      this.isDragging = false;
      this.dragTarget = null;
      this.dragTargetLiftY = 0;
      this.dragLiftY = 0;
      this.controls.enabled = true;
      dom.style.cursor = 'grab';
      this.emitState();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'r' || e.key === 'R') {
        this.rotateWoodBlock();
      } else if (e.key === 'f' || e.key === 'F') {
        this.flipWoodBlock();
      } else if (e.key === 'q' || e.key === 'Q') {
        this.rotateRuler();
      }
    };

    const onResize = () => {
      if (this.disposed) return;
      const w = Math.max(1, this.container.clientWidth);
      const h = Math.max(1, this.container.clientHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);

    this.cleanupListeners = () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
    };
  }

  private cleanupListeners: () => void = () => {};

  // --------------------------------------------------------------------------
  // 11. CHUYỂN GÓC NHÌN CAMERA MƯỢT MÀ
  // --------------------------------------------------------------------------
  public setCameraPreset(preset: 'default' | 'top') {
    if (preset === 'top') {
      this.cameraTargetPos.set(-4, 36, 3.2);
      this.cameraTargetLook.set(-4, 0, 2.2);
    } else {
      this.cameraTargetPos.set(-3, 24, 30);
      this.cameraTargetLook.set(1.5, 1.5, 0);
    }
    this.cameraAnimating = true;
  }

  // --------------------------------------------------------------------------
  // 12. VÒNG LẶP ANIMATION (TỐI ƯU HIỆU NĂNG & SOFTWARE WEBGL)
  // --------------------------------------------------------------------------
  private startLoop() {
    const afterDraw = (cb: () => void) => {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (this.disposed) return;
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            this.frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            this.frameId = window.setTimeout(cb, 80);
          }
        };
        this.frameId = window.setTimeout(poll, 5);
      } else {
        this.frameId = window.setTimeout(cb, 80);
      }
    };

    const tick = () => {
      if (this.disposed) return;
      const dt = Math.min(0.05, this.clock.getDelta());

      // Damping nhấc vật khi kéo
      if (this.isDragging) {
        this.dragLiftY = THREE.MathUtils.damp(this.dragLiftY, this.dragTargetLiftY, 16, dt);
        if (this.dragTarget === 'wood') {
          const distToPan = Math.hypot(
            this.woodBlockGroup.position.x - SCALE_POS_X,
            this.woodBlockGroup.position.z - (SCALE_POS_Z + PAN_OFFSET_Z)
          );
          const overPan = distToPan <= PAN_RADIUS + 1.1;
          this.woodBlockGroup.position.y = (overPan ? PAN_BASE_TOP_Y : 0) + this.dragLiftY;
        } else if (this.dragTarget === 'ruler') {
          this.rulerGroup.position.y = this.dragLiftY;
        }
      }

      // Damping độ lún của đĩa cân
      this.panDepression = THREE.MathUtils.damp(
        this.panDepression,
        this.panTargetDepression,
        14,
        dt
      );
      this.scalePanGroup.position.y = PAN_BASE_TOP_Y - this.panDepression;
      if (this.isBlockOnScale && !this.isDragging) {
        this.woodBlockGroup.position.y = PAN_BASE_TOP_Y - this.panDepression;
      }

      // Hiệu ứng số nhảy rồi ổn định trên màn hình LCD
      if (this.isSettling && this.scaleOn) {
        this.scaleSettleTimer -= dt;
        if (this.scaleSettleTimer > 0) {
          const jitter = (Math.random() - 0.5) * 8.5 * (this.scaleSettleTimer / 0.72);
          this.displayGrams = Math.max(0, this.currentScaleTrialGrams + jitter);
          this.updateScaleDisplay();
        } else {
          this.isSettling = false;
          this.displayGrams = this.currentScaleTrialGrams;
          this.emitState();
        }
      }

      // Chuyển động camera mượt đến góc nhìn chọn sẵn
      if (this.cameraAnimating) {
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.cameraTargetPos.x, 7, dt);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.cameraTargetPos.y, 7, dt);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.cameraTargetPos.z, 7, dt);
        this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.cameraTargetLook.x, 7, dt);
        this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.cameraTargetLook.y, 7, dt);
        this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.cameraTargetLook.z, 7, dt);

        if (this.camera.position.distanceTo(this.cameraTargetPos) < 0.08) {
          this.cameraAnimating = false;
        }
      }

      this.controls.update();
      this.renderer.render(this.scene, this.camera);

      // Chiếu tọa độ tooltip đo thước sang 2D mỗi frame khi đang gióng thước
      if (this.isMeasuringWithRuler) {
        this.emitState();
      }

      if (this.isSoftwareGl) {
        afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    tick();
  }

  private emitState() {
    const readingText = this.updateScaleDisplay();
    let tooltipPos = { x: 0, y: 0, visible: false };

    if (this.isMeasuringWithRuler) {
      this._tmpVec3.copy(this.rulerMidWorld).project(this.camera);
      if (this._tmpVec3.z < 1) {
        const w = this.container.clientWidth;
        const h = this.container.clientHeight;
        tooltipPos = {
          x: ((this._tmpVec3.x + 1) / 2) * w,
          y: (-(this._tmpVec3.y - 1) / 2) * h - 18,
          visible: true,
        };
      }
    }

    this.callbacks.onStateChange({
      scaleOn: this.scaleOn,
      scaleUnit: this.scaleUnit,
      scaleReadingText: readingText,
      isBlockOnScale: this.isBlockOnScale,
      isMeasuringWithRuler: this.isMeasuringWithRuler,
      rulerTooltipPos: tooltipPos,
      blockSpecs: this.blockSpecs,
      lastMeasuredGrams:
        this.scaleOn && this.isBlockOnScale && !this.isSettling
          ? this.currentScaleTrialGrams
          : null,
    });
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.cleanupListeners();
    this.controls.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
