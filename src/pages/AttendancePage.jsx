import React, { useState, useMemo } from "react";
import { ChevronLeft, ChevronRight, CheckCheck, MessageCircle, Flame } from "lucide-react";
import { useStore } from "../hooks/useFirestoreStore.jsx";
import {
  getTodayISO,
  formatDate,
  getHomeworkStreak,
  buildWaUrl,
  getBuiltInTemplate,
  fillTemplate,
} from "../utils/helpers.js";

function shiftISO(iso, delta) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d + delta);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

export default function AttendancePage({ initialMode = "attendance", onOpenStudent }) {
  const { students, attendance, homework, settings, setAttendanceForDate, setHomeworkForDate, showToast } = useStore();
  const [mode, setMode] = useState(initialMode);
  const [date, setDate] = useState(getTodayISO());
  const [classFilter, setClassFilter] = useState("all");

  const active = useMemo(() => students.filter((s) => s.status === "active").sort((a, b) => a.name.localeCompare(b.name)), [students]);
  const classes = useMemo(() => Array.from(new Set(active.map((s) => s.studentClass).filter(Boolean))).sort(), [active]);
  const list = active.filter((s) => (classFilter === "all" ? true : s.studentClass === classFilter));

  const attRecords = attendance.find((a) => a.date === date)?.records || {};
  const hwRecords = homework.find((h) => h.date === date)?.records || {};
  const records = mode === "attendance" ? attRecords : hwRecords;

  const setStatus = async (studentId, val) => {
    const next = { ...records, [studentId]: val };
    if (mode === "attendance") await setAttendanceForDate(date, next);
    else await setHomeworkForDate(date, next);
  };

  const markAll = async (val) => {
    const next = { ...records };
    list.forEach((s) => { next[s.id] = val; });
    if (mode === "attendance") await setAttendanceForDate(date, next);
    else await setHomeworkForDate(date, next);
    showToast(mode === "attendance" ? "Marked all present" : "Marked all done", "success");
  };

  const counts = mode === "attendance"
    ? {
        P: list.filter((s) => attRecords[s.id] === "P").length,
        L: list.filter((s) => attRecords[s.id] === "L").length,
        A: list.filter((s) => attRecords[s.id] === "A").length,
        H: list.filter((s) => attRecords[s.id] === "H").length,
      }
    : {
        D: list.filter((s) => hwRecords[s.id] === "D").length,
        Pt: list.filter((s) => hwRecords[s.id] === "Pt").length,
        N: list.filter((s) => hwRecords[s.id] === "N").length,
      };

  const opts = mode === "attendance" ? ["P", "L", "A", "H"] : ["D", "Pt", "N"];

  return (
    <>
      <div className="page-header">
        <div>
          <h1>{mode === "attendance" ? "Daily Attendance" : "Homework Tracker"}</h1>
          <p>{formatDate(date)} · Tap a badge to record instantly</p>
        </div>
        <div className="month-switcher-surface">
          <button type="button" aria-label="Previous day" onClick={() => setDate((d) => shiftISO(d, -1))}>
            <ChevronLeft size={16} />
          </button>
          <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} style={{ border: "none", background: "transparent", fontWeight: 700, fontSize: "0.84rem" }} />
          <button type="button" aria-label="Next day" onClick={() => setDate((d) => shiftISO(d, 1))}>
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      <div className="toolbar">
        <div className="tabs">
          <button type="button" className={`tab-btn ${mode === "attendance" ? "active" : ""}`} onClick={() => setMode("attendance")}>Attendance</button>
          <button type="button" className={`tab-btn ${mode === "homework" ? "active" : ""}`} onClick={() => setMode("homework")}>Homework</button>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {classes.length > 0 && (
            <select className="select" style={{ width: "auto", padding: "7px 10px", fontSize: "0.82rem" }} value={classFilter} onChange={(e) => setClassFilter(e.target.value)}>
              <option value="all">All Classes</option>
              {classes.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          )}
          <button type="button" className="btn btn-primary btn-sm" disabled={!list.length} onClick={() => markAll(mode === "attendance" ? "P" : "D")}>
            <CheckCheck size={15} /> {mode === "attendance" ? "Mark All Present" : "Mark All Done"}
          </button>
        </div>
      </div>

      <div className="kpi-grid" style={{ gridTemplateColumns: `repeat(${opts.length}, 1fr)` }}>
        {opts.map((k) => (
          <div key={k} className="kpi-card" style={{ padding: "12px 14px" }}>
            <div className="kpi-label">
              {k === "P" ? "Present" : k === "L" ? "Late" : k === "A" ? "Absent" : k === "H" ? "Holiday" : k === "D" ? "Done" : k === "Pt" ? "Partial" : "Not Done"}
            </div>
            <div className="kpi-val tnum">{counts[k]}</div>
          </div>
        ))}
      </div>

      <div className="list-stack">
        {list.length ? list.map((s) => {
          const val = records[s.id] || "";
          const streak = mode === "homework" ? getHomeworkStreak(homework, s.id) : 0;
          const absentAlert = mode === "attendance" && val === "A";
          const hwAlert = mode === "homework" && val === "N";
          const alertText = absentAlert
            ? fillTemplate(getBuiltInTemplate("absent", settings), { parent: s.parentName || "Parent", student: s.name, date: formatDate(date) })
            : hwAlert
              ? fillTemplate(getBuiltInTemplate("homework", settings), { parent: s.parentName || "Parent", student: s.name, date: formatDate(date) })
              : "";
          return (
            <div key={s.id} className="list-row">
              <button type="button" style={{ textAlign: "left", flex: "1 1 180px", minWidth: 0 }} onClick={() => onOpenStudent(s.id)}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span className="row-title truncate">{s.name}</span>
                  {streak >= 3 && (
                    <span className="badge badge-paid" style={{ gap: 3 }}>
                      <Flame size={12} /> {streak}d
                    </span>
                  )}
                </div>
                <div className="row-sub truncate">{[s.studentClass, s.batch].filter(Boolean).join(" · ")}</div>
              </button>

              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <div className="seg-pills" role="group" aria-label={`${s.name} status`}>
                  {opts.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      className={`seg-pill ${val === opt ? `active-${opt}` : ""}`}
                      onClick={() => setStatus(s.id, opt)}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
                {(absentAlert || hwAlert) && (
                  <a href={buildWaUrl(s.phone, alertText, settings.countryCode)} target="_blank" rel="noopener noreferrer" className="btn btn-wa btn-xs">
                    <MessageCircle size={13} /> Alert
                  </a>
                )}
              </div>
            </div>
          );
        }) : (
          <div className="card empty-state"><h3>No active students yet</h3></div>
        )}
      </div>
    </>
  );
}
