import React, { useState, useMemo } from "react";
import {
  ChevronLeft,
  ChevronRight,
  UserPlus,
  Wallet,
  CalendarCheck,
  ClipboardList,
  MessageCircle,
  Cake,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { useStore } from "../hooks/useFirestoreStore.jsx";
import {
  getCurrentMonthKey,
  shiftMonth,
  formatMonthLabel,
  formatShortMonth,
  formatMoney,
  getGreeting,
  getTodayISO,
  getCollectedMonthKey,
  computeMonthlyFeeStats,
  getStudentTestResults,
  daysUntilBirthday,
  buildWaUrl,
  getBuiltInTemplate,
  fillTemplate,
} from "../utils/helpers.js";

function smoothPath(points) {
  if (points.length < 2) return "";
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cx = (p0.x + p1.x) / 2;
    d += ` C ${cx.toFixed(1)} ${p0.y.toFixed(1)}, ${cx.toFixed(1)} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

function DualSplineChart({ series, cur }) {
  const w = 560;
  const h = 216;
  const padL = 46;
  const padR = 18;
  const padT = 18;
  const padB = 28;
  const maxVal = Math.max(1000, ...series.flatMap((d) => [d.income, d.expense]));
  const stepX = series.length > 1 ? (w - padL - padR) / (series.length - 1) : 0;

  const incPts = series.map((d, i) => ({
    x: padL + i * stepX,
    y: padT + (1 - d.income / maxVal) * (h - padT - padB),
  }));
  const expPts = series.map((d, i) => ({
    x: padL + i * stepX,
    y: padT + (1 - d.expense / maxVal) * (h - padT - padB),
  }));

  const incLine = smoothPath(incPts);
  const expLine = smoothPath(expPts);
  const baseLineY = h - padB;
  const incArea = incLine ? `${incLine} L ${incPts[incPts.length - 1].x.toFixed(1)} ${baseLineY} L ${incPts[0].x.toFixed(1)} ${baseLineY} Z` : "";
  const lastPt = incPts[incPts.length - 1];

  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width: "100%", height: "auto", display: "block" }} role="img" aria-label="Fee collection vs expenses trend">
      <defs>
        <linearGradient id="tdChartGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--chart-stroke)" stopOpacity="0.28" />
          <stop offset="100%" stopColor="var(--chart-stroke)" stopOpacity="0.01" />
        </linearGradient>
      </defs>
      {[0, 0.33, 0.66, 1].map((f) => {
        const y = padT + (1 - f) * (h - padT - padB);
        const val = Math.round(maxVal * f);
        return (
          <g key={f}>
            <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="var(--border-strong)" strokeDasharray="4 4" strokeOpacity="0.55" />
            <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="12" fill="var(--text-muted)" className="tnum">
              {val >= 1000 ? `${cur}${Math.round(val / 1000)}k` : `${cur}${val}`}
            </text>
          </g>
        );
      })}
      {incArea && <path d={incArea} fill="url(#tdChartGrad)" />}
      {expLine && <path d={expLine} fill="none" stroke="var(--chart-2)" strokeWidth="2" />}
      {incLine && <path d={incLine} fill="none" stroke="var(--chart-stroke)" strokeWidth="2.6" />}
      {lastPt && (
        <circle cx={lastPt.x} cy={lastPt.y} r="5" fill="var(--chart-stroke)" stroke="var(--bg-surface-solid)" strokeWidth="2.5" />
      )}
      {series.map((d, i) => (
        <text key={d.month} x={padL + i * stepX} y={h - 6} textAnchor="middle" fontSize="12" fill="var(--text-muted)">
          {d.short}
        </text>
      ))}
    </svg>
  );
}

export default function HomePage({ onNavigate, onAddStudent, onOpenStudent, onRecordPayment }) {
  const {
    user,
    isAdmin,
    settings,
    students,
    payments,
    attendance,
    tests,
    expenses,
    loadSampleWorkspace,
    showToast,
  } = useStore();
  const [monthKey, setMonthKey] = useState(getCurrentMonthKey());
  const [range, setRange] = useState(6);
  const [loadingSample, setLoadingSample] = useState(false);

  const cur = settings.currency || "₹";
  const activeStudents = students.filter((s) => s.status === "active");
  const feeStats = computeMonthlyFeeStats(students, payments, monthKey, settings.defaultDueDay);

  const today = getTodayISO();
  const todayAtt = attendance.find((a) => a.date === today)?.records || {};
  const presentToday = activeStudents.filter((s) => todayAtt[s.id] === "P" || todayAtt[s.id] === "L").length;
  const markedToday = activeStudents.filter((s) => ["P", "L", "A"].includes(todayAtt[s.id])).length;
  const attPct = markedToday > 0 ? Math.round((presentToday / markedToday) * 100) : null;

  const monthExp = expenses
    .filter((e) => (e.date || "").startsWith(monthKey))
    .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const netIncome = feeStats.collected - monthExp;

  // Dual-spline cash-basis series (counted by payment collected date!)
  const series = useMemo(() => {
    const arr = [];
    for (let i = -(range - 1); i <= 0; i++) {
      const m = shiftMonth(monthKey, i);
      const income = payments
        .filter((p) => getCollectedMonthKey(p) === m)
        .reduce((s, p) => s + (Number(p.amount) || 0), 0);
      const expense = expenses
        .filter((e) => (e.date || "").startsWith(m))
        .reduce((s, e) => s + (Number(e.amount) || 0), 0);
      arr.push({ month: m, short: formatShortMonth(m).split(" ")[0], income, expense });
    }
    return arr;
  }, [monthKey, payments, expenses, range]);

  const actionItems = useMemo(() => {
    const out = [];
    feeStats.rows
      .filter((r) => r.status.code === "overdue" || r.status.code === "partial")
      .slice(0, 3)
      .forEach(({ student, payment, status }) => {
        out.push({
          key: `fee_${student.id}`,
          day: String(status.dueDay).padStart(2, "0"),
          title: student.name,
          sub: `${status.label} · ${formatMoney(status.balance, cur)}`,
          actionLabel: "Pay",
          onClick: () => onRecordPayment(student, monthKey, payment),
        });
      });

    activeStudents
      .filter((s) => todayAtt[s.id] === "A")
      .slice(0, 2)
      .forEach((s) => {
        const txt = fillTemplate(getBuiltInTemplate("absent", settings), { parent: s.parentName || "Parent", student: s.name });
        out.push({
          key: `abs_${s.id}`,
          day: today.slice(8, 10),
          title: s.name,
          sub: "Absent today · Alert parent",
          href: buildWaUrl(s.phone, txt, settings.countryCode),
          actionLabel: "Alert",
        });
      });

    activeStudents
      .map((s) => ({ s, days: daysUntilBirthday(s.dob) }))
      .filter((x) => x.days <= 14)
      .sort((a, b) => a.days - b.days)
      .slice(0, 2)
      .forEach(({ s, days }) => {
        const wish = fillTemplate(getBuiltInTemplate("birthday", settings), { student: s.name });
        out.push({
          key: `bd_${s.id}`,
          day: (s.dob || today).slice(8, 10),
          title: s.name,
          sub: days === 0 ? "Birthday today!" : `Birthday in ${days}d`,
          href: buildWaUrl(s.phone, wish, settings.countryCode),
          actionLabel: "Wish",
        });
      });

    return out.slice(0, 5);
  }, [feeStats.rows, activeStudents, todayAtt, today, settings, cur, monthKey, onRecordPayment]);

  const weakCount = activeStudents.filter((s) => {
    const r = getStudentTestResults(tests, s.id);
    return r.length && r.reduce((a, b) => a + b.pct, 0) / r.length < 50;
  }).length;

  const handleLoadSample = async () => {
    setLoadingSample(true);
    try {
      await loadSampleWorkspace();
    } catch (err) {
      showToast(err?.message || "Failed to load sample data", "error");
    } finally {
      setLoadingSample(false);
    }
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1>{getGreeting(user?.displayName || settings.tuitionName)}</h1>
          <p>{formatMonthLabel(monthKey)} · Cash-basis collected totals</p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <div className="month-switcher">
            <button type="button" aria-label="Previous month" onClick={() => setMonthKey((m) => shiftMonth(m, -1))}>
              <ChevronLeft size={15} />
            </button>
            <span className="tnum" style={{ padding: "0 4px" }}>{formatMonthLabel(monthKey)}</span>
            <button type="button" aria-label="Next month" onClick={() => setMonthKey((m) => shiftMonth(m, 1))}>
              <ChevronRight size={15} />
            </button>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={onAddStudent}>
            <UserPlus size={15} /> Add Student
          </button>
        </div>
      </div>

      {students.length === 0 && (
        <section className="card" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, flexWrap: "wrap" }}>
          <div>
            <h2 style={{ fontSize: "1.02rem" }}>Set up your tuition workspace</h2>
            <p className="muted" style={{ fontSize: "0.84rem", marginTop: 3 }}>
              Add your first student with exact join date and fee-start rules (including after 1 month or advance fee).
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="btn btn-primary btn-sm" onClick={onAddStudent}>
              <UserPlus size={15} /> Add First Student
            </button>
            {isAdmin && (
              <button type="button" className="btn btn-surface btn-sm" onClick={handleLoadSample} disabled={loadingSample}>
                <Sparkles size={15} /> {loadingSample ? "Loading…" : "Load Sample"}
              </button>
            )}
          </div>
        </section>
      )}

      {/* 4-Column Quick Action Row (Pattern B) */}
      <section className="quick-row">
        <button type="button" className="quick-card" onClick={() => onNavigate("fees")}>
          <div className="quick-circle"><Wallet size={18} /></div>
          <strong>Pay</strong>
        </button>
        <button type="button" className="quick-card" onClick={() => onNavigate("attendance")}>
          <div className="quick-circle"><CalendarCheck size={18} /></div>
          <strong>Mark</strong>
        </button>
        <button type="button" className="quick-card" onClick={() => onNavigate("tests")}>
          <div className="quick-circle"><ClipboardList size={18} /></div>
          <strong>Test</strong>
        </button>
        <button type="button" className="quick-card" onClick={() => onNavigate("updates")}>
          <div className="quick-circle"><MessageCircle size={18} /></div>
          <strong>Send</strong>
        </button>
      </section>

      {/* Pattern D — 12-Column Responsive Bento Grid */}
      <section className="bento-grid">
        {/* Left: 3 Stacked KPI Cards */}
        <div className="bento-left">
          <div className="kpi-bento t1">
            <div className="kpi-label">Collected in {formatShortMonth(monthKey)}</div>
            <div className="kpi-val tnum">{formatMoney(feeStats.collected, cur)}</div>
            <div className="kpi-delta tnum">
              <TrendingUp size={13} /> {feeStats.collectedCount} payment{feeStats.collectedCount === 1 ? "" : "s"} · {feeStats.pct}% of expected
            </div>
          </div>
          <div className="kpi-bento t2">
            <div className="kpi-label">Active Students</div>
            <div className="kpi-val tnum">{activeStudents.length}</div>
            <div className="kpi-delta tnum">
              {attPct !== null ? `${attPct}% attendance today` : `${weakCount} needing focus`}
            </div>
          </div>
          <div className="kpi-bento t3">
            <div className="kpi-label">Pending Balance</div>
            <div className="kpi-val tnum">{formatMoney(feeStats.pending, cur)}</div>
            <div className="kpi-delta tnum">
              {feeStats.overdueCount} overdue · Net {formatMoney(netIncome, cur)}
            </div>
          </div>
        </div>

        {/* Center: Smooth Dual-Spline Area Chart */}
        <div className="card bento-center" style={{ justifyContent: "space-between", gap: 14 }}>
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
            <div>
              <h2 style={{ fontSize: "1.02rem" }}>Collection vs Expenses</h2>
              <div style={{ display: "flex", gap: 14, marginTop: 4, fontSize: "0.75rem", color: "var(--text-muted)" }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <span style={{ width: 8, height: 8, borderRadius: 999, background: "var(--chart-stroke)" }} /> Collected
                </span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <span style={{ width: 8, height: 8, borderRadius: 999, background: "var(--chart-2)" }} /> Expenses
                </span>
              </div>
            </div>
            <div className="tf-tabs">
              {[3, 6, 12].map((r) => (
                <button key={r} type="button" className={`tf-btn ${range === r ? "active" : ""}`} onClick={() => setRange(r)}>
                  {r === 12 ? "1Y" : `${r}M`}
                </button>
              ))}
            </div>
          </div>

          <DualSplineChart series={series} cur={cur} />

          <div className="progress-track-surface">
            <div className="progress-fill-primary" style={{ width: `${feeStats.pct}%` }} />
          </div>
        </div>

        {/* Right: Action Needed Today */}
        <div className="card bento-right" style={{ gap: 14, justifyContent: "space-between" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <h2 style={{ fontSize: "0.98rem" }}>Action Needed</h2>
              <button type="button" className="btn btn-soft btn-xs" onClick={() => onNavigate("fees")}>View all</button>
            </div>

            {actionItems.length ? (
              <div className="list-stack" style={{ gap: 10 }}>
                {actionItems.map((it) => (
                  <div key={it.key} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div className="date-tile tnum">{it.day}</div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="truncate" style={{ fontSize: "0.84rem", fontWeight: 600 }}>{it.title}</div>
                      <div className="truncate muted" style={{ fontSize: "0.75rem" }}>{it.sub}</div>
                    </div>
                    {it.href ? (
                      <a href={it.href} target="_blank" rel="noopener noreferrer" className="btn btn-wa btn-xs">
                        {it.actionLabel}
                      </a>
                    ) : (
                      <button type="button" className="btn btn-primary btn-xs" onClick={it.onClick}>
                        {it.actionLabel}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted" style={{ fontSize: "0.84rem" }}>
                All caught up! No overdue fees, absent alerts, or birthdays right now.
              </p>
            )}
          </div>

          <button type="button" className="btn btn-primary btn-sm" style={{ width: "100%" }} onClick={onAddStudent}>
            <UserPlus size={15} /> Add Student
          </button>
        </div>
      </section>

      {/* Recent Fee Activity (Cash-Basis) */}
      <section className="card">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
          <h2 style={{ fontSize: "1rem" }}>Recent Fee Activity</h2>
          <button type="button" className="btn btn-soft btn-xs" onClick={() => onNavigate("fees")}>See All</button>
        </div>
        {payments.length ? (
          <div className="list-stack" style={{ gap: 9 }}>
            {[...payments]
              .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
              .slice(0, 5)
              .map((p) => {
                const s = students.find((x) => x.id === p.studentId);
                return (
                  <button
                    key={p.id}
                    type="button"
                    className="list-row"
                    style={{ textAlign: "left", padding: "10px 12px" }}
                    onClick={() => s && onOpenStudent(s.id)}
                  >
                    <div className="list-row-left">
                      <div className="monogram">{(s?.name || "?").slice(0, 2).toUpperCase()}</div>
                      <div style={{ minWidth: 0 }}>
                        <div className="row-title truncate">{s?.name || "Student"}</div>
                        <div className="row-sub truncate">
                          Collected {p.date} · {p.mode || "UPI"}
                          {p.isAdvance && p.advanceStartDate ? ` · Adv from ${p.advanceStartDate}` : ""}
                        </div>
                      </div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div className="tnum" style={{ fontWeight: 700 }}>{formatMoney(p.amount, cur)}</div>
                      <span className={`badge ${p.isAdvance ? "badge-advance" : "badge-paid"}`} style={{ fontSize: "0.75rem" }}>
                        {p.isAdvance ? "Advance" : "Paid"}
                      </span>
                    </div>
                  </button>
                );
              })}
          </div>
        ) : (
          <p className="muted" style={{ fontSize: "0.84rem" }}>No fee payments recorded yet.</p>
        )}
      </section>
    </>
  );
}
