import React, { useState, useMemo, useRef, useEffect } from "react";
import {
  Send,
  Copy,
  BookmarkPlus,
  Trash2,
  RotateCcw,
  CheckCircle2,
  Calendar,
  Clock,
  Check,
  AlertCircle,
  History,
} from "lucide-react";
import { useStore } from "../hooks/useFirestoreStore.jsx";
import { UPD_LABELS, TEMPLATE_VARS, NCERT_SYLLABUS } from "../data/ncert.js";
import {
  getBuiltInTemplate,
  fillTemplate,
  buildWaUrl,
  formatMoney,
  formatMonthLabel,
  formatDate,
  formatTime12h,
  getTodayISO,
  shiftDaysISO,
  getCurrentMonthKey,
  computeMonthlyFeeStats,
  getStudentAttendanceStats,
  getStudentTestResults,
  cleanPhone,
  openExternalUrl,
  copyTextSafe,
} from "../utils/helpers.js";

const MAX_DRAFT_LEN = 2000;

function firstSubjectForClass(cls) {
  const subjects = Object.keys(NCERT_SYLLABUS[cls] || {});
  return subjects.includes("Maths") ? "Maths" : subjects[0] || "";
}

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

  const initialLang = settings.waLang === "hinglish" ? "hinglish" : "english";
  const [tplLang, setTplLang] = useState(initialLang);
  const [activeTpl, setActiveTpl] = useState("homework");
  const [activeSavedId, setActiveSavedId] = useState(null);
  const [text, setText] = useState(() => getBuiltInTemplate("homework", settings, initialLang));
  const [tplName, setTplName] = useState("");
  const [savingTpl, setSavingTpl] = useState(false);

  // Audience & selection state (explicit excludedIds avoids empty filter falling back to ALL)
  const [audience, setAudience] = useState("all");
  const [classFilter, setClassFilter] = useState("all");
  const [excludedIds, setExcludedIds] = useState(() => new Set());
  const [sentIds, setSentIds] = useState(() => new Set());

  // Customizable dates & topic picker
  const today = getTodayISO();
  const [upcomingDate, setUpcomingDate] = useState(() => shiftDaysISO(1));
  const [upcomingTime, setUpcomingTime] = useState("");
  const [feeMonth, setFeeMonth] = useState(() => getCurrentMonthKey());
  const [topicClass, setTopicClass] = useState("Class 8");
  const [topicSubj, setTopicSubj] = useState(() => firstSubjectForClass("Class 8"));
  const [pickedTopic, setPickedTopic] = useState("");

  const textareaRef = useRef(null);
  const activeLogRef = useRef({ id: null, ts: null });

  // Sync default class picker if active students use another NCERT class
  useEffect(() => {
    const classKeys = Object.keys(NCERT_SYLLABUS);
    if (!classKeys.includes(topicClass) && classKeys.length) {
      const nextCls = classKeys[0];
      setTopicClass(nextCls);
      setTopicSubj(firstSubjectForClass(nextCls));
      setPickedTopic("");
    }
  }, [topicClass]);

  const cur = settings.currency || "₹";
  const ym = feeMonth || getCurrentMonthKey();

  const active = useMemo(() => students.filter((s) => s.status === "active"), [students]);
  const classes = useMemo(
    () => Array.from(new Set(active.map((s) => s.studentClass).filter(Boolean))).sort(),
    [active]
  );

  const feeStats = useMemo(
    () => computeMonthlyFeeStats(students, payments, ym, settings.defaultDueDay),
    [students, payments, ym, settings.defaultDueDay]
  );

  const todayAtt = useMemo(
    () => attendance.find((a) => a.date === today)?.records || {},
    [attendance, today]
  );

  const feePendingSet = useMemo(
    () => new Set(feeStats.rows.filter((r) => r.status.balance > 0).map((r) => r.student.id)),
    [feeStats]
  );
  const absentSet = useMemo(
    () => new Set(active.filter((s) => todayAtt[s.id] === "A").map((s) => s.id)),
    [active, todayAtt]
  );
  const weakSet = useMemo(
    () =>
      new Set(
        active
          .filter((s) => {
            const r = getStudentTestResults(tests, s.id);
            return r.length > 0 && r.reduce((a, b) => a + b.pct, 0) / r.length < 50;
          })
          .map((s) => s.id)
      ),
    [active, tests]
  );

  const visibleStudents = useMemo(
    () => active.filter((s) => (classFilter === "all" ? true : s.studentClass === classFilter)),
    [active, classFilter]
  );

  const audienceCounts = useMemo(
    () => ({
      all: visibleStudents.length,
      fee: visibleStudents.filter((s) => feePendingSet.has(s.id)).length,
      absent: visibleStudents.filter((s) => absentSet.has(s.id)).length,
      weak: visibleStudents.filter((s) => weakSet.has(s.id)).length,
    }),
    [visibleStudents, feePendingSet, absentSet, weakSet]
  );

  const audienceStudents = useMemo(() => {
    if (audience === "fee") return visibleStudents.filter((s) => feePendingSet.has(s.id));
    if (audience === "absent") return visibleStudents.filter((s) => absentSet.has(s.id));
    if (audience === "weak") return visibleStudents.filter((s) => weakSet.has(s.id));
    return visibleStudents;
  }, [visibleStudents, audience, feePendingSet, absentSet, weakSet]);

  const queue = useMemo(
    () => audienceStudents.filter((s) => !excludedIds.has(s.id)),
    [audienceStudents, excludedIds]
  );

  const sentInQueueCount = useMemo(
    () => queue.filter((s) => sentIds.has(s.id)).length,
    [queue, sentIds]
  );

  const remaining = useMemo(
    () => queue.filter((s) => !sentIds.has(s.id)),
    [queue, sentIds]
  );

  const formattedUpcomingDate = upcomingDate ? formatDate(upcomingDate) : formatDate(today);
  const formattedUpcomingTime = formatTime12h(upcomingTime);
  const hasSeparateTimeLine = /^Time:[ \t]*$/im.test(text);
  const resolvedTestDate =
    formattedUpcomingTime && !hasSeparateTimeLine
      ? `${formattedUpcomingDate}, ${formattedUpcomingTime}`
      : formattedUpcomingDate;

  const fillWithTimeLine = (tplText, ctx) => {
    let out = fillTemplate(tplText, ctx);
    if (formattedUpcomingTime && /^Time:[ \t]*$/im.test(out)) {
      out = out.replace(/^Time:[ \t]*$/im, `Time: ${formattedUpcomingTime}`);
    }
    return out;
  };

  const resetSendProgress = () => {
    setSentIds(new Set());
    activeLogRef.current = { id: null, ts: null };
  };

  const selectBuiltIn = (key, lang = tplLang) => {
    setActiveTpl(key);
    setActiveSavedId(null);
    setText(getBuiltInTemplate(key, settings, lang === initialLang ? "" : lang));
    resetSendProgress();
  };

  const switchLang = (nextLang) => {
    setTplLang(nextLang);
    if (activeTpl) {
      setText(getBuiltInTemplate(activeTpl, settings, nextLang));
      resetSendProgress();
    }
  };

  const applyAudience = (kind) => {
    setAudience(kind);
    setExcludedIds(new Set());
    resetSendProgress();
  };

  const handleClassFilterChange = (val) => {
    setClassFilter(val);
    setExcludedIds(new Set());
    resetSendProgress();
  };

  const handleTopicClassChange = (nextClass) => {
    setTopicClass(nextClass);
    const validSubjects = Object.keys(NCERT_SYLLABUS[nextClass] || {});
    if (!validSubjects.includes(topicSubj)) {
      setTopicSubj(firstSubjectForClass(nextClass));
    }
    setPickedTopic("");
  };

  const handleTopicSubjChange = (nextSubj) => {
    setTopicSubj(nextSubj);
    setPickedTopic("");
  };

  const insertVar = (token) => {
    const el = textareaRef.current;
    if (!el || typeof el.selectionStart !== "number") {
      setText((prev) => `${prev}${prev.endsWith(" ") || !prev ? "" : " "}${token}`);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    setText((prev) => {
      const next = `${prev.slice(0, start)}${token}${prev.slice(end)}`;
      return next.slice(0, MAX_DRAFT_LEN);
    });
    requestAnimationFrame(() => {
      el.focus();
      const pos = Math.min(start + token.length, MAX_DRAFT_LEN);
      el.setSelectionRange(pos, pos);
    });
  };

  const toggleStudentIncluded = (id) => {
    setExcludedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const buildForStudent = (s) => {
    const feeRow = feeStats.rows.find((r) => r.student.id === s.id);
    const att = getStudentAttendanceStats(attendance, s.id, ym);
    const res = getStudentTestResults(tests, s.id);
    return fillWithTimeLine(text, {
      parent: s.parentName || "Parent",
      student: s.name,
      class: s.studentClass || "",
      fee: feeRow ? formatMoney(feeRow.status.balance > 0 ? feeRow.status.balance : feeRow.status.expected, cur) : "",
      month: formatMonthLabel(ym),
      upi: settings.upiId || "—",
      date: formatDate(today),
      attendance: att.total ? `${att.pct}% (${att.present}P/${att.total})` : "—",
      result: res[0] ? `${res[0].score}/${res[0].max} (${res[0].pct}%)` : "—",
      subject: topicSubj || "—",
      topic: pickedTopic.trim() || "—",
      testdate: resolvedTestDate,
    });
  };

  const buildGroupMessage = () =>
    fillWithTimeLine(text, {
      parent: "Parents",
      student: "all students",
      class: classFilter === "all" ? "All Classes" : classFilter,
      fee: "the monthly tuition fee",
      month: formatMonthLabel(ym),
      upi: settings.upiId || "—",
      date: formatDate(today),
      attendance: "monthly attendance",
      result: "latest test result",
      subject: topicSubj || "—",
      topic: pickedTopic.trim() || "—",
      testdate: resolvedTestDate,
    });

  const persistSendLog = async (nextSentSet) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const total = Math.max(queue.length, 1);
    const sentInQueue = queue.filter((s) => nextSentSet.has(s.id)).length;
    const sent = Math.min(Math.max(sentInQueue, 1), total);
    try {
      if (!activeLogRef.current.id) {
        const ts = Date.now();
        const id = await addUpdateLog({ text: trimmed, sent, total, ts });
        if (id) activeLogRef.current = { id, ts };
      } else {
        await addUpdateLog({
          id: activeLogRef.current.id,
          ts: activeLogRef.current.ts,
          text: trimmed,
          sent,
          total,
        });
      }
    } catch (err) {
      showToast(err?.message || "Could not save send history", "warn");
    }
  };

  const triggerWhatsAppForStudent = (student) => {
    if (!text.trim()) {
      showToast("Write a message first", "warn");
      return;
    }
    const msg = buildForStudent(student);
    const hasPhone = Boolean(cleanPhone(student.phone, settings.countryCode));
    const url = buildWaUrl(student.phone, msg, settings.countryCode);
    openExternalUrl(url);
    if (!hasPhone) {
      showToast(`No phone for ${student.name} — pick contact in WhatsApp`, "warn");
    }
    const nextSent = new Set(sentIds);
    nextSent.add(student.id);
    setSentIds(nextSent);
    persistSendLog(nextSent);
  };

  const handleSendNext = () => {
    const nextStu = remaining[0];
    if (!nextStu) {
      showToast(queue.length ? "All selected parents already sent!" : "No students in queue", "info");
      return;
    }
    triggerWhatsAppForStudent(nextStu);
  };

  const toggleSentManual = (id) => {
    setSentIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const copyGroup = async () => {
    if (!text.trim()) {
      showToast("Write a message first", "warn");
      return;
    }
    const ok = await copyTextSafe(buildGroupMessage());
    showToast(ok ? "Copied group message" : "Copy blocked — please copy manually", ok ? "success" : "warn");
  };

  const copyForStudent = async (student) => {
    if (!text.trim()) {
      showToast("Write a message first", "warn");
      return;
    }
    const ok = await copyTextSafe(buildForStudent(student));
    showToast(ok ? `Copied for ${student.name.split(" ")[0]}` : "Copy failed — please copy manually", ok ? "success" : "warn");
  };

  const saveTpl = async () => {
    const cleanName = tplName.trim();
    const cleanText = text.trim();
    if (!cleanName) {
      showToast("Enter a template name first", "warn");
      return;
    }
    if (!cleanText) {
      showToast("Write a message before saving", "warn");
      return;
    }
    setSavingTpl(true);
    try {
      const existing = updateTemplates.find((t) => t.name.toLowerCase() === cleanName.toLowerCase());
      await saveUpdateTemplate({ id: existing?.id, name: cleanName, text: cleanText });
      setTplName("");
      showToast(existing ? "Template updated" : "Template saved", "success");
    } catch (err) {
      showToast(err?.message || "Failed to save template", "error");
    } finally {
      setSavingTpl(false);
    }
  };

  const handleDeleteTemplate = async (tpl) => {
    try {
      await deleteUpdateTemplate(tpl.id);
      if (activeSavedId === tpl.id) setActiveSavedId(null);
      showToast("Template deleted", "info");
    } catch (err) {
      showToast(err?.message || "Failed to delete template", "error");
    }
  };

  const handleDeleteLog = async (id) => {
    try {
      await deleteUpdateLog(id);
      if (activeLogRef.current.id === id) activeLogRef.current = { id: null, ts: null };
      showToast("History entry removed", "info");
    } catch (err) {
      showToast(err?.message || "Failed to delete history entry", "error");
    }
  };

  const reuseLog = (entry) => {
    setText(entry.text || "");
    setActiveTpl("");
    setActiveSavedId(null);
    resetSendProgress();
    window.scrollTo({ top: 0, behavior: "smooth" });
    showToast("Loaded draft from history", "info");
  };

  const subjectOptions = Object.keys(NCERT_SYLLABUS[topicClass] || {});
  const chapters = useMemo(
    () => Array.from(new Set((NCERT_SYLLABUS[topicClass]?.[topicSubj] || []).flatMap((b) => b.chapters))),
    [topicClass, topicSubj]
  );

  const showsFeeFields = activeTpl === "fee" || text.includes("{fee}") || text.includes("{month}");
  const previewStudent = remaining[0] || queue[0] || null;
  const previewHasPhone = previewStudent ? Boolean(cleanPhone(previewStudent.phone, settings.countryCode)) : true;

  const audienceEmptyCopy = {
    all: classFilter === "all" ? "No active students yet. Add students first." : `No active students in ${classFilter}.`,
    fee: `All ${classFilter === "all" ? "" : `${classFilter} `}fees are clear for ${formatMonthLabel(ym)}.`,
    absent: `No students marked absent today (${formatDate(today)}).`,
    weak: "No students with test average below 50%.",
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Parent Updates</h1>
          <p>Compose once with custom dates, personalize automatically, and send via WhatsApp</p>
        </div>
        <button type="button" className="btn btn-surface btn-sm" onClick={copyGroup}>
          <Copy size={15} /> Copy Group Msg
        </button>
      </div>

      <div className="grid-2">
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div>
            <div className="upd-section-head">
              <div className="nav-group-label" style={{ padding: 0 }}>Built-in Templates</div>
              <div className="tf-tabs" role="tablist" aria-label="Template language">
                <button
                  type="button"
                  role="tab"
                  aria-selected={tplLang === "english"}
                  className={`tf-btn ${tplLang === "english" ? "active" : ""}`}
                  onClick={() => switchLang("english")}
                >
                  EN
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tplLang === "hinglish"}
                  className={`tf-btn ${tplLang === "hinglish" ? "active" : ""}`}
                  onClick={() => switchLang("hinglish")}
                >
                  Hinglish
                </button>
              </div>
            </div>
            <div className="chip-row">
              {UPD_LABELS.map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  className={`chip ${activeTpl === k ? "active" : ""}`}
                  aria-pressed={activeTpl === k}
                  onClick={() => selectBuiltIn(k)}
                >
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
                  <span key={t.id} className={`upd-saved-chip ${activeSavedId === t.id ? "active" : ""}`}>
                    <button
                      type="button"
                      onClick={() => {
                        setText(t.text || "");
                        setActiveTpl("");
                        setActiveSavedId(t.id);
                        resetSendProgress();
                        showToast(`Loaded "${t.name}"`, "info");
                      }}
                    >
                      {t.name}
                    </button>
                    <button
                      type="button"
                      className="upd-saved-del"
                      onClick={() => handleDeleteTemplate(t)}
                      aria-label={`Delete ${t.name}`}
                    >
                      <Trash2 size={12} />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Custom Upcoming Date, Optional Time, Fee Month & Topic Picker */}
          <div className="upd-subpanel">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: "0.82rem", fontWeight: 700 }}>
                <Calendar size={14} /> Upcoming Date &amp; Details
              </span>
              <span className="badge badge-neutral tnum">{resolvedTestDate}</span>
            </div>

            <div className="form-grid form-grid-2" style={{ gap: 10 }}>
              <div className="field">
                <label htmlFor="upd-upcoming-date">Upcoming Date (<code>{"{testdate}"}</code>)</label>
                <input
                  id="upd-upcoming-date"
                  type="date"
                  className="input tnum"
                  value={upcomingDate}
                  onChange={(e) => {
                    setUpcomingDate(e.target.value);
                    resetSendProgress();
                  }}
                />
              </div>
              <div className="field">
                <label htmlFor="upd-upcoming-time" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                  <Clock size={12} /> Time (optional)
                </label>
                <div style={{ display: "flex", gap: 6 }}>
                  <input
                    id="upd-upcoming-time"
                    type="time"
                    className="input tnum"
                    value={upcomingTime}
                    onChange={(e) => {
                      setUpcomingTime(e.target.value);
                      resetSendProgress();
                    }}
                  />
                  {upcomingTime && (
                    <button type="button" className="btn btn-soft btn-xs" onClick={() => setUpcomingTime("")}>
                      Clear
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="chip-row" style={{ gap: 6 }}>
              {[
                ["Today", 0],
                ["Tomorrow", 1],
                ["+3 days", 3],
                ["+1 week", 7],
              ].map(([lbl, delta]) => {
                const target = shiftDaysISO(delta);
                return (
                  <button
                    key={lbl}
                    type="button"
                    className={`chip ${upcomingDate === target ? "active" : ""}`}
                    style={{ padding: "4px 10px", fontSize: "0.75rem" }}
                    onClick={() => {
                      setUpcomingDate(target);
                      resetSendProgress();
                    }}
                  >
                    {lbl}
                  </button>
                );
              })}
            </div>

            {showsFeeFields && (
              <div className="field">
                <label htmlFor="upd-fee-month">Fee Month (<code>{"{month}"}</code> &amp; pending list)</label>
                <input
                  id="upd-fee-month"
                  type="month"
                  className="input tnum"
                  value={ym}
                  onChange={(e) => {
                    if (e.target.value) {
                      setFeeMonth(e.target.value);
                      setExcludedIds(new Set());
                      resetSendProgress();
                    }
                  }}
                />
              </div>
            )}

            <div className="form-grid form-grid-3" style={{ gap: 8 }}>
              <select className="select" aria-label="Topic class" value={topicClass} onChange={(e) => handleTopicClassChange(e.target.value)}>
                {Object.keys(NCERT_SYLLABUS).map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <select className="select" aria-label="Topic subject" value={topicSubj} onChange={(e) => handleTopicSubjChange(e.target.value)}>
                {subjectOptions.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <select
                className="select"
                aria-label="Pick NCERT chapter"
                value={chapters.includes(pickedTopic) ? pickedTopic : ""}
                onChange={(e) => setPickedTopic(e.target.value)}
              >
                <option value="">Chapter picker…</option>
                {chapters.map((ch) => <option key={ch} value={ch}>{ch}</option>)}
              </select>
            </div>

            <div className="field">
              <label htmlFor="upd-custom-topic">Topic text (<code>{"{topic}"}</code> — pick above or type custom)</label>
              <input
                id="upd-custom-topic"
                className="input"
                placeholder="e.g. Linear Equations Ex 2.1"
                value={pickedTopic}
                onChange={(e) => setPickedTopic(e.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <label htmlFor="upd-draft">Message Draft</label>
              <span className="muted tnum" style={{ fontSize: "0.75rem" }}>
                {text.length} / {MAX_DRAFT_LEN}
              </span>
            </div>
            <textarea
              id="upd-draft"
              ref={textareaRef}
              className="textarea"
              maxLength={MAX_DRAFT_LEN}
              style={{ minHeight: 150 }}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                if (activeLogRef.current.id) activeLogRef.current = { id: null, ts: null };
              }}
            />
          </div>

          <div className="chip-row" style={{ gap: 5 }}>
            {TEMPLATE_VARS.map((v) => (
              <button
                key={v}
                type="button"
                className="badge badge-neutral"
                title={`Insert ${v} at cursor`}
                onClick={() => insertVar(v)}
              >
                {v}
              </button>
            ))}
          </div>

          <div style={{ display: "flex", gap: 8 }}>
            <input
              className="input"
              maxLength={80}
              placeholder="Save draft as template…"
              value={tplName}
              onChange={(e) => setTplName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  saveTpl();
                }
              }}
            />
            <button type="button" className="btn btn-soft btn-sm" disabled={savingTpl} onClick={saveTpl}>
              <BookmarkPlus size={15} /> {savingTpl ? "Saving…" : "Save"}
            </button>
          </div>
        </div>

        <div className="list-stack" style={{ gap: 14 }}>
          <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
              <h2 style={{ fontSize: "1rem" }}>Audience &amp; Send Queue</h2>
              <span className="badge badge-paid tnum">{sentInQueueCount} / {queue.length} sent</span>
            </div>

            <div className="chip-row">
              {[
                ["all", "All Active"],
                ["fee", "Fee Pending"],
                ["absent", "Absent Today"],
                ["weak", "Low Score"],
              ].map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  className={`chip ${audience === k ? "active" : ""}`}
                  aria-pressed={audience === k}
                  onClick={() => applyAudience(k)}
                >
                  {lbl} ({audienceCounts[k]})
                </button>
              ))}
              {classes.length > 0 && (
                <select
                  className="select"
                  aria-label="Filter audience by class"
                  style={{ width: "auto", padding: "5px 9px", fontSize: "0.78rem" }}
                  value={classFilter}
                  onChange={(e) => handleClassFilterChange(e.target.value)}
                >
                  <option value="all">All Classes</option>
                  {classes.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              )}
            </div>

            <div className="upd-preview-box">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 6 }}>
                <span className="muted" style={{ fontSize: "0.75rem", fontWeight: 600 }}>
                  Preview for {previewStudent?.name || "—"}
                  {previewStudent && !previewHasPhone && (
                    <span style={{ marginLeft: 6, color: "var(--pending-ink)", display: "inline-flex", alignItems: "center", gap: 3 }}>
                      <AlertCircle size={12} /> No phone
                    </span>
                  )}
                </span>
                {previewStudent && (
                  <button type="button" className="btn btn-soft btn-xs" onClick={() => copyForStudent(previewStudent)}>
                    <Copy size={12} /> Copy
                  </button>
                )}
              </div>
              {previewStudent ? buildForStudent(previewStudent) : audienceEmptyCopy[audience]}
            </div>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn btn-wa"
                style={{ flex: 1, minWidth: 180 }}
                disabled={!remaining.length || !text.trim()}
                onClick={handleSendNext}
              >
                <Send size={15} />{" "}
                {!queue.length
                  ? "No Students in Queue"
                  : remaining.length
                    ? `Send Next (${remaining[0].name.split(" ")[0]})`
                    : "Queue Complete"}
              </button>
              <button
                type="button"
                className="btn btn-surface btn-sm"
                disabled={sentIds.size === 0 && !activeLogRef.current.id}
                onClick={() => {
                  resetSendProgress();
                  showToast("Send queue reset", "info");
                }}
              >
                <RotateCcw size={14} /> Reset
              </button>
            </div>

            {audienceStudents.length > 0 && (
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.76rem" }}>
                <span className="muted tnum">{queue.length} of {audienceStudents.length} selected</span>
                <div style={{ display: "flex", gap: 10 }}>
                  <button
                    type="button"
                    style={{ fontWeight: 600, color: "var(--accent)" }}
                    onClick={() => setExcludedIds(new Set())}
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    style={{ fontWeight: 600, color: "var(--text-muted)" }}
                    onClick={() => setExcludedIds(new Set(audienceStudents.map((s) => s.id)))}
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}

            <div className="upd-queue-list">
              {audienceStudents.length === 0 ? (
                <div className="upd-empty">{audienceEmptyCopy[audience]}</div>
              ) : (
                audienceStudents.map((s) => {
                  const included = !excludedIds.has(s.id);
                  const isSent = sentIds.has(s.id);
                  const hasPhone = Boolean(cleanPhone(s.phone, settings.countryCode));
                  return (
                    <div
                      key={s.id}
                      className={`upd-queue-row ${isSent ? "is-sent" : ""} ${!included ? "is-skipped" : ""}`}
                    >
                      <div className="upd-queue-left">
                        <input
                          type="checkbox"
                          className="upd-queue-check"
                          checked={included}
                          aria-label={`Include ${s.name}`}
                          onChange={() => toggleStudentIncluded(s.id)}
                        />
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div className="truncate" style={{ fontSize: "0.84rem", fontWeight: 600, display: "flex", alignItems: "center", gap: 5 }}>
                            {isSent && <CheckCircle2 size={14} color="var(--paid)" style={{ flexShrink: 0 }} />}
                            <span className="truncate">{s.name}</span>
                          </div>
                          <div className="row-sub">
                            {s.studentClass || "—"}
                            {!hasPhone ? " · No phone" : ""}
                          </div>
                        </div>
                      </div>
                      <div className="upd-queue-actions">
                        <button
                          type="button"
                          className="btn btn-soft btn-xs"
                          title={isSent ? "Mark unsent" : "Mark sent"}
                          aria-label={isSent ? `Mark ${s.name} unsent` : `Mark ${s.name} sent`}
                          onClick={() => toggleSentManual(s.id)}
                        >
                          <Check size={13} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-soft btn-xs"
                          aria-label={`Copy message for ${s.name}`}
                          onClick={() => copyForStudent(s)}
                        >
                          <Copy size={13} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-wa btn-xs"
                          disabled={!text.trim()}
                          onClick={() => triggerWhatsAppForStudent(s)}
                        >
                          {isSent ? "Resend" : "Open"}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {updateLogs.length > 0 && (
            <div className="card card-compact">
              <h2 style={{ fontSize: "0.95rem", marginBottom: 8, display: "inline-flex", alignItems: "center", gap: 6 }}>
                <History size={15} /> Recent History
              </h2>
              <div className="list-stack" style={{ gap: 7 }}>
                {[...updateLogs]
                  .sort((a, b) => (b.ts || 0) - (a.ts || 0))
                  .slice(0, 6)
                  .map((l) => (
                    <div key={l.id} className="list-row" style={{ padding: "8px 10px", gap: 8 }}>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="truncate" style={{ fontSize: "0.82rem", fontWeight: 600 }}>{l.text}</div>
                        <div className="row-sub tnum">
                          {l.ts ? new Date(l.ts).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—"} · {l.sent}/{l.total} sent
                        </div>
                      </div>
                      <button type="button" className="btn btn-soft btn-xs" onClick={() => reuseLog(l)}>
                        Reuse
                      </button>
                      <button
                        type="button"
                        className="btn-icon"
                        style={{ width: 28, height: 28 }}
                        onClick={() => handleDeleteLog(l.id)}
                        aria-label="Delete log"
                      >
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
