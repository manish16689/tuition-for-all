import React, { useState } from "react";
import { ShieldCheck, WifiOff, ExternalLink, Sun, Moon, SlidersHorizontal, RotateCcw, Smartphone } from "lucide-react";
import { auth, googleProvider, GoogleAuthProvider, signInWithPopup } from "../firebase.js";
import { useStore } from "../hooks/useFirestoreStore.jsx";
import { THEME_PRESETS, PALETTE_FAMILIES, THEME_OPTION_GROUPS } from "../data/ncert.js";
import { useBackHandler } from "../utils/backNav.js";

const LIVE_WEB_URL = "https://tuitiondesk-273294328138.asia-east1.run.app";

export function getNativeAuthParams() {
  if (typeof window === "undefined") return { active: false, state: "" };
  const params = new URLSearchParams(window.location.search);
  const active = params.get("native_auth") === "1";
  const rawState = params.get("state") || "";
  const validState = /^[a-f0-9]{32,128}$/i.test(rawState) ? rawState : "";
  return { active, state: validState };
}

function GoogleMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.83z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.27v3.1A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.28 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.27a12 12 0 0 0 0 10.8l4.01-3.1z" />
      <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.6 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.6l4.01 3.1c.95-2.84 3.6-4.95 6.72-4.95z" />
    </svg>
  );
}

export function NativeAuthBridge({ stateNonce }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [returnUrl, setReturnUrl] = useState("");

  const handleBridgeSignIn = async () => {
    if (!stateNonce) {
      setErr("Invalid app sign-in link. Go back to the TuitionDesk app and tap Continue with Google again.");
      return;
    }
    setBusy(true);
    setErr("");
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const cred = GoogleAuthProvider.credentialFromResult(result);
      const idToken = cred?.idToken || result?._tokenResponse?.oauthIdToken || "";
      if (!idToken) {
        throw new Error("Google did not return an ID token. Please try again.");
      }
      const query = new URLSearchParams({ id_token: idToken, state: stateNonce }).toString();
      const intentUrl = `intent://auth?${query}#Intent;scheme=tuitiondesk;package=com.tuitiondesk.app;end`;
      setReturnUrl(intentUrl);
      window.location.href = intentUrl;
    } catch (e) {
      const code = e?.code || "";
      if (code === "auth/popup-blocked") {
        setErr("Popup blocked. Allow popups for this page and tap Continue with Google again.");
      } else if (code === "auth/popup-closed-by-user") {
        setErr("Sign-in window was closed before completing.");
      } else {
        setErr(e?.message || "Could not complete Google Sign-In.");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-shell">
      <header className="login-topbar">
        <div className="brand-btn">
          <img src="./icons/icon.svg" alt="" className="brand-tile" />
          <strong style={{ fontSize: "1rem" }}>TuitionDesk</strong>
        </div>
      </header>

      <main className="login-stage">
        <div>
          <h1>{returnUrl ? "Returning to App…" : "Sign in for TuitionDesk App"}</h1>
          <p className="subtitle" style={{ marginTop: 8 }}>
            {returnUrl
              ? "Tap the button below if the TuitionDesk app doesn't open automatically."
              : "Pick your Google account once — you'll be taken straight back into the app."}
          </p>
        </div>

        <div className="login-card">
          {returnUrl ? (
            <a href={returnUrl} className="btn-google" style={{ textDecoration: "none" }}>
              <Smartphone size={19} />
              <span>Open TuitionDesk App</span>
            </a>
          ) : (
            <button type="button" className="btn-google" onClick={handleBridgeSignIn} disabled={busy || !stateNonce}>
              <GoogleMark />
              <span>{busy ? "Opening Google Sign-In…" : "Continue with Google"}</span>
            </button>
          )}

          {err && (
            <div className="login-alert" role="alert">
              {err}
            </div>
          )}

          {!stateNonce && !err && (
            <div className="login-alert" role="alert">
              Missing sign-in session. Please launch sign-in from the TuitionDesk app.
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

export default function LoginPage() {
  const {
    signInWithGoogle,
    signingIn,
    authError,
    showOpenInBrowser,
    standaloneUrl,
    settings,
    updateSettings,
    themeOptions,
    updateThemeOptions,
    resetThemeOptions,
  } = useStore();
  const [mode, setMode] = useState("signin");
  const [customOpen, setCustomOpen] = useState(false);

  useBackHandler(mode === "about", () => setMode("signin"));
  useBackHandler(customOpen, () => setCustomOpen(false));

  const currentTheme = String(settings.theme || "neutral-light");
  const isDark = currentTheme.endsWith("-dark");
  const currentFamily = ["neutral", "teal", "warm"].includes(currentTheme.split("-")[0])
    ? currentTheme.split("-")[0]
    : "neutral";
  const isNativeApk = typeof window !== "undefined" && Boolean(window.TuitionNative);

  const toggleLightDark = () => {
    updateSettings({ theme: `${currentFamily}-${isDark ? "light" : "dark"}` });
  };

  return (
    <div className="login-shell">
      <header className="login-topbar">
        <div className="brand-btn">
          <img src="./icons/icon.svg" alt="" className="brand-tile" />
          <strong style={{ fontSize: "1rem" }}>TuitionDesk</strong>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div className="tf-tabs" role="tablist" aria-label="Login view">
            <button type="button" role="tab" aria-selected={mode === "signin"} className={`tf-btn ${mode === "signin" ? "active" : ""}`} onClick={() => setMode("signin")}>
              Sign in
            </button>
            <button type="button" role="tab" aria-selected={mode === "about"} className={`tf-btn ${mode === "about" ? "active" : ""}`} onClick={() => setMode("about")}>
              About
            </button>
          </div>
          <button type="button" className="btn-icon" onClick={toggleLightDark} aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}>
            {isDark ? <Sun size={16} /> : <Moon size={16} />}
          </button>
        </div>
      </header>

      <main className="login-stage">
        <div>
          <h1>{mode === "signin" ? "Welcome Back" : "TuitionDesk v4"}</h1>
          <p className="subtitle" style={{ marginTop: 8 }}>
            {mode === "signin"
              ? "Sign in to manage fees, attendance, tests, and parent updates — even offline."
              : "A calm, clutter-free workspace designed for everyday tuition teachers and institutes."}
          </p>
        </div>

        {mode === "signin" ? (
          <div className="login-card">
            <button
              type="button"
              className="btn-google"
              onClick={() => {
                if (isNativeApk && window.TuitionNative?.startNativeGoogleSignIn) {
                  window.TuitionNative.startNativeGoogleSignIn(LIVE_WEB_URL);
                  return;
                }
                signInWithGoogle();
              }}
              disabled={signingIn}
            >
              <GoogleMark />
              <span>
                {signingIn ? "Signing in with Google…" : "Continue with Google"}
              </span>
            </button>

            {isNativeApk && (
              <p className="muted" style={{ fontSize: "0.75rem", textAlign: "center", marginTop: -4 }}>
                Verifies your Google account securely, then returns right back inside the app.
              </p>
            )}

            {authError && (
              <div className="login-alert" role="alert">
                {authError}
              </div>
            )}

            {showOpenInBrowser && !isNativeApk && (
              <a
                className="btn btn-soft btn-sm"
                href={standaloneUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{ width: "100%" }}
              >
                <ExternalLink size={15} />
                <span>Open in Browser to Sign In</span>
              </a>
            )}

            <div style={{ height: 1, background: "var(--border)", margin: "2px 0" }} />

            <div className="login-row">
              <div className="login-row-icon"><ShieldCheck size={16} /></div>
              <span>Private to your Google account</span>
            </div>
            <div className="login-row">
              <div className="login-row-icon"><WifiOff size={16} /></div>
              <span>Works offline &amp; syncs automatically</span>
            </div>
          </div>
        ) : (
          <div className="login-card" style={{ gap: 12 }}>
            <div className="login-row"><div className="login-row-icon">₹</div><span>Exact join &amp; fee-start dates, advance fees, and cash-basis monthly totals.</span></div>
            <div className="login-row"><div className="login-row-icon">✓</div><span>One-tap attendance &amp; homework register with parent WhatsApp alerts.</span></div>
            <div className="login-row"><div className="login-row-icon">★</div><span>Tests, marks validation, report cards, NCERT syllabus &amp; teaching log.</span></div>
            <div className="login-row"><div className="login-row-icon">◐</div><span>6 WCAG AA themes with Neutral Light &amp; Dark as your calm default.</span></div>
          </div>
        )}

        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, flexWrap: "wrap" }}>
          <div className="theme-swatches" role="group" aria-label="Choose theme">
            {THEME_PRESETS.map((t) => (
              <button
                key={t.id}
                type="button"
                title={t.name}
                aria-label={t.name}
                className={`swatch-btn ${settings.theme === t.id ? "active" : ""}`}
                style={{ background: t.id.endsWith("-dark") ? t.bg : t.primary === "#212529" ? "#F8F9FA" : t.primary }}
                onClick={() => updateSettings({ theme: t.id })}
              />
            ))}
          </div>

          <button
            type="button"
            className={`btn btn-surface btn-xs ${customOpen ? "active" : ""}`}
            aria-expanded={customOpen}
            onClick={() => setCustomOpen((v) => !v)}
          >
            <SlidersHorizontal size={13} /> Theme Options
          </button>
        </div>

        {customOpen && (
          <div className="login-customize-panel" role="region" aria-label="Theme customization options">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <strong style={{ fontSize: "0.84rem" }}>Theme Options</strong>
              <button type="button" className="btn btn-soft btn-xs" onClick={resetThemeOptions}>
                <RotateCcw size={12} /> Reset
              </button>
            </div>

            <div className="theme-pop-toggle">
              <span>Palette</span>
              <div className="theme-seg">
                {PALETTE_FAMILIES.map((fam) => (
                  <button
                    key={fam.id}
                    type="button"
                    className={`theme-seg-btn ${currentFamily === fam.id ? "active" : ""}`}
                    style={{ padding: "4px 9px", fontSize: "0.75rem" }}
                    onClick={() => updateSettings({ theme: `${fam.id}-${isDark ? "dark" : "light"}` })}
                  >
                    {fam.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="theme-pop-toggle">
              <span>Mode</span>
              <div className="theme-seg">
                <button type="button" className={`theme-seg-btn ${!isDark ? "active" : ""}`} style={{ padding: "4px 10px", fontSize: "0.75rem" }} onClick={() => updateSettings({ theme: `${currentFamily}-light` })}>
                  Light
                </button>
                <button type="button" className={`theme-seg-btn ${isDark ? "active" : ""}`} style={{ padding: "4px 10px", fontSize: "0.75rem" }} onClick={() => updateSettings({ theme: `${currentFamily}-dark` })}>
                  Dark
                </button>
              </div>
            </div>

            {THEME_OPTION_GROUPS.map((grp) => (
              <div key={grp.key} className="theme-pop-toggle" style={{ flexWrap: "wrap" }}>
                <span>{grp.label}</span>
                <div className="theme-seg">
                  {grp.options.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      className={`theme-seg-btn ${themeOptions[grp.key] === opt.value ? "active" : ""}`}
                      style={{ padding: "4px 9px", fontSize: "0.75rem" }}
                      onClick={() => updateThemeOptions({ [grp.key]: opt.value })}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        <p className="muted" style={{ fontSize: "0.78rem" }}>
          By continuing, you agree to our <a href="./privacy.html">Privacy Policy &amp; Terms</a>.
        </p>
      </main>
    </div>
  );
}
