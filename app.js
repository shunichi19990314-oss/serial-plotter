// serial-plotter: live serial data plotter in the browser (Web Serial API).
// No dependencies, no build step, works fully offline.
import { parseLine, channelNames, channelValues } from "./parser.js";

const MAX_POINTS = 600;
const COLORS = ["#38bdf8", "#f472b6", "#4ade80", "#facc15", "#c084fc", "#fb923c", "#2dd4bf", "#f87171"];

const state = {
  port: null, reader: null, running: false, paused: false,
  channels: [], series: [], // series[i] = array of numbers (aligned by sample index)
  labels: [], log: [], startTime: null, simTimer: null, simT: 0,
};

const $ = (id) => document.getElementById(id);
const els = {
  canvas: $("chart"), ctx: $("chart").getContext("2d"),
  connect: $("connectBtn"), sim: $("simBtn"), baud: $("baud"),
  pause: $("pauseBtn"), clear: $("clearBtn"), exportBtn: $("exportBtn"),
  status: $("status"), log: $("log"), legend: $("legend"),
  stats: $("stats"), demoNote: $("demoNote"),
};

function setStatus(text, ok = true) {
  els.status.textContent = text;
  els.status.className = "status " + (ok ? "ok" : "warn");
}

function ensureChannel(name) {
  let idx = state.channels.indexOf(name);
  if (idx === -1) {
    state.channels.push(name);
    state.series.push([]);
    idx = state.channels.length - 1;
    renderLegend();
  }
  return idx;
}

function renderLegend() {
  els.legend.innerHTML = state.channels.map((name, i) =>
    `<span class="chip"><i style="background:${COLORS[i % COLORS.length]}"></i>${escapeHtml(name)}</span>`
  ).join("");
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function pushSample(sample) {
  const names = channelNames(sample);
  const values = channelValues(sample);
  names.forEach((name, i) => {
    const idx = ensureChannel(name);
    state.series[idx].push(values[i]);
  });
  // Keep all series aligned: pad shorter ones with null.
  const len = Math.max(...state.series.map((s) => s.length));
  state.series.forEach((s) => { while (s.length < len) s.push(null); });
  if (len > MAX_POINTS) state.series.forEach((s) => s.splice(0, len - MAX_POINTS));
  state.labels.push(new Date());
  if (state.labels.length > MAX_POINTS) state.labels.shift();
  draw();
  updateStats();
}

function draw() {
  const { canvas, ctx } = els;
  const w = canvas.width = canvas.clientWidth * devicePixelRatio;
  const h = canvas.height = canvas.clientHeight * devicePixelRatio;
  ctx.clearRect(0, 0, w, h);
  const padL = 56 * devicePixelRatio, padR = 12 * devicePixelRatio;
  const padT = 12 * devicePixelRatio, padB = 26 * devicePixelRatio;
  const plotW = w - padL - padR, plotH = h - padT - padB;
  let min = Infinity, max = -Infinity;
  state.series.forEach((s) => s.forEach((v) => { if (v != null) { min = Math.min(min, v); max = Math.max(max, v); } }));
  if (!isFinite(min)) {
    ctx.fillStyle = "#64748b"; ctx.font = `${13 * devicePixelRatio}px sans-serif`;
    ctx.fillText("No data yet — connect a device or start the simulator.", padL, h / 2);
    return;
  }
  if (min === max) { min -= 1; max += 1; }
  const span = (max - min) * 1.1 || 1; min -= span * 0.05; max += span * 0.05;
  ctx.strokeStyle = "#1e293b"; ctx.lineWidth = 1;
  ctx.fillStyle = "#64748b"; ctx.font = `${11 * devicePixelRatio}px sans-serif`;
  for (let g = 0; g <= 4; g++) {
    const v = min + ((max - min) * g) / 4, y = padT + plotH - (plotH * g) / 4;
    ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke();
    ctx.fillText(v.toFixed(2), 6 * devicePixelRatio, y + 4 * devicePixelRatio);
  }
  state.series.forEach((s, ci) => {
    ctx.strokeStyle = COLORS[ci % COLORS.length];
    ctx.lineWidth = 1.8 * devicePixelRatio; ctx.beginPath();
    let started = false;
    s.forEach((v, i) => {
      if (v == null) { started = false; return; }
      const x = padL + (plotW * i) / (MAX_POINTS - 1);
      const y = padT + plotH * (1 - (v - min) / (max - min));
      if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
    });
    ctx.stroke();
  });
}

function updateStats() {
  const n = state.labels.length;
  const latest = state.series.map((s) => s[s.length - 1]).filter((v) => v != null);
  els.stats.textContent = n ? `${n} samples · ${state.channels.length} channel(s) · latest: ${latest.map((v) => v.toFixed(2)).join(", ")}` : "—";
}

function logLine(text) {
  state.log.push(text);
  if (state.log.length > 200) state.log.shift();
  els.log.textContent = state.log.join("\n");
  els.log.scrollTop = els.log.scrollHeight;
}

async function connectSerial() {
  if (!("serial" in navigator)) { setStatus("Web Serial is not supported in this browser. Try Chrome or Edge.", false); return; }
  try {
    const port = await navigator.serial.requestPort();
    await port.open({ baudRate: Number(els.baud.value) });
    state.port = port; state.running = true; state.startTime = Date.now();
    els.connect.textContent = "Disconnect";
    setStatus(`Connected · ${els.baud.value} baud`);
    readLoop();
  } catch (e) {
    setStatus("Connection failed: " + e.message, false);
  }
}

async function disconnectSerial() {
  state.running = false;
  try { await state.reader?.cancel(); } catch { /* ignore */ }
  try { await state.port?.close(); } catch { /* ignore */ }
  state.port = null; state.reader = null;
  els.connect.textContent = "Connect serial device";
  setStatus("Disconnected");
}

async function readLoop() {
  const decoder = new TextDecoderStream();
  state.port.readable.pipeTo(decoder.writable).catch(() => {});
  state.reader = decoder.readable.getReader();
  let buf = "";
  try {
    while (state.running) {
      const { value, done } = await state.reader.read();
      if (done) break;
      buf += value;
      const lines = buf.split(/\r?\n/);
      buf = lines.pop();
      for (const line of lines) {
        if (state.paused) continue;
        logLine(line);
        const sample = parseLine(line);
        if (sample) pushSample(sample);
      }
    }
  } catch (e) {
    if (state.running) setStatus("Read error: " + e.message, false);
  }
}

function startSimulator() {
  if (state.simTimer) { stopSimulator(); return; }
  state.simT = 0;
  state.simTimer = setInterval(() => {
    if (state.paused) return;
    const t = state.simT++ / 10;
    const line = `temp:${(22 + Math.sin(t) * 3).toFixed(2)},hum:${(55 + Math.cos(t * 0.7) * 10).toFixed(1)},v:${(3.3 + Math.sin(t * 2.3) * 0.4).toFixed(3)}`;
    logLine(line);
    const sample = parseLine(line);
    if (sample) pushSample(sample);
  }, 100);
  els.sim.textContent = "Stop simulator";
  setStatus("Simulator running (no hardware needed)");
  els.demoNote.hidden = false;
}

function stopSimulator() {
  clearInterval(state.simTimer); state.simTimer = null;
  els.sim.textContent = "Start simulator";
  setStatus("Simulator stopped");
}

els.connect.addEventListener("click", () => state.port ? disconnectSerial() : connectSerial());
els.sim.addEventListener("click", () => state.simTimer ? stopSimulator() : startSimulator());
els.pause.addEventListener("click", () => {
  state.paused = !state.paused;
  els.pause.textContent = state.paused ? "Resume" : "Pause";
});
els.clear.addEventListener("click", () => {
  state.series = []; state.channels = []; state.labels = []; state.log = [];
  els.log.textContent = ""; renderLegend(); draw(); updateStats();
});
els.exportBtn.addEventListener("click", () => {
  const rows = [["time", ...state.channels].join(",")];
  state.labels.forEach((t, i) => {
    rows.push([t.toISOString(), ...state.series.map((s) => s[i] ?? "")].join(","));
  });
  const blob = new Blob([rows.join("\n")], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "serial-plot.csv"; a.click();
  URL.revokeObjectURL(a.href);
});
window.addEventListener("resize", draw);
draw();
