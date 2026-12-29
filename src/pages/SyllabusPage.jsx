import React, { useState } from "react";
import { BookOpen, ExternalLink, Plus, Trash2, Upload, Eye, CheckCircle2, Circle } from "lucide-react";
import { useStore } from "../hooks/useFirestoreStore.jsx";
import { NCERT_SYLLABUS, getNcertPdfUrl, CLASSES, SUBJECTS } from "../data/ncert.js";
import { getTodayISO, formatDate, idbPutFile } from "../utils/helpers.js";

export default function SyllabusPage({ initialTab = "syllabus", onPreviewFile }) {
  const {
    syllabus,
    teachingLogs,
    sources,
    saveSyllabusItem,
    deleteSyllabusItem,
    saveTeachingLog,
    deleteTeachingLog,
    saveSource,
    deleteSource,
    showToast,
  } = useStore();

  const [tab, setTab] = useState(initialTab);
  const [cls, setCls] = useState("Class 8");
  const [subj, setSubj] = useState("Maths");
  const [customChapter, setCustomChapter] = useState("");
  const [logForm, setLogForm] = useState({ date: getTodayISO(), classLabel: "Class 8", topic: "" });
  const [srcForm, setSrcForm] = useState({ title: "", studentClass: "Class 8", subject: "Maths", link: "" });
  const [srcFile, setSrcFile] = useState(null);

  const books = NCERT_SYLLABUS[cls]?.[subj] || [];

  const getItem = (chapter) => syllabus.find((x) => x.studentClass === cls && x.subject === subj && x.chapter === chapter);

  const toggleChapter = async (chapter, book, pdfUrl) => {
    const existing = getItem(chapter);
    await saveSyllabusItem({
      id: existing?.id,
      studentClass: cls,
      subject: subj,
      book,
      chapter,
      pdfUrl,
      done: !(existing?.done),
      upcomingTest: Boolean(existing?.upcomingTest),
    });
  };

  const toggleUpcoming = async (chapter, book, pdfUrl) => {
    const existing = getItem(chapter);
    await saveSyllabusItem({
      id: existing?.id,
      studentClass: cls,
      subject: subj,
      book,
      chapter,
      pdfUrl,
      done: Boolean(existing?.done),
      upcomingTest: !(existing?.upcomingTest),
    });
  };

  const addCustom = async (e) => {
    e.preventDefault();
    if (!customChapter.trim()) return;
    await saveSyllabusItem({
      studentClass: cls,
      subject: subj,
      book: "Custom",
      chapter: customChapter.trim(),
      pdfUrl: "",
      done: false,
      upcomingTest: false,
    });
    setCustomChapter("");
    showToast("Chapter added", "success");
  };

  const addLog = async (e) => {
    e.preventDefault();
    if (!logForm.topic.trim()) return;
    await saveTeachingLog(logForm);
    setLogForm({ date: getTodayISO(), classLabel: logForm.classLabel, topic: "" });
    showToast("Teaching log saved", "success");
  };

  const addSource = async (e) => {
    e.preventDefault();
    if (!srcForm.title.trim()) return;
    const saved = await saveSource({ ...srcForm, fileMeta: "" });
    if (srcFile && saved?.id) {
      const key = `src_${saved.id}`;
      await idbPutFile(key, srcFile, srcFile.name);
      await saveSource({ ...saved, fileMeta: `${key}|${srcFile.name}` });
    }
    setSrcForm({ title: "", studentClass: "Class 8", subject: "Maths", link: "" });
    setSrcFile(null);
    showToast("Source added", "success");
  };

  const customItems = syllabus.filter((x) => x.studentClass === cls && x.subject === subj && x.book === "Custom");

  return (
    <>
      <div className="page-header">
        <div>
          <h1>{tab === "sources" ? "Sources & Files" : "Syllabus & Teaching Log"}</h1>
          <p>NCERT chapters, daily teaching log, and local study files</p>
        </div>
      </div>

      <div className="tabs">
        <button type="button" className={`tab-btn ${tab === "syllabus" ? "active" : ""}`} onClick={() => setTab("syllabus")}>NCERT Syllabus</button>
        <button type="button" className={`tab-btn ${tab === "log" ? "active" : ""}`} onClick={() => setTab("log")}>Teaching Log ({teachingLogs.length})</button>
        <button type="button" className={`tab-btn ${tab === "sources" ? "active" : ""}`} onClick={() => setTab("sources")}>Sources &amp; Files ({sources.length})</button>
      </div>

      {tab === "syllabus" && (
        <>
          <div className="toolbar">
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <select className="select" style={{ width: "auto" }} value={cls} onChange={(e) => setCls(e.target.value)}>
                {Object.keys(NCERT_SYLLABUS).map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <select className="select" style={{ width: "auto" }} value={subj} onChange={(e) => setSubj(e.target.value)}>
                {Object.keys(NCERT_SYLLABUS[cls] || {}).map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <form onSubmit={addCustom} style={{ display: "flex", gap: 8 }}>
              <input className="input" placeholder="Add custom chapter…" value={customChapter} onChange={(e) => setCustomChapter(e.target.value)} />
              <button type="submit" className="btn btn-primary btn-sm"><Plus size={15} /> Add</button>
            </form>
          </div>

          {books.map((bk) => (
            <div key={bk.code} className="card">
              <h2 style={{ fontSize: "1rem", display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
                <BookOpen size={17} color="var(--primary)" /> {bk.book}
              </h2>
              <div className="list-stack" style={{ gap: 8 }}>
                {bk.chapters.map((ch, idx) => {
                  const st = getItem(ch);
                  const url = getNcertPdfUrl(bk.code, idx, bk.byUnit);
                  return (
                    <div key={ch} className="list-row" style={{ padding: "10px 12px" }}>
                      <button type="button" className="list-row-left" style={{ textAlign: "left" }} onClick={() => toggleChapter(ch, bk.book, url)}>
                        {st?.done ? <CheckCircle2 size={18} color="var(--paid)" /> : <Circle size={18} color="var(--text-muted)" />}
                        <span style={{ fontWeight: 600, fontSize: "0.88rem", textDecoration: st?.done ? "line-through" : "none", color: st?.done ? "var(--text-muted)" : "var(--text)" }}>
                          {ch}
                        </span>
                      </button>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button type="button" className={`chip ${st?.upcomingTest ? "active" : ""}`} style={{ padding: "4px 9px", fontSize: "0.72rem" }} onClick={() => toggleUpcoming(ch, bk.book, url)}>
                          {st?.upcomingTest ? "Test Soon" : "Mark Test"}
                        </button>
                        <a href={url} target="_blank" rel="noopener noreferrer" className="btn btn-soft btn-xs">
                          PDF <ExternalLink size={12} />
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}

          {customItems.length > 0 && (
            <div className="card">
              <h2 style={{ fontSize: "1rem", marginBottom: 10 }}>Custom Chapters</h2>
              <div className="list-stack" style={{ gap: 8 }}>
                {customItems.map((it) => (
                  <div key={it.id} className="list-row" style={{ padding: "9px 12px" }}>
                    <button type="button" className="list-row-left" style={{ textAlign: "left" }} onClick={() => saveSyllabusItem({ ...it, done: !it.done })}>
                      {it.done ? <CheckCircle2 size={18} color="var(--paid)" /> : <Circle size={18} color="var(--text-muted)" />}
                      <span style={{ fontWeight: 600, fontSize: "0.88rem" }}>{it.chapter}</span>
                    </button>
                    <button type="button" className="btn-icon" style={{ width: 30, height: 30 }} onClick={() => deleteSyllabusItem(it.id)} aria-label="Delete chapter">
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {tab === "log" && (
        <div className="grid-2">
          <form className="card form-grid" onSubmit={addLog} style={{ gap: 12, alignSelf: "start" }}>
            <h2 style={{ fontSize: "1rem" }}>Add Teaching Log</h2>
            <div className="form-grid form-grid-2">
              <div className="field"><label>Date</label><input className="input" type="date" value={logForm.date} onChange={(e) => setLogForm((p) => ({ ...p, date: e.target.value }))} /></div>
              <div className="field"><label>Class / Batch</label><input className="input" placeholder="e.g. Class 8 · 4 PM" value={logForm.classLabel} onChange={(e) => setLogForm((p) => ({ ...p, classLabel: e.target.value }))} /></div>
            </div>
            <div className="field"><label>Topic Covered *</label><textarea className="textarea" required value={logForm.topic} onChange={(e) => setLogForm((p) => ({ ...p, topic: e.target.value }))} placeholder="What was taught today?" /></div>
            <button type="submit" className="btn btn-primary btn-sm"><Plus size={15} /> Save Entry</button>
          </form>

          <div className="list-stack">
            {[...teachingLogs].sort((a, b) => (b.date || "").localeCompare(a.date || "")).map((l) => (
              <div key={l.id} className="card card-compact" style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                <div>
                  <div className="row-sub">{formatDate(l.date)} · {l.classLabel}</div>
                  <div style={{ marginTop: 4, fontSize: "0.9rem", fontWeight: 500 }}>{l.topic}</div>
                </div>
                <button type="button" className="btn-icon" style={{ width: 30, height: 30 }} onClick={() => deleteTeachingLog(l.id)} aria-label="Delete log">
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "sources" && (
        <div className="grid-2">
          <form className="card form-grid" onSubmit={addSource} style={{ gap: 12, alignSelf: "start" }}>
            <h2 style={{ fontSize: "1rem" }}>Add Study Source</h2>
            <div className="field"><label>Title *</label><input className="input" required value={srcForm.title} onChange={(e) => setSrcForm((p) => ({ ...p, title: e.target.value }))} placeholder="e.g. Algebra Practice Worksheet" /></div>
            <div className="form-grid form-grid-2">
              <div className="field"><label>Class</label><select className="select" value={srcForm.studentClass} onChange={(e) => setSrcForm((p) => ({ ...p, studentClass: e.target.value }))}>{CLASSES.map((c) => <option key={c} value={c}>{c}</option>)}</select></div>
              <div className="field"><label>Subject</label><select className="select" value={srcForm.subject} onChange={(e) => setSrcForm((p) => ({ ...p, subject: e.target.value }))}>{SUBJECTS.map((s) => <option key={s} value={s}>{s}</option>)}</select></div>
            </div>
            <div className="field"><label>Web Link (optional)</label><input className="input" type="url" placeholder="https://…" value={srcForm.link} onChange={(e) => setSrcForm((p) => ({ ...p, link: e.target.value }))} /></div>
            <div className="field">
              <label>Local File (PDF / DOCX / XLSX / PPTX / Image — stored on this device)</label>
              <label className="btn btn-surface btn-sm" style={{ width: "fit-content", cursor: "pointer" }}>
                <Upload size={14} /> {srcFile ? srcFile.name : "Choose File"}
                <input type="file" accept=".pdf,.docx,.xlsx,.xls,.pptx,.png,.jpg,.jpeg" hidden onChange={(e) => setSrcFile(e.target.files?.[0] || null)} />
              </label>
            </div>
            <button type="submit" className="btn btn-primary btn-sm"><Plus size={15} /> Save Source</button>
          </form>

          <div className="list-stack">
            {sources.length ? [...sources].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).map((s) => (
              <div key={s.id} className="card card-compact" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                <div style={{ minWidth: 0 }}>
                  <div className="row-title truncate">{s.title}</div>
                  <div className="row-sub">{s.studentClass} · {s.subject}</div>
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  {s.link && <a href={s.link} target="_blank" rel="noopener noreferrer" className="btn btn-soft btn-xs">Link <ExternalLink size={12} /></a>}
                  {s.fileMeta && (
                    <button type="button" className="btn btn-primary btn-xs" onClick={() => {
                      const [k, nm] = s.fileMeta.split("|");
                      onPreviewFile(k, nm);
                    }}>
                      <Eye size={13} /> Open
                    </button>
                  )}
                  <button type="button" className="btn-icon" style={{ width: 30, height: 30 }} onClick={() => deleteSource(s.id)} aria-label="Delete source">
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            )) : <div className="card empty-state"><h3>No sources yet</h3><p>Attach worksheets, question banks, or textbook links here.</p></div>}
          </div>
        </div>
      )}
    </>
  );
}
