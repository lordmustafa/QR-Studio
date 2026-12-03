/**
 * QR Studio Web — Canvas 2D & true-vector SVG renderer.
 * Supports 6 presets, 5 fill modes, 7 module shapes, 4 eye shapes,
 * custom eye colors, logo with white plate, caption, frame, and WCAG contrast check.
 */

(function (global) {
  "use strict";

  const PRESETS = {
    Classic: {
      fg: "#000000", fg2: "#2563eb", bg: "#ffffff", fill_mode: "solid",
      module_style: "square", eye_frame_style: "square", eye_center_style: "square",
      custom_eyes: false, eye_frame_color: "#000000", eye_center_color: "#000000",
    },
    Ocean: {
      fg: "#1d4ed8", fg2: "#0891b2", bg: "#ffffff", fill_mode: "diagonal",
      module_style: "rounded", eye_frame_style: "rounded", eye_center_style: "rounded",
      custom_eyes: false, eye_frame_color: "#1d4ed8", eye_center_color: "#0891b2",
    },
    Sunset: {
      fg: "#e11d48", fg2: "#d97706", bg: "#ffffff", fill_mode: "linear_v",
      module_style: "circle", eye_frame_style: "rounded", eye_center_style: "circle",
      custom_eyes: false, eye_frame_color: "#e11d48", eye_center_color: "#d97706",
    },
    Forest: {
      fg: "#065f46", fg2: "#65a30d", bg: "#ffffff", fill_mode: "radial",
      module_style: "gapped", eye_frame_style: "leaf", eye_center_style: "leaf",
      custom_eyes: false, eye_frame_color: "#065f46", eye_center_color: "#65a30d",
    },
    Royal: {
      fg: "#4c1d95", fg2: "#be185d", bg: "#ffffff", fill_mode: "linear_h",
      module_style: "rounded", eye_frame_style: "circle", eye_center_style: "circle",
      custom_eyes: true, eye_frame_color: "#be185d", eye_center_color: "#4c1d95",
    },
    Ink: {
      fg: "#111827", fg2: "#111827", bg: "#fefce8", fill_mode: "solid",
      module_style: "vbars", eye_frame_style: "rounded", eye_center_style: "square",
      custom_eyes: true, eye_frame_color: "#111827", eye_center_color: "#a16207",
    },
  };

  function defaultStyle() {
    return {
      error_correction: "M",
      size: 1024,
      border: 4,
      module_style: "square",
      eye_frame_style: "square",
      eye_center_style: "square",
      fill_mode: "solid",
      fg: "#000000",
      fg2: "#2563eb",
      bg: "#ffffff",
      transparent: false,
      custom_eyes: false,
      eye_frame_color: "#000000",
      eye_center_color: "#000000",
      logo_data_url: "",
      logo_image: null,
      logo_scale: 0.22,
      logo_background: true,
      caption: "",
      caption_color: "#000000",
      frame: false,
      frame_color: "#111827",
    };
  }

  function effectiveEcc(style) {
    return style.logo_image || style.logo_data_url ? "H" : style.error_correction || "M";
  }

  function hexToRgb(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || "").trim());
    if (!m) return [0, 0, 0];
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function relativeLuminance(hex) {
    const [r, g, b] = hexToRgb(hex).map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function contrastRatio(c1, c2) {
    const l1 = relativeLuminance(c1);
    const l2 = relativeLuminance(c2);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  function checkContrast(style) {
    const bg = style.transparent ? "#ffffff" : style.bg;
    const ratio1 = contrastRatio(style.fg, bg);
    const ratio2 = style.fill_mode === "solid" ? ratio1 : contrastRatio(style.fg2, bg);
    const minRatio = Math.min(ratio1, ratio2);
    const inverted = relativeLuminance(style.fg) > relativeLuminance(bg);
    return { ratio: minRatio, lowContrast: minRatio < 3.0, inverted };
  }

  function isEye(r, c, n) {
    return (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
  }

  function eyeOrigins(n) {
    return [
      [0, 0],
      [0, n - 7],
      [n - 7, 0],
    ];
  }

  // ---------------------------------------------------------------------------
  // Canvas 2D Helpers
  // ---------------------------------------------------------------------------

  function roundedRectPath(ctx, x, y, w, h, radii) {
    let tl, tr, br, bl;
    if (typeof radii === "number") {
      tl = tr = br = bl = Math.min(radii, w / 2, h / 2);
    } else {
      [tl, tr, br, bl] = radii.map((r) => Math.min(r, w / 2, h / 2));
    }
    ctx.moveTo(x + tl, y);
    ctx.lineTo(x + w - tr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + tr);
    ctx.lineTo(x + w, y + h - br);
    ctx.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
    ctx.lineTo(x + bl, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - bl);
    ctx.lineTo(x, y + tl);
    ctx.quadraticCurveTo(x, y, x + tl, y);
    ctx.closePath();
  }

  function makeCanvasFill(ctx, style, x0, y0, size) {
    if (style.fill_mode === "solid") return style.fg;
    let grad;
    if (style.fill_mode === "linear_h") {
      grad = ctx.createLinearGradient(x0, y0, x0 + size, y0);
    } else if (style.fill_mode === "linear_v") {
      grad = ctx.createLinearGradient(x0, y0, x0, y0 + size);
    } else if (style.fill_mode === "diagonal") {
      grad = ctx.createLinearGradient(x0, y0, x0 + size, y0 + size);
    } else {
      const cx = x0 + size / 2;
      const cy = y0 + size / 2;
      grad = ctx.createRadialGradient(cx, cy, size * 0.05, cx, cy, size * 0.72);
    }
    grad.addColorStop(0, style.fg);
    grad.addColorStop(1, style.fg2);
    return grad;
  }

  function drawEyeShapeCanvas(ctx, x, y, w, shape, isRing, strokeWidth) {
    ctx.beginPath();
    if (shape === "circle") {
      const cx = x + w / 2;
      const cy = y + w / 2;
      if (isRing) {
        ctx.arc(cx, cy, w / 2, 0, Math.PI * 2, false);
        ctx.arc(cx, cy, w / 2 - strokeWidth, 0, Math.PI * 2, true);
      } else {
        ctx.arc(cx, cy, w / 2, 0, Math.PI * 2, false);
      }
      ctx.fill("evenodd");
      return;
    }

    const rOuter = shape === "rounded" ? w * 0.28 : shape === "leaf" ? [w * 0.42, w * 0.08, w * 0.42, w * 0.08] : 0;
    const rInner = shape === "rounded" ? Math.max(0, (w - 2 * strokeWidth) * 0.22)
      : shape === "leaf" ? [(w - 2 * strokeWidth) * 0.36, (w - 2 * strokeWidth) * 0.06, (w - 2 * strokeWidth) * 0.36, (w - 2 * strokeWidth) * 0.06]
      : 0;

    if (isRing) {
      roundedRectPath(ctx, x, y, w, w, rOuter);
      const iw = w - 2 * strokeWidth;
      const ix = x + strokeWidth;
      const iy = y + strokeWidth;
      // Draw inner cutout in reverse direction using evenodd
      roundedRectPath(ctx, ix, iy, iw, iw, rInner);
      ctx.fill("evenodd");
    } else {
      roundedRectPath(ctx, x, y, w, w, rOuter);
      ctx.fill();
    }
  }

  /**
   * Compute layout geometry for QR + optional frame + optional caption.
   */
  function computeLayout(sizePx, style) {
    const hasCaption = Boolean((style.caption || "").trim());
    const hasFrame = Boolean(style.frame);
    const framePad = hasFrame ? Math.round(sizePx * 0.055) : 0;
    const captionH = hasCaption ? Math.round(sizePx * 0.13) : 0;
    const width = sizePx + framePad * 2;
    const height = sizePx + framePad * 2 + captionH;
    return { width, height, qrX: framePad, qrY: framePad, qrSize: sizePx, framePad, captionH, hasCaption, hasFrame };
  }

  /**
   * Render QR matrix to a Canvas element.
   */
  function renderToCanvas(canvas, matrix, style, targetSize) {
    const sizePx = targetSize || style.size || 1024;
    const layout = computeLayout(sizePx, style);
    canvas.width = layout.width;
    canvas.height = layout.height;

    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, layout.width, layout.height);

    // Background / Frame
    if (layout.hasFrame) {
      ctx.fillStyle = style.frame_color;
      ctx.beginPath();
      roundedRectPath(ctx, 0, 0, layout.width, layout.height, Math.round(sizePx * 0.06));
      ctx.fill();

      // Inner card behind QR
      const innerR = Math.round(sizePx * 0.035);
      ctx.fillStyle = style.transparent ? "#ffffff" : style.bg;
      ctx.beginPath();
      roundedRectPath(ctx, layout.qrX, layout.qrY, layout.qrSize, layout.qrSize, innerR);
      ctx.fill();
    } else if (!style.transparent) {
      ctx.fillStyle = style.bg;
      ctx.fillRect(0, 0, layout.width, layout.height);
    }

    const n = matrix.modules.length;
    const border = Math.max(0, Math.min(10, Number(style.border) || 0));
    const totalModules = n + border * 2;
    const cell = layout.qrSize / totalModules;
    const offX = layout.qrX + border * cell;
    const offY = layout.qrY + border * cell;

    // Logo clearance zone (skip data modules under logo if plate is enabled)
    const hasLogo = Boolean(style.logo_image);
    const logoFrac = hasLogo ? Math.max(0.05, Math.min(0.30, Number(style.logo_scale) || 0.22)) : 0;
    const logoBoxPx = hasLogo ? (n * cell) * logoFrac : 0;
    const platePad = hasLogo && style.logo_background ? logoBoxPx * 0.14 : 0;
    const clearHalf = (logoBoxPx / 2) + platePad;
    const centerX = offX + (n * cell) / 2;
    const centerY = offY + (n * cell) / 2;

    function underLogo(r, c) {
      if (!hasLogo || !style.logo_background) return false;
      const mx = offX + (c + 0.5) * cell;
      const my = offY + (r + 0.5) * cell;
      return Math.abs(mx - centerX) < clearHalf && Math.abs(my - centerY) < clearHalf;
    }

    const fillStyle = makeCanvasFill(ctx, style, offX, offY, n * cell);
    ctx.fillStyle = fillStyle;

    const m = matrix.modules;
    const mStyle = style.module_style || "square";

    function isDarkData(r, c) {
      return r >= 0 && r < n && c >= 0 && c < n && m[r][c] && !isEye(r, c, n) && !underLogo(r, c);
    }

    // Draw data modules
    if (mStyle === "vbars" || mStyle === "hbars") {
      const g = cell * 0.11;
      const rad = (cell - 2 * g) / 2;
      const vertical = mStyle === "vbars";
      for (let line = 0; line < n; line++) {
        let pos = 0;
        while (pos < n) {
          const r = vertical ? pos : line;
          const c = vertical ? line : pos;
          if (!isDarkData(r, c)) {
            pos++;
            continue;
          }
          const start = pos;
          while (pos < n && isDarkData(vertical ? pos : line, vertical ? line : pos)) pos++;
          const len = pos - start;
          ctx.beginPath();
          if (vertical) {
            roundedRectPath(ctx, offX + line * cell + g, offY + start * cell + g, cell - 2 * g, len * cell - 2 * g, rad);
          } else {
            roundedRectPath(ctx, offX + start * cell + g, offY + line * cell + g, len * cell - 2 * g, cell - 2 * g, rad);
          }
          ctx.fill();
        }
      }
    } else {
      const gap = cell * 0.12;
      const dotGap = cell * 0.06;
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          if (!isDarkData(r, c)) continue;
          const x = offX + c * cell;
          const y = offY + r * cell;
          if (mStyle === "square") {
            ctx.fillRect(x, y, cell + 0.35, cell + 0.35);
          } else if (mStyle === "gapped") {
            ctx.fillRect(x + gap, y + gap, cell - 2 * gap, cell - 2 * gap);
          } else if (mStyle === "rounded") {
            ctx.beginPath();
            roundedRectPath(ctx, x + dotGap, y + dotGap, cell - 2 * dotGap, cell - 2 * dotGap, cell * 0.32);
            ctx.fill();
          } else if (mStyle === "circle") {
            ctx.beginPath();
            ctx.arc(x + cell / 2, y + cell / 2, (cell - 2 * dotGap) / 2, 0, Math.PI * 2);
            ctx.fill();
          } else if (mStyle === "diamond") {
            const cx = x + cell / 2;
            const cy = y + cell / 2;
            const half = (cell - 2 * dotGap) / 2;
            ctx.beginPath();
            ctx.moveTo(cx, cy - half);
            ctx.lineTo(cx + half, cy);
            ctx.lineTo(cx, cy + half);
            ctx.lineTo(cx - half, cy);
            ctx.closePath();
            ctx.fill();
          }
        }
      }
    }

    // Draw finder patterns ("eyes")
    const frameFill = style.custom_eyes ? style.eye_frame_color : fillStyle;
    const centerFill = style.custom_eyes ? style.eye_center_color : fillStyle;
    for (const [er, ec] of eyeOrigins(n)) {
      const ex = offX + ec * cell;
      const ey = offY + er * cell;
      ctx.fillStyle = frameFill;
      drawEyeShapeCanvas(ctx, ex, ey, 7 * cell, style.eye_frame_style || "square", true, cell);
      ctx.fillStyle = centerFill;
      drawEyeShapeCanvas(ctx, ex + 2 * cell, ey + 2 * cell, 3 * cell, style.eye_center_style || "square", false, cell);
    }

    // Draw logo
    if (hasLogo && style.logo_image) {
      const lx = centerX - logoBoxPx / 2;
      const ly = centerY - logoBoxPx / 2;
      if (style.logo_background) {
        ctx.fillStyle = style.transparent ? "#ffffff" : style.bg;
        ctx.beginPath();
        roundedRectPath(
          ctx,
          lx - platePad,
          ly - platePad,
          logoBoxPx + platePad * 2,
          logoBoxPx + platePad * 2,
          logoBoxPx * 0.18
        );
        ctx.fill();
      }
      // Fit image preserving aspect ratio
      const img = style.logo_image;
      const ratio = Math.min(logoBoxPx / img.width, logoBoxPx / img.height);
      const dw = img.width * ratio;
      const dh = img.height * ratio;
      ctx.drawImage(img, centerX - dw / 2, centerY - dh / 2, dw, dh);
    }

    // Draw caption
    if (layout.hasCaption) {
      const text = style.caption.trim();
      const fontSize = Math.round(sizePx * 0.062);
      ctx.fillStyle = layout.hasFrame ? "#ffffff" : style.caption_color;
      ctx.font = `700 ${fontSize}px system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans Arabic", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const cy = layout.qrY + layout.qrSize + (layout.height - (layout.qrY + layout.qrSize)) / 2;
      ctx.fillText(text, layout.width / 2, cy, layout.width - sizePx * 0.1);
    }

    return layout;
  }

  // ---------------------------------------------------------------------------
  // True Vector SVG Generator
  // ---------------------------------------------------------------------------

  function escXml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  function svgRoundedRectPath(x, y, w, h, radii) {
    let tl, tr, br, bl;
    if (typeof radii === "number") {
      tl = tr = br = bl = Math.min(radii, w / 2, h / 2);
    } else {
      [tl, tr, br, bl] = radii.map((r) => Math.min(r, w / 2, h / 2));
    }
    const f = (v) => Number(v.toFixed(2));
    return (
      `M${f(x + tl)},${f(y)} H${f(x + w - tr)} Q${f(x + w)},${f(y)} ${f(x + w)},${f(y + tr)} ` +
      `V${f(y + h - br)} Q${f(x + w)},${f(y + h)} ${f(x + w - br)},${f(y + h)} ` +
      `H${f(x + bl)} Q${f(x)},${f(y + h)} ${f(x)},${f(y + h - bl)} ` +
      `V${f(y + tl)} Q${f(x)},${f(y)} ${f(x + tl)},${f(y)} Z`
    );
  }

  function svgEyeElement(x, y, w, shape, isRing, strokeWidth, fillAttr) {
    const f = (v) => Number(v.toFixed(2));
    if (shape === "circle") {
      const cx = f(x + w / 2);
      const cy = f(y + w / 2);
      if (isRing) {
        const r = f((w - strokeWidth) / 2);
        return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${fillAttr}" stroke-width="${f(strokeWidth)}"/>`;
      }
      return `<circle cx="${cx}" cy="${cy}" r="${f(w / 2)}" fill="${fillAttr}"/>`;
    }

    const rOuter = shape === "rounded" ? w * 0.28 : shape === "leaf" ? [w * 0.42, w * 0.08, w * 0.42, w * 0.08] : 0;
    const rInner = shape === "rounded" ? Math.max(0, (w - 2 * strokeWidth) * 0.22)
      : shape === "leaf" ? [(w - 2 * strokeWidth) * 0.36, (w - 2 * strokeWidth) * 0.06, (w - 2 * strokeWidth) * 0.36, (w - 2 * strokeWidth) * 0.06]
      : 0;

    if (isRing) {
      const outer = svgRoundedRectPath(x, y, w, w, rOuter);
      const inner = svgRoundedRectPath(x + strokeWidth, y + strokeWidth, w - 2 * strokeWidth, w - 2 * strokeWidth, rInner);
      return `<path d="${outer} ${inner}" fill="${fillAttr}" fill-rule="evenodd"/>`;
    }
    return `<path d="${svgRoundedRectPath(x, y, w, w, rOuter)}" fill="${fillAttr}"/>`;
  }

  function renderToSvg(matrix, style, targetSize) {
    const sizePx = targetSize || style.size || 1024;
    const layout = computeLayout(sizePx, style);
    const f = (v) => Number(v.toFixed(2));

    const n = matrix.modules.length;
    const border = Math.max(0, Math.min(10, Number(style.border) || 0));
    const totalModules = n + border * 2;
    const cell = layout.qrSize / totalModules;
    const offX = layout.qrX + border * cell;
    const offY = layout.qrY + border * cell;

    const defs = [];
    let fillAttr = escXml(style.fg);
    if (style.fill_mode !== "solid") {
      if (style.fill_mode === "radial") {
        defs.push(
          `<radialGradient id="qrGrad" cx="50%" cy="50%" r="65%"><stop offset="0%" stop-color="${escXml(style.fg)}"/><stop offset="100%" stop-color="${escXml(style.fg2)}"/></radialGradient>`
        );
      } else {
        const coords =
          style.fill_mode === "linear_h" ? 'x1="0%" y1="0%" x2="100%" y2="0%"'
          : style.fill_mode === "linear_v" ? 'x1="0%" y1="0%" x2="0%" y2="100%"'
          : 'x1="0%" y1="0%" x2="100%" y2="100%"';
        defs.push(
          `<linearGradient id="qrGrad" ${coords}><stop offset="0%" stop-color="${escXml(style.fg)}"/><stop offset="100%" stop-color="${escXml(style.fg2)}"/></linearGradient>`
        );
      }
      fillAttr = "url(#qrGrad)";
    }

    const parts = [];
    parts.push(
      `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${layout.width} ${layout.height}" width="${layout.width}" height="${layout.height}">`
    );
    if (defs.length) parts.push(`<defs>${defs.join("")}</defs>`);

    // Background / Frame
    if (layout.hasFrame) {
      parts.push(
        `<rect width="${layout.width}" height="${layout.height}" rx="${f(sizePx * 0.06)}" fill="${escXml(style.frame_color)}"/>`
      );
      parts.push(
        `<rect x="${layout.qrX}" y="${layout.qrY}" width="${layout.qrSize}" height="${layout.qrSize}" rx="${f(sizePx * 0.035)}" fill="${escXml(style.transparent ? "#ffffff" : style.bg)}"/>`
      );
    } else if (!style.transparent) {
      parts.push(`<rect width="${layout.width}" height="${layout.height}" fill="${escXml(style.bg)}"/>`);
    }

    const hasLogo = Boolean(style.logo_data_url);
    const logoFrac = hasLogo ? Math.max(0.05, Math.min(0.30, Number(style.logo_scale) || 0.22)) : 0;
    const logoBoxPx = hasLogo ? (n * cell) * logoFrac : 0;
    const platePad = hasLogo && style.logo_background ? logoBoxPx * 0.14 : 0;
    const clearHalf = logoBoxPx / 2 + platePad;
    const centerX = offX + (n * cell) / 2;
    const centerY = offY + (n * cell) / 2;

    function underLogo(r, c) {
      if (!hasLogo || !style.logo_background) return false;
      const mx = offX + (c + 0.5) * cell;
      const my = offY + (r + 0.5) * cell;
      return Math.abs(mx - centerX) < clearHalf && Math.abs(my - centerY) < clearHalf;
    }

    const m = matrix.modules;
    const mStyle = style.module_style || "square";
    function isDarkData(r, c) {
      return r >= 0 && r < n && c >= 0 && c < n && m[r][c] && !isEye(r, c, n) && !underLogo(r, c);
    }

    const pathD = [];
    if (mStyle === "vbars" || mStyle === "hbars") {
      const g = cell * 0.11;
      const rad = (cell - 2 * g) / 2;
      const vertical = mStyle === "vbars";
      for (let line = 0; line < n; line++) {
        let pos = 0;
        while (pos < n) {
          if (!isDarkData(vertical ? pos : line, vertical ? line : pos)) {
            pos++;
            continue;
          }
          const start = pos;
          while (pos < n && isDarkData(vertical ? pos : line, vertical ? line : pos)) pos++;
          const len = pos - start;
          if (vertical) {
            pathD.push(svgRoundedRectPath(offX + line * cell + g, offY + start * cell + g, cell - 2 * g, len * cell - 2 * g, rad));
          } else {
            pathD.push(svgRoundedRectPath(offX + start * cell + g, offY + line * cell + g, len * cell - 2 * g, cell - 2 * g, rad));
          }
        }
      }
    } else {
      const gap = cell * 0.12;
      const dotGap = cell * 0.06;
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          if (!isDarkData(r, c)) continue;
          const x = offX + c * cell;
          const y = offY + r * cell;
          if (mStyle === "square") {
            pathD.push(`M${f(x)},${f(y)}h${f(cell + 0.2)}v${f(cell + 0.2)}h${f(-(cell + 0.2))}Z`);
          } else if (mStyle === "gapped") {
            const s = cell - 2 * gap;
            pathD.push(`M${f(x + gap)},${f(y + gap)}h${f(s)}v${f(s)}h${f(-s)}Z`);
          } else if (mStyle === "rounded") {
            pathD.push(svgRoundedRectPath(x + dotGap, y + dotGap, cell - 2 * dotGap, cell - 2 * dotGap, cell * 0.32));
          } else if (mStyle === "circle") {
            const cx = f(x + cell / 2);
            const cy = f(y + cell / 2);
            const rad = f((cell - 2 * dotGap) / 2);
            pathD.push(`M${f(cx - rad)},${cy}a${rad},${rad} 0 1,0 ${f(rad * 2)},0a${rad},${rad} 0 1,0 ${f(-rad * 2)},0`);
          } else if (mStyle === "diamond") {
            const cx = f(x + cell / 2);
            const cy = f(y + cell / 2);
            const half = f((cell - 2 * dotGap) / 2);
            pathD.push(`M${cx},${f(cy - half)}L${f(cx + half)},${cy}L${cx},${f(cy + half)}L${f(cx - half)},${cy}Z`);
          }
        }
      }
    }
    if (pathD.length) {
      parts.push(`<path d="${pathD.join(" ")}" fill="${fillAttr}"/>`);
    }

    // Eyes
    const frameFill = style.custom_eyes ? escXml(style.eye_frame_color) : fillAttr;
    const centerFill = style.custom_eyes ? escXml(style.eye_center_color) : fillAttr;
    for (const [er, ec] of eyeOrigins(n)) {
      const ex = offX + ec * cell;
      const ey = offY + er * cell;
      parts.push(svgEyeElement(ex, ey, 7 * cell, style.eye_frame_style || "square", true, cell, frameFill));
      parts.push(svgEyeElement(ex + 2 * cell, ey + 2 * cell, 3 * cell, style.eye_center_style || "square", false, cell, centerFill));
    }

    // Embedded logo
    if (hasLogo) {
      const lx = centerX - logoBoxPx / 2;
      const ly = centerY - logoBoxPx / 2;
      if (style.logo_background) {
        parts.push(
          `<rect x="${f(lx - platePad)}" y="${f(ly - platePad)}" width="${f(logoBoxPx + platePad * 2)}" height="${f(logoBoxPx + platePad * 2)}" rx="${f(logoBoxPx * 0.18)}" fill="${escXml(style.transparent ? "#ffffff" : style.bg)}"/>`
        );
      }
      parts.push(
        `<image href="${escXml(style.logo_data_url)}" x="${f(lx)}" y="${f(ly)}" width="${f(logoBoxPx)}" height="${f(logoBoxPx)}" preserveAspectRatio="xMidYMid meet"/>`
      );
    }

    // Caption
    if (layout.hasCaption) {
      const fontSize = Math.round(sizePx * 0.062);
      const cy = layout.qrY + layout.qrSize + (layout.height - (layout.qrY + layout.qrSize)) / 2;
      const col = layout.hasFrame ? "#ffffff" : style.caption_color;
      parts.push(
        `<text x="${f(layout.width / 2)}" y="${f(cy)}" fill="${escXml(col)}" font-family="system-ui, -apple-system, Segoe UI, Roboto, Noto Sans Arabic, sans-serif" font-weight="700" font-size="${fontSize}" text-anchor="middle" dominant-baseline="central">${escXml(style.caption.trim())}</text>`
      );
    }

    parts.push("</svg>");
    return parts.join("\n");
  }

  const QRRenderer = { PRESETS, defaultStyle, effectiveEcc, checkContrast, renderToCanvas, renderToSvg };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = QRRenderer;
  }
  global.QRRenderer = QRRenderer;
})(typeof window !== "undefined" ? window : globalThis);
