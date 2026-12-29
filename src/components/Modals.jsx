import React, { useState, useEffect, useRef } from "react";
import {
  X,
  Upload,
  Printer,
  Download,
  MessageCircle,
  Sparkles,
  Search,
  Lock,
  FileSpreadsheet,
  Users,
  Wallet,
  CalendarCheck,
  ClipboardList,
  BookOpen,
  UserCircle2,
  FolderOpen,
} from "lucide-react";
import { BOARDS, CLASSES, CDN } from "../data/ncert.js";
import {
  formatMoney,
  formatMonthLabel,
  formatDate,
  getTodayISO,
  getCurrentMonthKey,
  getEffFee,
  computeFeeStartDate,
  getStudentFeeStartDate,
  buildWaUrl,
  genReceiptNo,
  parseCsv,
  exportToCsv,
  idbPutFile,
  idbGetFile,
  loadExternalLib,
  sanitizeHtml,
  getLocalGeminiKey,
  scanReceiptWithGemini,
  verifyPinLock,
} from "../utils/helpers.js";
import { useStore } from "../hooks/useFirestoreStore.jsx";

function ModalFrame({ title, onClose, wide = false, footer, children }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className={`modal ${wide ? "modal-lg" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <h2>{title}</h2>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot no-print">{footer}</div>}
      </div>
    </div>
  );
}

// ---------- Add / Edit Student Modal ----------
export function StudentModal({ initial, onClose }) {
  const { saveStudent, settings, showToast } = useStore();
  const initJoin = initial?.joinDate || getTodayISO();
  const initStartMode = initial?.feeStart || "after1month";
  const initFeeStartDate = initial?.feeStartDate || computeFeeStartDate(initJoin, initStartMode);
  const [form, setForm] = useState({
    id: initial?.id || "",
    name: initial?.name || "",
    studentClass: initial?.studentClass || "Class 8",
    batch: initial?.batch || "",
    parentName: initial?.parentName || "",
    phone: initial?.phone || "",
    phone2: initial?.phone2 || "",
    dob: initial?.dob || "",
    school: initial?.school || "",
    board: initial?.board || "CBSE",
    joinDate: initJoin,
    monthlyFee: initial?.monthlyFee ?? 1500,
    discount: initial?.discount ?? 0,
    dueDay: initial?.dueDay ?? (Number(initFeeStartDate.slice(8, 10)) || settings.defaultDueDay || 5),
    feeCycle: initial?.feeCycle || "lastmonth",
    feeStart: initStartMode,
    feeStartDate: initFeeStartDate,
    advanceStartDate: initial?.advanceStartDate || "",
    status: initial?.status || "active",
    nextExamDate: initial?.nextExamDate || "",
    remarks: initial?.remarks || "",
    notes: initial?.notes || "",
  });
  const [saving, setSaving] = useState(false);

  const set = (k, v) => setForm((p) => ({ ...p, [k]: v }));

  const updateJoinOrRule = (nextJoin, nextRule) => {
    const nextStart = computeFeeStartDate(nextJoin, nextRule, form.feeStartDate);
    const nextDue = Number(nextStart.slice(8, 10)) || 5;
    setForm((p) => ({
      ...p,
      joinDate: nextJoin,
      feeStart: nextRule,
      feeStartDate: nextRule === "custom" ? p.feeStartDate : nextStart,
      dueDay: nextDue,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      showToast("Please enter the student name", "warn");
      return;
    }
    setSaving(true);
    try {
      await saveStudent(form);
      showToast(initial?.id ? "Student updated" : "Student added", "success");
      onClose();
    } catch (err) {
      showToast(err?.message || "Could not save student", "error");
    } finally {
      setSaving(false);
    }
  };

  const effStartDate = computeFeeStartDate(form.joinDate, form.feeStart, form.feeStartDate);
  const dueOrd = Number(form.dueDay) || 5;

  return (
    <ModalFrame
      title={initial?.id ? "Edit Student" : "Add New Student"}
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" className="btn btn-surface" onClick={onClose}>Cancel</button>
          <button type="submit" form="student-form" className="btn btn-primary" disabled={saving}>
            {saving ? "Saving…" : initial?.id ? "Save Changes" : "Add Student"}
          </button>
        </>
      }
    >
      <form id="student-form" onSubmit={handleSubmit} className="form-grid" style={{ gap: 14 }}>
        <div className="form-grid form-grid-3">
          <div className="field">
            <label>Student Name *</label>
            <input className="input" required maxLength={120} value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Aarav Sharma" />
          </div>
          <div className="field">
            <label>Class</label>
            <select className="select" value={form.studentClass} onChange={(e) => set("studentClass", e.target.value)}>
              {CLASSES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Batch Timing</label>
            <input className="input" maxLength={60} value={form.batch} onChange={(e) => set("batch", e.target.value)} placeholder="e.g. 4:00 PM" />
          </div>
        </div>

        <div className="form-grid form-grid-3">
          <div className="field">
            <label>Parent / Guardian Name</label>
            <input className="input" maxLength={120} value={form.parentName} onChange={(e) => set("parentName", e.target.value)} placeholder="Parent name" />
          </div>
          <div className="field">
            <label>WhatsApp / Phone 1</label>
            <input className="input" maxLength={24} value={form.phone} onChange={(e) => set("phone", e.target.value)} placeholder="10-digit mobile" />
          </div>
          <div className="field">
            <label>Alternate Phone</label>
            <input className="input" maxLength={24} value={form.phone2} onChange={(e) => set("phone2", e.target.value)} placeholder="Optional" />
          </div>
        </div>

        <div className="form-grid form-grid-3">
          <div className="field">
            <label>Monthly Fee ({settings.currency})</label>
            <input className="input tnum" type="number" min="0" value={form.monthlyFee} onChange={(e) => set("monthlyFee", e.target.value)} />
          </div>
          <div className="field">
            <label>Discount ({settings.currency})</label>
            <input className="input tnum" type="number" min="0" value={form.discount} onChange={(e) => set("discount", e.target.value)} />
          </div>
          <div className="field">
            <label>Fee Cycle Type</label>
            <select className="select" value={form.feeCycle} onChange={(e) => set("feeCycle", e.target.value)}>
              <option value="lastmonth">After 1 month (Post-paid)</option>
              <option value="advance">Advance fee (Pre-paid)</option>
            </select>
          </div>
        </div>

        {/* Exact Join Date -> Fee Start Date -> Monthly Due Date */}
        <div className="form-grid form-grid-3">
          <div className="field">
            <label>Joining Date</label>
            <input className="input" type="date" value={form.joinDate} onChange={(e) => updateJoinOrRule(e.target.value, form.feeStart)} />
          </div>
          <div className="field">
            <label>When Does Fee Start?</label>
            <select className="select" value={form.feeStart} onChange={(e) => updateJoinOrRule(form.joinDate, e.target.value)}>
              <option value="after1month">After 1 month from join date</option>
              <option value="same">Same day (join date)</option>
              <option value="next">1st of next month</option>
              <option value="custom">Custom fee start date</option>
            </select>
          </div>
          <div className="field">
            <label>Fee Start Date (Exact)</label>
            <input
              className="input"
              type="date"
              value={effStartDate}
              onChange={(e) => {
                const d = e.target.value;
                setForm((p) => ({
                  ...p,
                  feeStart: "custom",
                  feeStartDate: d,
                  dueDay: Number((d || "").slice(8, 10)) || p.dueDay,
                }));
              }}
            />
          </div>
        </div>

        <div className="form-grid form-grid-3">
          <div className="field">
            <label>Monthly Due Day (1–31)</label>
            <input className="input tnum" type="number" min="1" max="31" value={form.dueDay} onChange={(e) => set("dueDay", e.target.value)} />
          </div>
          <div className="field">
            <label>Advance Fee Start Date (optional)</label>
            <input className="input" type="date" value={form.advanceStartDate} onChange={(e) => set("advanceStartDate", e.target.value)} />
          </div>
          <div className="field">
            <label>Status</label>
            <select className="select" value={form.status} onChange={(e) => set("status", e.target.value)}>
              <option value="active">Active</option>
              <option value="left">Left / Inactive</option>
            </select>
          </div>
        </div>

        <div className="info-callout tnum">
          <strong>Fee schedule:</strong> Joined <strong>{formatDate(form.joinDate)}</strong> &rarr; Fee starts <strong>{formatDate(effStartDate)}</strong> &rarr; Due every month on day <strong>{dueOrd}</strong>.
          {form.advanceStartDate && (
            <> &middot; Advance period starts <strong>{formatDate(form.advanceStartDate)}</strong>.</>
          )}
          <div className="muted" style={{ fontSize: "0.76rem", marginTop: 3 }}>
            Whenever payment is collected, it counts automatically in the month received (by payment date).
          </div>
        </div>

        <div className="form-grid form-grid-3">
          <div className="field">
            <label>School</label>
            <input className="input" maxLength={120} value={form.school} onChange={(e) => set("school", e.target.value)} placeholder="School name" />
          </div>
          <div className="field">
            <label>Board</label>
            <select className="select" value={form.board} onChange={(e) => set("board", e.target.value)}>
              {BOARDS.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Date of Birth</label>
            <input className="input" type="date" value={form.dob} onChange={(e) => set("dob", e.target.value)} />
          </div>
        </div>

        <div className="form-grid form-grid-2">
          <div className="field">
            <label>Next Exam Date</label>
            <input className="input" type="date" value={form.nextExamDate} onChange={(e) => set("nextExamDate", e.target.value)} />
          </div>
          <div className="field">
            <label>Progress Remarks</label>
            <input className="input" maxLength={1000} value={form.remarks} onChange={(e) => set("remarks", e.target.value)} placeholder="Strengths / focus areas" />
          </div>
        </div>

        <div className="field">
          <label>Private Notes</label>
          <textarea className="textarea" maxLength={2000} value={form.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Sibling discount, timing notes, etc." />
        </div>
      </form>
    </ModalFrame>
  );
}

// ---------- Record / Edit Payment Modal ----------
export function PaymentModal({ student, monthKey, existing, onClose, onSavedReceipt }) {
  const { isAdmin, savePayment, deletePayment, settings, showToast } = useStore();
  const eff = getEffFee(student);
  const feeStartDate = getStudentFeeStartDate(student);
  const [form, setForm] = useState({
    monthKey: existing?.monthKey || monthKey || getCurrentMonthKey(),
    amount: existing?.amount ?? eff,
    lateFee: existing?.lateFee ?? settings.defaultLateFee ?? 0,
    date: existing?.date || getTodayISO(),
    mode: existing?.mode || "UPI",
    note: existing?.note || "",
    proofMeta: existing?.proofMeta || "",
    isAdvance: Boolean(existing?.isAdvance ?? (student.feeCycle === "advance" && Boolean(student.advanceStartDate))),
    advanceStartDate: existing?.advanceStartDate || student.advanceStartDate || "",
  });
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const proofKeyRef = useRef(`proof_${student.id}_${monthKey}`);

  const handleProofFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const key = `proof_${student.id}_${form.monthKey}`;
      proofKeyRef.current = key;
      await idbPutFile(key, file, file.name);
      setForm((p) => ({ ...p, proofMeta: `${key}|${file.name}` }));
      showToast("Proof screenshot saved on this device", "success");
    } catch {
      showToast("Could not store proof file locally", "error");
    }
  };

  const handleGeminiScan = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanning(true);
    try {
      const parsed = await scanReceiptWithGemini(file, getLocalGeminiKey(), settings.geminiModel);
      setForm((p) => ({
        ...p,
        amount: Number(parsed.amount) > 0 ? Number(parsed.amount) : p.amount,
        date: parsed.date || p.date,
        mode: ["UPI", "Cash", "Bank"].includes(parsed.mode) ? parsed.mode : p.mode,
        note: parsed.note || p.note,
      }));
      showToast("Screenshot scanned — verify details before saving", "success");
    } catch (err) {
      showToast(err?.message || "Could not scan screenshot", "error");
    } finally {
      setScanning(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const saved = await savePayment({
        id: existing?.id,
        studentId: student.id,
        ...form,
        recNo: existing?.recNo || genReceiptNo((form.date || "").slice(0, 7) || form.monthKey),
      });
      showToast(`Saved in ${formatMonthLabel((form.date || "").slice(0, 7) || form.monthKey)} collection`, "success");
      onClose();
      if (onSavedReceipt) onSavedReceipt(saved);
    } catch (err) {
      showToast(err?.message || "Could not save payment", "error");
    } finally {
      setSaving(false);
    }
  };

  const collectedMonthLabel = formatMonthLabel((form.date || getTodayISO()).slice(0, 7));

  return (
    <ModalFrame
      title={`Fee Payment — ${student.name}`}
      onClose={onClose}
      footer={
        <>
          {existing?.id && (
            <button
              type="button"
              className="btn btn-danger"
              style={{ marginRight: "auto" }}
              onClick={async () => {
                await deletePayment(existing.id);
                showToast("Payment removed", "info");
                onClose();
              }}
            >
              Remove
            </button>
          )}
          <button type="button" className="btn btn-surface" onClick={onClose}>Cancel</button>
          <button type="submit" form="pay-form" className="btn btn-primary" disabled={saving}>
            {saving ? "Saving…" : "Save Payment"}
          </button>
        </>
      }
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "11px 14px", borderRadius: 12, background: "var(--bg-surface-2)", border: "1px solid var(--border)" }}>
        <div>
          <div className="muted" style={{ fontSize: "0.75rem" }}>Monthly Fee · Starts {formatDate(feeStartDate)}</div>
          <strong className="tnum" style={{ fontSize: "1.05rem" }}>{formatMoney(eff, settings.currency)}</strong>
        </div>
        {isAdmin && (
          <label className="btn btn-soft btn-xs" style={{ cursor: "pointer" }}>
            <Sparkles size={14} />
            <span>{scanning ? "Scanning…" : "Scan Screenshot"}</span>
            <input type="file" accept="image/*" hidden onChange={handleGeminiScan} disabled={scanning} />
          </label>
        )}
      </div>

      <form id="pay-form" onSubmit={handleSubmit} className="form-grid" style={{ gap: 12 }}>
        <div className="form-grid form-grid-2">
          <div className="field">
            <label>Payment Collected Date *</label>
            <input className="input" type="date" required value={form.date} onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))} />
          </div>
          <div className="field">
            <label>Billing Cycle Month</label>
            <input className="input" type="month" required value={form.monthKey} onChange={(e) => setForm((p) => ({ ...p, monthKey: e.target.value }))} />
          </div>
        </div>

        <div className="info-callout tnum">
          This payment will be counted in <strong>{collectedMonthLabel}</strong> collection total (the month actually collected).
        </div>

        <div className="form-grid form-grid-3">
          <div className="field">
            <label>Amount Paid ({settings.currency})</label>
            <input className="input tnum" type="number" min="0" required value={form.amount} onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))} />
          </div>
          <div className="field">
            <label>Late Fee ({settings.currency})</label>
            <input className="input tnum" type="number" min="0" value={form.lateFee} onChange={(e) => setForm((p) => ({ ...p, lateFee: e.target.value }))} />
          </div>
          <div className="field">
            <label>Mode</label>
            <select className="select" value={form.mode} onChange={(e) => setForm((p) => ({ ...p, mode: e.target.value }))}>
              <option value="UPI">UPI</option>
              <option value="Cash">Cash</option>
              <option value="Bank">Bank Transfer</option>
            </select>
          </div>
        </div>

        <div className="form-grid form-grid-2" style={{ alignItems: "end" }}>
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.86rem", fontWeight: 600, padding: "10px 12px", borderRadius: 12, background: "var(--bg-surface-2)", border: "1px solid var(--border)", cursor: "pointer" }}>
            <input type="checkbox" checked={form.isAdvance} onChange={(e) => setForm((p) => ({ ...p, isAdvance: e.target.checked }))} />
            <span>Mark as Advance Fee</span>
          </label>
          {form.isAdvance && (
            <div className="field">
              <label>Advance Fee Starts From</label>
              <input className="input" type="date" value={form.advanceStartDate} onChange={(e) => setForm((p) => ({ ...p, advanceStartDate: e.target.value }))} />
            </div>
          )}
        </div>

        <div className="field">
          <label>Note (optional)</label>
          <input className="input" maxLength={500} value={form.note} onChange={(e) => setForm((p) => ({ ...p, note: e.target.value }))} placeholder="UTR / partial balance / remarks" />
        </div>
        <div className="field">
          <label>Proof Screenshot (stored on this device only)</label>
          <label className="btn btn-surface btn-sm" style={{ width: "fit-content", cursor: "pointer" }}>
            <Upload size={14} />
            <span>{form.proofMeta ? form.proofMeta.split("|")[1] : "Attach Screenshot"}</span>
            <input type="file" accept="image/*" hidden onChange={handleProofFile} />
          </label>
        </div>
      </form>
    </ModalFrame>
  );
}

// ---------- Receipt Modal ----------
export function ReceiptModal({ student, payment, onClose }) {
  const { settings } = useStore();
  if (!student || !payment) return null;

  const baseFee = getEffFee(student);
  const lateFee = Number(payment.lateFee) || 0;
  const paid = Number(payment.amount) || 0;
  const cur = settings.currency || "₹";
  const collectedMonth = formatMonthLabel((payment.date || "").slice(0, 7) || payment.monthKey);

  const waText = `Fee Receipt — ${settings.tuitionName || "TuitionDesk"}\nReceipt No: ${payment.recNo || "—"}\nStudent: ${student.name} (${student.studentClass})\nCollected Date: ${formatDate(payment.date)} (${collectedMonth})\nBilling Cycle: ${formatMonthLabel(payment.monthKey)}${payment.isAdvance && payment.advanceStartDate ? `\nAdvance From: ${formatDate(payment.advanceStartDate)}` : ""}\nAmount Paid: ${formatMoney(paid, cur)} (${payment.mode || "UPI"})\nThank you!`;

  const downloadPng = () => {
    const c = document.createElement("canvas");
    c.width = 760;
    c.height = 580;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = "#212529";
    ctx.fillRect(0, 0, c.width, 96);
    ctx.fillStyle = "#f8f9fa";
    ctx.font = "bold 28px system-ui, sans-serif";
    ctx.fillText(settings.tuitionName || "TuitionDesk", 36, 52);
    ctx.font = "16px system-ui, sans-serif";
    ctx.fillStyle = "rgba(248,249,250,0.8)";
    ctx.fillText(`OFFICIAL FEE RECEIPT  ·  ${payment.recNo || ""}`, 36, 78);

    const rows = [
      ["Student", `${student.name} (${student.studentClass || ""})`],
      ["Parent / Guardian", student.parentName || "—"],
      ["Collected Date", `${formatDate(payment.date)} (${collectedMonth})`],
      ["Billing Cycle", formatMonthLabel(payment.monthKey)],
      ...(payment.isAdvance && payment.advanceStartDate ? [["Advance Fee From", formatDate(payment.advanceStartDate)]] : []),
      ["Mode", payment.mode || "UPI"],
      ["Monthly Tuition Fee", formatMoney(baseFee, cur)],
      ...(lateFee > 0 ? [["Late Fee", formatMoney(lateFee, cur)]] : []),
      ["Amount Received", formatMoney(paid, cur)],
    ];
    let y = 144;
    rows.forEach(([k, v], i) => {
      const isLast = i === rows.length - 1;
      if (isLast) {
        ctx.fillStyle = "#e9ecef";
        ctx.fillRect(30, y - 28, c.width - 60, 48);
      }
      ctx.fillStyle = isLast ? "#212529" : "#495057";
      ctx.font = `${isLast ? "bold 20px" : "15px"} system-ui, sans-serif`;
      ctx.fillText(k, 40, y);
      ctx.fillStyle = "#212529";
      ctx.font = `bold ${isLast ? "22px" : "16px"} system-ui, sans-serif`;
      ctx.textAlign = "right";
      ctx.fillText(v, c.width - 40, y);
      ctx.textAlign = "left";
      y += isLast ? 54 : 41;
    });
    const a = document.createElement("a");
    a.href = c.toDataURL("image/png");
    a.download = `${payment.recNo || "receipt"}.png`;
    a.click();
  };

  return (
    <ModalFrame
      title="Fee Receipt"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-surface btn-sm" onClick={() => window.print()}>
            <Printer size={15} /> Print / PDF
          </button>
          <button type="button" className="btn btn-soft btn-sm" onClick={downloadPng}>
            <Download size={15} /> Save PNG
          </button>
          <a
            href={buildWaUrl(student.phone, waText, settings.countryCode)}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-wa btn-sm"
          >
            <MessageCircle size={15} /> Send on WhatsApp
          </a>
        </>
      }
    >
      <div className="receipt-paper">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, marginBottom: 14 }}>
          <div>
            <h3 style={{ fontSize: "1.2rem", fontWeight: 700, color: "#212529" }}>{settings.tuitionName || "TuitionDesk"}</h3>
            <div style={{ fontSize: "0.78rem", color: "#495057" }}>Official Fee Receipt</div>
          </div>
          <span style={{ background: "#e9ecef", color: "#212529", padding: "4px 10px", borderRadius: 999, fontWeight: 700, fontSize: "0.75rem" }}>
            {payment.recNo || "PAID"}
          </span>
        </div>
        <div className="receipt-row"><span>Student</span><strong>{student.name}</strong></div>
        <div className="receipt-row"><span>Class / Batch</span><strong>{[student.studentClass, student.batch].filter(Boolean).join(" · ") || "—"}</strong></div>
        <div className="receipt-row"><span>Collected Date</span><strong>{formatDate(payment.date)} ({collectedMonth})</strong></div>
        <div className="receipt-row"><span>Billing Cycle</span><strong>{formatMonthLabel(payment.monthKey)}</strong></div>
        {payment.isAdvance && payment.advanceStartDate && (
          <div className="receipt-row"><span>Advance Starts</span><strong>{formatDate(payment.advanceStartDate)}</strong></div>
        )}
        <div className="receipt-row"><span>Payment Mode</span><strong>{payment.mode || "UPI"}</strong></div>
        <div className="receipt-row"><span>Tuition Fee</span><strong className="tnum">{formatMoney(baseFee, cur)}</strong></div>
        {lateFee > 0 && <div className="receipt-row"><span>Late Fee</span><strong className="tnum">{formatMoney(lateFee, cur)}</strong></div>}
        {payment.note && <div className="receipt-row"><span>Note</span><strong>{payment.note}</strong></div>}
        <div className="receipt-row total"><span>Total Paid</span><span className="tnum" style={{ color: "#059669" }}>{formatMoney(paid, cur)}</span></div>
      </div>
    </ModalFrame>
  );
}

// ---------- CSV Import Modal ----------
export function CsvImportModal({ onClose }) {
  const { students, saveStudent, showToast } = useStore();
  const [rows, setRows] = useState([]);
  const [skipDup, setSkipDup] = useState(true);
  const [importing, setImporting] = useState(false);

  const downloadTemplate = () => {
    exportToCsv(
      "students-template.csv",
      ["Name", "Class", "Batch", "Parent", "Phone", "Fee", "Discount", "DueDay", "JoinDate", "Status", "Notes"],
      [["Aarav Demo", "Class 8", "4:00 PM", "Rajesh Demo", "9800000000", "1500", "0", "5", getTodayISO(), "active", ""]]
    );
  };

  const handleFile = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const text = await f.text();
    const parsed = parseCsv(text);
    if (parsed.length < 2) {
      showToast("CSV file appears empty", "warn");
      return;
    }
    const headers = parsed[0].map((h) => h.toLowerCase());
    const idx = (k) => headers.findIndex((h) => h.includes(k));
    const list = parsed.slice(1).map((r) => ({
      name: r[idx("name")] || r[0] || "",
      studentClass: r[idx("class")] || r[1] || "Class 8",
      batch: r[idx("batch")] || r[2] || "",
      parentName: r[idx("parent")] || r[3] || "",
      phone: r[idx("phone")] || r[4] || "",
      monthlyFee: Number(r[idx("fee")] || r[5]) || 0,
      discount: Number(r[idx("discount")] || r[6]) || 0,
      dueDay: Number(r[idx("dueday")] || r[7]) || 5,
      joinDate: r[idx("join")] || r[8] || getTodayISO(),
      status: (r[idx("status")] || "active").toLowerCase() === "left" ? "left" : "active",
      notes: r[idx("note")] || "",
    })).filter((x) => x.name.trim());
    setRows(list);
  };

  const doImport = async () => {
    setImporting(true);
    let added = 0;
    let skipped = 0;
    const existingKeys = new Set(students.map((s) => `${s.name.toLowerCase()}|${(s.phone || "").replace(/\D/g, "")}`));
    for (const r of rows) {
      const k = `${r.name.toLowerCase()}|${(r.phone || "").replace(/\D/g, "")}`;
      if (skipDup && existingKeys.has(k)) {
        skipped++;
        continue;
      }
      await saveStudent(r);
      added++;
    }
    setImporting(false);
    showToast(`Imported ${added} students${skipped ? `, skipped ${skipped} duplicates` : ""}`, "success");
    onClose();
  };

  return (
    <ModalFrame
      title="Import Students from CSV"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-surface" onClick={onClose}>Cancel</button>
          <button type="button" className="btn btn-primary" disabled={!rows.length || importing} onClick={doImport}>
            {importing ? "Importing…" : `Import ${rows.length} Students`}
          </button>
        </>
      }
    >
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <button type="button" className="btn btn-soft btn-sm" onClick={downloadTemplate}>
          <FileSpreadsheet size={15} /> Download Template
        </button>
        <label className="btn btn-primary btn-sm" style={{ cursor: "pointer" }}>
          <Upload size={15} /> Choose CSV File
          <input type="file" accept=".csv,text/csv" hidden onChange={handleFile} />
        </label>
      </div>
      <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.84rem" }}>
        <input type="checkbox" checked={skipDup} onChange={(e) => setSkipDup(e.target.checked)} />
        Skip duplicate students (matching name &amp; phone)
      </label>
      {rows.length > 0 && (
        <div className="table-wrap" style={{ maxHeight: 240, border: "1px solid var(--border)", borderRadius: 10 }}>
          <table className="table">
            <thead><tr><th>Name</th><th>Class</th><th>Phone</th><th>Fee</th></tr></thead>
            <tbody>
              {rows.slice(0, 20).map((r, i) => (
                <tr key={i}><td>{r.name}</td><td>{r.studentClass}</td><td>{r.phone}</td><td className="tnum">{r.monthlyFee}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </ModalFrame>
  );
}

// ---------- Built-in SRI-verified Local File Viewer ----------
export function FileViewerModal({ fileKey, fileName, onClose }) {
  const [status, setStatus] = useState("Loading file…");
  const [error, setError] = useState("");
  const containerRef = useRef(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const rec = await idbGetFile(fileKey);
        if (!rec?.blob) {
          if (active) setError("This attachment is not stored on this device.");
          return;
        }
        const blob = rec.blob;
        const name = (fileName || rec.name || "").toLowerCase();
        const el = containerRef.current;
        if (!el) return;
        el.innerHTML = "";

        if (blob.type.startsWith("image/")) {
          const img = document.createElement("img");
          img.src = URL.createObjectURL(blob);
          el.appendChild(img);
          if (active) setStatus("");
        } else if (name.endsWith(".pdf") || blob.type === "application/pdf") {
          setStatus("Loading PDF viewer…");
          await loadExternalLib(CDN.pdf);
          const lib = window.pdfjsLib;
          lib.GlobalWorkerOptions.workerSrc = CDN.pdfWorker;
          const pdf = await lib.getDocument({ data: await blob.arrayBuffer() }).promise;
          for (let p = 1; p <= Math.min(pdf.numPages, 15); p++) {
            const page = await pdf.getPage(p);
            const vp = page.getViewport({ scale: 1.25 });
            const canvas = document.createElement("canvas");
            canvas.width = vp.width;
            canvas.height = vp.height;
            await page.render({ canvasContext: canvas.getContext("2d"), viewport: vp }).promise;
            el.appendChild(canvas);
          }
          if (active) setStatus("");
        } else if (name.endsWith(".docx")) {
          setStatus("Rendering Word document…");
          await loadExternalLib(CDN.docx);
          const res = await window.mammoth.convertToHtml({ arrayBuffer: await blob.arrayBuffer() });
          el.innerHTML = sanitizeHtml(res.value);
          if (active) setStatus("");
        } else if (name.endsWith(".xlsx") || name.endsWith(".xls")) {
          setStatus("Rendering spreadsheet…");
          await loadExternalLib(CDN.xlsx);
          const wb = window.XLSX.read(await blob.arrayBuffer(), { type: "array" });
          const sheet = wb.Sheets[wb.SheetNames[0]];
          el.innerHTML = sanitizeHtml(window.XLSX.utils.sheet_to_html(sheet));
          if (active) setStatus("");
        } else if (name.endsWith(".pptx")) {
          setStatus("Extracting slides text…");
          await loadExternalLib(CDN.zip);
          const zip = await window.JSZip.loadAsync(await blob.arrayBuffer());
          const slideFiles = Object.keys(zip.files).filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k)).sort();
          const parser = new DOMParser();
          slideFiles.forEach(async (sf, idx) => {
            const xml = await zip.file(sf).async("string");
            const doc = parser.parseFromString(xml, "application/xml");
            const text = Array.from(doc.getElementsByTagName("a:t")).map((n) => n.textContent).join(" ");
            const card = document.createElement("div");
            card.style.cssText = "padding:10px;margin-bottom:8px;border:1px solid var(--border);border-radius:8px;background:var(--bg-surface)";
            card.textContent = `Slide ${idx + 1}: ${text}`;
            el.appendChild(card);
          });
          if (active) setStatus("");
        } else {
          const a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = fileName || rec.name || "attachment";
          a.textContent = `Download ${fileName || rec.name || "file"}`;
          a.className = "btn btn-primary";
          el.appendChild(a);
          if (active) setStatus("");
        }
      } catch (err) {
        if (active) setError(err?.message || "Failed to open attachment");
      }
    })();
    return () => { active = false; };
  }, [fileKey, fileName]);

  return (
    <ModalFrame title={fileName || "Document Preview"} onClose={onClose} wide>
      {error && <div className="login-alert">{error}</div>}
      {status && !error && <div className="muted" style={{ fontSize: "0.86rem" }}>{status}</div>}
      <div ref={containerRef} className="doc-preview" />
    </ModalFrame>
  );
}

// ---------- Confirm Modal ----------
export function ConfirmModal({ title, message, confirmLabel = "Confirm", danger = false, onConfirm, onClose }) {
  return (
    <ModalFrame
      title={title}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-surface" onClick={onClose}>Cancel</button>
          <button type="button" className={`btn ${danger ? "btn-danger" : "btn-primary"}`} onClick={() => { onConfirm(); onClose(); }}>
            {confirmLabel}
          </button>
        </>
      }
    >
      <p style={{ fontSize: "0.9rem", color: "var(--text-muted)" }}>{message}</p>
    </ModalFrame>
  );
}

// ---------- Quick Command / Search Modal ----------
export function CommandSearchModal({ onNavigate, onOpenStudent, onClose }) {
  const { students } = useStore();
  const [q, setQ] = useState("");
  const inputRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const pages = [
    { id: "home", label: "Home Overview", icon: Wallet },
    { id: "students", label: "Students Roster", icon: Users },
    { id: "fees", label: "Fees & Receipts", icon: Wallet },
    { id: "attendance", label: "Daily Attendance", icon: CalendarCheck },
    { id: "tests", label: "Tests & Marks", icon: ClipboardList },
    { id: "syllabus", label: "Syllabus & Teaching Log", icon: BookOpen },
    { id: "sources", label: "Sources & Files", icon: FolderOpen },
    { id: "updates", label: "Parent WhatsApp Updates", icon: MessageCircle },
    { id: "profile", label: "Profile & Settings", icon: UserCircle2 },
  ].filter((p) => !q || p.label.toLowerCase().includes(q.toLowerCase()));

  const stuMatches = students
    .filter((s) => !q || `${s.name} ${s.studentClass} ${s.batch} ${s.phone}`.toLowerCase().includes(q.toLowerCase()))
    .slice(0, 8);

  return (
    <ModalFrame title="Quick Search" onClose={onClose}>
      <div className="search-box" style={{ maxWidth: "none" }}>
        <Search size={16} />
        <input
          ref={inputRef}
          className="input"
          placeholder="Jump to student or section…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      {stuMatches.length > 0 && (
        <div>
          <div className="nav-group-label" style={{ paddingLeft: 2 }}>Students</div>
          <div className="list-stack" style={{ gap: 6 }}>
            {stuMatches.map((s) => (
              <button
                key={s.id}
                type="button"
                className="nav-item"
                onClick={() => { onOpenStudent(s.id); onClose(); }}
              >
                <Users size={16} />
                <span style={{ fontWeight: 700, color: "var(--text)" }}>{s.name}</span>
                <span className="muted" style={{ marginLeft: "auto", fontSize: "0.76rem" }}>{s.studentClass}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {pages.length > 0 && (
        <div>
          <div className="nav-group-label" style={{ paddingLeft: 2 }}>Pages</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {pages.map((p) => {
              const Icon = p.icon;
              return (
                <button
                  key={p.id}
                  type="button"
                  className="nav-item"
                  onClick={() => { onNavigate(p.id); onClose(); }}
                >
                  <Icon size={16} />
                  <span>{p.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </ModalFrame>
  );
}

// ---------- Local 4-digit Screen Lock Overlay ----------
export function PinLockOverlay({ onUnlock }) {
  const [pin, setPin] = useState("");
  const [err, setErr] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    const res = await verifyPinLock(pin);
    if (res.ok) onUnlock();
    else {
      setErr(res.message);
      setPin("");
    }
  };

  return (
    <div className="boot-screen" style={{ position: "fixed", inset: 0, zIndex: 100 }}>
      <form className="login-card" onSubmit={submit} style={{ textAlign: "center" }}>
        <div className="kpi-icon" style={{ width: 48, height: 48, margin: "0 auto 12px" }}>
          <Lock size={22} />
        </div>
        <h2>Screen Locked</h2>
        <p className="subtitle">Enter your 4-digit device PIN to continue.</p>
        <input
          className="input tnum"
          type="password"
          inputMode="numeric"
          maxLength={4}
          autoFocus
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
          placeholder="••••"
          style={{ marginTop: 18, textAlign: "center", fontSize: "1.4rem", letterSpacing: "0.4em" }}
        />
        {err && <div className="login-alert">{err}</div>}
        <button type="submit" className="btn btn-primary" style={{ width: "100%", marginTop: 16 }} disabled={pin.length !== 4}>
          Unlock
        </button>
      </form>
    </div>
  );
}

export { ModalFrame };
