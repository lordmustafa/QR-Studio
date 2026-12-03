/**
 * QR Studio Web — Form definitions, validation, and payload builders
 * (100% parity with qr_studio/payloads.py, including Arabic-Indic digits).
 */

(function (global) {
  "use strict";

  const CONTENT_TYPES = {
    url: {
      key: "url",
      fields: [{ key: "url", kind: "entry", hint: "hint_url", required: true, check: "url" }],
    },
    text: {
      key: "text",
      fields: [{ key: "text", kind: "text", required: true }],
    },
    wifi: {
      key: "wifi",
      fields: [
        { key: "ssid", kind: "entry", required: true, check: "ssid" },
        { key: "password", kind: "password", check: "wifi_password" },
        { key: "security", kind: "combo", options: ["WPA", "WEP", "nopass"], default: "WPA" },
        { key: "hidden", kind: "check", default: false },
      ],
    },
    vcard: {
      key: "vcard",
      fields: [
        { key: "first_name", kind: "entry" },
        { key: "last_name", kind: "entry" },
        { key: "organization", kind: "entry" },
        { key: "job_title", kind: "entry" },
        { key: "phone", kind: "entry", hint: "hint_phone", check: "phone" },
        { key: "email", kind: "entry", hint: "hint_email", check: "email" },
        { key: "website", kind: "entry", hint: "hint_url", check: "url" },
        { key: "address", kind: "entry" },
        { key: "note", kind: "text" },
      ],
    },
    email: {
      key: "email",
      fields: [
        { key: "email", kind: "entry", hint: "hint_email", required: true, check: "email" },
        { key: "subject", kind: "entry" },
        { key: "body", kind: "text" },
      ],
    },
    sms: {
      key: "sms",
      fields: [
        { key: "phone", kind: "entry", hint: "hint_phone", required: true, check: "phone" },
        { key: "message", kind: "text" },
      ],
    },
    phone: {
      key: "phone",
      fields: [{ key: "phone", kind: "entry", hint: "hint_phone", required: true, check: "phone" }],
    },
    whatsapp: {
      key: "whatsapp",
      fields: [
        { key: "phone", kind: "entry", hint: "hint_whatsapp", required: true, check: "whatsapp_phone" },
        { key: "message", kind: "text" },
      ],
    },
    geo: {
      key: "geo",
      fields: [
        { key: "latitude", kind: "entry", hint: "hint_lat", required: true, check: "latitude" },
        { key: "longitude", kind: "entry", hint: "hint_lon", required: true, check: "longitude" },
        { key: "maps_link", kind: "check", default: false },
      ],
    },
    event: {
      key: "event",
      fields: [
        { key: "title", kind: "entry", required: true },
        { key: "start", kind: "entry", hint: "hint_datetime", required: true, check: "datetime" },
        { key: "end", kind: "entry", hint: "hint_datetime", check: "datetime" },
        { key: "location", kind: "entry" },
        { key: "description", kind: "text" },
      ],
    },
  };

  const EMAIL_RE = /^[^@\s]+@[^@\s.]+(\.[^@\s.]+)+$/;
  const HOST_RE = /^([\p{L}\p{N}_-]+\.)+[\p{L}\p{N}_-]{2,}$/u;
  const SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.\-]*:/;
  const IPV4_RE = /^(\d{1,3}\.){3}\d{1,3}$/;

  const DIGIT_MAP = {
    "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4",
    "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
    "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4",
    "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9",
    "٫": ".", "،": ",",
  };

  function westernDigits(text) {
    return String(text || "").replace(/[٠-٩۰-۹٫،]/g, (ch) => DIGIT_MAP[ch] || ch);
  }

  function clean(values, key) {
    const v = values[key];
    return typeof v === "string" ? v.trim() : "";
  }

  function validHost(host) {
    if (!host) return false;
    if (host.toLowerCase() === "localhost") return true;
    if (IPV4_RE.test(host)) {
      return host.split(".").every((n) => Number(n) >= 0 && Number(n) <= 255);
    }
    return HOST_RE.test(host);
  }

  function normalizePhone(raw, keepPlus = true) {
    let phone = westernDigits(raw).replace(/[\s\-().]/g, "");
    if (phone.startsWith("00")) phone = "+" + phone.slice(2);
    const digits = phone.startsWith("+") ? phone.slice(1) : phone;
    if (!/^\d{5,15}$/.test(digits)) {
      throw { key: "err_phone" };
    }
    if (phone.startsWith("+") && !keepPlus) return digits;
    return phone;
  }

  function normalizeUrl(raw) {
    let url = String(raw || "").trim();
    if (!url) throw { key: "err_empty" };
    if (/\s/.test(url)) throw { key: "err_url" };
    const lower = url.toLowerCase();
    if (lower.startsWith("http://") || lower.startsWith("https://")) {
      // ok
    } else if (lower.startsWith("http:") || lower.startsWith("https:")) {
      url = "https://" + url.slice(url.indexOf(":") + 1).replace(/^\/+/, "");
    } else if (SCHEME_RE.test(url) && !/^[\w.-]+:\d/.test(url)) {
      return url;
    } else {
      url = "https://" + url;
    }
    if (url.toLowerCase().startsWith("http://") || url.toLowerCase().startsWith("https://")) {
      const rest = url.slice(url.indexOf("://") + 3);
      let host = rest.split(/[/?#]/, 1)[0];
      const atIdx = host.lastIndexOf("@");
      if (atIdx !== -1) host = host.slice(atIdx + 1);
      if (host.startsWith("[")) {
        host = host.slice(1).split("]", 1)[0];
      } else {
        host = host.replace(/:\d+$/, "");
      }
      if (!validHost(host)) throw { key: "err_url" };
    }
    return url;
  }

  function parseNumber(raw) {
    const s = westernDigits(raw).replace(",", ".").trim();
    if (!/^[+-]?\d+(\.\d+)?$/.test(s)) throw { key: "err_geo" };
    const n = Number(s);
    if (!Number.isFinite(n)) throw { key: "err_geo" };
    return n;
  }

  function icalDatetime(raw) {
    const s = westernDigits(raw).trim().replace(/\//g, "-");
    const mDateTime = /^(\d{4})-(\d{2})-(\d{2})[\sT](\d{2}):(\d{2})$/.exec(s);
    if (mDateTime) {
      const [, y, mo, d, h, mi] = mDateTime.map(Number);
      const dt = new Date(y, mo - 1, d, h, mi);
      if (dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d && dt.getHours() === h && dt.getMinutes() === mi) {
        return `${String(y).padStart(4, "0")}${String(mo).padStart(2, "0")}${String(d).padStart(2, "0")}T${String(h).padStart(2, "0")}${String(mi).padStart(2, "0")}00`;
      }
      throw { key: "err_datetime" };
    }
    const mDate = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (mDate) {
      const [, y, mo, d] = mDate.map(Number);
      const dt = new Date(y, mo - 1, d);
      if (dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d) {
        return `${String(y).padStart(4, "0")}${String(mo).padStart(2, "0")}${String(d).padStart(2, "0")}`;
      }
    }
    throw { key: "err_datetime" };
  }

  function checkValue(check, value) {
    try {
      if (check === "url") {
        normalizeUrl(value);
      } else if (check === "email") {
        if (!EMAIL_RE.test(value)) return "err_email";
      } else if (check === "phone") {
        normalizePhone(value);
      } else if (check === "whatsapp_phone") {
        const phone = normalizePhone(value);
        if (!phone.startsWith("+") && phone.startsWith("0")) return "err_whatsapp_cc";
      } else if (check === "latitude") {
        const n = parseNumber(value);
        if (n < -90 || n > 90) return "err_lat";
      } else if (check === "longitude") {
        const n = parseNumber(value);
        if (n < -180 || n > 180) return "err_lon";
      } else if (check === "datetime") {
        icalDatetime(value);
      } else if (check === "ssid") {
        if (new TextEncoder().encode(value).length > 32) return "err_ssid_long";
      }
    } catch (err) {
      if (err && err.key) {
        if (err.key === "err_geo") {
          return check === "latitude" ? "err_lat" : "err_lon";
        }
        return err.key;
      }
      return "err_type";
    }
    return null;
  }

  function wifiPasswordError(values) {
    const security = values.security || "WPA";
    const password = values.password || "";
    if (security === "nopass") return null;
    if (!password) return "err_wifi_password";
    if (security === "WPA" && (password.length < 8 || password.length > 63)) {
      return "err_wpa_length";
    }
    if (security === "WEP") {
      const isHex = /^[0-9a-fA-F]+$/.test(password);
      const len = password.length;
      if (!(len === 5 || len === 13 || (isHex && (len === 10 || len === 26)))) {
        return "err_wep_length";
      }
    }
    return null;
  }

  function fieldErrors(contentType, values) {
    const ctype = CONTENT_TYPES[contentType];
    if (!ctype) return { _root: "err_type" };
    const errors = {};
    for (const f of ctype.fields) {
      if (f.kind === "check" || f.kind === "combo") continue;
      const raw = values[f.key] || "";
      const value = f.kind === "text" ? raw : String(raw).trim();
      let error = null;
      if (f.check === "wifi_password") {
        error = wifiPasswordError(values);
      } else if (!String(value).trim()) {
        error = f.required ? "err_required" : null;
      } else if (f.check) {
        error = checkValue(f.check, value);
      }
      if (error) errors[f.key] = error;
    }

    if (
      contentType === "vcard" &&
      !clean(values, "first_name") &&
      !clean(values, "last_name") &&
      !clean(values, "organization")
    ) {
      errors.first_name = "err_name";
    }
    if (contentType === "event" && !errors.start && !errors.end && clean(values, "end")) {
      if (icalDatetime(clean(values, "end")) < icalDatetime(clean(values, "start"))) {
        errors.end = "err_event_order";
      }
    }
    return errors;
  }

  function isBlank(contentType, values) {
    const ctype = CONTENT_TYPES[contentType];
    if (!ctype) return true;
    return !ctype.fields.some(
      (f) => f.kind !== "check" && f.kind !== "combo" && typeof values[f.key] === "string" && values[f.key].trim()
    );
  }

  function escapeWifi(val) {
    return String(val || "").replace(/[\\;,:"']/g, (ch) => (ch === "'" ? "'" : "\\" + ch));
  }

  function escapeVcard(val) {
    return String(val || "")
      .replace(/\\/g, "\\\\")
      .replace(/\r\n/g, "\n")
      .replace(/\n/g, "\\n")
      .replace(/,/g, "\\,")
      .replace(/;/g, "\\;");
  }

  const BUILDERS = {
    url: (v) => normalizeUrl(clean(v, "url")),
    text: (v) => v.text || "",
    wifi: (v) => {
      const security = v.security || "WPA";
      const parts = [`T:${security}`, `S:${escapeWifi(clean(v, "ssid"))}`];
      if (security !== "nopass") parts.push(`P:${escapeWifi(v.password || "")}`);
      if (v.hidden) parts.push("H:true");
      return "WIFI:" + parts.join(";") + ";;";
    },
    vcard: (v) => {
      const first = clean(v, "first_name");
      const last = clean(v, "last_name");
      const org = clean(v, "organization");
      const fullName = [first, last].filter(Boolean).join(" ") || org;
      const lines = [
        "BEGIN:VCARD",
        "VERSION:3.0",
        `N:${escapeVcard(last)};${escapeVcard(first)};;;`,
        `FN:${escapeVcard(fullName)}`,
      ];
      if (org) lines.push(`ORG:${escapeVcard(org)}`);
      if (clean(v, "job_title")) lines.push(`TITLE:${escapeVcard(clean(v, "job_title"))}`);
      if (clean(v, "phone")) lines.push(`TEL;TYPE=CELL:${normalizePhone(clean(v, "phone"))}`);
      if (clean(v, "email")) lines.push(`EMAIL;TYPE=INTERNET:${clean(v, "email")}`);
      if (clean(v, "website")) lines.push(`URL:${normalizeUrl(clean(v, "website"))}`);
      if (clean(v, "address")) lines.push(`ADR;TYPE=WORK:;;${escapeVcard(clean(v, "address"))};;;;`);
      if (clean(v, "note")) lines.push(`NOTE:${escapeVcard(clean(v, "note"))}`);
      lines.push("END:VCARD");
      return lines.join("\n");
    },
    email: (v) => {
      const q = [];
      if (clean(v, "subject")) q.push("subject=" + encodeURIComponent(clean(v, "subject")));
      if (clean(v, "body")) q.push("body=" + encodeURIComponent(clean(v, "body")));
      return `mailto:${clean(v, "email")}` + (q.length ? "?" + q.join("&") : "");
    },
    sms: (v) => `SMSTO:${normalizePhone(clean(v, "phone"))}:${clean(v, "message")}`,
    phone: (v) => "tel:" + normalizePhone(clean(v, "phone")),
    whatsapp: (v) => {
      const phone = normalizePhone(clean(v, "phone"), false);
      const msg = clean(v, "message");
      return `https://wa.me/${phone}` + (msg ? "?text=" + encodeURIComponent(msg) : "");
    },
    geo: (v) => {
      const lat = parseNumber(clean(v, "latitude"));
      const lon = parseNumber(clean(v, "longitude"));
      return v.maps_link ? `https://maps.google.com/?q=${lat},${lon}` : `geo:${lat},${lon}`;
    },
    event: (v) => {
      const lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "BEGIN:VEVENT",
        `SUMMARY:${escapeVcard(clean(v, "title"))}`,
        `DTSTART:${icalDatetime(clean(v, "start"))}`,
      ];
      if (clean(v, "end")) lines.push(`DTEND:${icalDatetime(clean(v, "end"))}`);
      if (clean(v, "location")) lines.push(`LOCATION:${escapeVcard(clean(v, "location"))}`);
      if (clean(v, "description")) lines.push(`DESCRIPTION:${escapeVcard(clean(v, "description"))}`);
      lines.push("END:VEVENT", "END:VCALENDAR");
      return lines.join("\n");
    },
  };

  function buildPayload(contentType, values) {
    if (!BUILDERS[contentType]) throw { key: "err_type" };
    if (isBlank(contentType, values)) throw { key: "err_empty" };
    const errors = fieldErrors(contentType, values);
    const keys = Object.keys(errors);
    if (keys.length > 0) throw { key: errors[keys[0]], field: keys[0] };
    return BUILDERS[contentType](values);
  }

  const QRPayloads = { CONTENT_TYPES, fieldErrors, isBlank, buildPayload };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = QRPayloads;
  }
  global.QRPayloads = QRPayloads;
})(typeof window !== "undefined" ? window : globalThis);
