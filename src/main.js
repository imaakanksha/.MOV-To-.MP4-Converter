import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';
import './style.css';
import { initParticles } from './particles.js';

// ============================================
// State
// ============================================
const state = {
  file: null,
  ffmpeg: null,
  ffmpegLoaded: false,
  converting: false,
  progress: 0,
  logs: [],
  outputUrl: null,
  outputFileName: null,
  error: null,
};

// ============================================
// Utilities
// ============================================
function formatFileSize(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

function getFileExtension(name) {
  return name.split('.').pop().toUpperCase();
}

function getBaseName(name) {
  return name.substring(0, name.lastIndexOf('.')) || name;
}

// ============================================
// Render
// ============================================
function render() {
  const app = document.getElementById('app');
  app.innerHTML = `
    <canvas id="particles-canvas"></canvas>

    <!-- Header -->
    <header class="header">
      <div class="header__brand">
        <div class="header__logo">🎬</div>
        <h1 class="header__title"><span>MOV</span> → <span>MP4</span></h1>
      </div>
      <div class="header__badge">Client-Side • Private</div>
    </header>

    <!-- Main Content -->
    <main class="main">
      <!-- Hero -->
      <section class="hero">
        <h2 class="hero__title">
          Convert <span class="gradient-text">MOV to MP4</span><br />
          Without Quality Loss
        </h2>
        <p class="hero__subtitle">
          Fast, private video conversion powered by FFmpeg WebAssembly.
          Your files never leave your browser.
        </p>
        <div class="features">
          <div class="feature-pill"><span class="feature-pill__icon">🔒</span> 100% Private</div>
          <div class="feature-pill"><span class="feature-pill__icon">⚡</span> Fast Conversion</div>
          <div class="feature-pill"><span class="feature-pill__icon">💎</span> Lossless Quality</div>
          <div class="feature-pill"><span class="feature-pill__icon">🌐</span> Works Offline</div>
        </div>
      </section>

      ${renderDropzone()}
      ${renderFileCard()}
      ${renderSettings()}
      ${renderConvertButton()}
      ${renderProgress()}
      ${renderSuccess()}
      ${renderError()}
    </main>

    <!-- Footer -->
    <footer class="footer">
      <p class="footer__text">
        Powered by <span class="footer__highlight">FFmpeg.wasm</span> •
        All processing happens <span class="footer__highlight">locally in your browser</span>
      </p>
    </footer>
  `;

  bindEvents();
  initParticles();
}

function renderDropzone() {
  if (state.file || state.converting || state.outputUrl) return '';
  return `
    <div class="dropzone-wrapper">
      <div class="dropzone" id="dropzone">
        <div class="dropzone__icon">📁</div>
        <div class="dropzone__text">
          <div class="dropzone__text-primary">Drop your MOV file here</div>
          <div class="dropzone__text-secondary">
            or <span class="browse-link" id="browse-trigger">browse</span> to select
          </div>
        </div>
        <div class="dropzone__formats">Supports .MOV files up to 2 GB</div>
      </div>
      <input type="file" id="file-input" accept=".mov,video/quicktime" />
    </div>
  `;
}

function renderFileCard() {
  if (!state.file || state.outputUrl) return '';
  return `
    <div class="file-card" id="file-card">
      <div class="file-card__header">
        <div class="file-card__icon">🎞️</div>
        <div class="file-card__info">
          <div class="file-card__name">${state.file.name}</div>
          <div class="file-card__meta">
            <span>${getFileExtension(state.file.name)}</span>
            <span>•</span>
            <span>${formatFileSize(state.file.size)}</span>
          </div>
        </div>
        ${!state.converting ? `<button class="file-card__remove" id="remove-file" title="Remove file">✕</button>` : ''}
      </div>
    </div>
  `;
}

function renderSettings() {
  if (!state.file || state.converting || state.outputUrl) return '';
  return `
    <div class="settings">
      <div class="settings__title">⚙️ Conversion Settings</div>
      <div class="settings__grid">
        <div class="settings__group">
          <label class="settings__label" for="quality-preset">Quality Preset</label>
          <select class="settings__select" id="quality-preset">
            <option value="lossless" selected>Lossless (Copy Codec)</option>
            <option value="high">High Quality (H.264 CRF 18)</option>
            <option value="balanced">Balanced (H.264 CRF 23)</option>
            <option value="small">Smaller File (H.264 CRF 28)</option>
          </select>
          <div class="settings__hint" id="quality-hint">
            Stream copy — fastest, zero quality loss
          </div>
        </div>
        <div class="settings__group">
          <label class="settings__label" for="audio-preset">Audio</label>
          <select class="settings__select" id="audio-preset">
            <option value="copy" selected>Copy Original</option>
            <option value="aac-high">AAC 256 kbps</option>
            <option value="aac-medium">AAC 192 kbps</option>
            <option value="aac-low">AAC 128 kbps</option>
          </select>
          <div class="settings__hint">
            Copy preserves original audio stream
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderConvertButton() {
  if (!state.file || state.converting || state.outputUrl) return '';
  return `
    <button class="convert-btn" id="convert-btn">
      <span class="convert-btn__content">
        <span>⚡</span> Convert to MP4
      </span>
    </button>
  `;
}

function renderProgress() {
  if (!state.converting) return '';
  return `
    <div class="progress-section">
      <div class="progress-card">
        <div class="progress-card__header">
          <div class="progress-card__title">
            <span class="progress-card__status">
              <span class="spinner"></span> Converting…
            </span>
          </div>
          <div class="progress-card__percentage">${Math.round(state.progress)}%</div>
        </div>
        <div class="progress-bar-wrapper">
          <div class="progress-bar" style="width: ${state.progress}%"></div>
        </div>
        <div class="log-output" id="log-output">
          ${state.logs.map(l => `<div>${escapeHtml(l)}</div>`).join('')}
        </div>
      </div>
    </div>
  `;
}

function renderSuccess() {
  if (!state.outputUrl) return '';
  return `
    <div class="success-card">
      <div class="success-card__icon">✓</div>
      <div class="success-card__title">Conversion Complete!</div>
      <div class="success-card__subtitle">Your MP4 file is ready to download</div>
      <div class="success-card__actions">
        <button class="btn-download" id="download-btn">
          ⬇️ Download MP4
        </button>
        <button class="btn-reset" id="reset-btn">
          🔄 Convert Another
        </button>
      </div>
    </div>
  `;
}

function renderError() {
  if (!state.error) return '';
  return `
    <div class="error-card">
      <div class="error-card__header">⚠️ Conversion Failed</div>
      <div class="error-card__message">${escapeHtml(state.error)}</div>
    </div>
    <button class="btn-reset" id="reset-btn" style="margin: 0 auto var(--space-lg); display: flex;">
      🔄 Try Again
    </button>
  `;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// ============================================
// Event Bindings
// ============================================
function bindEvents() {
  const dropzone = document.getElementById('dropzone');
  const fileInput = document.getElementById('file-input');
  const browseTrigger = document.getElementById('browse-trigger');
  const removeBtn = document.getElementById('remove-file');
  const convertBtn = document.getElementById('convert-btn');
  const downloadBtn = document.getElementById('download-btn');
  const resetBtn = document.getElementById('reset-btn');
  const qualitySelect = document.getElementById('quality-preset');

  // Dropzone events
  if (dropzone) {
    dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('dragover');
    });

    dropzone.addEventListener('dragleave', (e) => {
      e.preventDefault();
      dropzone.classList.remove('dragover');
    });

    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('dragover');
      const files = e.dataTransfer.files;
      if (files.length > 0) handleFileSelect(files[0]);
    });

    dropzone.addEventListener('click', () => {
      fileInput?.click();
    });
  }

  if (browseTrigger) {
    browseTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      fileInput?.click();
    });
  }

  if (fileInput) {
    fileInput.addEventListener('change', (e) => {
      if (e.target.files.length > 0) handleFileSelect(e.target.files[0]);
    });
  }

  if (removeBtn) {
    removeBtn.addEventListener('click', () => {
      state.file = null;
      state.error = null;
      render();
    });
  }

  if (convertBtn) {
    convertBtn.addEventListener('click', startConversion);
  }

  if (downloadBtn) {
    downloadBtn.addEventListener('click', downloadOutput);
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', resetState);
  }

  if (qualitySelect) {
    qualitySelect.addEventListener('change', () => {
      const hint = document.getElementById('quality-hint');
      const hints = {
        lossless: 'Stream copy — fastest, zero quality loss',
        high: 'H.264 re-encode at near-lossless quality',
        balanced: 'H.264 re-encode with great quality/size balance',
        small: 'H.264 re-encode for smaller file size',
      };
      if (hint) hint.textContent = hints[qualitySelect.value] || '';
    });
  }

  // Auto-scroll log
  const logOutput = document.getElementById('log-output');
  if (logOutput) logOutput.scrollTop = logOutput.scrollHeight;
}

// ============================================
// File Handling
// ============================================
function handleFileSelect(file) {
  const validTypes = ['video/quicktime', 'video/mov'];
  const ext = file.name.split('.').pop().toLowerCase();

  if (!validTypes.includes(file.type) && ext !== 'mov') {
    state.error = `Invalid file type "${file.type || ext}". Please select a .MOV file.`;
    render();
    return;
  }

  state.file = file;
  state.error = null;
  state.outputUrl = null;
  render();
}

// ============================================
// FFmpeg Conversion
// ============================================
async function loadFFmpeg() {
  if (state.ffmpegLoaded) return;

  const ffmpeg = new FFmpeg();
  state.ffmpeg = ffmpeg;

  ffmpeg.on('log', ({ message }) => {
    state.logs.push(message);
    if (state.logs.length > 200) state.logs.shift();
    updateLogUI();
  });

  ffmpeg.on('progress', ({ progress, time }) => {
    if (progress >= 0 && progress <= 1) {
      state.progress = Math.min(progress * 100, 99);
      updateProgressUI();
    }
  });

  const baseURL = 'https://unpkg.com/@ffmpeg/core@0.12.10/dist/esm';

  await ffmpeg.load({
    coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript'),
    wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm'),
  });

  state.ffmpegLoaded = true;
}

function getFFmpegArgs() {
  const quality = document.getElementById('quality-preset')?.value || 'lossless';
  const audio = document.getElementById('audio-preset')?.value || 'copy';

  const args = ['-i', 'input.mov'];

  // Video codec
  switch (quality) {
    case 'lossless':
      args.push('-c:v', 'copy');
      break;
    case 'high':
      args.push('-c:v', 'libx264', '-crf', '18', '-preset', 'slow');
      break;
    case 'balanced':
      args.push('-c:v', 'libx264', '-crf', '23', '-preset', 'medium');
      break;
    case 'small':
      args.push('-c:v', 'libx264', '-crf', '28', '-preset', 'fast');
      break;
    default:
      args.push('-c:v', 'copy');
  }

  // Audio codec
  switch (audio) {
    case 'copy':
      args.push('-c:a', 'copy');
      break;
    case 'aac-high':
      args.push('-c:a', 'aac', '-b:a', '256k');
      break;
    case 'aac-medium':
      args.push('-c:a', 'aac', '-b:a', '192k');
      break;
    case 'aac-low':
      args.push('-c:a', 'aac', '-b:a', '128k');
      break;
    default:
      args.push('-c:a', 'copy');
  }

  // Ensure MP4 compatibility
  args.push('-movflags', '+faststart');
  args.push('output.mp4');

  return args;
}

async function startConversion() {
  if (!state.file || state.converting) return;

  state.converting = true;
  state.progress = 0;
  state.logs = [];
  state.error = null;
  state.outputUrl = null;
  render();

  try {
    // Add loading message
    state.logs.push('⏳ Loading FFmpeg engine (first time may take a moment)…');
    updateLogUI();

    await loadFFmpeg();

    state.logs.push('✅ FFmpeg loaded successfully');
    state.logs.push(`📂 Reading file: ${state.file.name} (${formatFileSize(state.file.size)})`);
    updateLogUI();

    // Write file to FFmpeg virtual filesystem
    const fileData = await fetchFile(state.file);
    await state.ffmpeg.writeFile('input.mov', fileData);

    state.logs.push('🔄 Starting conversion…');
    updateLogUI();

    // Build and execute FFmpeg command
    const args = getFFmpegArgs();
    state.logs.push(`$ ffmpeg ${args.join(' ')}`);
    updateLogUI();

    await state.ffmpeg.exec(args);

    // Read output file
    const outputData = await state.ffmpeg.readFile('output.mp4');
    const blob = new Blob([outputData.buffer], { type: 'video/mp4' });
    state.outputUrl = URL.createObjectURL(blob);
    state.outputFileName = getBaseName(state.file.name) + '.mp4';

    state.logs.push(`✅ Conversion complete! Output size: ${formatFileSize(blob.size)}`);

    // Cleanup virtual filesystem
    await state.ffmpeg.deleteFile('input.mov');
    await state.ffmpeg.deleteFile('output.mp4');

    state.converting = false;
    state.progress = 100;
    render();

  } catch (err) {
    console.error('Conversion error:', err);
    state.converting = false;
    state.error = err.message || 'An unexpected error occurred during conversion. Please try again.';
    render();
  }
}

// Partial UI updates (avoid full re-render during conversion)
function updateProgressUI() {
  const bar = document.querySelector('.progress-bar');
  const pct = document.querySelector('.progress-card__percentage');
  if (bar) bar.style.width = `${state.progress}%`;
  if (pct) pct.textContent = `${Math.round(state.progress)}%`;
}

function updateLogUI() {
  const logOutput = document.getElementById('log-output');
  if (!logOutput) return;
  logOutput.innerHTML = state.logs.map(l => `<div>${escapeHtml(l)}</div>`).join('');
  logOutput.scrollTop = logOutput.scrollHeight;
}

// ============================================
// Download & Reset
// ============================================
function downloadOutput() {
  if (!state.outputUrl) return;
  const a = document.createElement('a');
  a.href = state.outputUrl;
  a.download = state.outputFileName || 'converted.mp4';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function resetState() {
  if (state.outputUrl) {
    URL.revokeObjectURL(state.outputUrl);
  }
  state.file = null;
  state.converting = false;
  state.progress = 0;
  state.logs = [];
  state.outputUrl = null;
  state.outputFileName = null;
  state.error = null;
  render();
}

// ============================================
// Initialize
// ============================================
render();
