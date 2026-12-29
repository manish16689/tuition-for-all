import React, { useState, useMemo } from "react";
import { Search, UserPlus, Upload, Download, Users, Cake } from "lucide-react";
import { useStore } from "../hooks/useFirestoreStore.jsx";
import { Avatar } from "../components/AppShell.jsx";
import {
  formatMoney,
  formatDate,
  getEffFee,
  getStudentFeeStartDate,
  getStudentAttendanceStats,
  getStudentTestResults,
  daysUntilBirthday,
  exportToCsv,
  buildWaUrl,
  getBuiltInTemplate,
  fillTemplate,
} from "../utils/helpers.js";

export default function StudentsPage({ onAddStudent, onOpenStudent, onImportCsv }) {
  const { isAdmin, students, payments, attendance, tests, settings } = useStore();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("active");
  const [classFilter, setClassFilter] = useState("all");
  const cur = settings.currency || "₹";

  const classes = useMemo(
    () => Array.from(new Set(students.map((s) => s.studentClass).filter(Boolean))).sort(),
    [students]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students
      .filter((s) => (statusFilter === "all" ? true : s.status === statusFilter))
      .filter((s) => (classFilter === "all" ? true : s.studentClass === classFilter))
      .filter((s) => !q || `${s.name} ${s.studentClass} ${s.batch} ${s.parentName} ${s.phone} ${s.school}`.toLowerCase().includes(q))
      .sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  }, [students, search, statusFilter, classFilter]);

  const birthdays = students
    .filter((s) => s.status === "active")
    .map((s) => ({ student: s, days: daysUntilBirthday(s.dob) }))
    .filter((x) => x.days <= 14)
    .sort((a, b) => a.days - b.days);

  const handleExport = () => {
    exportToCsv(
      "tuitiondesk-students.csv",
      ["Name", "Class", "Batch", "Parent", "Phone", "MonthlyFee", "Discount", "JoinDate", "FeeStartDate", "DueDay", "School", "Board", "Status"],
      filtered.map((s) => [s.name, s.studentClass, s.batch, s.parentName, s.phone, s.monthlyFee, s.discount, s.joinDate, getStudentFeeStartDate(s), s.dueDay, s.school, s.board, s.status])
    );
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Students</h1>
          <p>{students.filter((s) => s.status === "active").length} active · {students.length} total</p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {isAdmin && (
            <>
              <button type="button" className="btn btn-surface btn-sm" onClick={onImportCsv}>
                <Upload size={15} /> Import CSV
              </button>
              <button type="button" className="btn btn-surface btn-sm" onClick={handleExport} disabled={!filtered.length}>
                <Download size={15} /> Export CSV
              </button>
            </>
          )}
          <button type="button" className="btn btn-primary btn-sm" onClick={onAddStudent}>
            <UserPlus size={15} /> Add Student
          </button>
        </div>
      </div>

      {birthdays.length > 0 && (
        <div className="info-callout" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 9, fontWeight: 600 }}>
            <Cake size={17} />
            <span>
              {birthdays.map((b) => `${b.student.name} (${b.days === 0 ? "Today!" : `in ${b.days}d`})`).join(" · ")}
            </span>
          </div>
          <a
            href={buildWaUrl(birthdays[0].student.phone, fillTemplate(getBuiltInTemplate("birthday", settings), { student: birthdays[0].student.name }), settings.countryCode)}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-wa btn-xs"
          >
            Wish {birthdays[0].student.name.split(" ")[0]}
          </a>
        </div>
      )}

      <div className="toolbar">
        <div className="search-box">
          <Search size={16} />
          <input className="input" placeholder="Search student, class, phone…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="chip-row">
          {["active", "left", "all"].map((st) => (
            <button key={st} type="button" className={`chip ${statusFilter === st ? "active" : ""}`} onClick={() => setStatusFilter(st)}>
              {st === "active" ? "Active" : st === "left" ? "Left" : "All"}
            </button>
          ))}
          {classes.length > 0 && (
            <select className="select" style={{ width: "auto", padding: "7px 12px", borderRadius: 9999, fontSize: "0.8rem" }} value={classFilter} onChange={(e) => setClassFilter(e.target.value)}>
              <option value="all">All Classes</option>
              {classes.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          )}
        </div>
      </div>

      {filtered.length ? (
        <div className="grid-cards grid-cards-3">
          {filtered.map((s) => {
            const totalPaid = payments.filter((p) => p.studentId === s.id).reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
            const att = getStudentAttendanceStats(attendance, s.id);
            const res = getStudentTestResults(tests, s.id);
            const avg = res.length ? Math.round(res.reduce((a, b) => a + b.pct, 0) / res.length) : null;
            const feeStart = getStudentFeeStartDate(s);
            return (
              <button
                key={s.id}
                type="button"
                className="card"
                style={{ textAlign: "left", display: "flex", flexDirection: "column", gap: 12, opacity: s.status === "left" ? 0.72 : 1 }}
                onClick={() => onOpenStudent(s.id)}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 11, width: "100%" }}>
                  <Avatar name={s.name} />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="row-title truncate">{s.name}</div>
                    <div className="row-sub truncate">{[s.studentClass, s.batch].filter(Boolean).join(" · ") || "—"}</div>
                  </div>
                  <span className={`badge ${s.status === "active" ? "badge-paid" : "badge-neutral"}`}>
                    {s.status === "active" ? "Active" : "Left"}
                  </span>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, padding: "10px 12px", background: "var(--bg-surface-2)", borderRadius: 12, fontSize: "0.78rem" }}>
                  <div>
                    <div className="muted" style={{ fontSize: "0.75rem" }}>Fee / Paid</div>
                    <strong className="tnum">{formatMoney(getEffFee(s), cur)} / {formatMoney(totalPaid, cur)}</strong>
                  </div>
                  <div>
                    <div className="muted" style={{ fontSize: "0.75rem" }}>Att / Avg</div>
                    <strong className="tnum">{att.total ? `${att.pct}%` : "—"} · {avg !== null ? `${avg}%` : "—"}</strong>
                  </div>
                </div>

                <div className="chip-row" style={{ gap: 6 }}>
                  <span className="badge badge-neutral tnum">Fee starts {formatDate(feeStart)}</span>
                  {s.advanceStartDate && <span className="badge badge-advance tnum">Adv {formatDate(s.advanceStartDate)}</span>}
                  {avg !== null && <span className={`badge ${avg < 50 ? "badge-overdue" : "badge-paid"} tnum`}>Avg {avg}%</span>}
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="card empty-state">
          <Users size={32} />
          <h3>No matching students</h3>
          <p>Try adjusting your search or filter, or add your first student.</p>
          <button type="button" className="btn btn-primary btn-sm" onClick={onAddStudent}>
            <UserPlus size={15} /> Add Student
          </button>
        </div>
      )}
    </>
  );
}
