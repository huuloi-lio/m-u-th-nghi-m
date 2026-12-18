import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Download,
  Eye,
  FlipVertical2,
  RefreshCw,
  RotateCw,
  Scale,
  X,
} from 'lucide-react';
import { LabUiState, PhysicsLabEngine } from './lab/physicsLabEngine';
import { buildStandaloneLabHtml } from './lab/standaloneHtmlGenerator';

interface CheckDetail {
  label: string;
  ok: boolean;
  hint?: string;
}

interface CheckResult {
  passed: boolean;
  summary: string;
  details: CheckDetail[];
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<PhysicsLabEngine | null>(null);

  const [labState, setLabState] = useState<LabUiState | null>(null);
  const [cameraPreset, setCameraPreset] = useState<'default' | 'top'>('default');

  // Dữ liệu học sinh nhập trong Bảng số liệu
  const [inputA, setInputA] = useState('');
  const [inputB, setInputB] = useState('');
  const [inputC, setInputC] = useState('');
  const [inputM, setInputM] = useState('');

  // Đo 3 lần và lấy trung bình
  const [showTrials, setShowTrials] = useState(false);
  const [trials, setTrials] = useState<number[]>([]);

  // Kết quả kiểm tra và modal hướng dẫn
  const [checkResult, setCheckResult] = useState<CheckResult | null>(null);
  const [showGuide, setShowGuide] = useState(false);

  // Khởi tạo mô phỏng 3D một lần khi mount
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new PhysicsLabEngine(mount, {
      onStateChange: (nextState) => {
        setLabState({ ...nextState });
      },
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Tự động tính V và D khi học sinh nhập a, b, c, m
  const computed = useMemo(() => {
    const a = parseFloat(inputA);
    const b = parseFloat(inputB);
    const c = parseFloat(inputC);
    const m = parseFloat(inputM);

    const validDims = Number.isFinite(a) && a > 0 && Number.isFinite(b) && b > 0 && Number.isFinite(c) && c > 0;
    const volume = validDims ? a * b * c : null;

    const validMass = Number.isFinite(m) && m > 0;
    const density = volume !== null && validMass ? m / volume : null;
    const densityKg = density !== null ? Math.round(density * 1000) : null;

    return { a, b, c, m, volume, density, densityKg };
  }, [inputA, inputB, inputC, inputM]);

  const trialsAvg = useMemo(() => {
    if (trials.length === 0) return null;
    const sum = trials.reduce((acc, v) => acc + v, 0);
    return sum / trials.length;
  }, [trials]);

  // Xử lý tạo khối gỗ mới
  const handleNewBlock = () => {
    engineRef.current?.createWoodBlock();
    setInputA('');
    setInputB('');
    setInputC('');
    setInputM('');
    setTrials([]);
    setCheckResult(null);
  };

  // Xử lý chuyển góc nhìn camera
  const handleCameraPreset = (preset: 'default' | 'top') => {
    setCameraPreset(preset);
    engineRef.current?.setCameraPreset(preset);
  };

  // Đo 1 lần mới (dao động ±0,1 g) và ghi vào bảng 3 lần
  const handleMeasureTrial = () => {
    if (!engineRef.current) return;
    const measured = engineRef.current.placeBlockOnScaleAndWeigh();
    setTrials((prev) => {
      const next = prev.length >= 3 ? [measured] : [...prev, measured];
      return next;
    });
  };

  // Điền giá trị trung bình 3 lần vào ô khối lượng m
  const handleApplyAverage = () => {
    if (trialsAvg === null) return;
    setInputM(trialsAvg.toFixed(1));
    setCheckResult(null);
  };

  // Kiểm tra sai số ±5% so với kích thước & khối lượng riêng thật của khối gỗ
  const handleCheck = () => {
    if (!labState) return;
    const { a, b, c, m, volume, density } = computed;
    const specs = labState.blockSpecs;

    if (volume === null || density === null) {
      setCheckResult({
        passed: false,
        summary: 'Chưa đủ số liệu để kiểm tra',
        details: [
          {
            label: 'Thiếu giá trị đầu vào',
            ok: false,
            hint: 'Hãy nhập đầy đủ chiều dài a, chiều rộng b, chiều cao c (cm) và khối lượng m (g).',
          },
        ],
      });
      return;
    }

    const within5 = (val: number, truth: number) => Math.abs(val - truth) / truth <= 0.05;

    // So sánh bộ 3 cạnh đã sắp xếp giảm dần để không bắt bẻ thứ tự a, b, c
    const studentDims = [a, b, c].sort((x, y) => y - x);
    const trueDims = [specs.lengthA, specs.widthB, specs.heightC].sort((x, y) => y - x);

    const dimsOk =
      within5(studentDims[0], trueDims[0]) &&
      within5(studentDims[1], trueDims[1]) &&
      within5(studentDims[2], trueDims[2]);

    const volumeOk = within5(volume, specs.volumeTrue);
    const massOk = within5(m, specs.massTrue);
    const densityOk = within5(density, specs.densityTrue);

    const details: CheckDetail[] = [
      {
        label: 'Kích thước 3 cạnh (a, b, c)',
        ok: dimsOk,
        hint: dimsOk
          ? undefined
          : 'Đặt khối gỗ sát mép vạch thước xanh, xoay (R) hoặc lật mặt (F) và đọc kỹ khoảng cách giữa hai vạch gióng (1 vạch nhỏ = 0,1 cm).',
      },
      {
        label: 'Thể tích V = a × b × c',
        ok: volumeOk,
        hint: volumeOk ? undefined : 'Kiểm tra lại phép đo 3 cạnh để có thể tích V chính xác hơn.',
      },
      {
        label: 'Khối lượng m (g)',
        ok: massOk,
        hint: massOk
          ? undefined
          : 'Bật cân (ON/OFF), chọn đơn vị g (UNITS), nhấn TARE về 0,0 khi đĩa trống rồi đặt khối gỗ lên giữa đĩa đỏ.',
      },
      {
        label: 'Khối lượng riêng D = m / V',
        ok: densityOk,
        hint: densityOk ? undefined : 'Kết quả D lệch quá ±5% so với khối gỗ mẫu.',
      },
    ];

    const passed = dimsOk && volumeOk && massOk && densityOk;
    setCheckResult({
      passed,
      summary: passed
        ? `Chính xác! Kết quả D = ${density.toFixed(2)} g/cm³ (${Math.round(density * 1000)} kg/m³) nằm trong sai số ±5%.`
        : 'Một số giá trị còn lệch quá ±5%. Hãy đọc lại dụng cụ đo theo gợi ý bên dưới.',
      details,
    });
  };

  // Tải về 1 file HTML duy nhất dùng Three.js từ CDN
  const handleDownloadHtml = () => {
    const html = buildStandaloneLabHtml();
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'thi-nghiem-khoi-luong-rieng-3d.html';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-slate-100 text-slate-900">
      {/* Thanh công cụ trên cùng */}
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-white border-b border-slate-200 z-20 shrink-0">
        <div className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          Thực hành Vật lí 3D · Xác định khối lượng riêng (D = m/V)
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => handleCameraPreset('default')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                cameraPreset === 'default'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              Góc nhìn mặc định
            </button>
            <button
              type="button"
              onClick={() => handleCameraPreset('top')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                cameraPreset === 'top'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Góc nhìn trên xuống
            </button>
          </div>

          <button
            type="button"
            onClick={() => engineRef.current?.rotateWoodBlock()}
            className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
            title="Phím tắt R"
          >
            <RotateCw className="w-3.5 h-3.5 text-sky-700" />
            Xoay khối (R)
          </button>

          <button
            type="button"
            onClick={() => engineRef.current?.flipWoodBlock()}
            className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
            title="Phím tắt F"
          >
            <FlipVertical2 className="w-3.5 h-3.5 text-sky-700" />
            Lật mặt (F)
          </button>

          <button
            type="button"
            onClick={() => engineRef.current?.rotateRuler()}
            className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            title="Phím tắt Q"
          >
            Xoay thước (Q)
          </button>

          <button
            type="button"
            onClick={handleNewBlock}
            className="px-3 py-1.5 text-xs font-semibold bg-sky-600 text-white rounded-lg hover:bg-sky-700 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Khối gỗ mới
          </button>

          <button
            type="button"
            onClick={() => setShowGuide(true)}
            className="px-3 py-1.5 text-xs font-semibold bg-amber-50 text-amber-900 border border-amber-300 rounded-lg hover:bg-amber-100 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
          >
            <BookOpen className="w-3.5 h-3.5" />
            Hướng dẫn
          </button>

          <button
            type="button"
            onClick={handleDownloadHtml}
            className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
            title="Tải một file HTML duy nhất chạy offline với Three.js CDN"
          >
            <Download className="w-3.5 h-3.5 text-slate-700" />
            Tải file HTML
          </button>
        </div>
      </header>

      {/* Khu vực chính: Sân khấu 3D bên trái + Bảng số liệu bên phải */}
      <main className="flex flex-1 flex-col lg:flex-row min-h-0 overflow-hidden">
        {/* Vùng Canvas 3D */}
        <section className="relative flex-1 min-h-[45vh] lg:min-h-0 bg-[#dbe7f0]">
          <div ref={canvasMountRef} className="w-full h-full" />

          {/* Cảnh báo yêu cầu canh từ vạch 0 cm khi đặt khối gỗ lệch khỏi gốc thước */}
          {labState?.isMeasuringWithRuler && !labState.rulerAlignedZero && (
            <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-10 max-w-[92%] px-3.5 py-2 rounded-lg bg-red-50/95 border border-red-300 text-red-900 text-xs font-semibold shadow-md flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
              <span>
                {labState.rulerOutOfBounds
                  ? 'Cảnh báo: Khối gỗ bị lệch ra ngoài thang đo 0–10 cm. Hãy dời mép đỏ về đúng vạch 0 cm!'
                  : 'Cảnh báo: Hãy canh mép đỏ của khối gỗ trùng vạch 0 cm trên thước để đo chính xác!'}
              </span>
            </div>
          )}

          {/* Tooltip chỉ vạch khi đặt khối gỗ sát thước (không tự báo kết quả) */}
          {labState?.rulerTooltipPos.visible && (
            <div
              className={`pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full px-3 py-1.5 rounded-lg text-white text-xs font-semibold shadow-md border whitespace-nowrap ${
                labState.rulerAlignedZero
                  ? 'bg-emerald-800 border-emerald-400'
                  : 'bg-red-700 border-red-300'
              }`}
              style={{
                left: `${labState.rulerTooltipPos.x}px`,
                top: `${labState.rulerTooltipPos.y}px`,
              }}
            >
              {labState.rulerAlignedZero
                ? '✓ Đã canh vạch 0 cm · Đọc số tại vạch xanh (1 vạch = 1 mm)'
                : labState.rulerOutOfBounds
                  ? '⚠ Vượt ngoài thang 0–10 cm · Kéo mép đỏ về vạch 0 cm'
                  : '⚠ Chưa đúng điểm 0 cm · Canh mép đỏ trùng vạch 0 cm'}
            </div>
          )}

          {/* Thanh gợi ý thao tác gọn ở góc dưới trái (không làm mờ WebGL) */}
          <div className="pointer-events-none absolute left-3 bottom-3 max-w-[92%] px-3 py-1.5 rounded-lg bg-white/95 border border-slate-300 text-xs text-slate-700 shadow-xs">
            Kéo thả khối gỗ và thước trên bàn · Thả lên đĩa đỏ để cân · Phím R xoay · Phím F lật mặt · Chuột phải để dịch góc nhìn
          </div>
        </section>

        {/* Bảng số liệu bên phải */}
        <aside className="w-full lg:w-[376px] h-[48vh] lg:h-full bg-white border-t lg:border-t-0 lg:border-l border-slate-200 p-4 overflow-y-auto flex flex-col gap-4 shrink-0">
          <div>
            <h1 className="text-base font-bold text-slate-900">Bảng số liệu</h1>
            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
              Tự đọc 3 kích thước trên thước kẻ xanh và khối lượng trên màn hình LCD của cân, sau đó nhập vào bảng dưới đây.
            </p>
          </div>

          {/* Ô nhập liệu a, b, c, m */}
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
              <span>Chiều dài a (cm)</span>
              <input
                type="number"
                step="0.1"
                min="0"
                value={inputA}
                onChange={(e) => {
                  setInputA(e.target.value);
                  setCheckResult(null);
                }}
                placeholder="Ví dụ: 8.2"
                className="px-3 py-2 rounded-lg border border-slate-300 text-sm font-semibold text-slate-900 tabular-nums focus:outline-none focus:border-sky-600"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
              <span>Chiều rộng b (cm)</span>
              <input
                type="number"
                step="0.1"
                min="0"
                value={inputB}
                onChange={(e) => {
                  setInputB(e.target.value);
                  setCheckResult(null);
                }}
                placeholder="Ví dụ: 4.4"
                className="px-3 py-2 rounded-lg border border-slate-300 text-sm font-semibold text-slate-900 tabular-nums focus:outline-none focus:border-sky-600"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
              <span>Chiều cao c (cm)</span>
              <input
                type="number"
                step="0.1"
                min="0"
                value={inputC}
                onChange={(e) => {
                  setInputC(e.target.value);
                  setCheckResult(null);
                }}
                placeholder="Ví dụ: 2.8"
                className="px-3 py-2 rounded-lg border border-slate-300 text-sm font-semibold text-slate-900 tabular-nums focus:outline-none focus:border-sky-600"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700">
              <span>Khối lượng m (g)</span>
              <input
                type="number"
                step="0.1"
                min="0"
                value={inputM}
                onChange={(e) => {
                  setInputM(e.target.value);
                  setCheckResult(null);
                }}
                placeholder="Ví dụ: 68.5"
                className="px-3 py-2 rounded-lg border border-slate-300 text-sm font-semibold text-slate-900 tabular-nums focus:outline-none focus:border-sky-600"
              />
            </label>
          </div>

          {/* Kết quả tự động tính V và D */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600 font-medium">Thể tích V = a × b × c</span>
              <span className="font-bold text-slate-900 tabular-nums text-sm">
                {computed.volume !== null ? `${computed.volume.toFixed(2)} cm³` : '— cm³'}
              </span>
            </div>
            <div className="h-px bg-slate-200" />
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600 font-medium">Khối lượng riêng D = m / V</span>
              <span className="font-bold text-sky-700 tabular-nums text-sm">
                {computed.density !== null ? `${computed.density.toFixed(2)} g/cm³` : '— g/cm³'}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600 font-medium">Đổi đơn vị (× 1000)</span>
              <span className="font-bold text-slate-800 tabular-nums text-sm">
                {computed.densityKg !== null ? `${computed.densityKg} kg/m³` : '— kg/m³'}
              </span>
            </div>
          </div>

          {/* Điều khiển nhanh cho cân trên màn hình nhỏ / chạm */}
          <div className="rounded-xl border border-slate-200 p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <Scale className="w-3.5 h-3.5 text-amber-600" />
                Màn hình cân điện tử
              </span>
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[#a3cc49] text-[#14220a] tabular-nums">
                {labState ? labState.scaleReadingText : '0.0 g'}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => engineRef.current?.tareScale()}
                className="py-1.5 text-xs font-bold rounded-md bg-red-600 text-white hover:bg-red-700 transition-colors"
              >
                TARE
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.cycleScaleUnit()}
                className="py-1.5 text-xs font-bold rounded-md bg-blue-600 text-white hover:bg-blue-700 transition-colors"
              >
                UNITS ({labState?.scaleUnit ?? 'g'})
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.toggleScalePower()}
                className="py-1.5 text-xs font-bold rounded-md bg-amber-400 text-slate-900 hover:bg-amber-500 transition-colors"
              >
                {labState?.scaleOn ? 'TẮT CÂN' : 'BẬT CÂN'}
              </button>
            </div>
          </div>

          {/* Các nút hành động chính */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleCheck}
              className="py-2.5 px-3 text-xs font-bold rounded-lg bg-sky-600 text-white hover:bg-sky-700 transition-colors"
            >
              Kiểm tra (±5%)
            </button>
            <button
              type="button"
              onClick={() => setShowTrials((s) => !s)}
              className={`py-2.5 px-3 text-xs font-bold rounded-lg border transition-colors ${
                showTrials
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
              }`}
            >
              Đo 3 lần lấy TB
            </button>
          </div>

          {/* Bảng đo 3 lần minh họa sai số ngẫu nhiên ±0,1 g */}
          {showTrials && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800">
                  Đo lặp 3 lần (dao động ±0,1 g)
                </span>
                <button
                  type="button"
                  onClick={handleMeasureTrial}
                  className="px-2.5 py-1 text-xs font-semibold rounded-md bg-white border border-slate-300 hover:bg-slate-100"
                >
                  {trials.length >= 3 ? 'Đo lại từ đầu' : `Cân lần ${trials.length + 1}`}
                </button>
              </div>

              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-1 text-left font-semibold">Lần cân</th>
                    <th className="py-1 text-right font-semibold">Giá trị m (g)</th>
                  </tr>
                </thead>
                <tbody>
                  {[0, 1, 2].map((idx) => (
                    <tr key={idx} className="border-b border-slate-200/70">
                      <td className="py-1.5 text-slate-700">Lần {idx + 1}</td>
                      <td className="py-1.5 text-right font-semibold tabular-nums text-slate-900">
                        {trials[idx] !== undefined ? `${trials[idx].toFixed(1)} g` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="flex items-center justify-between text-xs pt-0.5">
                <span className="text-slate-700">
                  Trung bình m̄:{' '}
                  <strong className="tabular-nums text-slate-900">
                    {trialsAvg !== null ? `${trialsAvg.toFixed(2)} g` : '—'}
                  </strong>
                </span>
                <button
                  type="button"
                  disabled={trialsAvg === null}
                  onClick={handleApplyAverage}
                  className="px-2.5 py-1 text-xs font-semibold rounded-md bg-sky-600 text-white hover:bg-sky-700 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Điền vào ô m
                </button>
              </div>
            </div>
          )}

          {/* Kết quả kiểm tra chi tiết */}
          {checkResult && (
            <div
              className={`rounded-xl border p-3.5 text-xs flex flex-col gap-2 ${
                checkResult.passed
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                  : 'bg-red-50 border-red-300 text-red-950'
              }`}
            >
              <div className="flex items-start gap-2 font-bold">
                {checkResult.passed ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                )}
                <span>{checkResult.summary}</span>
              </div>

              <div className="flex flex-col gap-1.5 pl-6">
                {checkResult.details.map((item) => (
                  <div key={item.label} className="leading-relaxed">
                    <div className="font-semibold">
                      {item.ok ? '✓ Đạt: ' : '✕ Cần xem lại: '}
                      {item.label}
                    </div>
                    {item.hint && <p className="text-[11.5px] opacity-90 mt-0.5">{item.hint}</p>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>
      </main>

      {/* Cửa sổ Hướng dẫn từng bước */}
      {showGuide && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full p-5 shadow-xl max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                Hướng dẫn thực hành (Hình 14.2 SGK)
              </h2>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                aria-label="Đóng hướng dẫn"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ol className="mt-4 space-y-3 text-sm text-slate-700 list-decimal pl-5 leading-relaxed">
              <li>
                <strong className="text-slate-900">Đo 3 cạnh bằng thước:</strong> Kéo thước kẻ xanh lá hoặc khối gỗ đặt sát nhau sao cho <strong>vạch gióng đỏ trùng đúng điểm 0 cm</strong> (vòng tròn vàng/đỏ trên thước chuyển xanh lá). Sau đó tự đọc số đo tại vạch xanh (1 vạch nhỏ = 1 mm). Nhấn <strong>R</strong> để xoay ngang và <strong>F</strong> để lật mặt đo đủ chiều dài <em>a</em>, rộng <em>b</em>, cao <em>c</em>.
              </li>
              <li>
                <strong className="text-slate-900">Tính thể tích:</strong> Nhập <em>a, b, c</em> (cm) vào <em>Bảng số liệu</em> để máy tính thể tích <em>V = a × b × c</em> (cm³).
              </li>
              <li>
                <strong className="text-slate-900">Bật cân và đặt khối gỗ lên:</strong> Nhấn nút vàng <strong>ON/OFF</strong> để bật cân, chọn đơn vị <strong>g</strong> bằng nút xanh dương <strong>UNITS</strong> và nhấn nút đỏ <strong>TARE</strong> đưa màn hình về <code>0.0</code>. Kéo khối gỗ thả vào đĩa cân màu đỏ.
              </li>
              <li>
                <strong className="text-slate-900">Đọc khối lượng:</strong> Đợi chữ số 7 đoạn trên LCD xanh lá ổn định rồi đọc khối lượng <em>m</em> (g). Bạn có thể bấm <strong>Đo 3 lần lấy TB</strong> để quan sát sai số ngẫu nhiên ±0,1 g.
              </li>
              <li>
                <strong className="text-slate-900">Tính D = m / V và kiểm tra:</strong> Nhập <em>m</em> vào bảng để xem khối lượng riêng theo g/cm³ và kg/m³, sau đó bấm <strong>Kiểm tra (±5%)</strong>.
              </li>
            </ol>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="px-4 py-2 text-xs font-bold bg-sky-600 text-white rounded-lg hover:bg-sky-700"
              >
                Bắt đầu thực hành
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
