/**
 * QR Studio Web — Main UI Controller.
 * Zero network requests, zero persistent storage of user data, zero innerHTML with user input.
 */

(function () {
  "use strict";

  const { encodeQR, buildPdfFromJpeg, buildZip } = window.QRCore;
  const { CONTENT_TYPES, fieldErrors, isBlank, buildPayload } = window.QRPayloads;
  const { PRESETS, defaultStyle, effectiveEcc, checkContrast, renderToCanvas, renderToSvg } = window.QRRenderer;
  const { STRINGS, detectLang } = window.QRI18n;

  const TYPE_ICONS = {
    url: "🔗", text: "📝", wifi: "📶", vcard: "👤", email: "✉️",
    sms: "💬", phone: "📞", whatsapp: "💚", geo: "📍", event: "📅",
  };

  // In-memory state only (never written to localStorage/cookies/server)
  const state = {
    lang: detectLang(),
    theme: "", // "" = system, "light", "dark"
    tab: "create",
    contentType: "url",
    valuesByType: {},
    style: defaultStyle(),
    activePreset: "Classic",
    lastPayload: "",
    lastMatrix: null,
    cameraStream: null,
    cameraRaf: 0,
  };

  function t(key, vars) {
    const dict = STRINGS[state.lang] || STRINGS.en;
    let str = dict[key] || STRINGS.en[key] || key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        str = str.replace("{" + k + "}", String(v));
      }
    }
    return str;
  }

  const $ = (id) => document.getElementById(id);

  let toastTimer = null;
  function showToast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), 2200);
  }

  // ---------------------------------------------------------------------------
  // Language & Theme
  // ---------------------------------------------------------------------------

  function applyLanguage() {
    const isAr = state.lang === "ar";
    document.documentElement.lang = state.lang;
    document.documentElement.dir = isAr ? "rtl" : "ltr";

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      el.textContent = t(el.getAttribute("data-i18n"));
    });

    $("privacyPill").title = t("privacy_tip");
    $("optCaption").placeholder = t("caption_placeholder");
    $("batchInput").placeholder = t("batch_placeholder");

    renderTypeGrid();
    renderFormFields();
    renderPresetGrid();
    updatePreview();
  }

  function toggleTheme() {
    const isDarkNow =
      state.theme === "dark" ||
      (!state.theme && window.matchMedia("(prefers-color-scheme: dark)").matches);
    state.theme = isDarkNow ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", state.theme);
  }

  // ---------------------------------------------------------------------------
  // Tabs
  // ---------------------------------------------------------------------------

  function switchTab(tab) {
    state.tab = tab;
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      const active = btn.getAttribute("data-tab") === tab;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll(".tab-panel").forEach((panel) => {
      panel.classList.toggle("active", panel.id === "panel-" + tab);
    });
    if (tab !== "scan") stopCamera();
  }

  // ---------------------------------------------------------------------------
  // Step 1: Content Type Grid
  // ---------------------------------------------------------------------------

  function getTypeValues(typeKey) {
    if (!state.valuesByType[typeKey]) {
      const defaults = {};
      for (const f of CONTENT_TYPES[typeKey].fields) {
        defaults[f.key] = f.default !== undefined ? f.default : "";
      }
      state.valuesByType[typeKey] = defaults;
    }
    return state.valuesByType[typeKey];
  }

  function renderTypeGrid() {
    const grid = $("typeGrid");
    grid.replaceChildren();
    for (const key of Object.keys(CONTENT_TYPES)) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "type-tile" + (state.contentType === key ? " active" : "");

      const icon = document.createElement("span");
      icon.className = "tile-icon";
      icon.setAttribute("aria-hidden", "true");
      icon.textContent = TYPE_ICONS[key] || "▪";

      const label = document.createElement("span");
      label.textContent = t("type_" + key);

      btn.append(icon, label);
      btn.addEventListener("click", () => {
        state.contentType = key;
        renderTypeGrid();
        renderFormFields();
        updatePreview();
      });
      grid.appendChild(btn);
    }
  }

  // ---------------------------------------------------------------------------
  // Step 2: Dynamic Form Fields
  // ---------------------------------------------------------------------------

  function renderFormFields() {
    const container = $("formFields");
    container.replaceChildren();
    const ctype = CONTENT_TYPES[state.contentType];
    const values = getTypeValues(state.contentType);

    for (const f of ctype.fields) {
      if (f.kind === "check") {
        const label = document.createElement("label");
        label.className = "check-row";
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.checked = Boolean(values[f.key]);
        cb.addEventListener("change", () => {
          values[f.key] = cb.checked;
          updatePreview();
        });
        const span = document.createElement("span");
        span.textContent = t("f_" + f.key);
        label.append(cb, span);
        container.appendChild(label);
        continue;
      }

      const wrap = document.createElement("div");
      wrap.className = "field";

      const label = document.createElement("label");
      const inputId = "fld_" + state.contentType + "_" + f.key;
      label.htmlFor = inputId;
      label.textContent = t("f_" + f.key) + (f.required ? " *" : "");
      wrap.appendChild(label);

      let inputEl;
      if (f.kind === "combo") {
        inputEl = document.createElement("select");
        inputEl.id = inputId;
        for (const optVal of f.options) {
          const opt = document.createElement("option");
          opt.value = optVal;
          opt.textContent = optVal;
          inputEl.appendChild(opt);
        }
        inputEl.value = values[f.key] || f.default;
        inputEl.addEventListener("change", () => {
          values[f.key] = inputEl.value;
          updatePreview();
        });
        wrap.appendChild(inputEl);
      } else if (f.kind === "text") {
        inputEl = document.createElement("textarea");
        inputEl.id = inputId;
        inputEl.rows = 3;
        inputEl.value = values[f.key] || "";
        if (f.hint) inputEl.placeholder = t(f.hint);
        inputEl.addEventListener("input", () => {
          values[f.key] = inputEl.value;
          updatePreview();
        });
        wrap.appendChild(inputEl);
      } else if (f.kind === "password") {
        const row = document.createElement("div");
        row.className = "password-row";
        inputEl = document.createElement("input");
        inputEl.type = "password";
        inputEl.id = inputId;
        inputEl.autocomplete = "off";
        inputEl.value = values[f.key] || "";
        inputEl.addEventListener("input", () => {
          values[f.key] = inputEl.value;
          updatePreview();
        });

        const toggleBtn = document.createElement("button");
        toggleBtn.type = "button";
        toggleBtn.className = "btn secondary";
        toggleBtn.textContent = t("show_password");
        toggleBtn.addEventListener("click", () => {
          const isPwd = inputEl.type === "password";
          inputEl.type = isPwd ? "text" : "password";
          toggleBtn.textContent = isPwd ? t("hide_password") : t("show_password");
        });
        row.append(inputEl, toggleBtn);
        wrap.appendChild(row);
      } else {
        inputEl = document.createElement("input");
        inputEl.type = "text";
        inputEl.id = inputId;
        inputEl.autocomplete = "off";
        inputEl.value = values[f.key] || "";
        if (f.hint) inputEl.placeholder = t(f.hint);
        inputEl.addEventListener("input", () => {
          values[f.key] = inputEl.value;
          updatePreview();
        });
        wrap.appendChild(inputEl);
      }

      const errEl = document.createElement("div");
      errEl.className = "field-error hidden";
      errEl.id = "err_" + state.contentType + "_" + f.key;
      wrap.appendChild(errEl);

      container.appendChild(wrap);
    }
  }

  // ---------------------------------------------------------------------------
  // Step 3: Presets & Design Controls
  // ---------------------------------------------------------------------------

  function renderPresetGrid() {
    const grid = $("presetGrid");
    grid.replaceChildren();
    for (const name of Object.keys(PRESETS)) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "preset-btn" + (state.activePreset === name ? " active" : "");

      const swatch = document.createElement("span");
      swatch.className = "preset-swatch swatch-" + name;
      swatch.setAttribute("aria-hidden", "true");

      const lbl = document.createElement("span");
      lbl.textContent = t("preset_" + name);

      btn.append(swatch, lbl);
      btn.addEventListener("click", () => {
        Object.assign(state.style, PRESETS[name]);
        state.activePreset = name;
        syncDesignInputsFromStyle();
        renderPresetGrid();
        updatePreview();
      });
      grid.appendChild(btn);
    }
  }

  function syncDesignInputsFromStyle() {
    const s = state.style;
    $("optFillMode").value = s.fill_mode;
    $("optFg").value = s.fg;
    $("optFg2").value = s.fg2;
    $("optBg").value = s.bg;
    $("optTransparent").checked = s.transparent;
    $("optModuleStyle").value = s.module_style;
    $("optEyeFrameStyle").value = s.eye_frame_style;
    $("optEyeCenterStyle").value = s.eye_center_style;
    $("optCustomEyes").checked = s.custom_eyes;
    $("optEyeFrameColor").value = s.eye_frame_color;
    $("optEyeCenterColor").value = s.eye_center_color;
    $("optCaption").value = s.caption;
    $("optCaptionColor").value = s.caption_color;
    $("optFrame").checked = s.frame;
    $("optFrameColor").value = s.frame_color;
    $("optEcc").value = effectiveEcc(s);
    $("optEcc").disabled = Boolean(s.logo_image);
    $("optBorder").value = String(s.border);
    $("borderVal").textContent = String(s.border);
    $("fg2Wrap").classList.toggle("hidden", s.fill_mode === "solid");
    $("customEyesWrap").classList.toggle("hidden", !s.custom_eyes);
    $("optFrameColor").classList.toggle("hidden", !s.frame);
  }

  function bindDesignControls() {
    const markCustom = () => {
      state.activePreset = "";
      renderPresetGrid();
    };

    $("optFillMode").addEventListener("change", (e) => {
      state.style.fill_mode = e.target.value;
      $("fg2Wrap").classList.toggle("hidden", state.style.fill_mode === "solid");
      markCustom();
      updatePreview();
    });
    $("optFg").addEventListener("input", (e) => { state.style.fg = e.target.value; markCustom(); updatePreview(); });
    $("optFg2").addEventListener("input", (e) => { state.style.fg2 = e.target.value; markCustom(); updatePreview(); });
    $("optBg").addEventListener("input", (e) => { state.style.bg = e.target.value; markCustom(); updatePreview(); });
    $("optTransparent").addEventListener("change", (e) => { state.style.transparent = e.target.checked; updatePreview(); });

    $("optModuleStyle").addEventListener("change", (e) => { state.style.module_style = e.target.value; markCustom(); updatePreview(); });
    $("optEyeFrameStyle").addEventListener("change", (e) => { state.style.eye_frame_style = e.target.value; markCustom(); updatePreview(); });
    $("optEyeCenterStyle").addEventListener("change", (e) => { state.style.eye_center_style = e.target.value; markCustom(); updatePreview(); });

    $("optCustomEyes").addEventListener("change", (e) => {
      state.style.custom_eyes = e.target.checked;
      $("customEyesWrap").classList.toggle("hidden", !e.target.checked);
      markCustom();
      updatePreview();
    });
    $("optEyeFrameColor").addEventListener("input", (e) => { state.style.eye_frame_color = e.target.value; updatePreview(); });
    $("optEyeCenterColor").addEventListener("input", (e) => { state.style.eye_center_color = e.target.value; updatePreview(); });

    $("optCaption").addEventListener("input", (e) => { state.style.caption = e.target.value; updatePreview(); });
    $("optCaptionColor").addEventListener("input", (e) => { state.style.caption_color = e.target.value; updatePreview(); });
    $("optFrame").addEventListener("change", (e) => {
      state.style.frame = e.target.checked;
      $("optFrameColor").classList.toggle("hidden", !e.target.checked);
      updatePreview();
    });
    $("optFrameColor").addEventListener("input", (e) => { state.style.frame_color = e.target.value; updatePreview(); });

    $("optEcc").addEventListener("change", (e) => { state.style.error_correction = e.target.value; updatePreview(); });
    $("optBorder").addEventListener("input", (e) => {
      state.style.border = Number(e.target.value);
      $("borderVal").textContent = String(state.style.border);
      updatePreview();
    });

    // Logo upload (100% in browser memory via FileReader)
    $("optLogoFile").addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || "");
        const img = new Image();
        img.onload = () => {
          state.style.logo_data_url = dataUrl;
          state.style.logo_image = img;
          $("logoOptions").classList.remove("hidden");
          $("btnRemoveLogo").classList.remove("hidden");
          syncDesignInputsFromStyle();
          updatePreview();
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    });

    $("btnRemoveLogo").addEventListener("click", () => {
      state.style.logo_data_url = "";
      state.style.logo_image = null;
      $("optLogoFile").value = "";
      $("logoOptions").classList.add("hidden");
      $("btnRemoveLogo").classList.add("hidden");
      syncDesignInputsFromStyle();
      updatePreview();
    });

    $("optLogoScale").addEventListener("input", (e) => {
      const pct = Number(e.target.value);
      state.style.logo_scale = pct / 100;
      $("logoScaleVal").textContent = pct + "%";
      updatePreview();
    });
    $("optLogoPlate").addEventListener("change", (e) => {
      state.style.logo_background = e.target.checked;
      updatePreview();
    });
  }

  // ---------------------------------------------------------------------------
  // Live Preview & Validation
  // ---------------------------------------------------------------------------

  function clearFieldErrors() {
    document.querySelectorAll(".field-error").forEach((el) => {
      el.textContent = "";
      el.classList.add("hidden");
    });
    document.querySelectorAll(".invalid").forEach((el) => el.classList.remove("invalid"));
  }

  function setActionsEnabled(enabled) {
    $("btnDownload").disabled = !enabled;
    $("btnCopyImg").disabled = !enabled;
    $("btnCopyText").disabled = !enabled;
  }

  function updatePreview() {
    clearFieldErrors();
    const values = getTypeValues(state.contentType);
    const canvas = $("qrCanvas");
    const emptyEl = $("previewEmpty");
    const statusEl = $("statusBar");
    const metaEl = $("metaInfo");

    if (isBlank(state.contentType, values)) {
      state.lastPayload = "";
      state.lastMatrix = null;
      canvas.classList.add("hidden");
      emptyEl.textContent = t("err_empty");
      emptyEl.classList.remove("hidden");
      statusEl.classList.add("hidden");
      metaEl.classList.add("hidden");
      setActionsEnabled(false);
      return;
    }

    const errors = fieldErrors(state.contentType, values);
    const errKeys = Object.keys(errors);
    if (errKeys.length > 0) {
      for (const k of errKeys) {
        const errDiv = $("err_" + state.contentType + "_" + k);
        const inp = $("fld_" + state.contentType + "_" + k);
        if (errDiv) {
          errDiv.textContent = t(errors[k]);
          errDiv.classList.remove("hidden");
        }
        if (inp) inp.classList.add("invalid");
      }
      state.lastPayload = "";
      state.lastMatrix = null;
      canvas.classList.add("hidden");
      emptyEl.textContent = t("fix_fields");
      emptyEl.classList.remove("hidden");
      statusEl.classList.add("hidden");
      metaEl.classList.add("hidden");
      setActionsEnabled(false);
      return;
    }

    try {
      const payload = buildPayload(state.contentType, values);
      const ecc = effectiveEcc(state.style);
      const matrix = encodeQR(payload, ecc);
      state.lastPayload = payload;
      state.lastMatrix = matrix;

      renderToCanvas(canvas, matrix, state.style, 720);
      canvas.classList.remove("hidden");
      emptyEl.classList.add("hidden");

      const contrast = checkContrast(state.style);
      statusEl.classList.remove("hidden", "ok", "warn", "err");
      if (contrast.inverted) {
        statusEl.classList.add("warn");
        statusEl.textContent = t("status_inverted");
      } else if (contrast.lowContrast) {
        statusEl.classList.add("warn");
        statusEl.textContent = t("status_low_contrast");
      } else {
        statusEl.classList.add("ok");
        statusEl.textContent = t("status_ready");
      }

      metaEl.textContent = t("meta_info", {
        ver: matrix.version,
        ecc: matrix.ecc,
        bytes: matrix.byteLength,
      });
      metaEl.classList.remove("hidden");
      setActionsEnabled(true);
    } catch (err) {
      state.lastPayload = "";
      state.lastMatrix = null;
      canvas.classList.add("hidden");
      emptyEl.classList.remove("hidden");
      emptyEl.textContent = err && err.message === "QR_TOO_LONG" ? t("err_too_long") : t("fix_fields");
      statusEl.classList.add("hidden");
      metaEl.classList.add("hidden");
      setActionsEnabled(false);
    }
  }

  // ---------------------------------------------------------------------------
  // Exports (PNG, SVG, PDF, JPG, WEBP) + Clipboard
  // ---------------------------------------------------------------------------

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function canvasToBlob(canvas, mime, quality) {
    return new Promise((resolve) => canvas.toBlob(resolve, mime, quality));
  }

  async function downloadCurrent() {
    if (!state.lastMatrix) return;
    const fmt = $("optFormat").value;
    const size = Number($("optSize").value) || 1024;
    const filename = `qr-studio-${state.contentType}.${fmt}`;

    if (fmt === "svg") {
      const svg = renderToSvg(state.lastMatrix, state.style, size);
      triggerDownload(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }), filename);
      showToast(t("downloaded"));
      return;
    }

    const offscreen = document.createElement("canvas");
    const exportStyle = Object.assign({}, state.style);
    if (fmt === "jpg" || fmt === "pdf") exportStyle.transparent = false;
    renderToCanvas(offscreen, state.lastMatrix, exportStyle, size);

    if (fmt === "pdf") {
      const jpgBlob = await canvasToBlob(offscreen, "image/jpeg", 0.95);
      const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
      const pdfBytes = buildPdfFromJpeg(jpgBytes, offscreen.width, offscreen.height);
      triggerDownload(new Blob([pdfBytes], { type: "application/pdf" }), filename);
      showToast(t("downloaded"));
      return;
    }

    const mime = fmt === "jpg" ? "image/jpeg" : fmt === "webp" ? "image/webp" : "image/png";
    const blob = await canvasToBlob(offscreen, mime, 0.95);
    triggerDownload(blob, filename);
    showToast(t("downloaded"));
  }

  async function copyImage() {
    if (!state.lastMatrix) return;
    if (!navigator.clipboard || typeof window.ClipboardItem === "undefined") {
      showToast(t("copy_unsupported"));
      return;
    }
    const offscreen = document.createElement("canvas");
    renderToCanvas(offscreen, state.lastMatrix, state.style, 1024);
    const blob = await canvasToBlob(offscreen, "image/png");
    try {
      await navigator.clipboard.write([new window.ClipboardItem({ "image/png": blob })]);
      showToast(t("copied"));
    } catch {
      showToast(t("copy_unsupported"));
    }
  }

  async function copyText() {
    if (!state.lastPayload) return;
    await navigator.clipboard.writeText(state.lastPayload);
    showToast(t("copied"));
  }

  // ---------------------------------------------------------------------------
  // Batch Mode (Client-side ZIP)
  // ---------------------------------------------------------------------------

  function bindBatch() {
    $("batchFile").addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const text = String(reader.result || "");
        const lines = text
          .split(/\r?\n/)
          .map((l) => l.split(",")[0].replace(/^"|"$/g, "").trim())
          .filter(Boolean);
        $("batchInput").value = lines.join("\n");
      };
      reader.readAsText(file);
    });

    $("btnBatchRun").addEventListener("click", async () => {
      const rawLines = $("batchInput")
        .value.split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      const status = $("batchStatus");

      if (rawLines.length === 0) {
        status.textContent = t("batch_empty");
        return;
      }
      if (rawLines.length > 200) {
        status.textContent = t("batch_limit");
        return;
      }

      const fmt = $("batchFormat").value;
      const ecc = effectiveEcc(state.style);
      const files = [];
      const enc = new TextEncoder();
      const offscreen = document.createElement("canvas");

      for (let i = 0; i < rawLines.length; i++) {
        const line = rawLines[i];
        const matrix = encodeQR(line, ecc);
        const safeSlug = line.replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 24) || "code";
        const name = `${String(i + 1).padStart(3, "0")}_${safeSlug}.${fmt}`;

        if (fmt === "svg") {
          const svg = renderToSvg(matrix, state.style, 1024);
          files.push({ name, data: enc.encode(svg) });
        } else {
          renderToCanvas(offscreen, matrix, state.style, 1024);
          const blob = await canvasToBlob(offscreen, "image/png");
          files.push({ name, data: new Uint8Array(await blob.arrayBuffer()) });
        }
      }

      const zipBytes = buildZip(files);
      triggerDownload(new Blob([zipBytes], { type: "application/zip" }), "qr-studio-batch.zip");
      status.textContent = t("batch_done", { count: files.length });
    });
  }

  // ---------------------------------------------------------------------------
  // Scanner Mode (Local BarcodeDetector API)
  // ---------------------------------------------------------------------------

  function showScanResult(text) {
    $("scanResultText").textContent = text;
    $("scanResultBox").classList.remove("hidden");
    const openBtn = $("btnScanOpen");
    const isSafeHttp = /^https?:\/\//i.test(text.trim());
    openBtn.classList.toggle("hidden", !isSafeHttp);
    if (isSafeHttp) openBtn.href = text.trim();
  }

  async function decodeImageSource(source) {
    const status = $("scanStatus");
    if (typeof window.BarcodeDetector === "undefined") {
      status.textContent = t("scan_unsupported");
      return;
    }
    try {
      const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
      const codes = await detector.detect(source);
      if (codes.length > 0 && codes[0].rawValue) {
        status.textContent = "";
        showScanResult(codes[0].rawValue);
      } else {
        status.textContent = t("scan_none");
      }
    } catch {
      status.textContent = t("scan_none");
    }
  }

  function stopCamera() {
    if (state.cameraRaf) cancelAnimationFrame(state.cameraRaf);
    state.cameraRaf = 0;
    if (state.cameraStream) {
      state.cameraStream.getTracks().forEach((tr) => tr.stop());
      state.cameraStream = null;
    }
    $("scanVideo").classList.add("hidden");
    $("btnCameraStop").classList.add("hidden");
    $("btnCamera").classList.remove("hidden");
  }

  function bindScan() {
    $("scanFile").addEventListener("change", async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const bmp = await createImageBitmap(file);
      await decodeImageSource(bmp);
    });

    // Allow Ctrl+V / Cmd+V pasting an image on the Scan tab
    window.addEventListener("paste", async (e) => {
      if (state.tab !== "scan") return;
      const items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            const bmp = await createImageBitmap(file);
            await decodeImageSource(bmp);
            break;
          }
        }
      }
    });

    $("btnCamera").addEventListener("click", async () => {
      const status = $("scanStatus");
      if (typeof window.BarcodeDetector === "undefined") {
        status.textContent = t("scan_unsupported");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
          audio: false,
        });
        state.cameraStream = stream;
        const video = $("scanVideo");
        video.srcObject = stream;
        video.classList.remove("hidden");
        $("btnCamera").classList.add("hidden");
        $("btnCameraStop").classList.remove("hidden");
        status.textContent = "";

        const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
        const tick = async () => {
          if (!state.cameraStream) return;
          if (video.readyState >= 2) {
            try {
              const codes = await detector.detect(video);
              if (codes.length > 0 && codes[0].rawValue) {
                showScanResult(codes[0].rawValue);
                stopCamera();
                return;
              }
            } catch {
              // keep scanning
            }
          }
          state.cameraRaf = requestAnimationFrame(tick);
        };
        state.cameraRaf = requestAnimationFrame(tick);
      } catch {
        status.textContent = t("scan_camera_err");
      }
    });

    $("btnCameraStop").addEventListener("click", stopCamera);

    $("btnScanCopy").addEventListener("click", async () => {
      const txt = $("scanResultText").textContent;
      if (!txt) return;
      await navigator.clipboard.writeText(txt);
      showToast(t("copied"));
    });

    $("btnScanEdit").addEventListener("click", () => {
      const txt = $("scanResultText").textContent;
      if (!txt) return;
      const isUrl = /^https?:\/\//i.test(txt.trim());
      state.contentType = isUrl ? "url" : "text";
      const vals = getTypeValues(state.contentType);
      vals[isUrl ? "url" : "text"] = txt;
      switchTab("create");
      renderTypeGrid();
      renderFormFields();
      updatePreview();
    });
  }

  // ---------------------------------------------------------------------------
  // Init
  // ---------------------------------------------------------------------------

  function init() {
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.getAttribute("data-tab")));
    });

    $("langBtn").addEventListener("click", () => {
      state.lang = state.lang === "ar" ? "en" : "ar";
      applyLanguage();
    });

    $("themeBtn").addEventListener("click", toggleTheme);
    $("btnDownload").addEventListener("click", downloadCurrent);
    $("btnCopyImg").addEventListener("click", copyImage);
    $("btnCopyText").addEventListener("click", copyText);

    // Ctrl+S / Cmd+S downloads the QR code
    window.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s" && state.tab === "create" && state.lastMatrix) {
        e.preventDefault();
        downloadCurrent();
      }
    });

    bindDesignControls();
    bindBatch();
    bindScan();
    syncDesignInputsFromStyle();
    applyLanguage();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
