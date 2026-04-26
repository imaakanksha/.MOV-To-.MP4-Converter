import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';
import './style.css';
import { initParticles } from './particles.js';

// ========== State ==========
const state = {
  file: null, ffmpeg: null, ffmpegLoaded: false,
  converting: false, progress: 0, logs: [],
  outputUrl: null, outputFileName: null, outputSize: 0,
  error: null, startTime: null, elapsed: 0,
  showHistory: false,
};
let elapsedTimer = null;

// ========== Icons ==========
const ic = (id, cls = '') => `<svg class="icon ${cls}"><use href="/icons.svg#icon-${id}"/></svg>`;

// ========== Utils ==========
function fmtSize(b) {
  if (!b) return '0 B';
  const k = 1024, s = ['B','KB','MB','GB'];
  const i = Math.floor(Math.log(b) / Math.log(k));
  return parseFloat((b / Math.pow(k, i)).toFixed(1)) + ' ' + s[i];
}
function fmtTime(ms) {
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s`;
  return `${Math.floor(s / 60)}m ${s % 60}s`;
}
function baseName(n) { return n.substring(0, n.lastIndexOf('.')) || n; }
function ext(n) { return n.split('.').pop().toUpperCase(); }
function escHtml(s) { const d = document.createElement('div'); d.textContent = s; return d.innerHTML; }

// ========== History ==========
function getHistory() {
  try { return JSON.parse(localStorage.getItem('conv_history') || '[]'); } catch { return []; }
}
function addHistory(entry) {
  const h = getHistory();
  h.unshift(entry);
  if (h.length > 20) h.length = 20;
  localStorage.setItem('conv_history', JSON.stringify(h));
}
function clearHistory() { localStorage.removeItem('conv_history'); }

// ========== Toast ==========
function toast(msg, type = 'success') {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.className = 'toast';
    document.body.appendChild(container);
  }
  const el = document.createElement('div');
  el.className = `toast__item toast__item--${type}`;
  el.innerHTML = `<span class="toast__ico">${ic(type === 'success' ? 'check' : 'alert', 'icon--sm')}</span>${escHtml(msg)}`;
  container.appendChild(el);
  setTimeout(() => { el.classList.add('removing'); setTimeout(() => el.remove(), 300); }, 3500);
}

// ========== Render ==========
function render() {
  const app = document.getElementById('app');
  app.innerHTML = `
    <canvas id="particles-canvas"></canvas>
    <header class="header">
      <div class="header__brand">
        <div class="header__logo">${ic('play','icon--lg')}</div>
        <h1 class="header__title"><span>MOV</span> → <span>MP4</span></h1>
      </div>
      <div class="header__actions">
        <button class="header__history-btn" id="hist-btn">${ic('history','icon--sm')} History</button>
        <div class="header__badge">Client-Side • Private</div>
      </div>
    </header>
    <main class="main">
      <section class="hero">
        <h2 class="hero__title">Convert <span class="grad">MOV to MP4</span><br/>Without Quality Loss</h2>
        <p class="hero__sub">Fast, private video conversion powered by FFmpeg WebAssembly. Your files never leave your browser.</p>
        <div class="features">
          <div class="pill">${ic('shield','icon--sm')} 100% Private</div>
          <div class="pill">${ic('zap','icon--sm')} Fast Conversion</div>
          <div class="pill">${ic('diamond','icon--sm')} Lossless Quality</div>
          <div class="pill">${ic('globe','icon--sm')} Works Offline</div>
        </div>
      </section>
      ${renderHowItWorks()}
      ${renderDropzone()}
      ${renderFileCard()}
      ${renderPreview()}
      ${renderSettings()}
      ${renderConvertBtn()}
      ${renderProgress()}
      ${renderSuccess()}
      ${renderError()}
    </main>
    <footer class="footer">
      <p class="footer__text">
        Powered by <span class="footer__hl">FFmpeg.wasm</span> •
        All processing happens <span class="footer__hl">locally in your browser</span> •
        <a class="footer__link" href="https://github.com/imaakanksha/.MOV-To-.MP4-Converter" target="_blank">${ic('github','icon--sm')} Source</a>
      </p>
    </footer>
    ${state.showHistory ? renderHistoryModal() : ''}
  `;
  bindEvents();
  initParticles();
}

function renderHowItWorks() {
  if (state.file || state.converting || state.outputUrl) return '';
  return `
    <section class="how-section">
      <div class="how-section__title">How It Works</div>
      <div class="how-steps">
        <div class="how-step"><div class="how-step__num">1</div><div class="how-step__icon">${ic('upload','icon--lg')}</div><div class="how-step__title">Upload</div><div class="how-step__desc">Drop or browse for your .MOV file</div></div>
        <div class="how-step"><div class="how-step__num">2</div><div class="how-step__icon">${ic('settings','icon--lg')}</div><div class="how-step__title">Configure</div><div class="how-step__desc">Pick quality preset & audio settings</div></div>
        <div class="how-step"><div class="how-step__num">3</div><div class="how-step__icon">${ic('download','icon--lg')}</div><div class="how-step__title">Download</div><div class="how-step__desc">Get your MP4 — zero quality loss</div></div>
      </div>
    </section>`;
}

function renderDropzone() {
  if (state.file || state.converting || state.outputUrl) return '';
  return `
    <div class="dz-wrap">
      <div class="dz" id="dropzone">
        <div class="dz__icon">${ic('upload','icon--xl')}</div>
        <div class="dz__txt">
          <div class="dz__txt-main">Drop your MOV file here</div>
          <div class="dz__txt-sub">or <span class="browse" id="browse-trigger">browse</span> to select</div>
        </div>
        <div class="dz__tag">Supports .MOV files up to 2 GB</div>
      </div>
      <input type="file" id="file-input" accept=".mov,video/quicktime"/>
    </div>`;
}

function renderFileCard() {
  if (!state.file || state.outputUrl) return '';
  return `
    <div class="fc">
      <div class="fc__top">
        <div class="fc__ico">${ic('film','icon--lg')}</div>
        <div class="fc__info">
          <div class="fc__name">${escHtml(state.file.name)}</div>
          <div class="fc__meta"><span>${ext(state.file.name)}</span><span>•</span><span>${fmtSize(state.file.size)}</span></div>
        </div>
        ${!state.converting ? `<button class="fc__rm" id="rm-file" title="Remove">${ic('x','icon--sm')}</button>` : ''}
      </div>
    </div>`;
}

function renderPreview() {
  if (!state.file && !state.outputUrl) return '';
  const src = state.outputUrl || (state.file ? URL.createObjectURL(state.file) : null);
  if (!src) return '';
  const label = state.outputUrl ? 'Output Preview — MP4' : 'Input Preview — MOV';
  return `
    <div class="preview">
      <video src="${src}" controls preload="metadata"></video>
      <div class="preview__label">${ic('play','icon--sm')} ${label}</div>
    </div>`;
}

function renderSettings() {
  if (!state.file || state.converting || state.outputUrl) return '';
  return `
    <div class="stg">
      <div class="stg__title">${ic('settings','icon--sm')} Conversion Settings</div>
      <div class="stg__grid">
        <div class="stg__grp">
          <label class="stg__lbl" for="q-preset">Quality Preset</label>
          <select class="stg__sel" id="q-preset">
            <option value="lossless" selected>Lossless (Copy Codec)</option>
            <option value="high">High Quality (H.264 CRF 18)</option>
            <option value="balanced">Balanced (H.264 CRF 23)</option>
            <option value="small">Smaller File (H.264 CRF 28)</option>
          </select>
          <div class="stg__hint" id="q-hint">Stream copy — fastest, zero quality loss</div>
        </div>
        <div class="stg__grp">
          <label class="stg__lbl" for="a-preset">Audio</label>
          <select class="stg__sel" id="a-preset">
            <option value="copy" selected>Copy Original</option>
            <option value="aac-high">AAC 256 kbps</option>
            <option value="aac-medium">AAC 192 kbps</option>
            <option value="aac-low">AAC 128 kbps</option>
          </select>
          <div class="stg__hint">Copy preserves original audio stream</div>
        </div>
      </div>
    </div>`;
}

function renderConvertBtn() {
  if (!state.file || state.converting || state.outputUrl) return '';
  return `<button class="conv-btn" id="conv-btn"><span class="conv-btn__inner">${ic('zap','icon--sm')} Convert to MP4</span></button>`;
}

function renderProgress() {
  if (!state.converting) return '';
  return `
    <div class="prog">
      <div class="prog__card">
        <div class="prog__head">
          <div class="prog__status"><span class="spinner"></span> Converting…</div>
          <div class="prog__pct">${Math.round(state.progress)}%</div>
        </div>
        <div class="prog__bar-wrap"><div class="prog__bar" style="width:${state.progress}%"></div></div>
        <div class="prog__elapsed">${ic('clock','icon--sm')} Elapsed: ${fmtTime(state.elapsed)}</div>
        <div class="log" id="log-out">${state.logs.map(l => `<div>${escHtml(l)}</div>`).join('')}</div>
      </div>
    </div>`;
}

function renderSuccess() {
  if (!state.outputUrl) return '';
  const ratio = state.file ? ((state.outputSize / state.file.size) * 100).toFixed(1) : '—';
  return `
    <div class="done">
      <div class="done__icon">${ic('check','icon--xl')}</div>
      <div class="done__title">Conversion Complete!</div>
      <div class="done__sub">Your MP4 file is ready to download</div>
      <div class="done__stats">
        <div class="stat"><div class="stat__val">${fmtSize(state.file?.size)}</div><div class="stat__lbl">Input Size</div></div>
        <div class="stat"><div class="stat__val stat__val--accent">${fmtSize(state.outputSize)}</div><div class="stat__lbl">Output Size</div></div>
        <div class="stat"><div class="stat__val stat__val--success">${fmtTime(state.elapsed)}</div><div class="stat__lbl">Time Taken</div></div>
      </div>
      <div class="done__actions">
        <button class="btn-dl" id="dl-btn">${ic('download','icon--sm')} Download MP4</button>
        <button class="btn-rst" id="rst-btn">${ic('refresh','icon--sm')} Convert Another</button>
      </div>
    </div>`;
}

function renderError() {
  if (!state.error) return '';
  return `
    <div class="err">
      <div class="err__head">${ic('alert','icon--sm')} Conversion Failed</div>
      <div class="err__msg">${escHtml(state.error)}</div>
    </div>
    <button class="btn-rst" id="rst-btn" style="margin:0 auto 20px;display:flex">${ic('refresh','icon--sm')} Try Again</button>`;
}

function renderHistoryModal() {
  const h = getHistory();
  return `
    <div class="modal-overlay" id="modal-overlay">
      <div class="modal">
        <div class="modal__head">
          <div class="modal__title">${ic('history','icon--sm')} Conversion History</div>
          <button class="modal__close" id="modal-close">${ic('x','icon--sm')}</button>
        </div>
        <div class="modal__body">
          ${h.length === 0 ? '<div class="modal__empty">No conversions yet</div>' :
            h.map(e => `
              <div class="hist-item">
                <div class="hist-item__ico">${ic('check','icon--sm')}</div>
                <div class="hist-item__info">
                  <div class="hist-item__name">${escHtml(e.name)}</div>
                  <div class="hist-item__meta"><span>${e.inputSize} → ${e.outputSize}</span><span>•</span><span>${e.time}</span><span>•</span><span>${e.date}</span></div>
                </div>
              </div>`).join('')}
        </div>
        ${h.length > 0 ? `<div class="modal__foot"><button class="modal__clear" id="clear-hist">${ic('trash','icon--sm')} Clear All</button></div>` : ''}
      </div>
    </div>`;
}

// ========== Events ==========
function bindEvents() {
  const dz = document.getElementById('dropzone');
  const fi = document.getElementById('file-input');
  const br = document.getElementById('browse-trigger');
  if (dz) {
    dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('dragover'); });
    dz.addEventListener('dragleave', e => { e.preventDefault(); dz.classList.remove('dragover'); });
    dz.addEventListener('drop', e => { e.preventDefault(); dz.classList.remove('dragover'); if (e.dataTransfer.files.length) handleFile(e.dataTransfer.files[0]); });
    dz.addEventListener('click', () => fi?.click());
  }
  br?.addEventListener('click', e => { e.stopPropagation(); fi?.click(); });
  fi?.addEventListener('change', e => { if (e.target.files.length) handleFile(e.target.files[0]); });
  document.getElementById('rm-file')?.addEventListener('click', () => { state.file = null; state.error = null; render(); });
  document.getElementById('conv-btn')?.addEventListener('click', startConversion);
  document.getElementById('dl-btn')?.addEventListener('click', download);
  document.getElementById('rst-btn')?.addEventListener('click', reset);
  document.getElementById('hist-btn')?.addEventListener('click', () => { state.showHistory = true; render(); });
  document.getElementById('modal-close')?.addEventListener('click', () => { state.showHistory = false; render(); });
  document.getElementById('modal-overlay')?.addEventListener('click', e => { if (e.target.id === 'modal-overlay') { state.showHistory = false; render(); } });
  document.getElementById('clear-hist')?.addEventListener('click', () => { clearHistory(); render(); toast('History cleared'); });
  const qp = document.getElementById('q-preset');
  if (qp) {
    qp.addEventListener('change', () => {
      const h = document.getElementById('q-hint');
      const hints = { lossless: 'Stream copy — fastest, zero quality loss', high: 'H.264 re-encode at near-lossless quality', balanced: 'H.264 re-encode with great quality/size balance', small: 'H.264 re-encode for smaller file size' };
      if (h) h.textContent = hints[qp.value] || '';
    });
  }
  const log = document.getElementById('log-out');
  if (log) log.scrollTop = log.scrollHeight;
}

// ========== File ==========
function handleFile(file) {
  const e = file.name.split('.').pop().toLowerCase();
  if (!['video/quicktime','video/mov'].includes(file.type) && e !== 'mov') {
    state.error = `Invalid file type. Please select a .MOV file.`;
    toast('Invalid file type', 'error');
    render(); return;
  }
  state.file = file; state.error = null; state.outputUrl = null;
  toast(`Selected: ${file.name}`);
  render();
}

// ========== FFmpeg ==========
async function loadFFmpeg() {
  if (state.ffmpegLoaded) return;
  const ff = new FFmpeg(); state.ffmpeg = ff;
  ff.on('log', ({ message }) => { state.logs.push(message); if (state.logs.length > 200) state.logs.shift(); updateLog(); });
  ff.on('progress', ({ progress }) => { if (progress >= 0 && progress <= 1) { state.progress = Math.min(progress * 100, 99); updateProg(); } });
  const base = 'https://unpkg.com/@ffmpeg/core@0.12.10/dist/esm';
  await ff.load({
    coreURL: await toBlobURL(`${base}/ffmpeg-core.js`, 'text/javascript'),
    wasmURL: await toBlobURL(`${base}/ffmpeg-core.wasm`, 'application/wasm'),
  });
  state.ffmpegLoaded = true;
}

function getArgs() {
  const q = document.getElementById('q-preset')?.value || 'lossless';
  const a = document.getElementById('a-preset')?.value || 'copy';
  const args = ['-i', 'input.mov'];
  switch (q) {
    case 'lossless': args.push('-c:v','copy'); break;
    case 'high': args.push('-c:v','libx264','-crf','18','-preset','slow'); break;
    case 'balanced': args.push('-c:v','libx264','-crf','23','-preset','medium'); break;
    case 'small': args.push('-c:v','libx264','-crf','28','-preset','fast'); break;
    default: args.push('-c:v','copy');
  }
  switch (a) {
    case 'copy': args.push('-c:a','copy'); break;
    case 'aac-high': args.push('-c:a','aac','-b:a','256k'); break;
    case 'aac-medium': args.push('-c:a','aac','-b:a','192k'); break;
    case 'aac-low': args.push('-c:a','aac','-b:a','128k'); break;
    default: args.push('-c:a','copy');
  }
  args.push('-movflags','+faststart','output.mp4');
  return args;
}

async function startConversion() {
  if (!state.file || state.converting) return;
  state.converting = true; state.progress = 0; state.logs = [];
  state.error = null; state.outputUrl = null; state.elapsed = 0;
  state.startTime = Date.now();
  render();
  elapsedTimer = setInterval(() => { state.elapsed = Date.now() - state.startTime; updateElapsed(); }, 1000);
  try {
    state.logs.push('⏳ Loading FFmpeg engine…'); updateLog();
    await loadFFmpeg();
    state.logs.push('✅ FFmpeg loaded'); state.logs.push(`📂 Reading: ${state.file.name} (${fmtSize(state.file.size)})`); updateLog();
    const fd = await fetchFile(state.file);
    await state.ffmpeg.writeFile('input.mov', fd);
    state.logs.push('🔄 Starting conversion…');
    const args = getArgs(); state.logs.push(`$ ffmpeg ${args.join(' ')}`); updateLog();
    await state.ffmpeg.exec(args);
    const out = await state.ffmpeg.readFile('output.mp4');
    const blob = new Blob([out.buffer], { type: 'video/mp4' });
    state.outputUrl = URL.createObjectURL(blob);
    state.outputFileName = baseName(state.file.name) + '.mp4';
    state.outputSize = blob.size;
    state.elapsed = Date.now() - state.startTime;
    state.logs.push(`✅ Done! Output: ${fmtSize(blob.size)}`);
    await state.ffmpeg.deleteFile('input.mov');
    await state.ffmpeg.deleteFile('output.mp4');
    addHistory({ name: state.outputFileName, inputSize: fmtSize(state.file.size), outputSize: fmtSize(blob.size), time: fmtTime(state.elapsed), date: new Date().toLocaleDateString() });
    clearInterval(elapsedTimer);
    state.converting = false; state.progress = 100;
    toast('Conversion successful!');
    render();
  } catch (err) {
    clearInterval(elapsedTimer);
    console.error(err);
    state.converting = false; state.error = err.message || 'Conversion failed. Please try again.';
    toast('Conversion failed', 'error');
    render();
  }
}

function updateProg() {
  const b = document.querySelector('.prog__bar');
  const p = document.querySelector('.prog__pct');
  if (b) b.style.width = `${state.progress}%`;
  if (p) p.textContent = `${Math.round(state.progress)}%`;
}
function updateLog() {
  const el = document.getElementById('log-out');
  if (!el) return;
  el.innerHTML = state.logs.map(l => `<div>${escHtml(l)}</div>`).join('');
  el.scrollTop = el.scrollHeight;
}
function updateElapsed() {
  const el = document.querySelector('.prog__elapsed');
  if (el) el.innerHTML = `${ic('clock','icon--sm')} Elapsed: ${fmtTime(state.elapsed)}`;
}

function download() {
  if (!state.outputUrl) return;
  const a = document.createElement('a');
  a.href = state.outputUrl; a.download = state.outputFileName || 'converted.mp4';
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  toast('Download started');
}

function reset() {
  if (state.outputUrl) URL.revokeObjectURL(state.outputUrl);
  clearInterval(elapsedTimer);
  Object.assign(state, { file: null, converting: false, progress: 0, logs: [], outputUrl: null, outputFileName: null, outputSize: 0, error: null, startTime: null, elapsed: 0 });
  render();
}

render();
