import React, { useState } from "react";
import {
  Home,
  Users,
  Wallet,
  CalendarCheck,
  BookCheck,
  ClipboardList,
  BookOpen,
  FolderOpen,
  MessageCircle,
  UserCircle2,
  Search,
  Sun,
  Moon,
  Grid2x2,
  ChevronDown,
  X,
  LogOut,
  WifiOff,
  Palette,
} from "lucide-react";
import { useStore } from "../hooks/useFirestoreStore.jsx";
import { THEME_PRESETS, PALETTE_FAMILIES } from "../data/ncert.js";
import { getInitials, computeMonthlyFeeStats, getCurrentMonthKey } from "../utils/helpers.js";
import { useBackHandler } from "../utils/backNav.js";

export function Avatar({ photoURL, name, size = "" }) {
  const [imgErr, setImgErr] = useState(false);
  const cls = `avatar ${size === "lg" ? "avatar-lg" : size === "xl" ? "avatar-xl" : ""}`.trim();
  if (photoURL && !imgErr) {
    return (
      <img
        src={photoURL}
        alt={name || "Profile"}
        className={cls}
        referrerPolicy="no-referrer"
        onError={() => setImgErr(true)}
      />
    );
  }
  return (
    <div className={cls} aria-hidden="true">
      {getInitials(name)}
    </div>
  );
}

export default function AppShell({ route, onNavigate, onOpenSearch, children }) {
  const {
    user,
    settings,
    updateSettings,
    themeOptions,
    updateThemeOptions,
    students,
    payments,
    online,
    pendingWrites,
    signOutUser,
  } = useStore();
  const [moreOpen, setMoreOpen] = useState(false);
  const [deskMoreOpen, setDeskMoreOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);

  useBackHandler(deskMoreOpen, () => setDeskMoreOpen(false));
  useBackHandler(themeOpen, () => setThemeOpen(false));
  useBackHandler(moreOpen, () => setMoreOpen(false));

  const monthStats = computeMonthlyFeeStats(students, payments, getCurrentMonthKey(), settings.defaultDueDay);
  const overdueCount = monthStats.overdueCount;
  const activeRoute = route === "studentProfile" ? "students" : route === "homework" ? "attendance" : route;
  const logoSrc = settings.customLogo || "./icons/icon.svg";

  const currentTheme = String(settings.theme || "neutral-light");
  const isDark = currentTheme.endsWith("-dark");
  const currentFamily = ["neutral", "teal", "warm"].includes(currentTheme.split("-")[0])
    ? currentTheme.split("-")[0]
    : "neutral";
  const syncLabel = !online ? "Offline · saved" : pendingWrites ? "Syncing…" : "Synced";
  const syncDotCls = `sync-dot ${!online ? "offline" : pendingWrites ? "syncing" : ""}`;

  const go = (id, tab) => {
    setMoreOpen(false);
    setDeskMoreOpen(false);
    setThemeOpen(false);
    onNavigate(id, tab);
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  const toggleLightDark = () => {
    updateSettings({ theme: `${currentFamily}-${isDark ? "light" : "dark"}` });
  };

  const desktopNav = [
    { id: "home", label: "Overview" },
    { id: "students", label: "Students" },
    { id: "fees", label: "Fees", count: overdueCount },
    { id: "attendance", label: "Track" },
    { id: "tests", label: "Tests" },
    { id: "updates", label: "Updates" },
  ];

  return (
    <div className="app-shell-outer">
      <div className="app-frame">
        {/* Top Pill Navigation Bar */}
        <header className="topbar-pill">
          <button type="button" className="brand-btn" onClick={() => go("home")}>
            <img src={logoSrc} alt="" className={`brand-tile ${settings.customLogo ? "has-custom" : ""}`} />
            <div className="brand-meta truncate">
              <strong className="truncate">{settings.tuitionName || "TuitionDesk"}</strong>
              <span className="truncate">{!online ? "Offline mode" : "Tuition workspace"}</span>
            </div>
          </button>

          <nav className="pill-nav-desktop" aria-label="Main navigation">
            {desktopNav.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`pill-nav-item ${activeRoute === item.id ? "active" : ""}`}
                onClick={() => go(item.id)}
                aria-current={activeRoute === item.id ? "page" : undefined}
              >
                <span>{item.label}</span>
                {item.count > 0 && <span className="nav-count tnum">{item.count}</span>}
              </button>
            ))}

            <div style={{ position: "relative" }}>
              <button
                type="button"
                className={`pill-nav-item ${["syllabus", "sources", "profile"].includes(activeRoute) ? "active" : ""}`}
                onClick={() => setDeskMoreOpen((v) => !v)}
              >
                <span>More</span>
                <ChevronDown size={14} />
              </button>
              {deskMoreOpen && (
                <div
                  className="card card-compact"
                  style={{ position: "absolute", right: 0, top: 44, width: 196, zIndex: 45, padding: 8, boxShadow: "var(--shadow-lg)" }}
                >
                  {[
                    ["syllabus", "Syllabus & Log", BookOpen],
                    ["sources", "Sources & Files", FolderOpen],
                    ["homework", "Homework", BookCheck],
                    ["profile", "Profile & Settings", UserCircle2],
                  ].map(([id, label, Icon]) => (
                    <button key={id} type="button" className={`pill-nav-item ${route === id ? "active" : ""}`} style={{ width: "100%", justifyContent: "flex-start" }} onClick={() => go(id)}>
                      <Icon size={16} /> <span>{label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </nav>

          <div className="topbar-actions">
            <div className="sync-chip" title="Automatic offline-ready sync status">
              <span className={syncDotCls} />
              {!online && <WifiOff size={12} />}
              <span>{syncLabel}</span>
            </div>

            <button type="button" className="btn-icon" onClick={onOpenSearch} aria-label="Search students or pages">
              <Search size={17} />
            </button>

            <button type="button" className="btn-icon" onClick={toggleLightDark} aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}>
              {isDark ? <Sun size={17} /> : <Moon size={17} />}
            </button>

            <div style={{ position: "relative" }}>
              <button type="button" className="btn-icon" onClick={() => setThemeOpen((v) => !v)} aria-label="Choose theme" aria-expanded={themeOpen}>
                <Palette size={17} />
              </button>
              {themeOpen && (
                <div className="card card-compact theme-popover" role="dialog" aria-label="Quick theme and design options">
                  <div className="theme-seg" style={{ width: "100%", justifyContent: "space-between" }} role="group" aria-label="Palette family">
                    {PALETTE_FAMILIES.map((fam) => (
                      <button
                        key={fam.id}
                        type="button"
                        className={`theme-seg-btn ${currentFamily === fam.id ? "active" : ""}`}
                        style={{ flex: 1, padding: "5px 8px" }}
                        onClick={() => updateSettings({ theme: `${fam.id}-${isDark ? "dark" : "light"}` })}
                      >
                        <span className="theme-family-dot" style={{ background: fam.dot }} />
                        <span>{fam.label}</span>
                      </button>
                    ))}
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                    {THEME_PRESETS.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        className={`pill-nav-item ${settings.theme === t.id ? "active" : ""}`}
                        style={{ width: "100%", justifyContent: "flex-start", padding: "6px 10px" }}
                        onClick={() => updateSettings({ theme: t.id })}
                      >
                        <span style={{ width: 13, height: 13, borderRadius: 999, background: t.bg, border: `2px solid ${t.primary}`, flexShrink: 0 }} />
                        <span>{t.name}</span>
                      </button>
                    ))}
                  </div>

                  <div style={{ height: 1, background: "var(--border)" }} />

                  <div className="theme-pop-toggle">
                    <span>Ambient glow</span>
                    <button
                      type="button"
                      className={`chip ${themeOptions.glow === "on" ? "active" : ""}`}
                      style={{ padding: "3px 10px", fontSize: "0.75rem" }}
                      onClick={() => updateThemeOptions({ glow: themeOptions.glow === "on" ? "off" : "on" })}
                    >
                      {themeOptions.glow === "on" ? "On" : "Off"}
                    </button>
                  </div>

                  <div className="theme-pop-toggle">
                    <span>Surface</span>
                    <button
                      type="button"
                      className={`chip ${themeOptions.surface === "glass" ? "active" : ""}`}
                      style={{ padding: "3px 10px", fontSize: "0.75rem" }}
                      onClick={() => updateThemeOptions({ surface: themeOptions.surface === "glass" ? "solid" : "glass" })}
                    >
                      {themeOptions.surface === "glass" ? "Frosted" : "Solid"}
                    </button>
                  </div>

                  <div className="theme-pop-toggle">
                    <span>Density</span>
                    <button
                      type="button"
                      className={`chip ${themeOptions.density === "compact" ? "active" : ""}`}
                      style={{ padding: "3px 10px", fontSize: "0.75rem" }}
                      onClick={() => updateThemeOptions({ density: themeOptions.density === "compact" ? "comfortable" : "compact" })}
                    >
                      {themeOptions.density === "compact" ? "Compact" : "Comfy"}
                    </button>
                  </div>

                  <div className="theme-pop-toggle">
                    <span>Corners</span>
                    <button
                      type="button"
                      className="chip"
                      style={{ padding: "3px 10px", fontSize: "0.75rem" }}
                      onClick={() => {
                        const order = ["soft", "balanced", "crisp"];
                        const next = order[(order.indexOf(themeOptions.radius) + 1) % order.length];
                        updateThemeOptions({ radius: next });
                      }}
                    >
                      {themeOptions.radius === "soft" ? "Soft" : themeOptions.radius === "balanced" ? "Balanced" : "Crisp"}
                    </button>
                  </div>

                  <button
                    type="button"
                    className="btn btn-soft btn-xs"
                    style={{ width: "100%" }}
                    onClick={() => go("profile", "appearance")}
                  >
                    All theme options…
                  </button>
                </div>
              )}
            </div>

            <button type="button" onClick={() => go("profile")} aria-label="Open profile and settings" style={{ borderRadius: 9999 }}>
              <Avatar photoURL={user?.photoURL} name={user?.displayName || user?.email} />
            </button>
          </div>
        </header>

        <main className="page-wrap">{children}</main>
      </div>

      {/* Mobile Floating Capsule Bottom Navigation */}
      <div className="floating-nav-wrap">
        <nav className="floating-nav" aria-label="Mobile navigation">
          {[
            { id: "home", label: "Home", icon: Home },
            { id: "fees", label: "Fees", icon: Wallet },
            { id: "attendance", label: "Track", icon: CalendarCheck },
            { id: "students", label: "Students", icon: Users },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeRoute === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`fnav-btn ${active ? "active" : ""}`}
                onClick={() => go(item.id)}
                aria-label={item.label}
              >
                <Icon size={19} strokeWidth={active ? 2.2 : 1.9} />
                <span>{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            className={`fnav-btn ${["tests", "syllabus", "sources", "updates", "profile"].includes(activeRoute) ? "active" : ""}`}
            onClick={() => setMoreOpen(true)}
            aria-label="More options"
          >
            <Grid2x2 size={19} />
            <span>More</span>
          </button>
        </nav>
      </div>

      {/* Mobile More Drawer Sheet */}
      {moreOpen && (
        <div className="sheet-backdrop" onClick={() => setMoreOpen(false)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label="More menu" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <Avatar photoURL={user?.photoURL} name={user?.displayName || user?.email} />
                <div>
                  <div style={{ fontWeight: 700, fontSize: "0.94rem" }}>{user?.displayName || "Account"}</div>
                  <div className="muted" style={{ fontSize: "0.75rem" }}>{syncLabel}</div>
                </div>
              </div>
              <button type="button" className="btn-icon" onClick={() => setMoreOpen(false)} aria-label="Close menu">
                <X size={18} />
              </button>
            </div>

            <div className="sheet-grid">
              {[
                { id: "homework", label: "Homework", icon: BookCheck },
                { id: "tests", label: "Tests", icon: ClipboardList },
                { id: "syllabus", label: "Syllabus", icon: BookOpen },
                { id: "sources", label: "Sources", icon: FolderOpen },
                { id: "updates", label: "Updates", icon: MessageCircle },
                { id: "profile", label: "Profile", icon: UserCircle2 },
              ].map((m) => {
                const Icon = m.icon;
                return (
                  <button key={m.id} type="button" className="sheet-item" onClick={() => go(m.id)}>
                    <Icon size={21} />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>

            <div style={{ marginTop: 14, display: "flex", gap: 10 }}>
              <button type="button" className="btn btn-surface btn-sm" style={{ flex: 1 }} onClick={toggleLightDark}>
                {isDark ? <Sun size={15} /> : <Moon size={15} />} {isDark ? "Light" : "Dark"}
              </button>
              <button type="button" className="btn btn-danger btn-sm" style={{ flex: 1 }} onClick={() => { setMoreOpen(false); signOutUser(); }}>
                <LogOut size={15} /> Sign Out
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
