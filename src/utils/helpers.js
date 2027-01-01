import { DEFAULT_BRAND_NAME, DEFAULT_SETTINGS, UPD_TPL, CDN_SRI } from "../data/ncert.js";

// ---------- Dates & Formatting ----------
export function getTodayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function shiftDaysISO(delta) {
  const d = new Date();
  d.setDate(d.getDate() + delta);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function getCurrentMonthKey() {
  return getTodayISO().slice(0, 7);
}

export function shiftMonth(monthKey, delta) {
  const [y, m] = (monthKey || getCurrentMonthKey()).split("-").map(Number);
  const d = new Date(y, (m || 1) - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function formatMonthLabel(monthKey) {
  if (!monthKey || monthKey.length < 7) return monthKey || "";
  const [y, m] = monthKey.split("-").map(Number);
  const d = new Date(y, (m || 1) - 1, 1);
  return d.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
}

export function formatShortMonth(monthKey) {
  if (!monthKey || monthKey.length < 7) return monthKey || "";
  const [y, m] = monthKey.split("-").map(Number);
  const d = new Date(y, (m || 1) - 1, 1);
  return d.toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
}

export function formatDate(iso) {
  if (!iso || iso.length < 10) return iso || "—";
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatMoney(amount, currency = "₹") {
  const num = Number(amount) || 0;
  const abs = Math.abs(num);
  const fmt = abs.toLocaleString("en-IN", { maximumFractionDigits: 0 });
  return `${num < 0 ? "-" : ""}${currency}${fmt}`;
}

export function genId(prefix = "id") {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}${rand}`;
}

export function genReceiptNo(monthKey = getCurrentMonthKey()) {
  const ym = (monthKey || getCurrentMonthKey()).replace("-", "").slice(0, 6);
  const arr = new Uint8Array(3);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < 3; i++) arr[i] = Math.floor(Math.random() * 256);
  }
  const hex = Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
  return `REC-${ym}-${hex}`;
}

export function getInitials(name = "?") {
  const parts = String(name || "?").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function getGreeting(name = "") {
  const hr = new Date().getHours();
  const part = hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Good evening";
  const first = String(name || "").trim().split(/\s+/)[0];
  return first ? `${part}, ${first}` : part;
}

export function daysUntilBirthday(dob) {
  if (!dob || dob.length < 10) return 999;
  const parts = dob.slice(0, 10).split("-").map(Number);
  const m = parts[1];
  const d = parts[2];
  if (!m || !d) return 999;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let next = new Date(now.getFullYear(), m - 1, d);
  if (next < today) next = new Date(now.getFullYear() + 1, m - 1, d);
  return Math.round((next - today) / 86400000);
}

// ---------- Fee Calculation Engine (Exact Start Date & Cash-Basis Collection) ----------
export function addMonthsClamped(isoDate, months = 1) {
  if (!isoDate || isoDate.length < 10) return getTodayISO();
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return getTodayISO();
  const targetMonth = new Date(y, m - 1 + months, 1);
  const lastDay = new Date(targetMonth.getFullYear(), targetMonth.getMonth() + 1, 0).getDate();
  const day = Math.min(d, lastDay);
  return `${targetMonth.getFullYear()}-${String(targetMonth.getMonth() + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function computeFeeStartDate(joinDate, feeStart = "same", customDate = "") {
  const base = joinDate && joinDate.length >= 10 ? joinDate.slice(0, 10) : getTodayISO();
  if (feeStart === "custom" && customDate && /^\d{4}-\d{2}-\d{2}$/.test(customDate)) {
    return customDate;
  }
  if (feeStart === "after1month") {
    return addMonthsClamped(base, 1);
  }
  if (feeStart === "next") {
    const nextYm = shiftMonth(base.slice(0, 7), 1);
    return `${nextYm}-01`;
  }
  return base;
}

export function getStudentFeeStartDate(student) {
  if (student?.feeStartDate && /^\d{4}-\d{2}-\d{2}$/.test(student.feeStartDate)) {
    return student.feeStartDate;
  }
  return computeFeeStartDate(student?.joinDate || getTodayISO(), student?.feeStart || "same");
}

export function getCollectedMonthKey(payment) {
  if (payment?.date && /^\d{4}-\d{2}-\d{2}$/.test(payment.date)) {
    return payment.date.slice(0, 7);
  }
  return payment?.monthKey || getCurrentMonthKey();
}

export function getEffFee(student) {
  const base = Math.max(0, Number(student?.monthlyFee) || 0);
  const disc = Math.max(0, Number(student?.discount) || 0);
  return Math.max(0, base - disc);
}

export function isStudentBillableInMonth(student, monthKey) {
  if (!student || student.status === "left") return false;
  const startDate = getStudentFeeStartDate(student);
  return monthKey >= startDate.slice(0, 7);
}

export function getFeePaymentForMonth(payments, studentId, monthKey) {
  // Match by billing cycle monthKey first, else advance covering that month, else collected month
  const exact = payments.find((p) => p.studentId === studentId && p.monthKey === monthKey);
  if (exact) return exact;
  const adv = payments.find(
    (p) =>
      p.studentId === studentId &&
      p.isAdvance &&
      p.advanceStartDate &&
      p.advanceStartDate.slice(0, 7) === monthKey
  );
  if (adv) return adv;
  return payments.find((p) => p.studentId === studentId && getCollectedMonthKey(p) === monthKey) || null;
}

export function getFeeStatus(student, payment, monthKey, defaultDueDay = 5) {
  const effFee = getEffFee(student);
  const startDate = getStudentFeeStartDate(student);
  const billable = isStudentBillableInMonth(student, monthKey);
  const paidAmt = Math.max(0, Number(payment?.amount) || 0);
  const lateFee = Math.max(0, Number(payment?.lateFee) || 0);
  const expected = billable ? effFee + lateFee : lateFee;
  const today = getTodayISO();
  const nowMonth = today.slice(0, 7);
  const todayDay = Number(today.slice(8, 10));
  const startMonth = startDate.slice(0, 7);
  const startDay = Number(startDate.slice(8, 10)) || 5;
  const dueDay = monthKey === startMonth
    ? startDay
    : Math.min(31, Math.max(1, Number(student?.dueDay) || startDay || Number(defaultDueDay) || 5));

  if (paidAmt > 0 && (payment?.isAdvance || monthKey > nowMonth)) {
    const advLabel = payment?.advanceStartDate ? `Adv · ${formatDate(payment.advanceStartDate)}` : "Advance";
    return {
      code: "advance",
      label: advLabel,
      expected: billable ? expected : paidAmt,
      paid: paidAmt,
      lateFee,
      balance: billable ? Math.max(0, expected - paidAmt) : 0,
      billable,
      startDate,
      dueDay,
      collectedMonth: getCollectedMonthKey(payment),
    };
  }
  if (!billable) {
    if (paidAmt > 0) {
      return {
        code: "advance",
        label: "Advance",
        expected: paidAmt,
        paid: paidAmt,
        lateFee,
        balance: 0,
        billable,
        startDate,
        dueDay,
        collectedMonth: getCollectedMonthKey(payment),
      };
    }
    return {
      code: "new",
      label: `Starts ${formatDate(startDate).replace(/ \d{4}$/, "")}`,
      expected: 0,
      paid: 0,
      lateFee: 0,
      balance: 0,
      billable,
      startDate,
      dueDay,
      collectedMonth: null,
    };
  }
  if (expected > 0 && paidAmt >= expected) {
    return {
      code: "paid",
      label: "Paid",
      expected,
      paid: paidAmt,
      lateFee,
      balance: 0,
      billable,
      startDate,
      dueDay,
      collectedMonth: getCollectedMonthKey(payment),
    };
  }
  if (paidAmt > 0 && paidAmt < expected) {
    return {
      code: "partial",
      label: "Partial",
      expected,
      paid: paidAmt,
      lateFee,
      balance: Math.max(0, expected - paidAmt),
      billable,
      startDate,
      dueDay,
      collectedMonth: getCollectedMonthKey(payment),
    };
  }
  if (monthKey < nowMonth || (monthKey === nowMonth && todayDay > dueDay)) {
    return {
      code: "overdue",
      label: "Overdue",
      expected,
      paid: 0,
      lateFee,
      balance: expected,
      billable,
      startDate,
      dueDay,
      collectedMonth: null,
    };
  }
  return {
    code: "pending",
    label: monthKey === startMonth && todayDay < dueDay ? `Due ${dueDay}` : "Pending",
    expected,
    paid: 0,
    lateFee,
    balance: expected,
    billable,
    startDate,
    dueDay,
    collectedMonth: null,
  };
}

export function computeMonthlyFeeStats(students, payments, monthKey, defaultDueDay = 5) {
  let expected = 0;
  let pending = 0;
  let paidCount = 0;
  let overdueCount = 0;
  let partialCount = 0;
  let activeBillable = 0;
  const rows = [];

  // Cash-basis collected total: ALWAYS sum payments whose payment.date falls in monthKey!
  // Example: joined 24 Nov -> fee starts 24 Dec -> paid 1 Jan -> counted in January collection!
  // Example: advance fee collected on 28 Dec covering from 5 Jan -> counted in December collection!
  const collectedPayments = payments.filter((p) => getCollectedMonthKey(p) === monthKey);
  const collected = collectedPayments.reduce((sum, p) => sum + Math.max(0, Number(p.amount) || 0), 0);

  for (const s of students) {
    if (s.status === "left") continue;
    const pay = getFeePaymentForMonth(payments, s.id, monthKey);
    const st = getFeeStatus(s, pay, monthKey, defaultDueDay);
    if (st.billable) {
      activeBillable += 1;
      expected += st.expected;
    }
    pending += st.balance;
    if (st.code === "paid" || st.code === "advance") paidCount += 1;
    if (st.code === "overdue") overdueCount += 1;
    if (st.code === "partial") partialCount += 1;
    rows.push({ student: s, payment: pay, status: st });
  }

  const pct = expected > 0 ? Math.min(100, Math.round((collected / expected) * 100)) : collected > 0 ? 100 : 0;
  return { expected, collected, collectedCount: collectedPayments.length, pending, paidCount, overdueCount, partialCount, activeBillable, pct, rows };
}

// ---------- Attendance, Homework & Test Stats ----------
export function getStudentAttendanceStats(attendanceDocs, studentId, monthPrefix = "") {
  let present = 0;
  let late = 0;
  let absent = 0;
  let holiday = 0;
  for (const doc of attendanceDocs) {
    if (monthPrefix && !(doc.date || "").startsWith(monthPrefix)) continue;
    const status = doc.records?.[studentId];
    if (status === "P") present += 1;
    else if (status === "L") late += 1;
    else if (status === "A") absent += 1;
    else if (status === "H") holiday += 1;
  }
  const total = present + late + absent;
  const pct = total > 0 ? Math.round(((present + late) / total) * 100) : 0;
  return { present, late, absent, holiday, total, pct };
}

export function getHomeworkStreak(homeworkDocs, studentId) {
  const sorted = [...homeworkDocs]
    .filter((d) => d.records?.[studentId])
    .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  let streak = 0;
  for (const d of sorted) {
    if (d.records[studentId] === "D") streak += 1;
    else break;
  }
  return streak;
}

export function getStudentTestResults(tests, studentId) {
  const out = [];
  for (const t of tests) {
    const raw = t.scores?.[studentId];
    if (raw === undefined || raw === null || raw === "") continue;
    const score = Number(raw);
    const max = Math.max(1, Number(t.maxMarks) || 100);
    if (Number.isNaN(score)) continue;
    out.push({
      testId: t.id,
      title: t.title,
      subject: t.subject || "General",
      date: t.date || "",
      score,
      max,
      pct: Math.round((score / max) * 100),
    });
  }
  return out.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
}

// ---------- WhatsApp & Messaging ----------
export function cleanPhone(raw, countryCode = "91") {
  const digits = String(raw || "").replace(/\D+/g, "");
  if (!digits) return "";
  if (digits.length === 10) return `${String(countryCode || "91").replace(/\D+/g, "")}${digits}`;
  return digits;
}

export function buildWaUrl(phone, text, countryCode = "91") {
  const num = cleanPhone(phone, countryCode);
  const enc = encodeURIComponent(text || "");
  return num ? `https://wa.me/${num}?text=${enc}` : `https://wa.me/?text=${enc}`;
}

export function fillTemplate(tpl, ctx) {
  let out = String(tpl || "");
  const map = {
    "{parent}": ctx.parent || "Parent",
    "{student}": ctx.student || "Student",
    "{class}": ctx.class || "",
    "{fee}": ctx.fee || "",
    "{month}": ctx.month || "",
    "{upi}": ctx.upi || "—",
    "{date}": ctx.date || formatDate(getTodayISO()),
    "{attendance}": ctx.attendance || "—",
    "{result}": ctx.result || "—",
    "{subject}": ctx.subject || "—",
    "{topic}": ctx.topic || "—",
    "{testdate}": ctx.testdate || "—",
  };
  for (const [k, v] of Object.entries(map)) {
    out = out.split(k).join(String(v));
  }
  return out;
}

export function getBuiltInTemplate(key, settings = DEFAULT_SETTINGS, langOverride = "") {
  const brand = settings.tuitionName || DEFAULT_BRAND_NAME;
  if (key === "fee" && !langOverride && (settings.customFeeTemplate || "").trim()) {
    return settings.customFeeTemplate.trim();
  }
  const candidate = langOverride || settings.waLang;
  const lang = UPD_TPL[candidate] ? candidate : "english";
  const fn = UPD_TPL[lang]?.[key];
  return fn ? fn(brand) : "";
}

export function formatTime12h(hhmm) {
  if (!hhmm || !/^\d{1,2}:\d{2}$/.test(hhmm)) return "";
  const [hRaw, mRaw] = hhmm.split(":").map(Number);
  if (hRaw < 0 || hRaw > 23 || mRaw < 0 || mRaw > 59) return "";
  const suffix = hRaw >= 12 ? "PM" : "AM";
  const h12 = hRaw % 12 === 0 ? 12 : hRaw % 12;
  return `${h12}:${String(mRaw).padStart(2, "0")} ${suffix}`;
}

export function openExternalUrl(url) {
  if (!url) return false;
  if (typeof window !== "undefined" && window.TuitionNative?.openExternal) {
    window.TuitionNative.openExternal(url);
    return true;
  }
  if (typeof window !== "undefined") {
    window.open(url, "_blank", "noopener,noreferrer");
    return true;
  }
  return false;
}

export async function copyTextSafe(text) {
  const value = String(text ?? "");
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // fallback below for WebView / restricted clipboard contexts
  }
  try {
    if (typeof document === "undefined") return false;
    const ta = document.createElement("textarea");
    ta.value = value;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, value.length);
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return Boolean(ok);
  } catch {
    return false;
  }
}

// ---------- CSV Helpers (RFC-4180 + formula-injection protection) ----------
function csvCell(val) {
  let s = String(val ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function exportToCsv(filename, headers, rows) {
  const lines = [
    headers.map(csvCell).join(","),
    ...rows.map((r) => r.map(csvCell).join(",")),
  ];
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cur = "";
  let inQuotes = false;
  const src = String(text || "").replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    const next = src[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cur.trim());
      cur = "";
    } else if (ch === "\n" || (ch === "\r" && next === "\n")) {
      if (ch === "\r") i++;
      row.push(cur.trim());
      if (row.some((c) => c !== "")) rows.push(row);
      row = [];
      cur = "";
    } else {
      cur += ch;
    }
  }
  row.push(cur.trim());
  if (row.some((c) => c !== "")) rows.push(row);
  return rows;
}

export function downloadJson(filename, obj) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// ---------- HTML Sanitizer (for .docx mammoth output) ----------
const ALLOWED_TAGS = new Set([
  "P", "BR", "B", "STRONG", "I", "EM", "U", "S", "H1", "H2", "H3", "H4", "H5", "H6",
  "UL", "OL", "LI", "TABLE", "THEAD", "TBODY", "TR", "TH", "TD", "BLOCKQUOTE", "CODE", "PRE", "SPAN", "DIV", "HR", "A",
]);

export function sanitizeHtml(rawHtml) {
  const doc = new DOMParser().parseFromString(String(rawHtml || ""), "text/html");
  function cleanNode(node) {
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === Node.ELEMENT_NODE) {
        if (!ALLOWED_TAGS.has(child.tagName)) {
          child.replaceWith(...Array.from(child.childNodes));
          cleanNode(node);
          continue;
        }
        for (const attr of Array.from(child.attributes)) {
          if (child.tagName === "A" && attr.name === "href") {
            const href = attr.value.trim();
            if (!/^https?:\/\//i.test(href)) {
              child.removeAttribute("href");
            } else {
              child.setAttribute("target", "_blank");
              child.setAttribute("rel", "noopener noreferrer");
            }
          } else {
            child.removeAttribute(attr.name);
          }
        }
        cleanNode(child);
      } else if (child.nodeType === Node.COMMENT_NODE) {
        child.remove();
      }
    }
  }
  cleanNode(doc.body);
  return doc.body.innerHTML;
}

// ---------- SRI External Script Loader ----------
const _loadedLibs = {};
export function loadExternalLib(url) {
  if (!_loadedLibs[url]) {
    _loadedLibs[url] = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = url;
      s.async = true;
      s.crossOrigin = "anonymous";
      if (CDN_SRI[url]) s.integrity = CDN_SRI[url];
      s.onload = () => resolve();
      s.onerror = () => reject(new Error(`Failed to load ${url}`));
      document.head.appendChild(s);
    });
  }
  return _loadedLibs[url];
}

// ---------- Local PIN Lock (Salted SHA-256, Device Only) ----------
const PIN_SALT_KEY = "td_pin_salt_v3";
const PIN_HASH_KEY = "td_pin_hash_v3";
const PIN_FAIL_KEY = "td_pin_fail_v3";
const GEMINI_KEY_STORAGE = "td_gemini_key_local";
const THEME_CACHE_KEY = "td_theme_cache";

export function normalizeThemeId(id) {
  const valid = ["teal-dark", "teal-light", "warm-dark", "warm-light", "neutral-light", "neutral-dark"];
  return valid.includes(id) ? id : "neutral-light";
}

export function getCachedTheme() {
  try {
    return normalizeThemeId(localStorage.getItem(THEME_CACHE_KEY));
  } catch {
    return "neutral-light";
  }
}

export function setCachedTheme(theme) {
  try {
    localStorage.setItem(THEME_CACHE_KEY, normalizeThemeId(theme));
  } catch {
    // ignore storage errors
  }
}

const THEME_OPTIONS_KEY = "td_theme_opts_v4";

export const THEME_OPTIONS_DEFAULTS = {
  glow: "on",
  surface: "glass",
  radius: "soft",
  density: "comfortable",
  shell: "open",
  motion: "full",
};

export function normalizeThemeOptions(raw = {}) {
  const src = raw && typeof raw === "object" ? raw : {};
  return {
    glow: src.glow === "off" ? "off" : "on",
    surface: src.surface === "solid" ? "solid" : "glass",
    radius: ["soft", "balanced", "crisp"].includes(src.radius) ? src.radius : "soft",
    density: src.density === "compact" ? "compact" : "comfortable",
    shell: src.shell === "framed" ? "framed" : "open",
    motion: src.motion === "reduced" ? "reduced" : "full",
  };
}

export function getCachedThemeOptions() {
  try {
    const raw = localStorage.getItem(THEME_OPTIONS_KEY);
    return raw ? normalizeThemeOptions(JSON.parse(raw)) : { ...THEME_OPTIONS_DEFAULTS };
  } catch {
    return { ...THEME_OPTIONS_DEFAULTS };
  }
}

export function setCachedThemeOptions(opts) {
  try {
    localStorage.setItem(THEME_OPTIONS_KEY, JSON.stringify(normalizeThemeOptions(opts)));
  } catch {
    // ignore storage errors
  }
}

export function getLocalGeminiKey() {
  try {
    return localStorage.getItem(GEMINI_KEY_STORAGE) || "";
  } catch {
    return "";
  }
}

export function setLocalGeminiKey(key) {
  try {
    if (key) localStorage.setItem(GEMINI_KEY_STORAGE, key.trim());
    else localStorage.removeItem(GEMINI_KEY_STORAGE);
  } catch {
    // ignore
  }
}

export function hasPinLock() {
  try {
    return Boolean(localStorage.getItem(PIN_HASH_KEY) && localStorage.getItem(PIN_SALT_KEY));
  } catch {
    return false;
  }
}

async function sha256Hex(str) {
  const data = new TextEncoder().encode(str);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function setPinLock(pin) {
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const salt = Array.from(saltBytes, (b) => b.toString(16).padStart(2, "0")).join("");
  const hash = await sha256Hex(`${salt}:${pin}`);
  localStorage.setItem(PIN_SALT_KEY, salt);
  localStorage.setItem(PIN_HASH_KEY, hash);
  localStorage.removeItem(PIN_FAIL_KEY);
}

export function clearPinLock() {
  localStorage.removeItem(PIN_SALT_KEY);
  localStorage.removeItem(PIN_HASH_KEY);
  localStorage.removeItem(PIN_FAIL_KEY);
}

export async function verifyPinLock(pin) {
  const rawFail = localStorage.getItem(PIN_FAIL_KEY);
  const state = rawFail ? JSON.parse(rawFail) : { count: 0, lockedUntil: 0 };
  if (state.lockedUntil && Date.now() < state.lockedUntil) {
    const secs = Math.ceil((state.lockedUntil - Date.now()) / 1000);
    return { ok: false, message: `Too many tries. Wait ${secs}s.` };
  }
  const salt = localStorage.getItem(PIN_SALT_KEY) || "";
  const expected = localStorage.getItem(PIN_HASH_KEY) || "";
  const actual = await sha256Hex(`${salt}:${pin}`);
  if (actual === expected) {
    localStorage.removeItem(PIN_FAIL_KEY);
    return { ok: true };
  }
  const count = (state.count || 0) + 1;
  const lockedUntil = count >= 5 ? Date.now() + 30000 : 0;
  localStorage.setItem(PIN_FAIL_KEY, JSON.stringify({ count: count >= 5 ? 0 : count, lockedUntil }));
  return { ok: false, message: lockedUntil ? "Too many tries. Locked for 30s." : `Wrong PIN (${5 - count} tries left).` };
}

// ---------- Image Logo Compressor ----------
export function compressImageToDataUrl(file, maxSize = 320) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image file"));
      img.onload = () => {
        const render = (limit, mime, quality) => {
          const scale = Math.min(1, limit / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const c = document.createElement("canvas");
          c.width = w;
          c.height = h;
          const ctx = c.getContext("2d");
          ctx.drawImage(img, 0, 0, w, h);
          return c.toDataURL(mime, quality);
        };
        let out = render(maxSize, "image/png", 0.92);
        if (out.length > 220000) out = render(maxSize, "image/webp", 0.86);
        if (out.length > 220000) out = render(200, "image/webp", 0.8);
        resolve(out);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

// ---------- Local IndexedDB Attachment Store (Device-Only) ----------
const IDB_NAME = "tuitiondesk_files_v3";
const IDB_STORE = "files";

function openFilesDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function idbPutFile(key, blob, name = "") {
  const db = await openFilesDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, "readwrite");
    tx.objectStore(IDB_STORE).put({ blob, name, size: blob.size, type: blob.type, savedAt: Date.now() }, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function idbGetFile(key) {
  const db = await openFilesDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, "readonly");
    const req = tx.objectStore(IDB_STORE).get(key);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

export async function idbDeleteFile(key) {
  const db = await openFilesDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, "readwrite");
    tx.objectStore(IDB_STORE).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function idbGetUsage() {
  try {
    const db = await openFilesDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).getAll();
      req.onsuccess = () => {
        const items = req.result || [];
        const totalBytes = items.reduce((s, x) => s + (x?.size || 0), 0);
        resolve({ count: items.length, totalBytes });
      };
      req.onerror = () => resolve({ count: 0, totalBytes: 0 });
    });
  } catch {
    return { count: 0, totalBytes: 0 };
  }
}

export function formatBytes(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

// ---------- Sample Workspace Builder ----------
export function buildSampleDocs(uid) {
  const today = getTodayISO();
  const ym = getCurrentMonthKey();
  const prevYm = shiftMonth(ym, -1);
  const now = Date.now();
  const students = [
    {
      id: `stu_1_${uid.slice(0, 6)}`,
      name: "Aarav Sharma",
      studentClass: "Class 8",
      batch: "4:00 PM",
      parentName: "Rajesh Sharma",
      phone: "9800000001",
      phone2: "",
      dob: `${new Date().getFullYear() - 13}-${today.slice(5)}`,
      school: "Modern Public School",
      board: "CBSE",
      joinDate: `${prevYm}-01`,
      monthlyFee: 1800,
      discount: 0,
      dueDay: 5,
      feeCycle: "advance",
      feeStart: "same",
      status: "active",
      nextExamDate: shiftDaysISO(10),
      remarks: "Strong in geometry, revise algebraic identities.",
      notes: "Sample student",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: `stu_2_${uid.slice(0, 6)}`,
      name: "Ananya Verma",
      studentClass: "Class 8",
      batch: "4:00 PM",
      parentName: "Priya Verma",
      phone: "9800000002",
      phone2: "",
      dob: "2013-07-18",
      school: "DAV Model School",
      board: "CBSE",
      joinDate: `${prevYm}-01`,
      monthlyFee: 1800,
      discount: 200,
      dueDay: 5,
      feeCycle: "advance",
      feeStart: "same",
      status: "active",
      nextExamDate: shiftDaysISO(10),
      remarks: "Consistent homework streak.",
      notes: "Sibling discount applied",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: `stu_3_${uid.slice(0, 6)}`,
      name: "Kabir Singh",
      studentClass: "Class 6",
      batch: "5:30 PM",
      parentName: "Vikram Singh",
      phone: "9800000003",
      phone2: "",
      dob: "2015-03-11",
      school: "St. Xavier School",
      board: "ICSE",
      joinDate: `${prevYm}-05`,
      monthlyFee: 1500,
      discount: 0,
      dueDay: 10,
      feeCycle: "advance",
      feeStart: "same",
      status: "active",
      nextExamDate: shiftDaysISO(16),
      remarks: "Needs extra practice in fractions.",
      notes: "",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: `stu_4_${uid.slice(0, 6)}`,
      name: "Meera Nair",
      studentClass: "Class 7",
      batch: "5:30 PM",
      parentName: "Sunita Nair",
      phone: "9800000004",
      phone2: "",
      dob: "2014-11-24",
      school: "Kendriya Vidyalaya",
      board: "CBSE",
      joinDate: `${prevYm}-01`,
      monthlyFee: 1600,
      discount: 0,
      dueDay: 5,
      feeCycle: "advance",
      feeStart: "same",
      status: "active",
      nextExamDate: shiftDaysISO(12),
      remarks: "Very attentive in Science.",
      notes: "",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: `stu_5_${uid.slice(0, 6)}`,
      name: "Rohan Gupta",
      studentClass: "Class 7",
      batch: "5:30 PM",
      parentName: "Amit Gupta",
      phone: "9800000005",
      phone2: "",
      dob: "2014-05-09",
      school: "National Academy",
      board: "CBSE",
      joinDate: `${prevYm}-01`,
      monthlyFee: 1600,
      discount: 0,
      dueDay: 5,
      feeCycle: "advance",
      feeStart: "same",
      status: "active",
      nextExamDate: shiftDaysISO(12),
      remarks: "Encourage daily revision.",
      notes: "",
      createdAt: now,
      updatedAt: now,
    },
  ];

  const payments = [
    { id: `pay_1_${uid.slice(0, 6)}`, studentId: students[0].id, monthKey: ym, amount: 1800, lateFee: 0, date: today, mode: "UPI", note: "Received on time", recNo: genReceiptNo(ym), proofMeta: "", updatedAt: now },
    { id: `pay_2_${uid.slice(0, 6)}`, studentId: students[1].id, monthKey: ym, amount: 1600, lateFee: 0, date: shiftDaysISO(-2), mode: "Cash", note: "", recNo: genReceiptNo(ym), proofMeta: "", updatedAt: now },
    { id: `pay_3_${uid.slice(0, 6)}`, studentId: students[3].id, monthKey: ym, amount: 1000, lateFee: 0, date: shiftDaysISO(-1), mode: "UPI", note: "Balance next week", recNo: genReceiptNo(ym), proofMeta: "", updatedAt: now },
    { id: `pay_4_${uid.slice(0, 6)}`, studentId: students[0].id, monthKey: prevYm, amount: 1800, lateFee: 0, date: `${prevYm}-04`, mode: "UPI", note: "", recNo: genReceiptNo(prevYm), proofMeta: "", updatedAt: now },
    { id: `pay_5_${uid.slice(0, 6)}`, studentId: students[1].id, monthKey: prevYm, amount: 1600, lateFee: 0, date: `${prevYm}-05`, mode: "Bank", note: "", recNo: genReceiptNo(prevYm), proofMeta: "", updatedAt: now },
    { id: `pay_6_${uid.slice(0, 6)}`, studentId: students[2].id, monthKey: prevYm, amount: 1500, lateFee: 0, date: `${prevYm}-09`, mode: "Cash", note: "", recNo: genReceiptNo(prevYm), proofMeta: "", updatedAt: now },
  ];

  const attendance = [
    {
      id: `${uid}_${today}`,
      date: today,
      records: {
        [students[0].id]: "P",
        [students[1].id]: "P",
        [students[2].id]: "L",
        [students[3].id]: "P",
        [students[4].id]: "A",
      },
      updatedAt: now,
    },
    {
      id: `${uid}_${shiftDaysISO(-1)}`,
      date: shiftDaysISO(-1),
      records: {
        [students[0].id]: "P",
        [students[1].id]: "P",
        [students[2].id]: "P",
        [students[3].id]: "P",
        [students[4].id]: "P",
      },
      updatedAt: now,
    },
  ];

  const homework = [
    {
      id: `${uid}_${today}`,
      date: today,
      records: {
        [students[0].id]: "D",
        [students[1].id]: "D",
        [students[2].id]: "Pt",
        [students[3].id]: "D",
        [students[4].id]: "N",
      },
      updatedAt: now,
    },
  ];

  const tests = [
    {
      id: `tst_1_${uid.slice(0, 6)}`,
      title: "Unit Test — Linear Equations",
      subject: "Maths",
      date: shiftDaysISO(-4),
      studentClass: "Class 8",
      batch: "4:00 PM",
      maxMarks: 25,
      scores: {
        [students[0].id]: 22,
        [students[1].id]: 24,
      },
      paperMeta: "",
      updatedAt: now,
    },
    {
      id: `tst_2_${uid.slice(0, 6)}`,
      title: "Fractions & Decimals Quiz",
      subject: "Maths",
      date: shiftDaysISO(-2),
      studentClass: "Class 7",
      batch: "5:30 PM",
      maxMarks: 20,
      scores: {
        [students[3].id]: 18,
        [students[4].id]: 9,
      },
      paperMeta: "",
      updatedAt: now,
    },
  ];

  const expenses = [
    { id: `exp_1_${uid.slice(0, 6)}`, date: `${ym}-02`, category: "Printing & Notes", amount: 650, note: "Worksheet photocopies", updatedAt: now },
    { id: `exp_2_${uid.slice(0, 6)}`, date: `${ym}-05`, category: "Stationery", amount: 280, note: "Markers and duster", updatedAt: now },
  ];

  const teachingLogs = [
    { id: `log_1_${uid.slice(0, 6)}`, date: today, classLabel: "Class 8 · 4:00 PM", topic: "Completed word problems on linear equations and assigned Ex 2.2", updatedAt: now },
  ];

  return { students, payments, attendance, homework, tests, expenses, teachingLogs };
}

// ---------- Gemini Receipt Scan (Optional BYOK, Client-Only) ----------
export async function scanReceiptWithGemini(file, apiKey, model = "gemini-2.5-flash") {
  if (!apiKey) throw new Error("Add your Gemini API key in Profile → Account & Data first.");
  const dataUrl = await compressImageToDataUrl(file, 1024);
  const base64 = dataUrl.split(",")[1];
  const prompt = 'Extract payment details from this payment screenshot. Return strictly valid JSON with keys: {"amount": number, "date": "YYYY-MM-DD", "mode": "UPI"|"Cash"|"Bank", "note": string}. Leave blank/0 if unsure.';
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              { inline_data: { mime_type: "image/png", data: base64 } },
            ],
          },
        ],
        generationConfig: { responseMimeType: "application/json" },
      }),
    }
  );
  if (!res.ok) {
    throw new Error(`Scan failed (HTTP ${res.status}). Check your Gemini API key.`);
  }
  const json = await res.json();
  const txt = json?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
  return JSON.parse(txt);
}
