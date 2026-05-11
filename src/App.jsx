import { useState, useRef, useCallback, useEffect } from "react";
import { BrowserMultiFormatReader, BarcodeFormat, DecodeHintType } from "@zxing/library";
import { parseAAMVA } from "./parseAAMVA.js";
import "./App.css";

// ── Barcode reader tuned for PDF417 (state IDs) ──
function createReader() {
  const hints = new Map();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.PDF_417]);
  hints.set(DecodeHintType.TRY_HARDER, true);
  return new BrowserMultiFormatReader(hints);
}

// ── Field display helpers ──
const DISPLAY_FIELDS = [
  { key: "firstName",     label: "First Name" },
  { key: "middleName",    label: "Middle Name" },
  { key: "lastName",      label: "Last Name" },
  { key: "dob",           label: "Date of Birth" },
  { key: "sex",           label: "Sex" },
  { key: "fullAddress",   label: "Street Address" },
  { key: "city",          label: "City" },
  { key: "state",         label: "State" },
  { key: "zip",           label: "ZIP Code" },
  { key: "height",        label: "Height" },
  { key: "eyeColor",      label: "Eye Color" },
  { key: "hairColor",     label: "Hair Color" },
  { key: "licenseNumber", label: "License / ID #" },
  { key: "expiryDate",    label: "Expiry Date" },
  { key: "issueDate",     label: "Issue Date" },
  { key: "vehicleClass",  label: "Vehicle Class" },
  { key: "restrictions",  label: "Restrictions" },
  { key: "endorsements",  label: "Endorsements" },
  { key: "country",       label: "Country" },
];

const PRIMARY_FIELDS = ["firstName", "middleName", "lastName", "fullAddress", "city", "state", "zip"];

function ManualForm({ onSubmit }) {
  const [form, setForm] = useState({ firstName: "", lastName: "", address: "", city: "", state: "", zip: "" });
  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));
  const handleSubmit = () => {
    const { firstName, lastName, address, city, state, zip } = form;
    if (!firstName || !lastName) return;
    onSubmit({
      firstName, lastName,
      fullAddress: address,
      city, state, zip,
      cityStateZip: [city, state, zip].filter(Boolean).join(", "),
    });
  };
  return (
    <div className="manual-form">
      <p className="form-title">ENTER MANUALLY</p>
      <div className="form-row two">
        <div className="field-wrap">
          <label>First Name *</label>
          <input value={form.firstName} onChange={set("firstName")} placeholder="John" autoComplete="given-name" />
        </div>
        <div className="field-wrap">
          <label>Last Name *</label>
          <input value={form.lastName} onChange={set("lastName")} placeholder="Doe" autoComplete="family-name" />
        </div>
      </div>
      <div className="field-wrap">
        <label>Street Address</label>
        <input value={form.address} onChange={set("address")} placeholder="123 Main St" autoComplete="street-address" />
      </div>
      <div className="form-row three">
        <div className="field-wrap">
          <label>City</label>
          <input value={form.city} onChange={set("city")} placeholder="Chicago" />
        </div>
        <div className="field-wrap short">
          <label>State</label>
          <input value={form.state} onChange={set("state")} placeholder="IL" maxLength={2} />
        </div>
        <div className="field-wrap short">
          <label>ZIP</label>
          <input value={form.zip} onChange={set("zip")} placeholder="60608" maxLength={10} />
        </div>
      </div>
      <button className="submit-btn" onClick={handleSubmit} disabled={!form.firstName || !form.lastName}>
        CONFIRM →
      </button>
    </div>
  );
}

export default function App() {
  const [mode, setMode] = useState("home"); // home | manual | camera | uploading | scanning | result | error
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [scanProgress, setScanProgress] = useState("");
  const [cameraStream, setCameraStream] = useState(null);
  const [readerRef] = useState(() => createReader());
  const [showAll, setShowAll] = useState(false);

  const videoRef = useRef(null);
  const fileInputRef = useRef(null);
  const canvasRef = useRef(null);
  const scanIntervalRef = useRef(null);

  const handleParsed = useCallback((raw) => {
    const parsed = parseAAMVA(raw);
    if (parsed && (parsed.firstName || parsed.lastName)) {
      setResult(parsed);
      setMode("result");
    } else {
      setErrorMsg("Barcode found but could not extract ID data. Make sure this is a US/Canada state ID or driver's license.");
      setMode("error");
    }
  }, []);

  // ── CAMERA LIVE SCAN ──
  const startCamera = async () => {
    setErrorMsg("");
    setMode("camera");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } }
      });
      setCameraStream(stream);
      setScanProgress("Searching for barcode…");
      setTimeout(() => {
        if (!videoRef.current) return;
        videoRef.current.srcObject = stream;
        videoRef.current.play();
        // Poll frames for barcode
        scanIntervalRef.current = setInterval(async () => {
          if (!videoRef.current || !canvasRef.current) return;
          const v = videoRef.current;
          const c = canvasRef.current;
          c.width = v.videoWidth;
          c.height = v.videoHeight;
          c.getContext("2d").drawImage(v, 0, 0);
          try {
            const result = await readerRef.decodeFromCanvas(c);
            if (result?.getText()) {
              clearInterval(scanIntervalRef.current);
              stopCamera(stream);
              handleParsed(result.getText());
            }
          } catch (_) { /* no barcode yet */ }
        }, 400);
      }, 200);
    } catch {
      setErrorMsg("Camera access denied. Please allow camera permissions and try again.");
      setMode("error");
    }
  };

  const stopCamera = (stream) => {
    clearInterval(scanIntervalRef.current);
    const s = stream || cameraStream;
    if (s) s.getTracks().forEach(t => t.stop());
    setCameraStream(null);
  };

  const cancelCamera = () => {
    stopCamera();
    setMode("home");
    setScanProgress("");
  };

  // ── FILE UPLOAD SCAN ──
  const handleFile = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = "";
    setMode("scanning");
    setScanProgress("Reading barcode from image…");
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; });
      const canvas = canvasRef.current;
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      canvas.getContext("2d").drawImage(img, 0, 0);
      const decoded = await readerRef.decodeFromCanvas(canvas);
      if (decoded?.getText()) {
        URL.revokeObjectURL(url);
        handleParsed(decoded.getText());
      } else {
        throw new Error("No barcode detected");
      }
    } catch {
      URL.revokeObjectURL(url);
      setErrorMsg("No PDF417 barcode found in this image. Make sure the back of the ID is visible and in focus.");
      setMode("error");
    }
  };

  const reset = () => {
    stopCamera();
    setResult(null);
    setErrorMsg("");
    setScanProgress("");
    setShowAll(false);
    setMode("home");
  };

  useEffect(() => () => { stopCamera(); clearInterval(scanIntervalRef.current); }, []);

  // ── RESULT helpers ──
  const primaryData = result ? DISPLAY_FIELDS.filter(f => PRIMARY_FIELDS.includes(f.key) && result[f.key]) : [];
  const extraData   = result ? DISPLAY_FIELDS.filter(f => !PRIMARY_FIELDS.includes(f.key) && result[f.key]) : [];

  return (
    <div className="app">
      <div className="scanline-overlay" />
      <div className="dot-grid" />

      {/* ── HEADER ── */}
      <header className="header">
        <button className="wordmark" onClick={reset}>
          <span className="wm-bracket">[</span>
          <span className="wm-text">ID</span>
          <span className="wm-slash">/</span>
          <span className="wm-text2">SCAN</span>
          <span className="wm-bracket">]</span>
        </button>
        <span className="header-sub">State ID · Driver's License Reader</span>
      </header>

      <main className="main">

        {/* ══ HOME ══ */}
        {mode === "home" && (
          <div className="home">
            <div className="hero-block">
              <div className="hero-icon">
                <svg viewBox="0 0 80 56" fill="none">
                  <rect x="1" y="1" width="78" height="54" rx="5" stroke="currentColor" strokeWidth="2"/>
                  <rect x="8" y="8" width="22" height="28" rx="2" fill="currentColor" opacity="0.15" stroke="currentColor" strokeWidth="1.5"/>
                  <line x1="36" y1="12" x2="68" y2="12" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                  <line x1="36" y1="20" x2="58" y2="20" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                  <line x1="36" y1="28" x2="62" y2="28" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                  <rect x="8" y="42" width="12" height="6" rx="1" fill="currentColor" opacity="0.4"/>
                  <rect x="24" y="42" width="20" height="6" rx="1" fill="currentColor" opacity="0.2"/>
                </svg>
              </div>
              <h1 className="hero-title">Scan a State ID</h1>
              <p className="hero-sub">Reads the PDF417 barcode on the back of any US or Canadian driver's license or state ID card.</p>
            </div>

            <div className="option-grid">
              <button className="option-card primary-card" onClick={startCamera}>
                <span className="option-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
                    <circle cx="12" cy="13" r="4"/>
                  </svg>
                </span>
                <span className="option-label">Use Camera</span>
                <span className="option-desc">Live barcode scan from back of ID</span>
              </button>

              <button className="option-card" onClick={() => fileInputRef.current?.click()}>
                <span className="option-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <rect x="3" y="3" width="18" height="18" rx="2.5"/>
                    <circle cx="8.5" cy="8.5" r="1.5"/>
                    <path d="M21 15l-5-5L5 21"/>
                  </svg>
                </span>
                <span className="option-label">Upload Photo</span>
                <span className="option-desc">Select an image from gallery</span>
              </button>

              <button className="option-card" onClick={() => setMode("manual")}>
                <span className="option-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <path d="M12 20h9M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>
                  </svg>
                </span>
                <span className="option-label">Enter Manually</span>
                <span className="option-desc">Type name and address</span>
              </button>
            </div>

            <p className="privacy-note">
              ⚡ All processing happens on-device. No data is sent to any server.
            </p>
          </div>
        )}

        {/* ══ MANUAL ══ */}
        {mode === "manual" && (
          <div className="panel">
            <button className="back-btn" onClick={() => setMode("home")}>← Back</button>
            <ManualForm onSubmit={(d) => { setResult(d); setMode("result"); }} />
          </div>
        )}

        {/* ══ CAMERA ══ */}
        {mode === "camera" && (
          <div className="camera-panel">
            <div className="camera-frame">
              <video ref={videoRef} className="camera-video" autoPlay playsInline muted />
              <div className="scan-overlay">
                <div className="id-target">
                  <span className="corner tl"/><span className="corner tr"/>
                  <span className="corner bl"/><span className="corner br"/>
                  <div className="scan-beam"/>
                  <p className="target-label">POINT AT BACK OF ID</p>
                </div>
              </div>
            </div>
            <div className="camera-footer">
              <div className="scan-status">
                <span className="pulse-dot"/>
                <span>{scanProgress}</span>
              </div>
              <button className="cancel-btn" onClick={cancelCamera}>✕ Cancel</button>
            </div>
          </div>
        )}

        {/* ══ PROCESSING ══ */}
        {mode === "scanning" && (
          <div className="processing-panel">
            <div className="processing-orb">
              <div className="orb-ring r1"/>
              <div className="orb-ring r2"/>
              <div className="orb-ring r3"/>
              <span className="orb-icon">⬡</span>
            </div>
            <p className="processing-title">SCANNING BARCODE</p>
            <p className="processing-sub">{scanProgress}</p>
          </div>
        )}

        {/* ══ RESULT ══ */}
        {mode === "result" && result && (
          <div className="result-panel">

            {/* ID card hero */}
            <div className="id-card">
              <div className="id-card-stripe"/>
              <div className="id-avatar">
                {result.firstName?.[0]}{result.lastName?.[0]}
              </div>
              <div className="id-name-block">
                <p className="id-name">
                  {[result.firstName, result.middleName, result.lastName].filter(Boolean).join(" ")}
                </p>
                {result.dob && <p className="id-dob">DOB: {result.dob}</p>}
                {result.state && <p className="id-state">{result.state} — STATE ID</p>}
              </div>
            </div>

            {/* Primary fields */}
            <div className="fields-card">
              <p className="fields-title">IDENTITY</p>
              <div className="fields-grid">
                {primaryData.map(({ key, label }) => (
                  <div key={key} className="field-item">
                    <span className="field-label">{label}</span>
                    <span className="field-value">{result[key]}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Extra fields toggle */}
            {extraData.length > 0 && (
              <div className="fields-card">
                <button className="toggle-btn" onClick={() => setShowAll(a => !a)}>
                  <span className="fields-title">ADDITIONAL DATA</span>
                  <span className="toggle-icon">{showAll ? "▲" : "▼"}</span>
                </button>
                {showAll && (
                  <div className="fields-grid">
                    {extraData.map(({ key, label }) => (
                      <div key={key} className="field-item">
                        <span className="field-label">{label}</span>
                        <span className="field-value">{result[key]}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <button className="reset-btn" onClick={reset}>↩ Scan Another ID</button>
          </div>
        )}

        {/* ══ ERROR ══ */}
        {mode === "error" && (
          <div className="error-panel">
            <div className="error-icon">✕</div>
            <p className="error-title">SCAN FAILED</p>
            <p className="error-msg">{errorMsg}</p>
            <div className="error-actions">
              <button className="option-card small" onClick={startCamera}>Try Camera Again</button>
              <button className="option-card small" onClick={() => fileInputRef.current?.click()}>Upload Different Photo</button>
              <button className="option-card small" onClick={() => setMode("manual")}>Enter Manually</button>
            </div>
            <button className="back-link" onClick={reset}>← Start Over</button>
          </div>
        )}

      </main>

      <input ref={fileInputRef} type="file" accept="image/*" style={{ display: "none" }} onChange={handleFile} />
      <canvas ref={canvasRef} style={{ display: "none" }} />
    </div>
  );
}
