import { COPILOT_BILINGUAL_DISCLAIMER, type CopilotVisual } from './copilot-schema';
import type { Lang } from './sources';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Exports a crisp 2× HiDPI PNG summary card of a Copilot answer & its first visual,
 * always including source attribution and the bilingual non-advisory disclaimer.
 */
export async function downloadCopilotBriefPng(args: {
  question: string;
  answer: string;
  visual?: CopilotVisual;
  sourceLabel: string;
  lang: Lang;
}): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  const w = 720;
  const h = 620;
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = w * scale;
  canvas.height = h * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  ctx.scale(scale, scale);

  ctx.fillStyle = '#f7f5f0';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#e5e2dc';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(36, 36, w - 72, h - 72, 22);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#141413';
  ctx.font = '800 26px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('Zena Brief · FX Copilot', 72, 88);

  ctx.fillStyle = '#625f58';
  ctx.font = '600 13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(args.sourceLabel.slice(0, 68), 72, 114);

  // Divider
  ctx.strokeStyle = '#ebe8e1';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(72, 134);
  ctx.lineTo(w - 72, 134);
  ctx.stroke();

  // Question
  ctx.fillStyle = '#141413';
  ctx.font = '700 20px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const qLines = wrapText(ctx, args.question.slice(0, 110), w - 144, 2);
  let y = 172;
  for (const line of qLines) {
    ctx.fillText(line, 72, y);
    y += 28;
  }

  // Answer excerpt
  y += 8;
  ctx.fillStyle = '#3f3d38';
  ctx.font = '400 15px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const aLines = wrapText(ctx, args.answer.replace(/\s+/g, ' ').slice(0, 260), w - 144, 5);
  for (const line of aLines) {
    ctx.fillText(line, 72, y);
    y += 23;
  }

  // Visual preview box (simple deterministic chart/KPI bar preview)
  const visual = args.visual;
  if (visual) {
    const vy = Math.max(y + 18, 340);
    const vh = 132;
    ctx.fillStyle = '#faf8f4';
    ctx.strokeStyle = '#e5e2dc';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.roundRect(72, vy, w - 144, vh, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#141413';
    ctx.font = '700 13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    const title = 'title' in visual ? visual.title : 'Verified Metrics';
    ctx.fillText(title.slice(0, 56), 92, vy + 28);

    if (visual.type === 'kpi_strip') {
      const colW = (w - 184) / Math.min(4, visual.items.length);
      visual.items.slice(0, 4).forEach((item, idx) => {
        const ix = 92 + idx * colW;
        ctx.fillStyle = '#625f58';
        ctx.font = '600 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.fillText(item.label.slice(0, 16), ix, vy + 62);
        ctx.fillStyle = item.tone === 'risk' ? '#b91c1c' : item.tone === 'ok' ? '#15803d' : '#141413';
        ctx.font = '800 18px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.fillText(item.formatted.slice(0, 16), ix, vy + 92);
      });
    } else if (visual.type === 'line_chart' && visual.points.length >= 2) {
      const pts = visual.points;
      const vals = pts.map((p) => p.value);
      const min = Math.min(...vals);
      const max = Math.max(...vals);
      const span = Math.max(0.01, max - min);
      ctx.strokeStyle = '#c84b31';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      pts.forEach((p, idx) => {
        const px = 92 + (idx / (pts.length - 1)) * (w - 184);
        const py = vy + vh - 20 - ((p.value - min) / span) * (vh - 64);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
    } else if (visual.type === 'flow_diagram') {
      const steps = visual.steps.slice(0, 3);
      const sw = (w - 208) / steps.length;
      steps.forEach((s, idx) => {
        const sx = 92 + idx * (sw + 12);
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = s.tone === 'warn' ? '#d97706' : s.tone === 'ok' ? '#16a34a' : '#d4d0c8';
        ctx.beginPath();
        ctx.roundRect(sx, vy + 46, sw, 64, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#141413';
        ctx.font = '700 11.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.fillText(s.label.slice(0, 22), sx + 10, vy + 74);
        if (s.detail) {
          ctx.fillStyle = '#625f58';
          ctx.font = '400 10.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
          ctx.fillText(s.detail.slice(0, 26), sx + 10, vy + 94);
        }
      });
    } else if (visual.type === 'table') {
      const cols = visual.columns;
      ctx.font = '600 12px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      visual.rows.slice(0, 3).forEach((row, idx) => {
        const line = cols.map((c) => `${row[c.key] ?? '—'}`).join('   |   ');
        ctx.fillStyle = '#3f3d38';
        ctx.fillText(line.slice(0, 66), 92, vy + 58 + idx * 24);
      });
    } else if (visual.type === 'bar_chart') {
      const bars = visual.bars.slice(0, 4);
      const maxV = Math.max(1, ...bars.map((b) => b.value));
      bars.forEach((b, idx) => {
        const by = vy + 44 + idx * 20;
        const bw = (b.value / maxV) * (w - 300);
        ctx.fillStyle = '#625f58';
        ctx.font = '600 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.fillText(b.label.slice(0, 12), 92, by + 10);
        ctx.fillStyle = '#15803d';
        ctx.fillRect(175, by + 1, Math.max(4, bw), 11);
        ctx.fillStyle = '#141413';
        ctx.fillText(`${b.value}`, 183 + Math.max(4, bw), by + 10);
      });
    }
  }

  // Disclaimer footer
  ctx.fillStyle = '#6b675f';
  ctx.font = '500 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const dLines = wrapText(ctx, `${COPILOT_BILINGUAL_DISCLAIMER} · @ZenaBriefBot`, w - 144, 2);
  let dy = h - 78;
  for (const line of dLines) {
    ctx.fillText(line, 72, dy);
    dy += 16;
  }

  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        resolve(false);
        return;
      }
      triggerDownload(blob, 'zena-fx-brief.png');
      resolve(true);
    }, 'image/png');
  });
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxW) {
      line = candidate;
    } else {
      if (line) lines.push(line);
      line = word;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  return lines;
}
