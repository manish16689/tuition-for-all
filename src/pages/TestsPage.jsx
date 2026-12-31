import React, { useState } from "react";
import { Plus, Trash2, Upload, Eye, AlertTriangle, Check } from "lucide-react";
import { useStore } from "../hooks/useFirestoreStore.jsx";
import { CLASSES, SUBJECTS } from "../data/ncert.js";
import { getTodayISO, formatDate, idbPutFile, getStudentTestResults } from "../utils/helpers.js";
import { useBackHandler } from "../utils/backNav.js";
import { ModalFrame } from "../components/Modals.jsx";

export default function TestsPage({ onOpenStudent, onPreviewFile }) {
  const { students, tests, saveTest, deleteTest, showToast } = useStore();
  const [creating, setCreating] = useState(false);
  const [activeTestId, setActiveTestId] = useState(null);
  const [form, setForm] = useState({ title: "", subject: "Maths", date: getTodayISO(), studentClass: "Class 8", batch: "", maxMarks: 25 });
  const [scoreDraft, setScoreDraft] = useState({});

  useBackHandler(creating, () => setCreating(false));
  useBackHandler(Boolean(activeTestId), () => setActiveTestId(null));

  const activeStudents = students.filter((s) => s.status === "active");
  const sortedTests = [...tests].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const selectedTest = sortedTests.find((t) => t.id === activeTestId) || null;

  const weakList = activeStudents
    .map((s) => {
      const res = getStudentTestResults(tests, s.id);
      const avg = res.length ? Math.round(res.reduce((a, b) => a + b.pct, 0) / res.length) : null;
      return { student: s, avg };
    })
    .filter((x) => x.avg !== null && x.avg < 50)
    .sort((a, b) => a.avg - b.avg);

  const createTest = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    const saved = await saveTest({ ...form, maxMarks: Math.max(1, Number(form.maxMarks) || 25), scores: {} });
    setCreating(false);
    setForm({ title: "", subject: "Maths", date: getTodayISO(), studentClass: "Class 8", batch: "", maxMarks: 25 });
    setActiveTestId(saved.id);
    setScoreDraft({});
    showToast("Test created", "success");
  };

  const openMarks = (t) => {
    setActiveTestId(t.id);
    setScoreDraft({ ...(t.scores || {}) });
  };

  const saveMarks = async () => {
    if (!selectedTest) return;
    const max = Math.max(1, Number(selectedTest.maxMarks) || 100);
    const cleaned = {};
    for (const [sid, raw] of Object.entries(scoreDraft)) {
      if (raw === "" || raw === null || raw === undefined) continue;
      const n = Number(raw);
      if (Number.isNaN(n) || n < 0 || n > max) {
        showToast(`Scores must be between 0 and ${max}`, "warn");
        return;
      }
      cleaned[sid] = n;
    }
    await saveTest({ ...selectedTest, scores: cleaned });
    showToast("Marks saved", "success");
  };

  const attachPaper = async (t, file) => {
    if (!file) return;
    const key = `paper_${t.id}`;
    await idbPutFile(key, file, file.name);
    await saveTest({ ...t, paperMeta: `${key}|${file.name}` });
    showToast("Question paper attached locally", "success");
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Tests &amp; Marks</h1>
          <p>{sortedTests.length} test{sortedTests.length === 1 ? "" : "s"} logged</p>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setCreating(true)}>
          <Plus size={15} /> Create Test
        </button>
      </div>

      {weakList.length > 0 && (
        <div className="card card-compact" style={{ background: "var(--pending-soft)", borderColor: "var(--pending)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700, fontSize: "0.86rem", color: "var(--pending-ink)", marginBottom: 8 }}>
            <AlertTriangle size={16} /> Weak Students (Avg below 50%)
          </div>
          <div className="chip-row">
            {weakList.map(({ student, avg }) => (
              <button key={student.id} type="button" className="chip" style={{ background: "var(--bg-surface)", color: "var(--pending-ink)", borderColor: "var(--pending)" }} onClick={() => onOpenStudent(student.id)}>
                {student.name} · <span className="tnum">{avg}%</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {sortedTests.length ? (
        <div className="grid-cards">
          {sortedTests.map((t) => {
            const vals = Object.values(t.scores || {}).map(Number).filter((n) => !Number.isNaN(n));
            const avgPct = vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / (vals.length * Math.max(1, t.maxMarks))) * 100) : null;
            return (
              <div key={t.id} className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                  <div>
                    <div className="row-title">{t.title}</div>
                    <div className="row-sub">{t.subject} · {t.studentClass} · {formatDate(t.date)} · Max {t.maxMarks}</div>
                  </div>
                  <div style={{ width: 48, height: 48, borderRadius: 999, background: avgPct !== null ? "var(--accent-soft)" : "var(--bg-surface-2)", color: "var(--text)", border: "1px solid var(--border)", display: "grid", placeItems: "center", fontWeight: 800, fontSize: "0.82rem", flexShrink: 0 }} className="tnum">
                    {avgPct !== null ? `${avgPct}%` : "—"}
                  </div>
                </div>

                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  <button type="button" className="btn btn-primary btn-xs" onClick={() => openMarks(t)}>
                    Enter Marks ({vals.length})
                  </button>
                  <label className="btn btn-surface btn-xs" style={{ cursor: "pointer" }}>
                    <Upload size={13} /> {t.paperMeta ? "Replace Paper" : "Attach Paper"}
                    <input type="file" accept=".pdf,.png,.jpg,.jpeg,.docx" hidden onChange={(e) => attachPaper(t, e.target.files?.[0])} />
                  </label>
                  {t.paperMeta && (
                    <button type="button" className="btn btn-soft btn-xs" onClick={() => {
                      const [k, nm] = t.paperMeta.split("|");
                      onPreviewFile(k, nm);
                    }}>
                      <Eye size={13} /> View
                    </button>
                  )}
                  <button type="button" className="btn-icon" style={{ width: 30, height: 30, marginLeft: "auto" }} onClick={() => deleteTest(t.id)} aria-label="Delete test">
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card empty-state">
          <h3>No tests recorded yet</h3>
          <p>Create a unit test or quiz to log marks, track averages, and spot students needing help.</p>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setCreating(true)}><Plus size={15} /> Create Test</button>
        </div>
      )}

      {creating && (
        <ModalFrame
          title="Create New Test"
          onClose={() => setCreating(false)}
          footer={
            <>
              <button type="button" className="btn btn-surface" onClick={() => setCreating(false)}>Cancel</button>
              <button type="submit" form="new-test-form" className="btn btn-primary">Create Test</button>
            </>
          }
        >
          <form id="new-test-form" onSubmit={createTest} className="form-grid" style={{ gap: 12 }}>
            <div className="field">
              <label>Test Title *</label>
              <input className="input" required maxLength={160} value={form.title} onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))} placeholder="e.g. Ch. 2 Algebra Unit Test" />
            </div>
            <div className="form-grid form-grid-2">
              <div className="field">
                <label>Subject</label>
                <select className="select" value={form.subject} onChange={(e) => setForm((p) => ({ ...p, subject: e.target.value }))}>
                  {SUBJECTS.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div className="field">
                <label>Class</label>
                <select className="select" value={form.studentClass} onChange={(e) => setForm((p) => ({ ...p, studentClass: e.target.value }))}>
                  <option value="All">All Classes</option>
                  {CLASSES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </div>
            <div className="form-grid form-grid-2">
              <div className="field">
                <label>Date</label>
                <input className="input" type="date" value={form.date} onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))} />
              </div>
              <div className="field">
                <label>Max Marks</label>
                <input className="input tnum" type="number" min="1" max="10000" required value={form.maxMarks} onChange={(e) => setForm((p) => ({ ...p, maxMarks: e.target.value }))} />
              </div>
            </div>
          </form>
        </ModalFrame>
      )}

      {selectedTest && (
        <ModalFrame
          title={`Marks — ${selectedTest.title} (Max ${selectedTest.maxMarks})`}
          onClose={() => setActiveTestId(null)}
          footer={
            <>
              <button type="button" className="btn btn-surface" onClick={() => setActiveTestId(null)}>Close</button>
              <button type="button" className="btn btn-primary" onClick={async () => { await saveMarks(); setActiveTestId(null); }}>
                <Check size={15} /> Save Marks
              </button>
            </>
          }
        >
          <div className="list-stack" style={{ gap: 8 }}>
            {activeStudents
              .filter((s) => selectedTest.studentClass === "All" || !selectedTest.studentClass || s.studentClass === selectedTest.studentClass)
              .map((s) => (
                <div key={s.id} className="list-row" style={{ padding: "8px 12px" }}>
                  <div>
                    <div className="row-title">{s.name}</div>
                    <div className="row-sub">{s.studentClass}</div>
                  </div>
                  <input
                    className="input tnum"
                    type="number"
                    min="0"
                    max={selectedTest.maxMarks}
                    step="0.5"
                    style={{ width: 92, textAlign: "center" }}
                    placeholder={`0–${selectedTest.maxMarks}`}
                    value={scoreDraft[s.id] ?? ""}
                    onChange={(e) => setScoreDraft((p) => ({ ...p, [s.id]: e.target.value }))}
                  />
                </div>
              ))}
          </div>
        </ModalFrame>
      )}
    </>
  );
}
