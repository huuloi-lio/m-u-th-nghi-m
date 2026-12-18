import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { SSAOPass } from 'three/examples/jsm/postprocessing/SSAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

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
  rulerAlignedZero: boolean;
  rulerOutOfBounds: boolean;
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
const PAN_OFFSET_Z = -1.6;
const PAN_RADIUS = 5.1;
const PAN_BASE_TOP_Y = 4.35;

// ============================================================================
// CÁC HÀM TẠO TEXTURE & MAP BỀ MẶT BẰNG CANVAS (KHÔNG CẦN TÀI NGUYÊN NGOÀI)
// ============================================================================

interface WoodTextureSet {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

/**
 * Tạo bộ texture vân gỗ mặt bên: ColorMap (sRGB) + BumpMap + RoughnessMap (Linear)
 */
function createWoodSideMaps(maxAnisotropy: number): WoodTextureSet {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  colorCanvas.width = bumpCanvas.width = roughCanvas.width = size;
  colorCanvas.height = bumpCanvas.height = roughCanvas.height = size;

  const cCtx = colorCanvas.getContext('2d')!;
  const bCtx = bumpCanvas.getContext('2d')!;
  const rCtx = roughCanvas.getContext('2d')!;

  // Nền gỗ vàng nâu ấm tự nhiên
  cCtx.fillStyle = '#cf924a';
  cCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#888888';
  bCtx.fillRect(0, 0, size, size);

  // Roughness gỗ trung bình-cao (khoảng 0.65 - 0.85)
  rCtx.fillStyle = '#bcbcbc';
  rCtx.fillRect(0, 0, size, size);

  // Vẽ các dải vân gỗ rõ nét đồng bộ trên cả 3 map
  for (let y = 0; y < size; y += 2) {
    const wave = Math.sin(y * 0.048) * 16 + Math.cos(y * 0.14) * 5;
    const tone = Math.sin(y * 0.095 + wave * 0.12);
    const strength = 0.08 + Math.max(0, tone) * 0.2;

    cCtx.strokeStyle = `rgba(98, 52, 14, ${strength.toFixed(3)})`;
    cCtx.lineWidth = 1.6 + (y % 6 === 0 ? 1.1 : 0);

    const bumpShade = Math.round(115 - Math.max(0, tone) * 45);
    bCtx.strokeStyle = `rgb(${bumpShade},${bumpShade},${bumpShade})`;
    bCtx.lineWidth = cCtx.lineWidth;

    const roughShade = Math.round(175 + Math.max(0, tone) * 45);
    rCtx.strokeStyle = `rgb(${roughShade},${roughShade},${roughShade})`;
    rCtx.lineWidth = cCtx.lineWidth;

    for (const ctx of [cCtx, bCtx, rCtx]) {
      ctx.beginPath();
      for (let x = 0; x <= size; x += 16) {
        const dy = Math.sin(x * 0.016 + y * 0.032) * 4.5;
        if (x === 0) ctx.moveTo(x, y + dy);
        else ctx.lineTo(x, y + dy);
      }
      ctx.stroke();
    }
  }

  // Thớ gỗ mịn ngang tạo cảm giác xốp tự nhiên
  for (let i = 0; i < 420; i++) {
    const px = Math.random() * size;
    const py = Math.random() * size;
    const len = 8 + Math.random() * 24;
    cCtx.fillStyle = 'rgba(88, 46, 12, 0.11)';
    cCtx.fillRect(px, py, len, 1.2);
    bCtx.fillStyle = 'rgba(60, 60, 60, 0.32)';
    bCtx.fillRect(px, py, len, 1.2);
  }

  // Mắt gỗ tự nhiên
  const drawKnot = (kx: number, ky: number, rx: number, ry: number) => {
    for (let r = 6; r >= 1; r--) {
      const a = 0.24 - r * 0.03;
      cCtx.beginPath();
      cCtx.ellipse(kx, ky, rx * (r / 6), ry * (r / 6), 0.12, 0, Math.PI * 2);
      cCtx.strokeStyle = `rgba(88, 44, 12, ${a.toFixed(3)})`;
      cCtx.lineWidth = 1.8;
      cCtx.stroke();

      bCtx.beginPath();
      bCtx.ellipse(kx, ky, rx * (r / 6), ry * (r / 6), 0.12, 0, Math.PI * 2);
      bCtx.strokeStyle = 'rgba(70, 70, 70, 0.35)';
      bCtx.lineWidth = 1.8;
      bCtx.stroke();
    }
  };
  drawKnot(145, 175, 28, 11);
  drawKnot(385, 365, 22, 9);

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = maxAnisotropy;

  return { colorMap, bumpMap, roughnessMap };
}

/**
 * Tạo bộ texture đầu thớ gỗ (vòng sinh trưởng đồng tâm + bump/roughness)
 */
function createWoodEndMaps(maxAnisotropy: number): WoodTextureSet {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  colorCanvas.width = bumpCanvas.width = roughCanvas.width = size;
  colorCanvas.height = bumpCanvas.height = roughCanvas.height = size;

  const cCtx = colorCanvas.getContext('2d')!;
  const bCtx = bumpCanvas.getContext('2d')!;
  const rCtx = roughCanvas.getContext('2d')!;

  cCtx.fillStyle = '#c1823c';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#cccccc';
  rCtx.fillRect(0, 0, size, size);

  const cx = 256;
  const cy = 280;
  for (let r = 12; r < 390; r += 12) {
    for (const [ctx, stroke, lw] of [
      [cCtx, 'rgba(92, 48, 12, 0.28)', 2.2],
      [bCtx, 'rgba(72, 72, 72, 0.45)', 2.0],
      [rCtx, 'rgba(218, 218, 218, 0.5)', 2.0],
    ] as const) {
      ctx.beginPath();
      for (let a = 0; a <= Math.PI * 2 + 0.12; a += 0.14) {
        const wobble = Math.sin(a * 4 + r * 0.04) * 3.5;
        const px = cx + Math.cos(a) * (r + wobble);
        const py = cy + Math.sin(a) * (r * 0.85 + wobble);
        if (a === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw;
      ctx.stroke();
    }
  }

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = maxAnisotropy;

  return { colorMap, bumpMap, roughnessMap };
}

/**
 * Tạo texture mặt bàn thí nghiệm vân nhẹ + roughness map độ nhám cao phản chiếu mờ
 */
function createTableTopMaps(maxAnisotropy: number) {
  const size = 512;
  const cCanvas = document.createElement('canvas');
  const rCanvas = document.createElement('canvas');
  cCanvas.width = rCanvas.width = size;
  cCanvas.height = rCanvas.height = size;
  const cCtx = cCanvas.getContext('2d')!;
  const rCtx = rCanvas.getContext('2d')!;

  cCtx.fillStyle = '#e7e1d6';
  cCtx.fillRect(0, 0, size, size);

  // Độ nhám cao (~0.76 - 0.88) cho phản chiếu mờ tự nhiên
  rCtx.fillStyle = '#d4d4d4';
  rCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 3) {
    const shade = Math.sin(y * 0.06) * 0.5 + 0.5;
    cCtx.strokeStyle = `rgba(170, 158, 138, ${(0.04 + shade * 0.05).toFixed(3)})`;
    cCtx.lineWidth = 1.4;
    cCtx.beginPath();
    cCtx.moveTo(0, y);
    cCtx.lineTo(size, y + Math.sin(y * 0.04) * 3);
    cCtx.stroke();

    const rVal = Math.round(202 + shade * 24);
    rCtx.strokeStyle = `rgb(${rVal},${rVal},${rVal})`;
    rCtx.lineWidth = 1.8;
    rCtx.beginPath();
    rCtx.moveTo(0, y);
    rCtx.lineTo(size, y);
    rCtx.stroke();
  }

  const colorMap = new THREE.CanvasTexture(cCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = colorMap.wrapT = THREE.RepeatWrapping;
  colorMap.repeat.set(3, 2);
  colorMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3, 2);
  roughnessMap.anisotropy = maxAnisotropy;

  return { colorMap, roughnessMap };
}

/**
 * Tạo texture sàn gạch thí nghiệm có mạch gạch nhám và bề mặt gạch phản chiếu nhẹ
 */
function createFloorTileMaps(maxAnisotropy: number) {
  const size = 512;
  const cCanvas = document.createElement('canvas');
  const rCanvas = document.createElement('canvas');
  cCanvas.width = rCanvas.width = size;
  cCanvas.height = rCanvas.height = size;

  const cCtx = cCanvas.getContext('2d')!;
  const rCtx = rCanvas.getContext('2d')!;

  // Gạch men sáng trung tính
  cCtx.fillStyle = '#dde5ee';
  cCtx.fillRect(0, 0, size, size);

  // Ô gạch lệch sắc nhẹ cho chân thực
  cCtx.fillStyle = '#d7e0ea';
  cCtx.fillRect(0, 0, 256, 256);
  cCtx.fillRect(256, 256, 256, 256);

  // Mặt gạch bóng nhẹ (roughness ~0.28 -> value ~72)
  rCtx.fillStyle = '#484848';
  rCtx.fillRect(0, 0, size, size);

  // Đường ron gạch nhám (roughness ~0.9 -> value ~230)
  cCtx.strokeStyle = '#b6c2cf';
  cCtx.lineWidth = 6;
  rCtx.strokeStyle = '#e6e6e6';
  rCtx.lineWidth = 8;

  for (const ctx of [cCtx, rCtx]) {
    ctx.strokeRect(0, 0, 256, 256);
    ctx.strokeRect(256, 0, 256, 256);
    ctx.strokeRect(0, 256, 256, 256);
    ctx.strokeRect(256, 256, 256, 256);
  }

  const colorMap = new THREE.CanvasTexture(cCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = colorMap.wrapT = THREE.RepeatWrapping;
  colorMap.repeat.set(11, 11);
  colorMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(11, 11);
  roughnessMap.anisotropy = maxAnisotropy;

  return { colorMap, roughnessMap };
}

/**
 * Tạo texture mặt thước kẻ 0 - 10 cm sắc nét (vạch mm, nửa cm và số rõ ràng)
 */
function createRulerScaleTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#189e4b';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Dải nhấn dọc mép vạch chia giúp số và vạch mm nổi bật
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.fillRect(0, 0, canvas.width, 196);

  const totalCm = 11.6;
  const startMarginCm = 0.8;
  const pxPerCm = canvas.width / totalCm;

  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';

  for (let mm = 0; mm <= 100; mm++) {
    const x = (startMarginCm + mm * 0.1) * pxPerCm;
    const isCm = mm % 10 === 0;
    const isHalfCm = mm % 5 === 0 && !isCm;

    ctx.strokeStyle = mm === 0 ? '#fde047' : '#ffffff';
    ctx.lineWidth = mm === 0 ? 10 : isCm ? 7 : isHalfCm ? 5 : 3.2;
    const tickLen = isCm ? 118 : isHalfCm ? 84 : 54;

    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, tickLen);
    ctx.stroke();

    if (isCm) {
      if (mm === 0) {
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.arc(x, 154, 28, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
      } else {
        ctx.fillStyle = '#ffffff';
      }
      ctx.font = 'bold 68px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(String(mm / 10), x, 125);
    }
  }

  ctx.font = 'bold 52px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('cm', canvas.width - 34, 134);

  ctx.font = '600 34px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
  ctx.fillText('THƯỚC ĐO ĐỘ DÀI (ĐCNN: 1 mm)', canvas.width / 2, 362);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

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

function createNotebookPageTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 680;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#fcfaf2';
  ctx.fillRect(0, 0, 512, 680);

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  for (let y = 110; y < 650; y += 34) {
    ctx.beginPath();
    ctx.moveTo(48, y);
    ctx.lineTo(480, y);
    ctx.stroke();
  }

  ctx.strokeStyle = '#f87171';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(76, 30);
  ctx.lineTo(76, 660);
  ctx.stroke();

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

function createWallBoardTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Bảng đen/xanh lớp học có vết phấn mờ nhẹ
  const grad = ctx.createLinearGradient(0, 0, 1024, 512);
  grad.addColorStop(0, '#1c4435');
  grad.addColorStop(0.5, '#1f4d3b');
  grad.addColorStop(1, '#183c2e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Vết xóa phấn nhẹ cho tự nhiên
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = 'rgba(255,255,255,0.025)';
    ctx.beginPath();
    ctx.ellipse(
      140 + Math.random() * 740,
      100 + Math.random() * 320,
      70 + Math.random() * 80,
      24 + Math.random() * 25,
      Math.random() * 0.4,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.font = 'bold 44px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('THỰC HÀNH VẬT LÍ — HÌNH 14.2', 512, 115);

  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 64px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('D = m / V', 512, 230);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '32px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('V = a × b × c     |     1 g/cm³ = 1000 kg/m³', 512, 340);

  ctx.fillStyle = '#bae6fd';
  ctx.font = '25px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('Đo kích thước bằng thước (mm)  ·  Cân khối lượng (g)', 512, 415);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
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
  const t = Math.max(4, w * 0.2);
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

  // Hậu kỳ (EffectComposer + SSAO + Bloom + SMAA) & thích ứng hiệu năng 60fps
  private composer: EffectComposer | null = null;
  private ssaoPass: SSAOPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private smaaPass: SMAAPass | null = null;
  private usePostProcessing = true;
  private keyLight!: THREE.DirectionalLight;

  // Giám sát hiệu năng tự động hạ cấu hình nếu máy yếu
  private perfSampleFrames = 0;
  private perfAccumMs = 0;
  private perfTier: 0 | 1 | 2 = 0; // 0: Đầy đủ, 1: Tắt SSAO, 2: Tắt hậu kỳ & giảm shadow

  // Các đối tượng 3D chính
  private woodBlockGroup!: THREE.Group;
  private woodMeshGroup!: THREE.Group;
  private rulerGroup!: THREE.Group;
  private scaleGroup!: THREE.Group;
  private scalePanGroup!: THREE.Group;
  private panHighlightRing!: THREE.Mesh;
  private lcdMaterial!: THREE.MeshStandardMaterial;

  // Các nút bấm trên cân
  private btnTare!: THREE.Mesh;
  private btnUnits!: THREE.Mesh;
  private btnOnOff!: THREE.Mesh;
  private clickableButtons: THREE.Object3D[] = [];

  // Đường gióng đứt nét và mốc điểm 0 cm khi đo bằng thước
  private guideLineLeft!: THREE.Line;
  private guideLineRight!: THREE.Line;
  private guideMarkerLeft!: THREE.Mesh;
  private guideMarkerRight!: THREE.Mesh;
  private zeroAnchorRing!: THREE.Mesh;

  // Canvas màn hình LCD cân điện tử
  private lcdCanvas!: HTMLCanvasElement;
  private lcdCtx!: CanvasRenderingContext2D;
  private lcdTexture!: THREE.CanvasTexture;

  // Trạng thái khối gỗ & tư thế xoay/lật
  private blockSpecs!: WoodBlockSpecs;
  private blockFaceStep = 0;
  private blockYawStep = 0;
  private rulerYawStep = 0;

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

  // Biến tương tác kéo thả mượt (ease + nảy nhẹ khi đặt xuống)
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private dragOffset = new THREE.Vector3();
  private isDragging = false;
  private dragTarget: 'wood' | 'ruler' | null = null;
  private dragTargetX = 0;
  private dragTargetZ = 0;
  private dragLiftY = 0;
  private dragTargetLiftY = 0;

  // Lò xo nảy nhẹ khi đặt khối gỗ hoặc thước xuống bàn/đĩa cân
  private woodBounceOffset = 0;
  private woodBounceVel = 0;
  private rulerBounceOffset = 0;
  private rulerBounceVel = 0;

  // Chuyển động camera mượt (exponential damping)
  private cameraAnimating = false;
  private cameraTargetPos = new THREE.Vector3(-3, 24, 30);
  private cameraTargetLook = new THREE.Vector3(1.5, 1.5, 0);

  // Đo bằng thước
  private isMeasuringWithRuler = false;
  private isRulerAlignedZero = false;
  private isRulerOutOfBounds = false;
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
    this.initPostProcessing();
    this.createLabRoom();
    this.createLabWindow();
    this.createLabShelf();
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
  // 1. KHỞI TẠO RENDERER PBR, ÁNH SÁNG 3 ĐIỂM, MÔI TRƯỜNG & CAMERA
  // --------------------------------------------------------------------------
  private initScene() {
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
    const bgColor = new THREE.Color('#dce8f2');
    this.scene.background = bgColor;
    this.scene.fog = new THREE.Fog(bgColor, 125, 260);

    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.5, 260);
    this.camera.position.copy(this.cameraTargetPos);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.style.display = 'block';
    this.container.appendChild(this.renderer.domElement);

    this.maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    // Phản chiếu tự nhiên từ RoomEnvironment
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.58;
    pmrem.dispose();

    // Điều khiển OrbitControls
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

    // Ánh sáng cân bằng sắc nét: Hemisphere + 1 Đèn chính bóng mềm 2048 + 1 Đèn phụ dịu đối diện
    const hemiLight = new THREE.HemisphereLight('#f0f7ff', '#94a3b8', 0.55);
    hemiLight.position.set(0, 48, 0);
    this.scene.add(hemiLight);

    this.keyLight = new THREE.DirectionalLight('#fff7e6', 1.28);
    this.keyLight.position.set(22, 36, 20);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.width = 2048;
    this.keyLight.shadow.mapSize.height = 2048;
    this.keyLight.shadow.camera.near = 6;
    this.keyLight.shadow.camera.far = 96;
    const d = 29;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.00045;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    // Đèn phụ yếu màu lạnh dịu phía đối diện (từ phía cửa sổ)
    const fillLight = new THREE.DirectionalLight('#cce6ff', 0.32);
    fillLight.position.set(-28, 18, -14);
    this.scene.add(fillLight);
  }

  // --------------------------------------------------------------------------
  // 2. HẬU KỲ EFFECTCOMPOSER (SSAO GỌN SẮC NÉT + BLOOM CHỈ CHO LCD + SMAA)
  // --------------------------------------------------------------------------
  private initPostProcessing() {
    if (this.isSoftwareGl) {
      this.usePostProcessing = false;
      return;
    }

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const pixelRatio = this.renderer.getPixelRatio();

    // Dùng MSAA (samples: 4) trên RenderTarget để giữ đường nét vật thể sắc nét
    const renderTarget = new THREE.WebGLRenderTarget(
      Math.floor(width * pixelRatio),
      Math.floor(height * pixelRatio),
      { type: THREE.HalfFloatType, samples: 4 }
    );

    this.composer = new EffectComposer(this.renderer, renderTarget);
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);

    const renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(renderPass);

    // Ambient occlusion bán kính nhỏ tạo bóng khe tiếp xúc gọn, không gây mờ toàn cảnh
    this.ssaoPass = new SSAOPass(this.scene, this.camera, width, height, 16);
    this.ssaoPass.kernelRadius = 0.85;
    this.ssaoPass.minDistance = 0.0005;
    this.ssaoPass.maxDistance = 0.015;
    this.ssaoPass.output = SSAOPass.OUTPUT.Default;
    this.composer.addPass(this.ssaoPass);

    // Ngưỡng cao (1.45) để chỉ màn hình LCD phát sáng dịu, bề mặt bàn/gỗ/thước giữ nguyên sắc nét
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.14,
      0.22,
      1.45
    );
    this.composer.addPass(this.bloomPass);

    // SMAA khử răng cưa sắc nét trước OutputPass
    this.smaaPass = new SMAAPass();
    this.composer.addPass(this.smaaPass);

    // OutputPass áp dụng ACESFilmicToneMapping và SRGBColorSpace
    this.composer.addPass(new OutputPass());
    this.usePostProcessing = true;
  }

  // --------------------------------------------------------------------------
  // 3. TẠO KHÔNG GIAN PHÒNG THÍ NGHIỆM, BÀN NHÁM VÀ SÀN GẠCH PHẢN CHIẾU NHẸ
  // --------------------------------------------------------------------------
  private createLabRoom() {
    // Sàn gạch men có roughnessMap phản chiếu nhẹ
    const floorMaps = createFloorTileMaps(this.maxAnisotropy);
    const floorMat = new THREE.MeshPhysicalMaterial({
      map: floorMaps.colorMap,
      roughnessMap: floorMaps.roughnessMap,
      roughness: 1.0,
      metalness: 0.04,
      clearcoat: 0.22,
      clearcoatRoughness: 0.35,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(170, 170), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = FLOOR_Y;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Tường sáng phía sau và hai bên
    const wallMat = new THREE.MeshStandardMaterial({
      color: '#edf2f7',
      roughness: 0.92,
      metalness: 0.0,
    });
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(170, 78), wallMat);
    backWall.position.set(0, FLOOR_Y + 39, -45);
    backWall.receiveShadow = true;
    this.scene.add(backWall);

    const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(160, 78), wallMat);
    leftWall.rotation.y = Math.PI / 2;
    leftWall.position.set(-48, FLOOR_Y + 39, 0);
    leftWall.receiveShadow = true;
    this.scene.add(leftWall);

    // Len chân tường
    const baseboardMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.72 });
    const backBaseboard = new THREE.Mesh(new THREE.BoxGeometry(170, 3.6, 0.8), baseboardMat);
    backBaseboard.position.set(0, FLOOR_Y + 1.8, -44.6);
    this.scene.add(backBaseboard);

    const leftBaseboard = new THREE.Mesh(new THREE.BoxGeometry(0.8, 3.6, 160), baseboardMat);
    leftBaseboard.position.set(-47.6, FLOOR_Y + 1.8, 0);
    this.scene.add(leftBaseboard);

    // Bảng lớp học treo tường sau có khung gỗ và khay phấn
    const boardGroup = new THREE.Group();
    const boardFrame = new THREE.Mesh(
      new THREE.BoxGeometry(40, 20.5, 0.9),
      new THREE.MeshStandardMaterial({ color: '#9a6331', roughness: 0.62 })
    );
    boardGroup.add(boardFrame);

    const boardFace = new THREE.Mesh(
      new THREE.PlaneGeometry(38.2, 18.8),
      new THREE.MeshStandardMaterial({
        map: createWallBoardTexture(this.maxAnisotropy),
        roughness: 0.72,
      })
    );
    boardFace.position.z = 0.48;
    boardGroup.add(boardFace);

    const chalkTray = new THREE.Mesh(
      new THREE.BoxGeometry(38.6, 0.6, 1.4),
      new THREE.MeshStandardMaterial({ color: '#7c4d25', roughness: 0.55 })
    );
    chalkTray.position.set(0, -10.1, 0.85);
    boardGroup.add(chalkTray);

    boardGroup.position.set(-2, 15.5, -44.2);
    this.scene.add(boardGroup);

    // Bàn thí nghiệm ở giữa phòng (mặt trên bàn đúng ở y = 0)
    const tableGroup = new THREE.Group();
    const tableMaps = createTableTopMaps(this.maxAnisotropy);
    const topMat = new THREE.MeshPhysicalMaterial({
      map: tableMaps.colorMap,
      roughnessMap: tableMaps.roughnessMap,
      roughness: 1.0,
      metalness: 0.02,
      clearcoat: 0.08,
      clearcoatRoughness: 0.85,
    });
    const tableTop = new THREE.Mesh(
      new THREE.BoxGeometry(TABLE_WIDTH, TABLE_THICKNESS, TABLE_DEPTH),
      topMat
    );
    tableTop.position.y = -TABLE_THICKNESS / 2;
    tableTop.receiveShadow = true;
    tableTop.castShadow = true;
    tableGroup.add(tableTop);

    // Viền bo cạnh bàn màu gỗ sậm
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
    const legMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.42, metalness: 0.55 });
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

    const apron = new THREE.Mesh(
      new THREE.BoxGeometry(TABLE_WIDTH - 6, 2.4, TABLE_DEPTH - 6),
      new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.55, metalness: 0.25 })
    );
    apron.position.y = -TABLE_THICKNESS - 1.2;
    tableGroup.add(apron);

    this.scene.add(tableGroup);
  }

  // --------------------------------------------------------------------------
  // 4. CỬA SỔ PHÒNG THÍ NGHIỆM CÓ ÁNH SÁNG NGOÀI TRỜI
  // --------------------------------------------------------------------------
  private createLabWindow() {
    const winGroup = new THREE.Group();

    // Kính sáng bầu trời ban ngày dịu mắt, không gây lóa bloom
    const skyGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 18),
      new THREE.MeshStandardMaterial({
        color: '#dbeafe',
        emissive: '#bfdbfe',
        emissiveIntensity: 0.55,
        roughness: 0.18,
      })
    );
    winGroup.add(skyGlass);

    // Khung cửa sổ và nan chia ô
    const frameMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 });
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(25.2, 1.0, 1.2), frameMat);
    topBar.position.y = 9.2;
    const botBar = new THREE.Mesh(new THREE.BoxGeometry(26.0, 1.2, 2.2), frameMat);
    botBar.position.y = -9.2;
    const leftBar = new THREE.Mesh(new THREE.BoxGeometry(1.0, 18.4, 1.2), frameMat);
    leftBar.position.x = -12.1;
    const rightBar = leftBar.clone();
    rightBar.position.x = 12.1;
    const midV = new THREE.Mesh(new THREE.BoxGeometry(0.6, 18, 0.9), frameMat);
    const midH = new THREE.Mesh(new THREE.BoxGeometry(24, 0.6, 0.9), frameMat);
    midH.position.y = 1.2;

    winGroup.add(topBar, botBar, leftBar, rightBar, midV, midH);
    winGroup.rotation.y = Math.PI / 2;
    winGroup.position.set(-47.4, 12, -8);
    this.scene.add(winGroup);
  }

  // --------------------------------------------------------------------------
  // 5. KỆ THÍ NGHIỆM CÓ ỐNG NGHIỆM VÀ BÌNH TAM GIÁC THỦY TINH TRONG SUỐT
  // --------------------------------------------------------------------------
  private createLabShelf() {
    const shelfGroup = new THREE.Group();

    const woodShelfMat = new THREE.MeshStandardMaterial({ color: '#b47b44', roughness: 0.62 });
    const bracketMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.65, roughness: 0.35 });

    // Tấm kệ gỗ gắn tường phía sau bên phải
    const plank = new THREE.Mesh(new THREE.BoxGeometry(22, 0.8, 6.2), woodShelfMat);
    plank.castShadow = true;
    plank.receiveShadow = true;
    shelfGroup.add(plank);

    for (const bx of [-8.2, 8.2]) {
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.7, 3.4, 5.2), bracketMat);
      bracket.position.set(bx, -2.1, -0.3);
      shelfGroup.add(bracket);
    }

    // Vật liệu thủy tinh trong suốt cho ống nghiệm và bình tam giác
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#f0f9ff',
      roughness: 0.06,
      metalness: 0.0,
      transmission: this.isSoftwareGl ? 0 : 0.88,
      transparent: true,
      opacity: this.isSoftwareGl ? 0.36 : 1.0,
      ior: 1.5,
      thickness: 0.6,
      clearcoat: 1.0,
      depthWrite: this.isSoftwareGl ? false : true,
    });

    // Giá gỗ đựng 4 ống nghiệm
    const rackGroup = new THREE.Group();
    const rackBase = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.45, 2.6), woodShelfMat);
    rackBase.position.y = 0.225;
    const rackTop = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.35, 2.6), woodShelfMat);
    rackTop.position.y = 3.2;
    const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 3.1, 12), woodShelfMat);
    postL.position.set(-3.7, 1.7, 0);
    const postR = postL.clone();
    postR.position.x = 3.7;
    rackGroup.add(rackBase, rackTop, postL, postR);

    const tubeColors = ['#38bdf8', '#34d399', '#fbbf24', '#f87171'];
    for (let i = 0; i < 4; i++) {
      const tx = -2.4 + i * 1.6;
      const tubeGeo = new THREE.CapsuleGeometry(0.42, 4.4, 8, 18);
      const tube = new THREE.Mesh(tubeGeo, glassMat);
      tube.position.set(tx, 3.1, 0);
      rackGroup.add(tube);

      const liquid = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.32, 2.1, 6, 14),
        new THREE.MeshPhysicalMaterial({
          color: tubeColors[i],
          roughness: 0.15,
          transparent: true,
          opacity: 0.78,
        })
      );
      liquid.position.set(tx, 2.0, 0);
      rackGroup.add(liquid);
    }
    rackGroup.position.set(-4.8, 0.4, 0.2);
    shelfGroup.add(rackGroup);

    // Hai bình tam giác (Erlenmeyer flask) tạo bằng LatheGeometry
    const createErlenmeyerFlask = (scale: number, liquidColor: string) => {
      const flaskGroup = new THREE.Group();
      const pts = [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(1.9, 0.0),
        new THREE.Vector2(2.1, 0.35),
        new THREE.Vector2(0.75, 3.6),
        new THREE.Vector2(0.72, 5.2),
        new THREE.Vector2(0.92, 5.45),
      ];
      const flaskGeo = new THREE.LatheGeometry(pts, 28);
      const flaskMesh = new THREE.Mesh(flaskGeo, glassMat);
      flaskMesh.scale.setScalar(scale);
      flaskGroup.add(flaskMesh);

      const liqPts = [
        new THREE.Vector2(0.0, 0.15),
        new THREE.Vector2(1.72, 0.15),
        new THREE.Vector2(1.85, 0.4),
        new THREE.Vector2(1.18, 2.1),
        new THREE.Vector2(0.0, 2.1),
      ];
      const liqMesh = new THREE.Mesh(
        new THREE.LatheGeometry(liqPts, 24),
        new THREE.MeshPhysicalMaterial({
          color: liquidColor,
          roughness: 0.12,
          transparent: true,
          opacity: 0.75,
        })
      );
      liqMesh.scale.setScalar(scale);
      flaskGroup.add(liqMesh);
      return flaskGroup;
    };

    const flask1 = createErlenmeyerFlask(0.92, '#0ea5e9');
    flask1.position.set(3.2, 0.4, 0.3);
    const flask2 = createErlenmeyerFlask(0.74, '#a855f7');
    flask2.position.set(7.4, 0.4, -0.2);
    shelfGroup.add(flask1, flask2);

    shelfGroup.position.set(27, 13.5, -41.4);
    this.scene.add(shelfGroup);
  }

  // --------------------------------------------------------------------------
  // 6. TẠO CUỐN SỔ GHI CHÉP / PHIẾU THỰC HÀNH TRÊN BÀN
  // --------------------------------------------------------------------------
  private createNotebook() {
    const nbGroup = new THREE.Group();

    const cover = new THREE.Mesh(
      new THREE.BoxGeometry(9.2, 0.35, 11.8),
      new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.65 })
    );
    cover.position.y = 0.175;
    cover.castShadow = true;
    cover.receiveShadow = true;
    nbGroup.add(cover);

    const pages = new THREE.Mesh(
      new THREE.BoxGeometry(8.6, 0.45, 11.2),
      new THREE.MeshStandardMaterial({
        map: createNotebookPageTexture(this.maxAnisotropy),
        roughness: 0.86,
      })
    );
    pages.position.set(0.15, 0.42, 0);
    pages.castShadow = true;
    pages.receiveShadow = true;
    nbGroup.add(pages);

    const coilMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.85, roughness: 0.22 });
    for (let i = -4.8; i <= 4.8; i += 0.96) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.05, 8, 16), coilMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(-4.2, 0.55, i);
      nbGroup.add(ring);
    }

    const pencilGroup = new THREE.Group();
    const pencilBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 8.2, 6),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.4 })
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
  // 7. HÀM createWoodBlock(): KHỐI GỖ VÁT CẠNH (BEVEL) + BUMP & ROUGHNESS MAP
  // --------------------------------------------------------------------------
  public createWoodBlock() {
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

    this.blockFaceStep = 0;
    this.blockYawStep = 0;
    this.isBlockOnScale = false;
    this.panTargetDepression = 0;
    this.isSettling = false;
    this.currentScaleTrialGrams = 0;
    this.woodBounceOffset = 0;
    this.woodBounceVel = 0;

    this.woodBlockGroup = new THREE.Group();
    this.woodMeshGroup = new THREE.Group();

    const sideMaps = createWoodSideMaps(this.maxAnisotropy);
    const endMaps = createWoodEndMaps(this.maxAnisotropy);

    const sideMat = new THREE.MeshStandardMaterial({
      map: sideMaps.colorMap,
      bumpMap: sideMaps.bumpMap,
      bumpScale: 0.045,
      roughnessMap: sideMaps.roughnessMap,
      roughness: 0.92,
      metalness: 0.02,
    });
    const endMat = new THREE.MeshStandardMaterial({
      map: endMaps.colorMap,
      bumpMap: endMaps.bumpMap,
      bumpScale: 0.055,
      roughnessMap: endMaps.roughnessMap,
      roughness: 0.95,
      metalness: 0.02,
    });

    // Khối gỗ bo vát cạnh (bevel) mượt bằng RoundedBoxGeometry
    const coreGeo = new RoundedBoxGeometry(lengthA, heightC, widthB, 2, 0.14);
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

    this.woodBlockGroup.add(this.woodMeshGroup);
    this.applyWoodOrientation();

    this.woodBlockGroup.position.set(-8.5, 0, 1.2);
    this.scene.add(this.woodBlockGroup);

    this.updateAlignmentGuides();
    this.updateScaleDisplay();
    this.emitState();
  }

  private getCurrentBlockExtents(): { x: number; y: number; z: number } {
    const { lengthA: a, widthB: b, heightC: c } = this.blockSpecs;
    let dx = a;
    let dy = c;
    let dz = b;
    if (this.blockFaceStep === 1) {
      dx = a;
      dy = b;
      dz = c;
    } else if (this.blockFaceStep === 2) {
      dx = c;
      dy = a;
      dz = b;
    }
    if (this.blockYawStep % 2 === 1) {
      return { x: dz, y: dy, z: dx };
    }
    return { x: dx, y: dy, z: dz };
  }

  private applyWoodOrientation() {
    this.woodMeshGroup.rotation.set(0, 0, 0);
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
  // 8. HÀM createRuler(): THƯỚC NHỰA XANH BÓNG VẠCH CHIA SẮC NÉT
  // --------------------------------------------------------------------------
  public createRuler() {
    this.rulerGroup = new THREE.Group();

    const totalLen = 11.6;
    const widthZ = 2.6;
    const thickness = 0.24;

    const bodyGeo = new RoundedBoxGeometry(totalLen, thickness, widthZ, 2, 0.05);
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: '#16a34a',
      roughness: 0.2,
      metalness: 0.02,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
      transparent: true,
      opacity: 0.9,
    });
    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    bodyMesh.position.y = thickness / 2;
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    this.rulerGroup.add(bodyMesh);

    const scaleTex = createRulerScaleTexture(this.maxAnisotropy);
    const scaleFaceGeo = new THREE.PlaneGeometry(totalLen, widthZ);
    const scaleFaceMat = new THREE.MeshStandardMaterial({
      map: scaleTex,
      roughness: 0.3,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const scaleFace = new THREE.Mesh(scaleFaceGeo, scaleFaceMat);
    scaleFace.rotation.x = -Math.PI / 2;
    scaleFace.position.y = thickness + 0.008;
    scaleFace.receiveShadow = true;
    this.rulerGroup.add(scaleFace);

    const gripMesh = new THREE.Mesh(
      new RoundedBoxGeometry(7.2, 0.15, 0.44, 2, 0.04),
      new THREE.MeshPhysicalMaterial({ color: '#15803d', roughness: 0.26, clearcoat: 0.6 })
    );
    gripMesh.position.set(0, thickness + 0.07, 0.42);
    gripMesh.castShadow = true;
    this.rulerGroup.add(gripMesh);

    // Vòng đánh dấu điểm gốc 0 cm giúp người dùng dễ canh mép khối gỗ
    this.zeroAnchorRing = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.34, 24),
      new THREE.MeshBasicMaterial({
        color: '#facc15',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65,
      })
    );
    this.zeroAnchorRing.rotation.x = -Math.PI / 2;
    this.zeroAnchorRing.position.set(-5.0, thickness + 0.02, -1.25);
    this.rulerGroup.add(this.zeroAnchorRing);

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
  // 9. HÀM createScale(): CÂN VỎ NHỰA BÓNG, MẶT ĐIỀU KHIỂN NGHIÊNG ĐÚNG CHIỀU
  // --------------------------------------------------------------------------
  public createScale() {
    this.scaleGroup = new THREE.Group();

    // Đế dưới nhựa cam bo cạnh chắc chắn
    const baseMat = new THREE.MeshPhysicalMaterial({
      color: '#ea580c',
      roughness: 0.24,
      metalness: 0.04,
      clearcoat: 0.78,
      clearcoatRoughness: 0.18,
    });
    const baseMesh = new THREE.Mesh(new RoundedBoxGeometry(14.8, 1.45, 16.8, 3, 0.24), baseMat);
    baseMesh.position.set(0, 0.92, 0);
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    this.scaleGroup.add(baseMesh);

    const footMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85 });
    const footGeo = new THREE.CylinderGeometry(0.65, 0.72, 0.24, 16);
    for (const [fx, fz] of [
      [-6.0, -7.0],
      [6.0, -7.0],
      [-6.0, 7.0],
      [6.0, 7.0],
    ]) {
      const foot = new THREE.Mesh(footGeo, footMat);
      foot.position.set(fx, 0.12, fz);
      this.scaleGroup.add(foot);
    }

    // Thân trên nhựa bóng vàng liền khối cho khoang đặt đĩa cân
    const yellowMat = new THREE.MeshPhysicalMaterial({
      color: '#facc15',
      roughness: 0.22,
      metalness: 0.03,
      clearcoat: 0.82,
      clearcoatRoughness: 0.15,
    });
    const upperBody = new THREE.Mesh(new RoundedBoxGeometry(13.8, 1.95, 11.8, 3, 0.22), yellowMat);
    upperBody.position.set(0, 2.55, -2.0);
    upperBody.castShadow = true;
    upperBody.receiveShadow = true;
    this.scaleGroup.add(upperBody);

    // Mặt điều khiển phía trước nghiêng VỀ PHÍA NGƯỜI HỌC (+X rotation hướng +Z về phía camera)
    const consoleGroup = new THREE.Group();
    consoleGroup.position.set(0, 2.05, 5.55);
    consoleGroup.rotation.x = 0.35;

    const consoleBox = new THREE.Mesh(new RoundedBoxGeometry(13.8, 1.5, 4.4, 3, 0.2), yellowMat);
    consoleBox.castShadow = true;
    consoleBox.receiveShadow = true;
    consoleGroup.add(consoleBox);

    // Viền đen khung màn hình LCD đặt sát mặt trên cụm điều khiển (y = 0.75)
    const lcdBezel = new THREE.Mesh(
      new RoundedBoxGeometry(7.0, 0.16, 2.45, 2, 0.06),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.38, metalness: 0.18 })
    );
    lcdBezel.position.set(-2.5, 0.74, -0.1);
    consoleGroup.add(lcdBezel);

    this.lcdCanvas = document.createElement('canvas');
    this.lcdCanvas.width = 768;
    this.lcdCanvas.height = 256;
    this.lcdCtx = this.lcdCanvas.getContext('2d')!;
    this.lcdTexture = new THREE.CanvasTexture(this.lcdCanvas);
    this.lcdTexture.colorSpace = THREE.SRGBColorSpace;
    this.lcdTexture.anisotropy = this.maxAnisotropy;

    // Màn hình LCD phát sáng dịu khi bật (vượt ngưỡng bloom 1.45), chữ tối rõ nét
    this.lcdMaterial = new THREE.MeshStandardMaterial({
      map: this.lcdTexture,
      roughness: 0.18,
      metalness: 0.04,
      emissive: '#a3e635',
      emissiveMap: this.lcdTexture,
      emissiveIntensity: 1.6,
    });
    const lcdScreen = new THREE.Mesh(new THREE.PlaneGeometry(6.35, 1.88), this.lcdMaterial);
    lcdScreen.rotation.x = -Math.PI / 2;
    lcdScreen.position.set(-2.5, 0.835, -0.1);
    consoleGroup.add(lcdScreen);

    // Nhãn chức năng TARE / UNITS / ON/OFF ngay phía dưới 3 nút bấm
    const labelStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(5.8, 0.96),
      new THREE.MeshStandardMaterial({
        map: createScaleLabelsTexture(this.maxAnisotropy),
        roughness: 0.35,
      })
    );
    labelStrip.rotation.x = -Math.PI / 2;
    labelStrip.position.set(3.65, 0.76, 0.9);
    consoleGroup.add(labelStrip);

    const ringMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.45, metalness: 0.4 });
    const makeScaleButton = (color: string, x: number, actionName: string) => {
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.76, 0.12, 24), ringMat);
      collar.position.set(x, 0.75, -0.35);
      consoleGroup.add(collar);

      const btnGeo = new THREE.CylinderGeometry(0.58, 0.64, 0.34, 24);
      const btnMat = new THREE.MeshPhysicalMaterial({
        color,
        roughness: 0.25,
        metalness: 0.05,
        clearcoat: 0.65,
      });
      const btn = new THREE.Mesh(btnGeo, btnMat);
      btn.position.set(x, 0.88, -0.35);
      btn.castShadow = true;
      btn.userData = { scaleAction: actionName, baseY: 0.88 };
      consoleGroup.add(btn);
      this.clickableButtons.push(btn);
      return btn;
    };

    this.btnTare = makeScaleButton('#dc2626', 1.85, 'tare');
    this.btnUnits = makeScaleButton('#2563eb', 3.65, 'units');
    this.btnOnOff = makeScaleButton('#eab308', 5.45, 'power');

    this.scaleGroup.add(consoleGroup);

    const wellMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(2.3, 2.5, 0.24, 32),
      new THREE.MeshStandardMaterial({ color: '#ca8a04', roughness: 0.45 })
    );
    wellMesh.position.set(0, 3.55, PAN_OFFSET_Z);
    this.scaleGroup.add(wellMesh);

    this.scalePanGroup = new THREE.Group();
    this.scalePanGroup.position.set(0, PAN_BASE_TOP_Y, PAN_OFFSET_Z);

    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.15, 0.9, 24),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.9, roughness: 0.2 })
    );
    stem.position.y = -0.6;
    this.scalePanGroup.add(stem);

    // Đĩa cân kim loại sơn đỏ có phản chiếu nhẹ tự nhiên
    const panMat = new THREE.MeshPhysicalMaterial({
      color: '#dc2626',
      metalness: 0.66,
      roughness: 0.2,
      clearcoat: 0.58,
      clearcoatRoughness: 0.14,
    });
    const panDisk = new THREE.Mesh(new THREE.CylinderGeometry(PAN_RADIUS, PAN_RADIUS * 0.94, 0.56, 48), panMat);
    panDisk.position.y = -0.28;
    panDisk.castShadow = true;
    panDisk.receiveShadow = true;
    this.scalePanGroup.add(panDisk);

    const innerRing = new THREE.Mesh(
      new THREE.TorusGeometry(PAN_RADIUS * 0.72, 0.055, 12, 48),
      new THREE.MeshStandardMaterial({ color: '#991b1b', metalness: 0.75, roughness: 0.24 })
    );
    innerRing.rotation.x = Math.PI / 2;
    innerRing.position.y = 0.01;
    this.scalePanGroup.add(innerRing);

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
  // 10. ĐƯỜNG GIÓNG ĐỨT NÉT VÀ MŨI TÊN CHỈ VẠCH TRÊN THƯỚC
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
      cone.rotation.x = Math.PI;
      cone.visible = false;
      this.scene.add(cone);
      return cone;
    };

    this.guideLineLeft = makeDashedLine('#dc2626');
    this.guideLineRight = makeDashedLine('#2563eb');
    this.guideMarkerLeft = makeMarker('#dc2626');
    this.guideMarkerRight = makeMarker('#2563eb');
  }

  private updateAlignmentGuides() {
    if (!this.woodBlockGroup || !this.rulerGroup) return;

    const ringMat = this.zeroAnchorRing?.material as THREE.MeshBasicMaterial | undefined;

    if (this.isBlockOnScale) {
      this.guideLineLeft.visible = false;
      this.guideLineRight.visible = false;
      this.guideMarkerLeft.visible = false;
      this.guideMarkerRight.visible = false;
      this.isMeasuringWithRuler = false;
      this.isRulerAlignedZero = false;
      this.isRulerOutOfBounds = false;
      if (ringMat) {
        ringMat.color.set('#facc15');
        ringMat.opacity = 0.55;
      }
      return;
    }

    const ext = this.getCurrentBlockExtents();
    const bx = this.woodBlockGroup.position.x;
    const bz = this.woodBlockGroup.position.z;
    const rx = this.rulerGroup.position.x;
    const rz = this.rulerGroup.position.z;

    const rulerVertical = this.rulerYawStep % 2 === 1;
    let near = false;
    let alignedZero = false;
    let outOfBounds = false;

    if (!rulerVertical) {
      const scaleEdgeZ = rz - 1.3;
      const distZ = Math.abs(bz + ext.z / 2 - scaleEdgeZ);
      const distZAlt = Math.abs(bz - ext.z / 2 - (rz + 1.3));
      const withinX = bx + ext.x / 2 >= rx - 5.8 && bx - ext.x / 2 <= rx + 5.8;

      if (withinX && Math.min(distZ, distZAlt) <= 3.6) {
        near = true;
        const leftX = bx - ext.x / 2;
        const rightX = bx + ext.x / 2;
        const zeroX = rx - 5.0;
        const tenX = rx + 5.0;
        const zeroDiff = Math.abs(leftX - zeroX);
        outOfBounds = leftX < zeroX - 0.18 || rightX > tenX + 0.18;
        alignedZero = !outOfBounds && zeroDiff <= 0.22;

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
      const scaleEdgeX = rx - 1.3;
      const distX = Math.abs(bx + ext.x / 2 - scaleEdgeX);
      const distXAlt = Math.abs(bx - ext.x / 2 - (rx + 1.3));
      const withinZ = bz + ext.z / 2 >= rz - 5.8 && bz - ext.z / 2 <= rz + 5.8;

      if (withinZ && Math.min(distX, distXAlt) <= 3.6) {
        near = true;
        // Khi xoay thước 90° (+π/2), điểm 0 cm nằm ở rz + 5.0 và 10 cm ở rz - 5.0
        const botZ = bz + ext.z / 2;
        const topZ = bz - ext.z / 2;
        const zeroZ = rz + 5.0;
        const tenZ = rz - 5.0;
        const zeroDiff = Math.abs(botZ - zeroZ);
        outOfBounds = botZ > zeroZ + 0.18 || topZ < tenZ - 0.18;
        alignedZero = !outOfBounds && zeroDiff <= 0.22;

        const blockEdgeX = distX <= distXAlt ? bx + ext.x / 2 : bx - ext.x / 2;
        const yLine = 0.28;

        this.guideLineLeft.geometry.setFromPoints([
          new THREE.Vector3(blockEdgeX, yLine, botZ),
          new THREE.Vector3(scaleEdgeX, yLine, botZ),
        ]);
        this.guideLineLeft.computeLineDistances();

        this.guideLineRight.geometry.setFromPoints([
          new THREE.Vector3(blockEdgeX, yLine, topZ),
          new THREE.Vector3(scaleEdgeX, yLine, topZ),
        ]);
        this.guideLineRight.computeLineDistances();

        this.guideMarkerLeft.position.set(scaleEdgeX + 0.08, 0.56, botZ);
        this.guideMarkerRight.position.set(scaleEdgeX + 0.08, 0.56, topZ);
        this.rulerMidWorld.set(scaleEdgeX, 1.4, bz);
      }
    }

    this.guideLineLeft.visible = near;
    this.guideLineRight.visible = near;
    this.guideMarkerLeft.visible = near;
    this.guideMarkerRight.visible = near;
    this.isMeasuringWithRuler = near;
    this.isRulerAlignedZero = alignedZero;
    this.isRulerOutOfBounds = outOfBounds;

    if (ringMat) {
      if (!near) {
        ringMat.color.set('#facc15');
        ringMat.opacity = 0.55;
      } else if (alignedZero) {
        ringMat.color.set('#22c55e');
        ringMat.opacity = 0.95;
      } else {
        ringMat.color.set('#ef4444');
        ringMat.opacity = 0.95;
      }
    }
  }

  // --------------------------------------------------------------------------
  // 11. HÀM updateScaleDisplay(): CẬP NHẬT MÀN HÌNH LCD 7 ĐOẠN PHÁT SÁNG NHẸ
  // --------------------------------------------------------------------------
  public updateScaleDisplay(): string {
    const ctx = this.lcdCtx;
    const w = this.lcdCanvas.width;
    const h = this.lcdCanvas.height;

    if (!this.scaleOn) {
      ctx.fillStyle = '#434d40';
      ctx.fillRect(0, 0, w, h);
      this.lcdMaterial.emissiveIntensity = 0.0;
      this.lcdTexture.needsUpdate = true;
      return '---';
    }

    this.lcdMaterial.emissiveIntensity = 1.6;
    ctx.fillStyle = '#9fd13b';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#0f1c06';
    ctx.font = 'bold 28px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'left';
    if (Math.abs(this.tareOffsetGrams) > 0.01) {
      ctx.fillText('TARE', 30, 42);
    }
    if (!this.isSettling) {
      ctx.fillText('STABLE', 142, 42);
    }

    let val = this.displayGrams - this.tareOffsetGrams;
    let decimals = 1;
    if (this.scaleUnit === 'kg') {
      val = val / 1000;
      decimals = 3;
    } else if (this.scaleUnit === 'oz') {
      val = val / 28.3495;
      decimals = 2;
    }

    if (Math.abs(val) < Math.pow(10, -decimals) * 0.5) val = 0;

    const formatted = val.toFixed(decimals);
    const digitsOnly = formatted.replace('.', '');
    const dotIndexFromRight = decimals;

    const digitW = 82;
    const digitH = 136;
    const gap = 24;
    const startRightX = 602;
    const topY = 68;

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
        '#091303',
        'rgba(15, 28, 6, 0.08)'
      );
      if (i === dotIndexFromRight) {
        ctx.fillStyle = '#091303';
        ctx.beginPath();
        ctx.arc(dx + digitW + gap * 0.5, topY + digitH - 9, 8.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.fillStyle = '#091303';
    ctx.font = 'bold 64px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(this.scaleUnit, 634, 188);

    this.lcdTexture.needsUpdate = true;
    return `${formatted} ${this.scaleUnit}`;
  }

  // --------------------------------------------------------------------------
  // 12. TƯƠNG TÁC CÂN ĐIỆN TỬ (ON/OFF, TARE, UNITS, ĐẶT KHỐI GỖ)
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

  public triggerWeighingMeasurement(): number {
    const noise = (Math.random() * 2 - 1) * 0.1;
    this.currentScaleTrialGrams = Number((this.blockSpecs.massTrue + noise).toFixed(1));
    this.isSettling = true;
    this.scaleSettleTimer = 0.72;
    this.emitState();
    return this.currentScaleTrialGrams;
  }

  public placeBlockOnScaleAndWeigh(): number {
    this.isBlockOnScale = true;
    this.woodBlockGroup.position.set(SCALE_POS_X, PAN_BASE_TOP_Y - 0.14, SCALE_POS_Z + PAN_OFFSET_Z);
    this.woodBounceOffset = 0.5;
    this.woodBounceVel = -5.5;
    this.panTargetDepression = 0.14;
    if (!this.scaleOn) this.scaleOn = true;
    const measured = this.triggerWeighingMeasurement();
    this.updateAlignmentGuides();
    return measured;
  }

  private animateScaleButton(btn: THREE.Mesh) {
    const baseY = (btn.userData.baseY as number) || 0.88;
    btn.position.y = baseY - 0.12;
    window.setTimeout(() => {
      if (!this.disposed) btn.position.y = baseY;
    }, 140);
  }

  // --------------------------------------------------------------------------
  // 13. HÀM setupInteraction(): KÉO THẢ EASE MƯỢT & NẢY NHẸ KHI ĐẶT XUỐNG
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

      // 1) Kiểm tra bấm nút trên cân
      const btnHits = this.raycaster.intersectObjects(this.clickableButtons, false);
      if (btnHits.length > 0) {
        const action = btnHits[0].object.userData.scaleAction as string;
        if (action === 'tare') this.tareScale();
        else if (action === 'units') this.cycleScaleUnit();
        else if (action === 'power') this.toggleScalePower();
        return;
      }

      // 2) Kéo thả khối gỗ hoặc thước
      const woodHits = this.raycaster.intersectObject(this.woodBlockGroup, true);
      const rulerHits = this.raycaster.intersectObject(this.rulerGroup, true);

      const hitWoodDist = woodHits.length > 0 ? woodHits[0].distance : Infinity;
      const hitRulerDist = rulerHits.length > 0 ? rulerHits[0].distance : Infinity;

      if (hitWoodDist < hitRulerDist && hitWoodDist < Infinity) {
        this.dragTarget = 'wood';
        this.isDragging = true;
        this.controls.enabled = false;
        this.woodBounceOffset = 0;
        this.woodBounceVel = 0;
        this.dragTargetX = this.woodBlockGroup.position.x;
        this.dragTargetZ = this.woodBlockGroup.position.z;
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
        this.rulerBounceOffset = 0;
        this.rulerBounceVel = 0;
        this.dragTargetX = this.rulerGroup.position.x;
        this.dragTargetZ = this.rulerGroup.position.z;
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
        const hits = this.raycaster.intersectObjects(
          [...this.clickableButtons, this.woodBlockGroup, this.rulerGroup],
          true
        );
        dom.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
        return;
      }

      if (this.raycaster.ray.intersectPlane(this.dragPlane, this._intersectPt)) {
        this.dragTargetX = THREE.MathUtils.clamp(
          this._intersectPt.x + this.dragOffset.x,
          -TABLE_WIDTH / 2 + 3.5,
          TABLE_WIDTH / 2 - 3.5
        );
        this.dragTargetZ = THREE.MathUtils.clamp(
          this._intersectPt.z + this.dragOffset.z,
          -TABLE_DEPTH / 2 + 3.5,
          TABLE_DEPTH / 2 - 3.5
        );
      }
    };

    const onPointerUp = () => {
      if (!this.isDragging) return;

      if (this.dragTarget === 'wood') {
        const bx = this.dragTargetX;
        const bz = this.dragTargetZ;
        const panX = SCALE_POS_X;
        const panZ = SCALE_POS_Z + PAN_OFFSET_Z;
        const distToPan = Math.hypot(bx - panX, bz - panZ);

        (this.panHighlightRing.material as THREE.MeshBasicMaterial).opacity = 0;

        if (distToPan <= PAN_RADIUS + 1.1) {
          this.woodBlockGroup.position.set(panX, PAN_BASE_TOP_Y - 0.14, panZ);
          this.isBlockOnScale = true;
          this.panTargetDepression = 0.14;
          this.woodBounceOffset = 0.55;
          this.woodBounceVel = -5.8;
          if (this.scaleOn) {
            this.triggerWeighingMeasurement();
          }
        } else {
          let finalX = bx;
          let finalZ = bz;
          const inScaleBody =
            bx > SCALE_POS_X - 8.5 &&
            bx < SCALE_POS_X + 8.5 &&
            bz > SCALE_POS_Z - 9.5 &&
            bz < SCALE_POS_Z + 9.5;
          if (inScaleBody) {
            finalX = SCALE_POS_X - 10.5;
          } else {
            // Hút nhẹ về đúng vạch 0 cm nếu người dùng chủ động canh sát (±0,22 cm)
            const ext = this.getCurrentBlockExtents();
            const rx = this.rulerGroup.position.x;
            const rz = this.rulerGroup.position.z;
            if (this.rulerYawStep % 2 === 0) {
              const nearZ = Math.min(Math.abs(bz + ext.z / 2 - (rz - 1.3)), Math.abs(bz - ext.z / 2 - (rz + 1.3))) <= 3.6;
              if (nearZ && Math.abs(finalX - ext.x / 2 - (rx - 5.0)) <= 0.22) {
                finalX = rx - 5.0 + ext.x / 2;
              }
            } else {
              const nearX = Math.min(Math.abs(bx + ext.x / 2 - (rx - 1.3)), Math.abs(bx - ext.x / 2 - (rx + 1.3))) <= 3.6;
              if (nearX && Math.abs(finalZ + ext.z / 2 - (rz + 5.0)) <= 0.22) {
                finalZ = rz + 5.0 - ext.z / 2;
              }
            }
          }
          this.woodBlockGroup.position.set(finalX, 0, finalZ);
          this.isBlockOnScale = false;
          this.panTargetDepression = 0;
          // Kích hoạt hiệu ứng nảy nhẹ khi đặt khối gỗ xuống mặt bàn
          this.woodBounceOffset = 0.45;
          this.woodBounceVel = -5.2;
        }
        this.updateAlignmentGuides();
      } else if (this.dragTarget === 'ruler') {
        let finalRx = this.dragTargetX;
        let finalRz = this.dragTargetZ;
        if (!this.isBlockOnScale) {
          const ext = this.getCurrentBlockExtents();
          const bx = this.woodBlockGroup.position.x;
          const bz = this.woodBlockGroup.position.z;
          if (this.rulerYawStep % 2 === 0) {
            const nearZ = Math.min(Math.abs(bz + ext.z / 2 - (finalRz - 1.3)), Math.abs(bz - ext.z / 2 - (finalRz + 1.3))) <= 3.6;
            if (nearZ && Math.abs(bx - ext.x / 2 - (finalRx - 5.0)) <= 0.22) {
              finalRx = bx - ext.x / 2 + 5.0;
            }
          } else {
            const nearX = Math.min(Math.abs(bx + ext.x / 2 - (finalRx - 1.3)), Math.abs(bx - ext.x / 2 - (finalRx + 1.3))) <= 3.6;
            if (nearX && Math.abs(bz + ext.z / 2 - (finalRz + 5.0)) <= 0.22) {
              finalRz = bz + ext.z / 2 - 5.0;
            }
          }
        }
        this.rulerGroup.position.set(finalRx, 0, finalRz);
        this.rulerBounceOffset = 0.25;
        this.rulerBounceVel = -3.8;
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
      if (this.composer) {
        this.composer.setSize(w, h);
      }
      if (this.ssaoPass) {
        this.ssaoPass.setSize(w, h);
      }
      if (this.bloomPass) {
        this.bloomPass.resolution.set(w, h);
      }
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
  // 14. VÒNG LẶP ANIMATION (60FPS, EASE MƯỢT, BÓNG ĐỔ ĐỘNG & TỰ HẠ KHI MÁY YẾU)
  // --------------------------------------------------------------------------
  private stepDropBounce(offset: number, vel: number, dt: number): [number, number] {
    if (offset <= 0.001 && Math.abs(vel) <= 0.01) return [0, 0];
    // Lực hấp dẫn kéo xuống nhanh, khi chạm 0 thì bật nảy nhẹ có tắt dần (restitution 0.36)
    let nextVel = vel - 42 * dt;
    let nextOff = offset + nextVel * dt;
    if (nextOff <= 0) {
      nextOff = 0;
      nextVel = Math.abs(nextVel) * 0.36;
      if (nextVel < 0.35) nextVel = 0;
    }
    return [nextOff, nextVel];
  }

  private monitorAdaptivePerformance(frameMs: number) {
    if (this.isSoftwareGl || this.perfTier >= 2) return;
    this.perfSampleFrames++;
    this.perfAccumMs += frameMs;
    if (this.perfSampleFrames < 48) return;

    const avgMs = this.perfAccumMs / this.perfSampleFrames;
    this.perfSampleFrames = 0;
    this.perfAccumMs = 0;

    // Nếu trung bình khung hình chậm hơn ~36 FPS (avgMs > 27.5ms) -> tự động tối ưu
    if (avgMs > 27.5) {
      if (this.perfTier === 0 && this.ssaoPass) {
        this.perfTier = 1;
        this.ssaoPass.enabled = false;
      } else if (this.perfTier <= 1) {
        this.perfTier = 2;
        this.usePostProcessing = false;
        this.renderer.setPixelRatio(1);
        this.keyLight.shadow.mapSize.set(1024, 1024);
        if (this.keyLight.shadow.map) {
          this.keyLight.shadow.map.dispose();
          this.keyLight.shadow.map = null;
        }
      }
    }
  }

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
      const tStart = performance.now();
      const dt = Math.min(0.05, this.clock.getDelta());

      // Ease mượt vị trí kéo thả theo con trỏ
      if (this.isDragging) {
        this.dragLiftY = THREE.MathUtils.damp(this.dragLiftY, this.dragTargetLiftY, 18, dt);
        if (this.dragTarget === 'wood') {
          this.woodBlockGroup.position.x = THREE.MathUtils.damp(
            this.woodBlockGroup.position.x,
            this.dragTargetX,
            24,
            dt
          );
          this.woodBlockGroup.position.z = THREE.MathUtils.damp(
            this.woodBlockGroup.position.z,
            this.dragTargetZ,
            24,
            dt
          );
          const distToPan = Math.hypot(
            this.woodBlockGroup.position.x - SCALE_POS_X,
            this.woodBlockGroup.position.z - (SCALE_POS_Z + PAN_OFFSET_Z)
          );
          const overPan = distToPan <= PAN_RADIUS + 1.1;
          (this.panHighlightRing.material as THREE.MeshBasicMaterial).opacity = overPan ? 0.72 : 0.0;
          this.woodBlockGroup.position.y = (overPan ? PAN_BASE_TOP_Y : 0) + this.dragLiftY;
          this.updateAlignmentGuides();
        } else if (this.dragTarget === 'ruler') {
          this.rulerGroup.position.x = THREE.MathUtils.damp(
            this.rulerGroup.position.x,
            this.dragTargetX,
            24,
            dt
          );
          this.rulerGroup.position.z = THREE.MathUtils.damp(
            this.rulerGroup.position.z,
            this.dragTargetZ,
            24,
            dt
          );
          this.rulerGroup.position.y = this.dragLiftY;
          this.updateAlignmentGuides();
        }
      } else {
        // Nảy nhẹ khi đặt khối gỗ hoặc thước xuống
        [this.woodBounceOffset, this.woodBounceVel] = this.stepDropBounce(
          this.woodBounceOffset,
          this.woodBounceVel,
          dt
        );
        [this.rulerBounceOffset, this.rulerBounceVel] = this.stepDropBounce(
          this.rulerBounceOffset,
          this.rulerBounceVel,
          dt
        );
        this.rulerGroup.position.y = this.rulerBounceOffset;
      }

      // Độ lún mượt của đĩa cân
      this.panDepression = THREE.MathUtils.damp(
        this.panDepression,
        this.panTargetDepression,
        14,
        dt
      );
      this.scalePanGroup.position.y = PAN_BASE_TOP_Y - this.panDepression;

      if (!this.isDragging) {
        this.woodBlockGroup.position.y =
          (this.isBlockOnScale ? PAN_BASE_TOP_Y - this.panDepression : 0) + this.woodBounceOffset;
      }

      // Hiệu ứng số LCD nhảy rồi ổn định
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

      // Damping chuyển góc nhìn camera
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

      if (this.usePostProcessing && this.composer) {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }

      if (this.isMeasuringWithRuler) {
        this.emitState();
      }

      this.monitorAdaptivePerformance(performance.now() - tStart);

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
      rulerAlignedZero: this.isRulerAlignedZero,
      rulerOutOfBounds: this.isRulerOutOfBounds,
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
    if (this.composer) {
      this.composer.dispose();
    }
    this.controls.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
