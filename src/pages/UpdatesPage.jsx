import React, { useState, useMemo } from "react";
import { Send, Copy, BookmarkPlus, Trash2, RotateCcw, CheckCircle2 } from "lucide-react";
import { useStore } from "../hooks/useFirestoreStore.jsx";
import { UPD_LABELS, TEMPLATE_VARS, NCERT_SYLLABUS } from "../data/ncert.js";
import {
  getBuiltInTemplate,
  fillTemplate,
  buildWaUrl,
  formatMoney,
  formatMonthLabel,
  formatDate,
  getTodayISO,
  getCurrentMonthKey,
  computeMonthlyFeeStats,
  getStudentAttendanceStats,
  getStudentTestResults,
} from "../utils/helpers.js";

export default function UpdatesPage() {
  const {
    students,
    payments,
    attendance,
    tests,
    settings,
    updateTemplates,
    updateLogs,
    saveUpdateTemplate,
    deleteUpdateTemplate,
    addUpdateLog,
    deleteUpdateLog,
    showToast,
  } = useStore();

  const [text, setText] = useState(() => getBuiltInTemplate("homework", settings));
  const [tplName, setTplName] = useState("");
  const [audience, setAudience] = useState("all");
  const [classFilter, setClassFilter] = useState("all");
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [sentIds, setSentIds] = useState(new Set());
  const [topicClass, setTopicClass] = useState("Class 8");
  const [topicSubj, setTopicSubj] = useState("Maths");
  const [pickedTopic, setPickedTopic] = useState("");

  const cur = settings.currency || "₹";
  const ym = getCurrentMonthKey();
  const today = getTodayISO();
  const active = useMemo(() => students.filter((s) => s.status === "active"), [students]);
  const classes = useMemo(() => Array.from(new Set(active.map((s) => s.studentClass).filter(Boolean))).sort(), [active]);
  const feeStats = useMemo(() => computeMonthlyFeeStats(students, payments, ym, settings.defaultDueDay), [students, payments, ym, settings.defaultDueDay]);
  const todayAtt = attendance.find((a) => a.date === today)?.records || {};

  const applyAudience = (kind) => {
    setAudience(kind);
    setSentIds(new Set());
    let targets = active;
    if (kind === "fee") targets = feeStats.rows.filter((r) => r.status.balance > 0).map((r) => r.student);
    else if (kind === "absent") targets = active.filter((s) => todayAtt[s.id] === "A");
    else if (kind === "weak") targets = active.filter((s) => {
      const r = getStudentTestResults(tests, s.id);
      return r.length && r.reduce((a, b) => a + b.pct, 0) / r.length < 50;
    });
    setSelectedIds(new Set(targets.map((s) => s.id)));
  };

  const visibleStudents = active.filter((s) => (classFilter === "all" ? true : s.studentClass === classFilter));
  const queue = visibleStudents.filter((s) => (selectedIds.size > 0 ? selectedIds.has(s.id) : true));
  const remaining = queue.filter((s) => !sentIds.has(s.id));

  const buildForStudent = (s) => {
    const feeRow = feeStats.rows.find((r) => r.student.id === s.id);
    const att = getStudentAttendanceStats(attendance, s.id, ym);
    const res = getStudentTestResults(tests, s.id);
    return fillTemplate(text, {
      parent: s.parentName || "Parent",
      student: s.name,
      class: s.studentClass,
      fee: feeRow ? formatMoney(feeRow.status.balance || feeRow.status.expected, cur) : "",
      month: formatMonthLabel(ym),
      upi: settings.upiId || "—",
      date: formatDate(today),
      attendance: att.total ? `${att.pct}% (${att.present}P/${att.total})` : "—",
      result: res[0] ? `${res[0].score}/${res[0].max} (${res[0].pct}%)` : "—",
      subject: topicSubj,
      topic: pickedTopic || "—",
      testdate: formatDate(today),
    });
  };

  const handleSendNext = async () => {
    const nextStu = remaining[0];
    if (!nextStu) {
      showToast("All selected parents already sent!", "info");
      return;
    }
    const url = buildWaUrl(nextStu.phone, buildForStudent(nextStu), settings.countryCode);
    window.open(url, "_blank", "noopener,noreferrer");
    const nextSent = new Set(sentIds);
    nextSent.add(nextStu.id);
    setSentIds(nextSent);
    if (nextSent.size === 1) {
      await addUpdateLog({ text, sent: 1, total: queue.length });
    }
  };

  const copyGroup = async () => {
    const generic = fillTemplate(text, { parent: "Parents", student: "all students", class: classFilter === "all" ? "All Classes" : classFilter, subject: topicSubj, topic: pickedTopic || "—", upi: settings.upiId || "—" });
    await navigator.clipboard.writeText(generic);
    showToast("Copied group message to clipboard", "success");
  };

  const saveTpl = async () => {
    if (!tplName.trim() || !text.trim()) return;
    await saveUpdateTemplate({ name: tplName.trim(), text });
    setTplName("");
    showToast("Template saved", "success");
  };

  const chapters = (NCERT_SYLLABUS[topicClass]?.[topicSubj] || []).flatMap((b) => b.chapters);

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Parent Updates</h1>
          <p>Compose once, personalize automatically, and step through parents in WhatsApp</p>
        </div>
        <button type="button" className="btn btn-surface btn-sm" onClick={copyGroup}>
          <Copy size={15} /> Copy Group Msg
        </button>
      </div>

      <div className="grid-2">
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div>
            <div className="nav-group-label" style={{ paddingLeft: 0 }}>Built-in Templates ({settings.waLang})</div>
            <div className="chip-row">
              {UPD_LABELS.map(([k, label]) => (
                <button key={k} type="button" className="chip" onClick={() => { setText(getBuiltInTemplate(k, settings)); setSentIds(new Set()); }}>
                  {label}
                </button>
              ))}
            </div>
          </div>

          {updateTemplates.length > 0 && (
            <div>
              <div className="nav-group-label" style={{ paddingLeft: 0 }}>Saved Templates</div>
              <div className="chip-row">
                {updateTemplates.map((t) => (
                  <span key={t.id} className="chip" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <button type="button" onClick={() => setText(t.text)}>{t.name}</button>
                    <button type="button" onClick={() => deleteUpdateTemplate(t.id)} aria-label={`Delete ${t.name}`}><Trash2 size={12} /></button>
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="field">
            <label>Message Draft</label>
            <textarea className="textarea" style={{ minHeight: 150 }} value={text} onChange={(e) => setText(e.target.value)} />
          </div>

          <div className="chip-row" style={{ gap: 5 }}>
            {TEMPLATE_VARS.map((v) => (
              <button key={v} type="button" className="badge badge-neutral" onClick={() => setText((prev) => `${prev}${prev.endsWith(" ") || !prev ? "" : " "}${v}`)}>
                {v}
              </button>
            ))}
          </div>

          <div className="form-grid form-grid-3" style={{ gap: 8 }}>
            <select className="select" value={topicClass} onChange={(e) => setTopicClass(e.target.value)}>
              {Object.keys(NCERT_SYLLABUS).map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select className="select" value={topicSubj} onChange={(e) => setTopicSubj(e.target.value)}>
              {Object.keys(NCERT_SYLLABUS[topicClass] || {}).map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <select className="select" value={pickedTopic} onChange={(e) => setPickedTopic(e.target.value)}>
              <option value="">Topic picker…</option>
              {chapters.map((ch) => <option key={ch} value={ch}>{ch}</option>)}
            </select>
          </div>

          <div style={{ display: "flex", gap: 8 }}>
            <input className="input" placeholder="Save draft as template…" value={tplName} onChange={(e) => setTplName(e.target.value)} />
            <button type="button" className="btn btn-soft btn-sm" onClick={saveTpl}><BookmarkPlus size={15} /> Save</button>
          </div>
        </div>

        <div className="list-stack" style={{ gap: 14 }}>
          <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
              <h2 style={{ fontSize: "1rem" }}>Audience &amp; Send Queue</h2>
              <span className="badge badge-paid tnum">{sentIds.size} / {queue.length} sent</span>
            </div>

            <div className="chip-row">
              {[
                ["all", "All Active"],
                ["fee", "Fee Pending"],
                ["absent", "Absent Today"],
                ["weak", "Low Score"],
              ].map(([k, lbl]) => (
                <button key={k} type="button" className={`chip ${audience === k ? "active" : ""}`} onClick={() => applyAudience(k)}>{lbl}</button>
              ))}
              {classes.length > 0 && (
                <select className="select" style={{ width: "auto", padding: "5px 9px", fontSize: "0.78rem" }} value={classFilter} onChange={(e) => setClassFilter(e.target.value)}>
                  <option value="all">All Classes</option>
                  {classes.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              )}
            </div>

            <div style={{ background: "var(--bg-surface-2)", border: "1px solid var(--border)", borderRadius: "var(--radius-sm)", padding: 12, fontSize: "0.84rem", whiteSpace: "pre-wrap" }}>
              <div className="muted" style={{ fontSize: "0.75rem", marginBottom: 4 }}>
                Preview for {remaining[0]?.name || queue[0]?.name || "Student"}
              </div>
              {(remaining[0] || queue[0]) ? buildForStudent(remaining[0] || queue[0]) : "Add students to preview personalized messages."}
            </div>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" className="btn btn-wa" style={{ flex: 1 }} disabled={!remaining.length} onClick={handleSendNext}>
                <Send size={15} /> {remaining.length ? `Send Next (${remaining[0].name.split(" ")[0]})` : "Queue Complete"}
              </button>
              <button type="button" className="btn btn-surface btn-sm" onClick={() => setSentIds(new Set())}>
                <RotateCcw size={14} /> Reset
              </button>
            </div>

            <div style={{ maxHeight: 190, overflowY: "auto", display: "flex", flexDirection: "column", gap: 6 }}>
              {queue.map((s) => (
                <div key={s.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: "0.84rem", padding: "6px 8px", borderRadius: 8, background: sentIds.has(s.id) ? "var(--paid-soft)" : "transparent" }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                    {sentIds.has(s.id) && <CheckCircle2 size={14} color="var(--paid)" />}
                    <strong>{s.name}</strong> <span className="muted">{s.studentClass}</span>
                  </span>
                  <a href={buildWaUrl(s.phone, buildForStudent(s), settings.countryCode)} target="_blank" rel="noopener noreferrer" onClick={() => setSentIds((prev) => new Set(prev).add(s.id))} className="btn btn-soft btn-xs">
                    Open
                  </a>
                </div>
              ))}
            </div>
          </div>

          {updateLogs.length > 0 && (
            <div className="card card-compact">
              <h2 style={{ fontSize: "0.95rem", marginBottom: 8 }}>Recent History</h2>
              <div className="list-stack" style={{ gap: 7 }}>
                {[...updateLogs].sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 5).map((l) => (
                  <div key={l.id} className="list-row" style={{ padding: "8px 10px" }}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="truncate" style={{ fontSize: "0.82rem", fontWeight: 600 }}>{l.text}</div>
                      <div className="row-sub">{new Date(l.ts).toLocaleDateString()} · {l.sent}/{l.total} queued</div>
                    </div>
                    <button type="button" className="btn-icon" style={{ width: 28, height: 28 }} onClick={() => deleteUpdateLog(l.id)} aria-label="Delete log">
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
