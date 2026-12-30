import React, { useState } from "react";
import {
  ArrowLeft,
  Phone,
  MessageCircle,
  Edit3,
  Trash2,
  UserX,
  UserCheck,
  Wallet,
  Receipt,
  Printer,
} from "lucide-react";
import { useStore } from "../hooks/useFirestoreStore.jsx";
import { Avatar } from "../components/AppShell.jsx";
import {
  formatMoney,
  formatDate,
  formatMonthLabel,
  getEffFee,
  getCurrentMonthKey,
  getStudentAttendanceStats,
  getStudentTestResults,
  getHomeworkStreak,
  buildWaUrl,
  getBuiltInTemplate,
  fillTemplate,
} from "../utils/helpers.js";

export default function StudentProfilePage({
  studentId,
  onBack,
  onEditStudent,
  onRecordPayment,
  onViewReceipt,
  onConfirmDelete,
}) {
  const { students, payments, attendance, homework, tests, settings, saveStudent, showToast } = useStore();
  const [tab, setTab] = useState("overview");

  const student = students.find((s) => s.id === studentId);
  if (!student) {
    return (
      <div className="card empty-state">
        <h3>Student not found</h3>
        <button type="button" className="btn btn-primary btn-sm" onClick={onBack}>Back to Students</button>
      </div>
    );
  }

  const cur = settings.currency || "₹";
  const curMonth = getCurrentMonthKey();
  const effFee = getEffFee(student);
  const stuPayments = payments
    .filter((p) => p.studentId === student.id)
    .sort((a, b) => (b.monthKey || "").localeCompare(a.monthKey || ""));
  const totalPaid = stuPayments.reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const allAtt = getStudentAttendanceStats(attendance, student.id);
  const monthAtt = getStudentAttendanceStats(attendance, student.id, curMonth);
  const results = getStudentTestResults(tests, student.id);
  const avgScore = results.length ? Math.round(results.reduce((a, b) => a + b.pct, 0) / results.length) : null;
  const hwStreak = getHomeworkStreak(homework, student.id);

  const recentAtt = attendance
    .filter((a) => a.records?.[student.id])
    .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
    .slice(0, 20);

  const progressMsg = fillTemplate(getBuiltInTemplate("progress", settings), {
    parent: student.parentName || "Parent",
    student: student.name,
    class: student.studentClass,
    attendance: monthAtt.total ? `${monthAtt.pct}% (${monthAtt.present}P/${monthAtt.total})` : "No logs",
    result: results[0] ? `${results[0].title}: ${results[0].score}/${results[0].max} (${results[0].pct}%)` : "No tests yet",
  });

  const toggleStatus = async () => {
    const next = student.status === "active" ? "left" : "active";
    await saveStudent({ ...student, status: next });
    showToast(next === "active" ? "Student reactivated" : "Marked as left", "info");
  };

  return (
    <>
      <div>
        <button type="button" className="btn btn-surface btn-sm" onClick={onBack}>
          <ArrowLeft size={15} /> Back to Students
        </button>
      </div>

      {/* Hero Profile Header */}
      <section className="profile-hero">
        <div className="profile-hero-left">
          <Avatar name={student.name} size="xl" />
          <div style={{ minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <h1>{student.name}</h1>
              <span className="badge" style={{ background: student.status === "active" ? "rgba(255,255,255,0.2)" : "rgba(0,0,0,0.3)", color: "#fff" }}>
                {student.status === "active" ? "Active" : "Left"}
              </span>
            </div>
            <div className="hero-email">
              {[student.studentClass, student.batch, student.school].filter(Boolean).join(" · ") || "Tuition Student"}
            </div>
            {student.parentName && (
              <div className="hero-email" style={{ fontSize: "0.82rem" }}>
                Parent: {student.parentName} {student.phone ? `· ${student.phone}` : ""}
              </div>
            )}
          </div>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {student.phone && (
            <a href={`tel:${student.phone}`} className="btn btn-ghost-hero btn-sm">
              <Phone size={15} /> Call
            </a>
          )}
          <a href={buildWaUrl(student.phone, progressMsg, settings.countryCode)} target="_blank" rel="noopener noreferrer" className="btn btn-wa btn-sm">
            <MessageCircle size={15} /> Share Progress
          </a>
          <button type="button" className="btn btn-ghost-hero btn-sm" onClick={() => onEditStudent(student)}>
            <Edit3 size={15} /> Edit
          </button>
        </div>
      </section>

      {/* KPI Strip */}
      <section className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Monthly Fee</div>
          <div className="kpi-val tnum">{formatMoney(effFee, cur)}</div>
          {student.discount > 0 && <div className="muted" style={{ fontSize: "0.75rem" }}>Incl. {formatMoney(student.discount, cur)} discount</div>}
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Total Paid</div>
          <div className="kpi-val tnum" style={{ color: "var(--paid)" }}>{formatMoney(totalPaid, cur)}</div>
          <div className="muted" style={{ fontSize: "0.75rem" }}>{stuPayments.length} receipt{stuPayments.length === 1 ? "" : "s"}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Attendance</div>
          <div className="kpi-val tnum">{allAtt.total ? `${allAtt.pct}%` : "—"}</div>
          <div className="muted" style={{ fontSize: "0.75rem" }}>{allAtt.present}P · {allAtt.absent}A · HW streak {hwStreak}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Test Average</div>
          <div className="kpi-val tnum" style={{ color: avgScore !== null && avgScore < 50 ? "var(--pending)" : "var(--text)" }}>
            {avgScore !== null ? `${avgScore}%` : "—"}
          </div>
          <div className="muted" style={{ fontSize: "0.75rem" }}>{results.length} test{results.length === 1 ? "" : "s"}</div>
        </div>
      </section>

      {/* Tabs */}
      <div className="underline-tabs">
        {[
          ["overview", "Overview"],
          ["fees", `Fees (${stuPayments.length})`],
          ["attendance", "Attendance & HW"],
          ["tests", `Tests (${results.length})`],
        ].map(([id, label]) => (
          <button key={id} type="button" className={`utab-btn ${tab === id ? "active" : ""}`} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="grid-2">
          <div className="card">
            <h2 style={{ fontSize: "1rem", marginBottom: 12 }}>Student Details</h2>
            <div className="list-stack" style={{ gap: 9, fontSize: "0.88rem" }}>
              {[
                ["Class & Batch", [student.studentClass, student.batch].filter(Boolean).join(" · ") || "—"],
                ["School / Board", [student.school, student.board].filter(Boolean).join(" · ") || "—"],
                ["Parent / Guardian", student.parentName || "—"],
                ["Primary Phone", student.phone || "—"],
                ["Alternate Phone", student.phone2 || "—"],
                ["Join Date", formatDate(student.joinDate)],
                ["Fee Start Date", `${formatDate(student.feeStartDate || student.joinDate)}${student.feeStart === "after1month" ? " (After 1 mo)" : student.feeStart === "next" ? " (Next mo)" : ""}`],
                ...(student.advanceStartDate ? [["Advance Fee From", formatDate(student.advanceStartDate)]] : []),
                ["Date of Birth", student.dob ? formatDate(student.dob) : "—"],
                ["Next Exam Date", student.nextExamDate ? formatDate(student.nextExamDate) : "—"],
                ["Fee Due Day", `Day ${student.dueDay || settings.defaultDueDay || 5}`],
              ].map(([k, v]) => (
                <div key={k} style={{ display: "flex", justifyContent: "space-between", gap: 12, paddingBottom: 7, borderBottom: "1px solid var(--border)" }}>
                  <span className="muted">{k}</span>
                  <strong style={{ textAlign: "right" }}>{v}</strong>
                </div>
              ))}
            </div>
          </div>

          <div className="list-stack" style={{ gap: 16 }}>
            <div className="card">
              <h2 style={{ fontSize: "1rem", marginBottom: 8 }}>Remarks &amp; Notes</h2>
              <div style={{ fontSize: "0.88rem", color: "var(--text-muted)", whiteSpace: "pre-wrap" }}>
                {student.remarks || "No academic remarks added yet."}
              </div>
              {student.notes && (
                <div style={{ marginTop: 12, paddingTop: 10, borderTop: "1px solid var(--border)", fontSize: "0.84rem" }}>
                  <strong>Private Note:</strong> {student.notes}
                </div>
              )}
            </div>

            <div className="card">
              <h2 style={{ fontSize: "1rem", marginBottom: 12 }}>Manage Student</h2>
              <div style={{ display: "flex", gap: 9, flexWrap: "wrap" }}>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => onRecordPayment(student, curMonth, stuPayments.find((p) => p.monthKey === curMonth))}>
                  <Wallet size={15} /> Record Fee
                </button>
                <button type="button" className="btn btn-surface btn-sm" onClick={toggleStatus}>
                  {student.status === "active" ? <><UserX size={15} /> Mark Left</> : <><UserCheck size={15} /> Reactivate</>}
                </button>
                <button type="button" className="btn btn-danger btn-sm" onClick={() => onConfirmDelete(student)}>
                  <Trash2 size={15} /> Delete Student
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === "fees" && (
        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, flexWrap: "wrap", gap: 10 }}>
            <h2 style={{ fontSize: "1rem" }}>Payment History</h2>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => onRecordPayment(student, curMonth, null)}>
              <Wallet size={15} /> Record Payment
            </button>
          </div>
          {stuPayments.length ? (
            <div className="list-stack" style={{ gap: 9 }}>
              {stuPayments.map((p) => (
                <div key={p.id} className="list-row">
                  <div style={{ flex: "1 1 180px", minWidth: 0 }}>
                    <div className="row-title" style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
                      <span>{formatMonthLabel(p.monthKey)}</span>
                      <span className="badge badge-paid">{p.mode || "UPI"}</span>
                    </div>
                    <div className="row-sub tnum truncate">{formatDate(p.date)} · {p.recNo || "Receipt"}</div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
                    <strong className="tnum" style={{ color: "var(--paid)" }}>{formatMoney(p.amount, cur)}</strong>
                    <button type="button" className="btn btn-soft btn-xs" onClick={() => onViewReceipt(student, p)}>
                      <Receipt size={14} /> Receipt
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="muted" style={{ fontSize: "0.86rem" }}>No payments recorded yet.</p>
          )}
        </div>
      )}

      {tab === "attendance" && (
        <div className="card">
          <h2 style={{ fontSize: "1rem", marginBottom: 12 }}>Recent Attendance &amp; Homework</h2>
          {recentAtt.length ? (
            <div className="grid-cards">
              {recentAtt.map((doc) => {
                const st = doc.records?.[student.id];
                const hw = homework.find((h) => h.date === doc.date)?.records?.[student.id];
                return (
                  <div key={doc.date} className="list-row" style={{ padding: "10px 12px" }}>
                    <strong style={{ fontSize: "0.86rem" }}>{formatDate(doc.date)}</strong>
                    <div style={{ display: "flex", gap: 6 }}>
                      <span className={`badge ${st === "P" ? "badge-paid" : st === "L" ? "badge-partial" : st === "H" ? "badge-advance" : "badge-overdue"}`}>
                        {st === "P" ? "Present" : st === "L" ? "Late" : st === "H" ? "Holiday" : "Absent"}
                      </span>
                      {hw && <span className="badge badge-neutral">HW: {hw}</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="muted" style={{ fontSize: "0.86rem" }}>No attendance records yet.</p>
          )}
        </div>
      )}

      {tab === "tests" && (
        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, flexWrap: "wrap", gap: 10 }}>
            <h2 style={{ fontSize: "1rem" }}>Test Performance</h2>
            <button type="button" className="btn btn-surface btn-sm" onClick={() => window.print()}>
              <Printer size={15} /> Print Report Card
            </button>
          </div>
          {results.length ? (
            <div className="list-stack" style={{ gap: 10 }}>
              {results.map((r) => (
                <div key={r.testId} className="list-row">
                  <div style={{ flex: 1, minWidth: 160 }}>
                    <div className="row-title">{r.title}</div>
                    <div className="row-sub">{r.subject} · {formatDate(r.date)}</div>
                    <div className="progress-track-surface" style={{ marginTop: 7 }}>
                      <div className="progress-fill-primary" style={{ width: `${r.pct}%`, background: r.pct < 50 ? "var(--pending)" : r.pct >= 75 ? "var(--paid)" : "var(--accent)" }} />
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <strong className="tnum" style={{ fontSize: "1.02rem" }}>{r.score} / {r.max}</strong>
                    <div><span className={`badge ${r.pct < 50 ? "badge-overdue" : "badge-paid"} tnum`}>{r.pct}%</span></div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="muted" style={{ fontSize: "0.86rem" }}>No test scores recorded yet for this student.</p>
          )}
        </div>
      )}
    </>
  );
}
