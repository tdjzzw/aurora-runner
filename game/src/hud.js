// Canvas-2D HUD overlay drawn above the WebGL scene: title card, instruments, guidance and end screens.
import { TAU, clamp, RUNWAY } from './config.js';

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

export function createHud(canvas) {
  const ctx = canvas.getContext('2d');
  let W = 1, H = 1, DPR = 1;

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  function panel(x, y, w, h, r = 10, alpha = 0.55) {
    ctx.save();
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, `rgba(12,24,44,${alpha + 0.08})`);
    g.addColorStop(1, `rgba(5,12,26,${alpha})`);
    ctx.fillStyle = g;
    ctx.strokeStyle = 'rgba(160,220,255,0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
    ctx.stroke();
    // faint top highlight
    const hg = ctx.createLinearGradient(x, y, x + w, y);
    hg.addColorStop(0, 'rgba(255,255,255,0)');
    hg.addColorStop(0.5, 'rgba(255,255,255,0.16)');
    hg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = hg;
    ctx.beginPath();
    ctx.moveTo(x + r, y + 0.5);
    ctx.lineTo(x + w - r, y + 0.5);
    ctx.stroke();
    ctx.restore();
  }

  function pillText(text, x, y, font, color, padX = 12, padY = 7) {
    ctx.save();
    ctx.font = font;
    const w = ctx.measureText(text).width + padX * 2;
    const h = parseInt(font.match(/(\d+)px/)?.[1] || '16', 10) + padY * 2;
    ctx.fillStyle = 'rgba(5,12,26,0.55)';
    ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2); ctx.fill();
    ctx.fillStyle = color;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 1);
    ctx.restore();
  }

  function drawCompass(S) {
    const cx = W / 2, top = 14, w = 390, h = 46;
    panel(cx - w / 2, top, w, h, 10, 0.55);
    let hdg = Math.round((S.heading * 180 / Math.PI) % 360);
    if (hdg < 0) hdg += 360;
    ctx.save();
    ctx.beginPath(); ctx.rect(cx - w / 2 + 8, top + 2, w - 16, h - 4); ctx.clip();
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.font = `700 13px ${FONT}`;
    for (let v0 = Math.floor((hdg - 62) / 5) * 5; v0 <= hdg + 62; v0 += 5) {
      const v = ((v0 % 360) + 360) % 360;
      const d = v0 - hdg, x = cx + d * 3.05;
      const major = v % 30 === 0;
      ctx.fillStyle = d === 0 ? '#ffd34d' : major ? 'rgba(235,245,255,0.95)' : 'rgba(200,224,245,0.62)';
      if (major) {
        const lab = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[v] || String(v / 10).padStart(2, '0');
        ctx.fillText(lab, x, top + 24);
      }
      ctx.fillRect(x - (major ? 1 : 0.6), top + 32, major ? 2 : 1.2, major ? 8 : 5);
    }
    ctx.restore();
    // centre marker
    ctx.fillStyle = '#ffd34d';
    ctx.beginPath(); ctx.moveTo(cx - 6, top + h + 7); ctx.lineTo(cx + 6, top + h + 7); ctx.lineTo(cx, top + h - 1); ctx.closePath(); ctx.fill();
    ctx.font = `700 10px ${FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(200,228,250,0.75)';
    ctx.fillText('HDG ' + String(hdg).padStart(3, '0') + '°', cx, top + h + 22);
  }

  function drawTape(x, y, label, val, unit, step, minVal = -Infinity) {
    const w = 92, h = 192;
    panel(x, y, w, h, 10, 0.55);
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.font = `700 10px ${FONT}`; ctx.fillStyle = 'rgba(190,225,255,0.9)';
    ctx.fillText(label, x + w / 2, y + 20);
    ctx.beginPath(); ctx.rect(x + 4, y + 28, w - 8, 126); ctx.clip();
    ctx.font = `600 12px ${FONT}`;
    const base = Math.round(val / step) * step;
    for (let i = -4; i <= 4; i++) {
      const v = base + i * step, ty = y + 92 - i * 19;
      if (v < minVal) continue;
      const major = i === 0;
      ctx.fillStyle = major ? '#ffd34d' : 'rgba(220,240,255,0.66)';
      ctx.fillText(String(v), x + w / 2, ty + 4);
      if (!major) {
        ctx.fillStyle = 'rgba(190,225,255,0.35)';
        ctx.fillRect(x + 6, ty + 1, 6, 1);
        ctx.fillRect(x + w - 12, ty + 1, 6, 1);
      }
    }
    ctx.restore();
    // value box
    const bx = x + 8, by = y + 78, bw = w - 16, bh = 30;
    ctx.fillStyle = 'rgba(5,14,30,0.94)';
    ctx.strokeStyle = 'rgba(255,211,77,0.85)';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 5); ctx.fill(); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd34d'; ctx.font = `800 19px ${FONT}`;
    ctx.fillText(String(val), x + w / 2, by + bh / 2 + 1);
    ctx.font = `700 9.5px ${FONT}`; ctx.fillStyle = 'rgba(190,225,255,0.82)';
    ctx.fillText(unit, x + w / 2, y + h - 13);
  }

  function drawAttitude(S) {
    const px = 20, py = H - 174, pw = 208, ph = 154;
    panel(px, py, pw, ph, 10, 0.55);
    const cx = px + 66, cy = py + 78, r = 50;
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.clip();
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate(-S.roll); ctx.translate(0, S.pitch * 110);
    // sky
    const sky = ctx.createLinearGradient(0, -r * 1.6, 0, 0);
    sky.addColorStop(0, '#1c4e8f'); sky.addColorStop(1, '#4b8cc9');
    ctx.fillStyle = sky; ctx.fillRect(-r * 1.7, -r * 1.7, r * 3.4, r * 1.7);
    // ground
    const gnd = ctx.createLinearGradient(0, 0, 0, r * 1.6);
    gnd.addColorStop(0, '#8a633c'); gnd.addColorStop(1, '#4a3220');
    ctx.fillStyle = gnd; ctx.fillRect(-r * 1.7, 0, r * 3.4, r * 1.7);
    ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(-r * 1.7, 0); ctx.lineTo(r * 1.7, 0); ctx.stroke();
    // pitch ladder
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.2;
    for (const p of [-0.28, 0.28]) {
      const y = p * 110;
      ctx.beginPath(); ctx.moveTo(-16, y); ctx.lineTo(16, y); ctx.stroke();
    }
    ctx.restore();
    // bank scale ticks
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.2;
    for (const a of [-0.9, -0.45, 0, 0.45, 0.9]) {
      const ang = -Math.PI / 2 + a;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * (r - 6), cy + Math.sin(ang) * (r - 6));
      ctx.lineTo(cx + Math.cos(ang) * (r - 1), cy + Math.sin(ang) * (r - 1));
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(200,235,255,0.75)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.stroke();
    // fixed aircraft symbol
    ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 28, cy); ctx.lineTo(cx - 9, cy); ctx.lineTo(cx, cy + 6);
    ctx.lineTo(cx + 9, cy); ctx.lineTo(cx + 28, cy); ctx.stroke();
    ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.arc(cx, cy, 2.2, 0, TAU); ctx.fill();

    // throttle
    const tx = px + 148, ty = py + 30, tw = 26, th = 96;
    ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(190,225,255,0.9)'; ctx.font = `700 10px ${FONT}`;
    ctx.fillText('THR', tx + tw / 2, ty - 8);
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    ctx.beginPath(); ctx.roundRect(tx, ty, tw, th, 5); ctx.fill();
    const fh = S.throttle * th;
    const tg = ctx.createLinearGradient(0, ty + th, 0, ty);
    tg.addColorStop(0, '#35d07f'); tg.addColorStop(0.7, '#ffd34d'); tg.addColorStop(1, '#ff7a4d');
    ctx.fillStyle = tg;
    ctx.beginPath(); ctx.roundRect(tx, ty + th - fh, tw, fh, 5); ctx.fill();
    ctx.strokeStyle = 'rgba(190,225,255,0.4)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(tx, ty, tw, th, 5); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = `800 12px ${FONT}`;
    ctx.fillText(Math.round(S.throttle * 100) + '%', tx + tw / 2, ty + th + 16);
    ctx.fillStyle = 'rgba(190,225,255,0.7)'; ctx.font = `700 9px ${FONT}`;
    ctx.fillText('THROTTLE', tx + tw / 2, ty + th + 30);
  }

  function drawMission(S) {
    const x = 20, y = 14, w = 252, h = 114;
    panel(x, y, w, h, 10, 0.58);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = S.final ? '#ffd34d' : '#ffe9b8';
    ctx.font = `800 14px ${FONT}`;
    ctx.fillText(S.final ? 'FINAL — LAND AT FJORDHAVEN' : 'RINGS  ' + S.ring + ' / 8', x + 14, y + 27);
    // ring pips
    for (let i = 0; i < 8; i++) {
      const px = x + 19 + i * 18, py = y + 41;
      ctx.beginPath(); ctx.arc(px, py, 4.6, 0, TAU);
      if (i < S.ring) { ctx.fillStyle = '#ffd34d'; ctx.fill(); }
      else if (i === S.ring && !S.final) { ctx.fillStyle = 'rgba(255,211,77,0.25)'; ctx.fill(); ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 1.6; ctx.stroke(); }
      else { ctx.strokeStyle = 'rgba(190,225,255,0.35)'; ctx.lineWidth = 1.2; ctx.stroke(); }
    }
    const mm = String(Math.floor(S.time / 60)).padStart(2, '0'), ss = String(Math.floor(S.time % 60)).padStart(2, '0');
    ctx.fillStyle = 'rgba(228,242,255,0.94)'; ctx.font = `600 13px ${FONT}`;
    ctx.fillText('Time  ' + mm + ':' + ss + '     Score  ' + S.score, x + 14, y + 66);
    ctx.fillStyle = 'rgba(190,225,255,0.9)'; ctx.font = `700 10px ${FONT}`;
    ctx.fillText('HULL', x + 14, y + 92);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath(); ctx.roundRect(x + 58, y + 82, 176, 9, 4.5); ctx.fill();
    ctx.fillStyle = S.hull > 45 ? '#35d07f' : '#ff7a4d';
    ctx.beginPath(); ctx.roundRect(x + 58, y + 82, Math.max(4, 176 * S.hull / 100), 9, 4.5); ctx.fill();
  }

  function drawGuidance(info) {
    const g = info.guide;
    if (!g) return;
    if (g.onScreen) {
      const pulse = 1 + 0.08 * Math.sin(info.time * 5);
      ctx.save();
      ctx.strokeStyle = 'rgba(255,211,77,0.95)'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(g.x, g.y, 19 * pulse, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,211,77,0.35)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(g.x, g.y, 27 * pulse, 0, TAU); ctx.stroke();
      ctx.restore();
      pillText(g.dist + ' m', g.x, g.y + 44, `800 13px ${FONT}`, '#ffe9b8', 9, 5);
    } else {
      const ax = g.ax, ay = g.ay, ang = g.angle;
      ctx.save();
      ctx.translate(ax, ay); ctx.rotate(ang);
      ctx.fillStyle = '#ffd34d';
      ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 6;
      ctx.beginPath(); ctx.moveTo(0, -19); ctx.lineTo(13, 12); ctx.lineTo(0, 4); ctx.lineTo(-13, 12); ctx.closePath(); ctx.fill();
      ctx.restore();
      pillText(g.dist + ' m', ax, ay + 34, `800 13px ${FONT}`, '#ffe9b8', 9, 5);
    }
  }

  function drawTitle(S, time) {
    // soft top vignette for legibility
    const g = ctx.createLinearGradient(0, 0, 0, 310);
    g.addColorStop(0, 'rgba(4,9,24,0.58)');
    g.addColorStop(0.55, 'rgba(4,9,24,0.24)');
    g.addColorStop(1, 'rgba(4,9,24,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, 310);
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#aef2c8'; ctx.font = `700 14px ${FONT}`;
    ctx.fillText('✦   POLAR DAWN  ·  MAIL RUN No. 8   ✦', W / 2, 62);
    const ts = Math.min(78, W * 0.06);
    ctx.save();
    ctx.font = `900 ${ts}px ${FONT}`;
    ctx.shadowColor = 'rgba(64,255,170,0.45)'; ctx.shadowBlur = 24;
    ctx.fillStyle = '#fdf6e3';
    ctx.fillText('AURORA RUNNER', W / 2, 132);
    ctx.restore();
    ctx.font = `600 17px ${FONT}`; ctx.fillStyle = '#ffe2b0';
    ctx.fillText('Thread eight golden rings over the fjord — then land at Fjordhaven', W / 2, 170);
    // divider
    const lg = ctx.createLinearGradient(W / 2 - 180, 0, W / 2 + 180, 0);
    lg.addColorStop(0, 'rgba(255,211,77,0)'); lg.addColorStop(0.5, 'rgba(255,211,77,0.7)'); lg.addColorStop(1, 'rgba(255,211,77,0)');
    ctx.fillStyle = lg; ctx.fillRect(W / 2 - 180, 188, 360, 1.2);

    // controls card bottom-left
    const cw = Math.min(372, W - 72), ch = 142, cx0 = 36, cy0 = H - ch - 28;
    panel(cx0, cy0, cw, ch, 12, 0.62);
    ctx.textAlign = 'left'; ctx.fillStyle = '#ffd34d'; ctx.font = `800 11px ${FONT}`;
    ctx.fillText('FLIGHT CONTROLS', cx0 + 20, cy0 + 24);
    const lines = [
      '← → / A D  bank      ↑ ↓ / W S  pitch',
      'Shift / Ctrl  throttle      Space  boost',
      'Mouse steers  ·  P pause  ·  M mute',
    ];
    ctx.font = `600 13px ${FONT}`; ctx.fillStyle = 'rgba(230,244,255,0.94)';
    lines.forEach((ln, i) => ctx.fillText(ln, cx0 + 20, cy0 + 48 + i * 22));
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd34d'; ctx.font = `800 16px ${FONT}`;
    if ((time % 1.4) < 1.08) ctx.fillText('Press ENTER or click to fly', cx0 + cw / 2, cy0 + ch - 15);
    // small tag top-right
    ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(230,244,255,0.72)'; ctx.font = `600 11px ${FONT}`;
    ctx.fillText('FJORDHAVEN  ·  RWY 36  ·  DAWN', W - 28, 34);
  }

  function drawEnd(S, time) {
    ctx.fillStyle = 'rgba(4,9,22,0.46)'; ctx.fillRect(0, 0, W, H);
    const cw = Math.min(640, W - 64), ch = 300, cx = W / 2 - cw / 2, cy = H * 0.5 - ch / 2;
    panel(cx, cy, cw, ch, 16, 0.74);
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    const landed = S.mode === 'landed';
    ctx.save();
    ctx.font = `900 44px ${FONT}`;
    ctx.fillStyle = landed ? '#aef2c8' : '#ffb09a';
    ctx.shadowColor = landed ? 'rgba(64,255,170,0.35)' : 'rgba(255,90,70,0.35)'; ctx.shadowBlur = 18;
    ctx.fillText(landed ? 'MAIL DELIVERED' : 'DOWN IN THE FJORD', W / 2, cy + 82);
    ctx.restore();
    ctx.font = `600 16px ${FONT}`; ctx.fillStyle = '#fdf6e3';
    if (landed) {
      const mm = String(Math.floor(S.time / 60)).padStart(2, '0'), ss = String(Math.floor(S.time % 60)).padStart(2, '0');
      ctx.fillText('Eight rings, one dawn, wheels down at Fjordhaven in ' + mm + ':' + ss, W / 2, cy + 122);
    } else {
      ctx.fillText('The mail is soggy, but dawn comes again tomorrow.', W / 2, cy + 122);
    }
    const lg = ctx.createLinearGradient(W / 2 - 190, 0, W / 2 + 190, 0);
    lg.addColorStop(0, 'rgba(255,211,77,0)'); lg.addColorStop(0.5, 'rgba(255,211,77,0.65)'); lg.addColorStop(1, 'rgba(255,211,77,0)');
    ctx.fillStyle = lg; ctx.fillRect(W / 2 - 190, cy + 144, 380, 1.2);
    ctx.fillStyle = '#ffd34d'; ctx.font = `800 28px ${FONT}`;
    ctx.fillText('Score  ' + S.score, W / 2, cy + 186);
    ctx.fillStyle = 'rgba(228,242,255,0.9)'; ctx.font = `600 14px ${FONT}`;
    ctx.fillText(landed ? 'Rings 8 / 8   ·   Hull ' + S.hull + '%' : 'Rings ' + S.ring + ' / 8   ·   Hull ' + S.hull + '%', W / 2, cy + 214);
    ctx.fillStyle = '#fff'; ctx.font = `700 17px ${FONT}`;
    if ((time % 1.4) < 1.08) ctx.fillText('Press R or click to fly again', W / 2, cy + 262);
  }

  return {
    resize,
    draw(S, info) {
      ctx.clearRect(0, 0, W, H);
      // subtle photographic vignette
      const vg = ctx.createRadialGradient(W / 2, H * 0.5, Math.min(W, H) * 0.34, W / 2, H * 0.5, Math.max(W, H) * 0.72);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(2,6,16,0.34)');
      ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
      if (S.mode === 'title') { drawTitle(S, S.t); return; }
      drawCompass(S);
      const knots = Math.round(S.speed * 1.944);
      const feet = Math.round(Math.max(S.pos.y - 6, 0) * 3.281 / 10) * 10;
      drawTape(20, H * 0.30, 'SPEED', knots, 'KNOTS', 20, 0);
      drawTape(W - 112, H * 0.30, 'ALTITUDE', feet, 'FEET', 200, 0);
      drawMission(S);
      drawAttitude(S);
      if (S.mode === 'fly') {
        drawGuidance(info);
        if (S.final) {
          pillText('FINAL APPROACH — slow below 160 kt, wings level', W / 2, 96, `800 16px ${FONT}`, '#ffe9b8', 18, 8);
        }
        if (S.msgT > 0) {
          ctx.save();
          ctx.globalAlpha = clamp(S.msgT, 0, 1);
          pillText(S.msg, W / 2, H * 0.21, `700 18px ${FONT}`, '#fff4dc', 20, 9);
          ctx.restore();
        }
      }
      if (S.mode === 'landed' || S.mode === 'crashed') drawEnd(S, S.t);
      if (S.paused) {
        ctx.fillStyle = 'rgba(4,9,22,0.46)'; ctx.fillRect(0, 0, W, H);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#fff'; ctx.font = `800 34px ${FONT}`;
        ctx.fillText('PAUSED', W / 2, H / 2 - 10);
        ctx.fillStyle = 'rgba(228,242,255,0.85)'; ctx.font = `600 15px ${FONT}`;
        ctx.fillText('P to resume', W / 2, H / 2 + 26);
      }
    },
  };
}
