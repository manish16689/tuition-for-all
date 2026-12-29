import React, { useState, useEffect } from "react";
import {
  LogOut,
  ShieldCheck,
  Building2,
  Palette,
  MessageCircle,
  Database,
  Info,
  Upload,
  Download,
  Sparkles,
  Trash2,
  Lock,
  Unlock,
  Check,
  ExternalLink,
  HardDrive,
} from "lucide-react";
import { useStore } from "../hooks/useFirestoreStore.jsx";
import { Avatar } from "../components/AppShell.jsx";
import { THEME_PRESETS, TEMPLATE_VARS } from "../data/ncert.js";
import {
  formatMoney,
  getCurrentMonthKey,
  computeMonthlyFeeStats,
  compressImageToDataUrl,
  downloadJson,
  exportToCsv,
  idbGetUsage,
  formatBytes,
  hasPinLock,
  setPinLock,
  clearPinLock,
  getLocalGeminiKey,
  setLocalGeminiKey,
  fillTemplate,
  getBuiltInTemplate,
} from "../utils/helpers.js";

export default function ProfilePage({ onConfirmClear }) {
  const {
    user,
    isAdmin,
    settings,
    updateSettings,
    students,
    payments,
    tests,
    online,
    pendingWrites,
    lastSyncedAt,
    signOutUser,
    loadSampleWorkspace,
    importJsonBackup,
    exportFullBackup,
    showToast,
  } = useStore();

  const [tab, setTab] = useState("institute");
  const [form, setForm] = useState({ ...settings });
  const [saving, setSaving] = useState(false);
  const [geminiKey, setGeminiKey] = useState(() => getLocalGeminiKey());
  const [pinEnabled, setPinEnabled] = useState(() => hasPinLock());
  const [newPin, setNewPin] = useState("");
  const [storage, setStorage] = useState({ count: 0, totalBytes: 0 });
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    setForm((prev) => ({ ...prev, ...settings }));
  }, [settings]);

  useEffect(() => {
    if (isAdmin) idbGetUsage().then(setStorage);
  }, [tab, isAdmin]);

  const cur = settings.currency || "₹";
  const monthStats = computeMonthlyFeeStats(students, payments, getCurrentMonthKey(), settings.defaultDueDay);

  const saveProfileSettings = async (e) => {
    e?.preventDefault?.();
    setSaving(true);
    try {
      await updateSettings(form);
      showToast("Settings saved", "success");
    } catch (err) {
      showToast(err?.message || "Failed to save settings", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleLogoUpload = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const url = await compressImageToDataUrl(f, 180);
      setForm((p) => ({ ...p, customLogo: url }));
      await updateSettings({ customLogo: url });
      showToast("Logo updated", "success");
    } catch (err) {
      showToast(err?.message || "Invalid image", "error");
    }
  };

  const handleImportJson = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setImporting(true);
    try {
      const text = await f.text();
      const count = await importJsonBackup(text);
      showToast(`Imported ${count} records into your account`, "success");
    } catch (err) {
      showToast(err?.message || "Could not import JSON backup", "error");
    } finally {
      setImporting(false);
      e.target.value = "";
    }
  };

  const handleExportStudentsCsv = () => {
    exportToCsv(
      "tuitiondesk-students.csv",
      ["Name", "Class", "Batch", "Parent", "Phone", "MonthlyFee", "Discount", "JoinDate", "DueDay", "Status"],
      students.map((s) => [s.name, s.studentClass, s.batch, s.parentName, s.phone, s.monthlyFee, s.discount, s.joinDate, s.dueDay, s.status])
    );
  };

  const handleSavePin = async () => {
    if (!/^\d{4}$/.test(newPin)) {
      showToast("Enter a 4-digit numeric PIN", "warn");
      return;
    }
    await setPinLock(newPin);
    setPinEnabled(true);
    setNewPin("");
    showToast("Device screen lock enabled", "success");
  };

  const handleRemovePin = () => {
    clearPinLock();
    setPinEnabled(false);
    showToast("Device screen lock removed", "info");
  };

  const previewMsg = fillTemplate(
    (form.customFeeTemplate || "").trim() || getBuiltInTemplate("fee", { ...form, customFeeTemplate: "" }),
    {
      parent: "Priya",
      student: "Aarav",
      class: "Class 8",
      fee: formatMoney(1800, form.currency || "₹"),
      month: "January 2027",
      upi: form.upiId || "yourname@upi",
    }
  );

  return (
    <>
      <section className="profile-hero">
        <div className="profile-hero-left">
          <Avatar photoURL={user?.photoURL} name={user?.displayName || user?.email} size="xl" />
          <div style={{ minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 9, flexWrap: "wrap" }}>
              <h1>{user?.displayName || settings.tuitionName || "Teacher Profile"}</h1>
              <span className="badge" style={{ background: "rgba(248,249,250,0.2)", color: "var(--hero-ink)", gap: 5 }}>
                <ShieldCheck size={13} /> {isAdmin ? "Admin" : "Verified"}
              </span>
            </div>
            <div className="hero-email">{user?.email || "Signed in with Google"}</div>
            <div className="hero-email" style={{ fontSize: "0.78rem", marginTop: 4 }}>
              {settings.tuitionName || "TuitionDesk"} · {!online ? "Offline · queued locally" : pendingWrites ? "Syncing…" : lastSyncedAt ? `Synced ${new Date(lastSyncedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : "Ready"}
            </div>
          </div>
        </div>

        <button type="button" className="btn btn-ghost-hero btn-sm" onClick={signOutUser}>
          <LogOut size={15} /> Sign Out
        </button>
      </section>

      <section className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Active Students</div>
          <div className="kpi-val tnum">{students.filter((s) => s.status === "active").length}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Collected This Month</div>
          <div className="kpi-val tnum">{formatMoney(monthStats.collected, cur)}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Tests Logged</div>
          <div className="kpi-val tnum">{tests.length}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Sync Status</div>
          <div className="kpi-val" style={{ fontSize: "1.02rem" }}>
            {!online ? "Offline" : pendingWrites ? "Syncing…" : "Up to date"}
          </div>
        </div>
      </section>

      <div className="tabs">
        {[
          ["institute", "Institute", Building2],
          ["appearance", "Appearance", Palette],
          ["messaging", "Messaging", MessageCircle],
          ["security", isAdmin ? "Admin & Security" : "Security", Database],
          ["about", "About", Info],
        ].map(([id, label, Icon]) => (
          <button key={id} type="button" className={`tab-btn ${tab === id ? "active" : ""}`} onClick={() => setTab(id)}>
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>

      {tab === "institute" && (
        <form className="card form-grid" onSubmit={saveProfileSettings} style={{ gap: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
            <img src={form.customLogo || "./icons/icon.svg"} alt="Institute logo" style={{ width: 62, height: 62, borderRadius: 16, objectFit: "cover", border: "1px solid var(--border)", background: "var(--bg-surface-2)" }} />
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <div style={{ fontWeight: 700, fontSize: "0.92rem" }}>Institute Logo</div>
              <div style={{ display: "flex", gap: 8 }}>
                <label className="btn btn-soft btn-xs" style={{ cursor: "pointer" }}>
                  <Upload size={13} /> Upload Logo
                  <input type="file" accept="image/*" hidden onChange={handleLogoUpload} />
                </label>
                {form.customLogo && (
                  <button type="button" className="btn btn-surface btn-xs" onClick={async () => { setForm((p) => ({ ...p, customLogo: "" })); await updateSettings({ customLogo: "" }); }}>
                    Reset
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="form-grid form-grid-2">
            <div className="field">
              <label>Institute / Tuition Name</label>
              <input className="input" maxLength={120} value={form.tuitionName} onChange={(e) => setForm((p) => ({ ...p, tuitionName: e.target.value }))} />
            </div>
            <div className="field">
              <label>UPI ID (for reminders &amp; receipts)</label>
              <input className="input" maxLength={120} value={form.upiId} onChange={(e) => setForm((p) => ({ ...p, upiId: e.target.value }))} placeholder="name@upi" />
            </div>
          </div>

          <div className="form-grid form-grid-3">
            <div className="field">
              <label>Currency Symbol</label>
              <input className="input" maxLength={8} value={form.currency} onChange={(e) => setForm((p) => ({ ...p, currency: e.target.value }))} />
            </div>
            <div className="field">
              <label>Country Code (WhatsApp)</label>
              <input className="input tnum" maxLength={6} value={form.countryCode} onChange={(e) => setForm((p) => ({ ...p, countryCode: e.target.value.replace(/\D/g, "") }))} />
            </div>
            <div className="field">
              <label>Default Due Day (1–31)</label>
              <input className="input tnum" type="number" min="1" max="31" value={form.defaultDueDay} onChange={(e) => setForm((p) => ({ ...p, defaultDueDay: Number(e.target.value) || 5 }))} />
            </div>
          </div>

          <div className="field" style={{ maxWidth: 260 }}>
            <label>Default Late Fee ({form.currency})</label>
            <input className="input tnum" type="number" min="0" value={form.defaultLateFee} onChange={(e) => setForm((p) => ({ ...p, defaultLateFee: Number(e.target.value) || 0 }))} />
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
              <Check size={15} /> {saving ? "Saving…" : "Save Institute Details"}
            </button>
          </div>
        </form>
      )}

      {tab === "appearance" && (
        <div className="card">
          <h2 style={{ fontSize: "1.02rem", marginBottom: 4 }}>Appearance — All 6 Themes</h2>
          <p className="muted" style={{ fontSize: "0.84rem", marginBottom: 16 }}>
            Neutral Light &amp; Neutral Dark are the default calm pair. Switch freely anytime — changes sync across devices.
          </p>
          <div className="theme-grid">
            {THEME_PRESETS.map((t) => {
              const active = settings.theme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  className={`theme-card ${active ? "active" : ""}`}
                  onClick={() => updateSettings({ theme: t.id })}
                >
                  <div className="theme-preview" style={{ background: t.bg }}>
                    <div style={{ height: 16, borderRadius: 6, width: "68%", background: t.hero }} />
                    <div style={{ display: "flex", gap: 5 }}>
                      <span style={{ height: 11, flex: 1, borderRadius: 99, background: t.primary }} />
                      <span style={{ height: 11, flex: 1, borderRadius: 99, background: t.surface, border: "1px solid rgba(128,128,128,0.22)" }} />
                      <span style={{ height: 11, flex: 1, borderRadius: 99, background: t.accent }} />
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                    <strong style={{ fontSize: "0.88rem" }}>{t.name}</strong>
                    {active && <span className="badge badge-paid">Active</span>}
                  </div>
                  <div className="muted" style={{ fontSize: "0.75rem", marginTop: 2 }}>{t.subtitle}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {tab === "messaging" && (
        <form className="card form-grid" onSubmit={saveProfileSettings} style={{ gap: 15 }}>
          <div className="field" style={{ maxWidth: 260 }}>
            <label>Default WhatsApp Language</label>
            <select className="select" value={form.waLang} onChange={(e) => setForm((p) => ({ ...p, waLang: e.target.value }))}>
              <option value="english">English</option>
              <option value="hinglish">Hinglish</option>
            </select>
          </div>
          <div className="field">
            <label>Custom Fee Reminder Template (optional)</label>
            <textarea className="textarea" maxLength={2000} value={form.customFeeTemplate} onChange={(e) => setForm((p) => ({ ...p, customFeeTemplate: e.target.value }))} placeholder="Leave blank to use built-in template" />
          </div>
          <div className="chip-row" style={{ gap: 5 }}>
            {TEMPLATE_VARS.slice(0, 7).map((v) => (
              <button key={v} type="button" className="badge badge-neutral" onClick={() => setForm((p) => ({ ...p, customFeeTemplate: `${p.customFeeTemplate}${p.customFeeTemplate ? " " : ""}${v}` }))}>
                {v}
              </button>
            ))}
          </div>
          <div className="info-callout" style={{ whiteSpace: "pre-wrap" }}>
            <div className="muted" style={{ fontSize: "0.75rem", marginBottom: 4 }}>Live Preview</div>
            {previewMsg}
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
              <Check size={15} /> Save Messaging Settings
            </button>
          </div>
        </form>
      )}

      {tab === "security" && (
        <div className="grid-2">
          <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <h2 style={{ fontSize: "1rem", display: "flex", alignItems: "center", gap: 8 }}>
              {pinEnabled ? <Lock size={17} /> : <Unlock size={17} />} Device Screen Lock
            </h2>
            <p className="muted" style={{ fontSize: "0.82rem" }}>
              Optional 4-digit PIN stored locally on this device to deter casual glancing.
            </p>
            {pinEnabled ? (
              <button type="button" className="btn btn-surface btn-sm" style={{ width: "fit-content" }} onClick={handleRemovePin}>
                Remove 4-Digit PIN
              </button>
            ) : (
              <div style={{ display: "flex", gap: 8 }}>
                <input className="input tnum" type="password" inputMode="numeric" maxLength={4} style={{ width: 130 }} placeholder="4-digit PIN" value={newPin} onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ""))} />
                <button type="button" className="btn btn-primary btn-sm" onClick={handleSavePin}>Enable PIN</button>
              </div>
            )}
          </div>

          {isAdmin && (
            <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <h2 style={{ fontSize: "1rem" }}>Admin Tools (Owner Only)</h2>
              <p className="muted" style={{ fontSize: "0.8rem" }}>
                Visible only to your verified admin profile ({user?.email}).
              </p>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <label className="btn btn-primary btn-xs" style={{ cursor: "pointer" }}>
                  <Upload size={14} /> {importing ? "Importing…" : "Import JSON"}
                  <input type="file" accept=".json,application/json" hidden disabled={importing} onChange={handleImportJson} />
                </label>
                <button type="button" className="btn btn-soft btn-xs" onClick={() => downloadJson(`tuitiondesk-backup-${getCurrentMonthKey()}.json`, exportFullBackup())}>
                  <Download size={14} /> Export JSON
                </button>
                <button type="button" className="btn btn-surface btn-xs" onClick={handleExportStudentsCsv}>
                  <Download size={14} /> Export CSV
                </button>
                <button type="button" className="btn btn-surface btn-xs" onClick={loadSampleWorkspace}>
                  <Sparkles size={14} /> Load Sample
                </button>
              </div>
              <div className="info-callout" style={{ display: "flex", alignItems: "center", gap: 9 }}>
                <HardDrive size={16} />
                <span>Local files: {storage.count} ({formatBytes(storage.totalBytes)})</span>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <input className="input" type="password" placeholder="Optional receipt scan key (local only)" value={geminiKey} onChange={(e) => setGeminiKey(e.target.value)} />
                <button type="button" className="btn btn-soft btn-xs" onClick={() => { setLocalGeminiKey(geminiKey); showToast("Saved locally", "success"); }}>Save</button>
              </div>
              <button type="button" className="btn btn-danger btn-xs" style={{ width: "fit-content" }} onClick={onConfirmClear}>
                <Trash2 size={14} /> Clear All Account Data
              </button>
            </div>
          )}
        </div>
      )}

      {tab === "about" && (
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <img src="./icons/icon.svg" alt="" style={{ width: 44, height: 44, borderRadius: 12 }} />
            <div>
              <h2 style={{ fontSize: "1.1rem" }}>TuitionDesk v4.0</h2>
              <p className="muted" style={{ fontSize: "0.82rem" }}>Tuition fee, attendance, test &amp; parent workspace</p>
            </div>
          </div>
          <p className="muted" style={{ fontSize: "0.86rem" }}>
            Signed in as <strong>{user?.email || "—"}</strong>. Every record is isolated privately under your account and works smoothly online &amp; offline.
          </p>
          <div>
            <a href="./privacy.html" className="btn btn-soft btn-sm">
              Privacy Policy &amp; Terms <ExternalLink size={13} />
            </a>
          </div>
        </div>
      )}
    </>
  );
}
