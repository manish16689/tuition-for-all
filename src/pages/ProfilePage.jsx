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
  Sun,
  Moon,
  RotateCcw,
  Copy,
  TrendingUp,
} from "lucide-react";
import { useStore } from "../hooks/useFirestoreStore.jsx";
import { Avatar } from "../components/AppShell.jsx";
import {
  THEME_PRESETS,
  PALETTE_FAMILIES,
  PALETTE_PRIMITIVES,
  THEME_OPTION_GROUPS,
  TEMPLATE_VARS,
} from "../data/ncert.js";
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

export default function ProfilePage({ initialTab = "institute", onConfirmClear }) {
  const {
    user,
    isAdmin,
    settings,
    updateSettings,
    themeOptions,
    updateThemeOptions,
    resetThemeOptions,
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

  const [tab, setTab] = useState(initialTab);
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
      const url = await compressImageToDataUrl(f, 320);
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
            <img
              src={form.customLogo || "./icons/icon.svg"}
              alt="Institute logo"
              style={{
                height: 68,
                width: form.customLogo ? "auto" : 68,
                minWidth: 68,
                maxWidth: 180,
                borderRadius: 16,
                objectFit: "contain",
                padding: form.customLogo ? 6 : 0,
                border: "1px solid var(--border)",
                background: form.customLogo ? "#ffffff" : "var(--bg-surface-2)",
              }}
            />
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <div style={{ fontWeight: 700, fontSize: "0.92rem" }}>Institute Logo</div>
              <div className="muted" style={{ fontSize: "0.75rem" }}>Square icons or wide wordmarks fit automatically without cropping.</div>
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

      {tab === "appearance" && (() => {
        const curThemeId = String(settings.theme || "neutral-light");
        const isDarkTheme = curThemeId.endsWith("-dark");
        const curFamily = ["neutral", "teal", "warm"].includes(curThemeId.split("-")[0])
          ? curThemeId.split("-")[0]
          : "neutral";

        const copyHex = async (hex, label) => {
          try {
            if (navigator.clipboard?.writeText) {
              await navigator.clipboard.writeText(hex);
            }
            showToast(`Copied ${label} (${hex})`, "success");
          } catch {
            showToast(`${label}: ${hex}`, "info");
          }
        };

        return (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div className="card">
              <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
                <div>
                  <h2 style={{ fontSize: "1.02rem", marginBottom: 4 }}>Appearance — All 6 Themes</h2>
                  <p className="muted" style={{ fontSize: "0.84rem" }}>
                    Pick a palette family and mode, or tap any theme card. Theme preset syncs across devices; visual options apply instantly offline on this device.
                  </p>
                </div>
                <span className="badge badge-neutral mono">{curThemeId}</span>
              </div>

              <div className="theme-controls-bar">
                <div className="theme-seg" role="group" aria-label="Palette family">
                  {PALETTE_FAMILIES.map((fam) => (
                    <button
                      key={fam.id}
                      type="button"
                      className={`theme-seg-btn ${curFamily === fam.id ? "active" : ""}`}
                      onClick={() => updateSettings({ theme: `${fam.id}-${isDarkTheme ? "dark" : "light"}` })}
                    >
                      <span className="theme-family-dot" style={{ background: fam.dot }} />
                      <span>{fam.label}</span>
                    </button>
                  ))}
                </div>

                <div className="theme-seg" role="group" aria-label="Color mode">
                  <button
                    type="button"
                    className={`theme-seg-btn ${!isDarkTheme ? "active" : ""}`}
                    onClick={() => updateSettings({ theme: `${curFamily}-light` })}
                  >
                    <Sun size={14} /> Light
                  </button>
                  <button
                    type="button"
                    className={`theme-seg-btn ${isDarkTheme ? "active" : ""}`}
                    onClick={() => updateSettings({ theme: `${curFamily}-dark` })}
                  >
                    <Moon size={14} /> Dark
                  </button>
                </div>
              </div>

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
                        <div style={{ display: "flex", gap: 4 }}>
                          <div style={{ height: 18, borderRadius: 6, flex: 1.6, background: t.hero }} />
                          <span style={{ height: 18, flex: 0.7, borderRadius: 6, background: t.kpi1 || t.surface, border: "1px solid rgba(128,128,128,0.18)" }} />
                          <span style={{ height: 18, flex: 0.7, borderRadius: 6, background: t.kpi3 || t.accent, border: "1px solid rgba(128,128,128,0.18)" }} />
                        </div>
                        <div style={{ display: "flex", gap: 5 }}>
                          <span style={{ height: 11, flex: 1, borderRadius: 99, background: t.primary }} />
                          <span style={{ height: 11, flex: 1, borderRadius: 99, background: t.kpi2 || t.surface, border: "1px solid rgba(128,128,128,0.22)" }} />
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

            <div className="card">
              <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
                <div>
                  <h2 style={{ fontSize: "1.02rem", marginBottom: 4 }}>Design System Options</h2>
                  <p className="muted" style={{ fontSize: "0.84rem" }}>
                    Fine-tune ambient glow, glass blur, corner geometry, spacing rhythm, bento framing, and motion.
                  </p>
                </div>
                <button type="button" className="btn btn-soft btn-xs" onClick={resetThemeOptions}>
                  <RotateCcw size={13} /> Reset Defaults
                </button>
              </div>

              <div className="theme-options-grid">
                {THEME_OPTION_GROUPS.map((grp) => (
                  <div key={grp.key} className="theme-opt-row">
                    <div className="theme-opt-head">
                      <strong>{grp.label}</strong>
                      <span>{grp.desc}</span>
                    </div>
                    <div className="theme-seg" style={{ width: "fit-content", maxWidth: "100%", flexWrap: "wrap" }} role="group" aria-label={grp.label}>
                      {grp.options.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          className={`theme-seg-btn ${themeOptions[grp.key] === opt.value ? "active" : ""}`}
                          onClick={() => updateThemeOptions({ [grp.key]: opt.value })}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="theme-spec-preview" aria-label="Live contrast and geometry preview">
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                <div>
                  <div className="muted" style={{ fontSize: "0.75rem", fontWeight: 600 }}>Live Preview · WCAG AA Checked</div>
                  <div style={{ fontSize: "1.5rem", fontWeight: 700, marginTop: 2 }} className="tabular">
                    {formatMoney(24800, cur)}<span className="muted" style={{ fontSize: "1rem", fontWeight: 500 }}>.00</span>
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  <span className="badge badge-paid tabular"><TrendingUp size={12} /> +6.4% Paid</span>
                  <span className="badge badge-coral-safe">Alert · #212529 ink</span>
                </div>
              </div>

              <div className="glass-card" style={{ padding: 14, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: "0.88rem" }}>Hairline Surface &amp; Pill Geometry</div>
                  <div style={{ fontSize: "0.75rem", color: "var(--text-subtle)", marginTop: 2 }}>
                    Min 12px font · tabular-nums · single-accent 60/30/10 rhythm
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="button" className="btn btn-soft btn-xs" onClick={() => copyHex("var(--accent)", "Accent Token")}>
                    <Copy size={12} /> Token
                  </button>
                  <button type="button" className="btn btn-primary btn-xs" onClick={() => showToast("Primary pill CTA preview", "info")}>
                    Primary CTA
                  </button>
                </div>
              </div>
            </div>

            <div className="card" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div>
                <h2 style={{ fontSize: "1.02rem", marginBottom: 4 }}>Color Palette Primitives</h2>
                <p className="muted" style={{ fontSize: "0.84rem" }}>
                  Tap any swatch to copy its exact hex value. Light captions default to #495057 (7.76:1) instead of #6C757D on #F8F9FA.
                </p>
              </div>
              {PALETTE_PRIMITIVES.map((grp) => (
                <div key={grp.group} className="primitive-group">
                  <strong style={{ fontSize: "0.82rem" }}>{grp.group}</strong>
                  <div className="primitive-grid">
                    {grp.colors.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        className="primitive-chip"
                        onClick={() => copyHex(c.hex, c.name)}
                        title={`Copy ${c.name} (${c.hex})`}
                      >
                        <span className="primitive-swatch" style={{ background: c.hex }} />
                        <span className="primitive-meta">
                          <strong className="truncate">{c.name}</strong>
                          <span>{c.hex}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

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
