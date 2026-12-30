import React, { useState, useMemo } from "react";
import { ChevronLeft, ChevronRight, Receipt, MessageCircle, Wallet, Plus, Trash2 } from "lucide-react";
import { useStore } from "../hooks/useFirestoreStore.jsx";
import { EXPENSE_CATEGORIES } from "../data/ncert.js";
import {
  getCurrentMonthKey,
  shiftMonth,
  formatMonthLabel,
  formatShortMonth,
  formatMoney,
  formatDate,
  getTodayISO,
  getCollectedMonthKey,
  computeMonthlyFeeStats,
  buildWaUrl,
  getBuiltInTemplate,
  fillTemplate,
} from "../utils/helpers.js";

function MonthlyChart({ data, cur }) {
  const maxVal = Math.max(100, ...data.flatMap((d) => [d.income, d.expense]));
  const w = 540;
  const h = 190;
  const pad = 34;
  const colW = (w - pad - 12) / data.length;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width: "100%", height: "auto", display: "block" }} role="img" aria-label="6-month collected income and expense chart">
      {[0, 0.5, 1].map((f) => {
        const y = h - 28 - f * (h - 48);
        return <line key={f} x1={pad} y1={y} x2={w - 10} y2={y} stroke="var(--border-strong)" strokeDasharray="3 3" strokeOpacity="0.6" />;
      })}
      {data.map((d, i) => {
        const xBase = pad + i * colW + colW * 0.16;
        const barW = colW * 0.28;
        const incH = (d.income / maxVal) * (h - 48);
        const expH = (d.expense / maxVal) * (h - 48);
        return (
          <g key={d.month}>
            <rect x={xBase} y={h - 28 - incH} width={barW} height={Math.max(2, incH)} rx={5} fill="var(--chart-stroke)">
              <title>{d.label} Collected: {formatMoney(d.income, cur)}</title>
            </rect>
            <rect x={xBase + barW + 4} y={h - 28 - expH} width={barW} height={Math.max(2, expH)} rx={5} fill="var(--chart-2)">
              <title>{d.label} Expense: {formatMoney(d.expense, cur)}</title>
            </rect>
            <text x={pad + i * colW + colW / 2} y={h - 8} textAnchor="middle" fontSize="12" fill="var(--text-muted)">
              {d.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export default function FeesPage({ onOpenStudent, onRecordPayment, onViewReceipt }) {
  const { students, payments, expenses, settings, saveExpense, deleteExpense, showToast } = useStore();
  const [subTab, setSubTab] = useState("tracker");
  const [monthKey, setMonthKey] = useState(getCurrentMonthKey());
  const [filter, setFilter] = useState("all");
  const [expForm, setExpForm] = useState({ date: getTodayISO(), category: EXPENSE_CATEGORIES[0], amount: "", note: "" });

  const cur = settings.currency || "₹";
  const stats = computeMonthlyFeeStats(students, payments, monthKey, settings.defaultDueDay);
  const visibleRows = stats.rows.filter((r) => (filter === "all" ? true : r.status.code === filter));

  // Strictly cash-basis: Payment Logs & 6-month chart group by collected payment.date month!
  const monthPayments = payments
    .filter((p) => getCollectedMonthKey(p) === monthKey)
    .sort((a, b) => (b.date || "").localeCompare(a.date || ""));

  const modeTotals = monthPayments.reduce(
    (acc, p) => {
      const m = p.mode === "Cash" ? "Cash" : p.mode === "Bank" ? "Bank" : "UPI";
      acc[m] += Number(p.amount) || 0;
      return acc;
    },
    { UPI: 0, Cash: 0, Bank: 0 }
  );

  const chartData = useMemo(() => {
    const arr = [];
    for (let i = -5; i <= 0; i++) {
      const m = shiftMonth(monthKey, i);
      const income = payments
        .filter((p) => getCollectedMonthKey(p) === m)
        .reduce((s, p) => s + (Number(p.amount) || 0), 0);
      const expense = expenses
        .filter((e) => (e.date || "").startsWith(m))
        .reduce((s, e) => s + (Number(e.amount) || 0), 0);
      arr.push({ month: m, label: formatShortMonth(m).split(" ")[0], income, expense });
    }
    return arr;
  }, [monthKey, payments, expenses]);

  const monthExpenses = expenses.filter((e) => (e.date || "").startsWith(monthKey)).sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const expTotal = monthExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);

  const addExpense = async (e) => {
    e.preventDefault();
    if (!Number(expForm.amount)) return;
    await saveExpense(expForm);
    setExpForm({ date: getTodayISO(), category: EXPENSE_CATEGORIES[0], amount: "", note: "" });
    showToast("Expense logged", "success");
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Fees &amp; Receipts</h1>
          <p>Cash-basis collection: fees count in the month actually received</p>
        </div>
        <div className="month-switcher">
          <button type="button" aria-label="Previous month" onClick={() => setMonthKey((m) => shiftMonth(m, -1))}>
            <ChevronLeft size={16} />
          </button>
          <span className="tnum" style={{ padding: "0 4px" }}>{formatMonthLabel(monthKey)}</span>
          <button type="button" aria-label="Next month" onClick={() => setMonthKey((m) => shiftMonth(m, 1))}>
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      <div className="tabs">
        <button type="button" className={`tab-btn ${subTab === "tracker" ? "active" : ""}`} onClick={() => setSubTab("tracker")}>Monthly Tracker</button>
        <button type="button" className={`tab-btn ${subTab === "logs" ? "active" : ""}`} onClick={() => setSubTab("logs")}>Collected Logs ({monthPayments.length})</button>
        <button type="button" className={`tab-btn ${subTab === "finance" ? "active" : ""}`} onClick={() => setSubTab("finance")}>Income &amp; Expenses</button>
      </div>

      {subTab === "tracker" && (
        <>
          <section className="hero-card">
            <div className="hero-top">
              <div>
                <div style={{ fontSize: "0.78rem", color: "var(--hero-muted)", fontWeight: 600 }}>Collected in {formatMonthLabel(monthKey)}</div>
                <div className="hero-amount tnum">{formatMoney(stats.collected, cur)}</div>
                <div className="hero-sub tnum">{stats.collectedCount} payment{stats.collectedCount === 1 ? "" : "s"} received in this month (incl. advance)</div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontSize: "0.78rem", color: "var(--hero-muted)" }}>Pending Cycle Dues</div>
                <strong className="tnum" style={{ fontSize: "1.22rem" }}>{formatMoney(stats.pending, cur)}</strong>
              </div>
            </div>
            <div className="progress-track"><div className="progress-fill" style={{ width: `${stats.pct}%` }} /></div>
          </section>

          <div className="chip-row chip-scroll">
            {[
              ["all", `All (${stats.rows.length})`],
              ["paid", "Paid"],
              ["pending", "Pending"],
              ["overdue", `Overdue (${stats.overdueCount})`],
              ["partial", "Partial"],
              ["advance", "Advance"],
              ["new", "Upcoming Start"],
            ].map(([k, label]) => (
              <button key={k} type="button" className={`chip ${filter === k ? "active" : ""}`} onClick={() => setFilter(k)}>
                {label}
              </button>
            ))}
          </div>

          <div className="list-stack">
            {visibleRows.length ? visibleRows.map(({ student, payment, status }) => {
              const remindText = fillTemplate(getBuiltInTemplate("fee", settings), {
                parent: student.parentName || "Parent",
                student: student.name,
                class: student.studentClass,
                fee: formatMoney(status.balance || status.expected, cur),
                month: formatMonthLabel(monthKey),
                upi: settings.upiId || "—",
              });
              const curYear = String(new Date().getFullYear());
              const shortDate = (iso) => {
                if (!iso) return "";
                const full = formatDate(iso);
                return full.endsWith(` ${curYear}`) ? full.slice(0, -(curYear.length + 1)) : full;
              };
              const collectedInfo = payment?.date ? `Paid ${shortDate(payment.date)}` : `Due day ${status.dueDay}`;
              const startInfo = status.startDate ? `Starts ${shortDate(status.startDate)}` : "";
              const advInfo = payment?.isAdvance && payment?.advanceStartDate ? `Adv from ${shortDate(payment.advanceStartDate)}` : "";
              const metaLine1 = [student.studentClass, student.batch].filter(Boolean).join(" · ");
              const metaLine2 = [collectedInfo, startInfo, advInfo].filter(Boolean).join(" · ");
              const displayAmt = status.paid > 0 ? status.paid : status.expected;
              return (
                <article key={student.id} className="fee-row">
                  <div className="fee-row-top">
                    <button type="button" className="fee-row-info" onClick={() => onOpenStudent(student.id)}>
                      <div className="monogram">{(student.name || "?").slice(0, 2).toUpperCase()}</div>
                      <div className="fee-row-text">
                        <div className="row-title truncate">{student.name}</div>
                        {metaLine1 && <div className="row-sub truncate">{metaLine1}</div>}
                        <div className="row-sub tnum fee-row-meta">{metaLine2}</div>
                      </div>
                    </button>

                    <div className="fee-row-amt">
                      <div className="fee-amt-val tnum">{formatMoney(displayAmt, cur)}</div>
                      {status.code === "partial" && status.balance > 0 && (
                        <div className="fee-amt-due tnum">{formatMoney(status.balance, cur)} due</div>
                      )}
                      <span className={`badge badge-${status.code}`}>{status.label}</span>
                    </div>
                  </div>

                  <div className="fee-row-actions">
                    <button type="button" className="btn btn-primary btn-xs" onClick={() => onRecordPayment(student, monthKey, payment)}>
                      <Wallet size={13} /> {payment ? "Edit" : "Pay"}
                    </button>
                    {payment && (
                      <button type="button" className="btn btn-soft btn-xs" onClick={() => onViewReceipt(student, payment)}>
                        <Receipt size={13} /> Receipt
                      </button>
                    )}
                    {status.balance > 0 && (
                      <a href={buildWaUrl(student.phone, remindText, settings.countryCode)} target="_blank" rel="noopener noreferrer" className="btn btn-wa btn-xs">
                        <MessageCircle size={13} /> Remind
                      </a>
                    )}
                  </div>
                </article>
              );
            }) : (
              <div className="card empty-state"><h3>No students in this filter</h3></div>
            )}
          </div>
        </>
      )}

      {subTab === "logs" && (
        <>
          <div className="kpi-grid" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
            <div className="kpi-card"><div className="kpi-label">UPI</div><div className="kpi-val tnum">{formatMoney(modeTotals.UPI, cur)}</div></div>
            <div className="kpi-card"><div className="kpi-label">Cash</div><div className="kpi-val tnum">{formatMoney(modeTotals.Cash, cur)}</div></div>
            <div className="kpi-card"><div className="kpi-label">Bank</div><div className="kpi-val tnum">{formatMoney(modeTotals.Bank, cur)}</div></div>
          </div>

          <div className="card table-wrap" style={{ padding: 0 }}>
            {monthPayments.length ? (
              <table className="table">
                <thead><tr><th>Collected Date</th><th>Student</th><th>Type / Cycle</th><th>Mode</th><th>Receipt</th><th>Amount</th></tr></thead>
                <tbody>
                  {monthPayments.map((p) => {
                    const stu = students.find((s) => s.id === p.studentId);
                    return (
                      <tr key={p.id} className="clickable" onClick={() => stu && onViewReceipt(stu, p)}>
                        <td className="tnum">{formatDate(p.date)}</td>
                        <td><strong>{stu?.name || "Student"}</strong></td>
                        <td>
                          {p.isAdvance ? (
                            <span className="badge badge-advance">Adv{p.advanceStartDate ? ` · ${formatDate(p.advanceStartDate)}` : ""}</span>
                          ) : (
                            <span className="muted tnum">{formatMonthLabel(p.monthKey)}</span>
                          )}
                        </td>
                        <td><span className="badge badge-neutral">{p.mode || "UPI"}</span></td>
                        <td className="tnum muted">{p.recNo || "—"}</td>
                        <td className="tnum" style={{ fontWeight: 700 }}>{formatMoney(p.amount, cur)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <div className="empty-state"><h3>No payments collected in {formatMonthLabel(monthKey)}</h3></div>
            )}
          </div>
        </>
      )}

      {subTab === "finance" && (
        <div className="grid-2">
          <div className="card">
            <h2 style={{ fontSize: "1rem", marginBottom: 4 }}>6-Month Collected vs Expenses</h2>
            <p className="muted" style={{ fontSize: "0.78rem", marginBottom: 12 }}>Primary bars: Cash collected · Secondary bars: Expenses</p>
            <MonthlyChart data={chartData} cur={cur} />
            <div className="kpi-grid" style={{ gridTemplateColumns: "repeat(3, 1fr)", marginTop: 14 }}>
              <div className="kpi-card"><div className="kpi-label">Collected</div><div className="kpi-val tnum" style={{ fontSize: "1.05rem" }}>{formatMoney(stats.collected, cur)}</div></div>
              <div className="kpi-card"><div className="kpi-label">Expenses</div><div className="kpi-val tnum" style={{ fontSize: "1.05rem" }}>{formatMoney(expTotal, cur)}</div></div>
              <div className="kpi-card"><div className="kpi-label">Net</div><div className="kpi-val tnum" style={{ fontSize: "1.05rem" }}>{formatMoney(stats.collected - expTotal, cur)}</div></div>
            </div>
          </div>

          <div className="card">
            <h2 style={{ fontSize: "1rem", marginBottom: 12 }}>Expenses ({formatMonthLabel(monthKey)})</h2>
            <form onSubmit={addExpense} className="form-grid" style={{ gap: 10, marginBottom: 14 }}>
              <div className="form-grid form-grid-2">
                <input className="input" type="date" value={expForm.date} onChange={(e) => setExpForm((p) => ({ ...p, date: e.target.value }))} />
                <select className="select" value={expForm.category} onChange={(e) => setExpForm((p) => ({ ...p, category: e.target.value }))}>
                  {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div className="form-grid form-grid-2">
                <input className="input tnum" type="number" min="1" required placeholder={`Amount (${cur})`} value={expForm.amount} onChange={(e) => setExpForm((p) => ({ ...p, amount: e.target.value }))} />
                <input className="input" placeholder="Note (optional)" value={expForm.note} onChange={(e) => setExpForm((p) => ({ ...p, note: e.target.value }))} />
              </div>
              <button type="submit" className="btn btn-primary btn-sm"><Plus size={15} /> Add Expense</button>
            </form>
            <div className="list-stack" style={{ gap: 8 }}>
              {monthExpenses.length ? monthExpenses.map((ex) => (
                <div key={ex.id} className="list-row" style={{ padding: "9px 12px" }}>
                  <div>
                    <div className="row-title">{ex.category}</div>
                    <div className="row-sub">{formatDate(ex.date)}{ex.note ? ` · ${ex.note}` : ""}</div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <strong className="tnum">{formatMoney(ex.amount, cur)}</strong>
                    <button type="button" className="btn-icon" style={{ width: 32, height: 32 }} onClick={() => deleteExpense(ex.id)} aria-label="Delete expense">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              )) : <p className="muted" style={{ fontSize: "0.84rem" }}>No expenses recorded this month.</p>}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
