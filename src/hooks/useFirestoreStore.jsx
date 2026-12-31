import { createContext, useContext, useEffect, useState, useCallback, useRef } from "react";
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  getDocs,
} from "firebase/firestore";
import {
  auth,
  db,
  googleProvider,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithCredential,
  signOut,
  onAuthStateChanged,
  OperationType,
  handleFirestoreError,
  ensureLocalhostOrigin,
  isEmbeddedFrame,
  getStandaloneUrl,
} from "../firebase.js";
import { DEFAULT_SETTINGS } from "../data/ncert.js";
import {
  genId,
  getCachedTheme,
  setCachedTheme,
  getCachedThemeOptions,
  setCachedThemeOptions,
  normalizeThemeOptions,
  THEME_OPTIONS_DEFAULTS,
  buildSampleDocs,
  genReceiptNo,
  getCurrentMonthKey,
  getTodayISO,
  computeFeeStartDate,
  normalizeThemeId,
} from "../utils/helpers.js";

const StoreContext = createContext(null);

const COLLECTIONS = [
  "students",
  "payments",
  "attendance",
  "homework",
  "tests",
  "expenses",
  "syllabus",
  "teachingLogs",
  "sources",
  "updateTemplates",
  "updateLogs",
];

const ATT_VALUES = new Set(["P", "L", "A", "H"]);
const HW_VALUES = new Set(["D", "Pt", "N"]);
const MAX_TS = 9999999999999;

const isIsoDate = (d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d);
const isMonthKey = (m) => typeof m === "string" && /^\d{4}-\d{2}$/.test(m);
const safeIso = (d, fallback = "") => (isIsoDate(String(d || "").trim()) ? String(d).trim() : fallback);
const safeYm = (m, fallback = getCurrentMonthKey()) => (isMonthKey(String(m || "").trim()) ? String(m).trim() : fallback);
const clampNum = (v, min, max, fallback = 0) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
};
const clampInt = (v, min, max, fallback = min) => Math.round(clampNum(v, min, max, fallback));
const clampTs = (v, fallback = Date.now()) => clampInt(v, 0, MAX_TS, Math.round(fallback));
const safeUrl = (val, httpsOnly = false) => {
  const s = String(val || "").trim();
  if (!s || s.length > 1024) return "";
  const re = httpsOnly ? /^https:\/\/[^ \t\r\n/?#<>"]+([/?#].*)?$/ : /^https?:\/\/[^ \t\r\n/?#<>"]+([/?#].*)?$/;
  return re.test(s) ? s : "";
};
const safeLogo = (val) => {
  const s = String(val || "").trim();
  if (!s || s.length > 250000) return "";
  if (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(s)) return s;
  if (/^https:\/\/[^ \t\r\n/?#<>"]+([/?#].*)?$/.test(s)) return s;
  return "";
};
const sanitizeStatusMap = (m, allowed, keyFn = (k) => k) => {
  const out = {};
  if (!m || typeof m !== "object") return out;
  Object.entries(m).slice(0, 500).forEach(([k, v]) => {
    const val = String(v);
    if (allowed.has(val)) out[keyFn(k)] = val;
  });
  return out;
};
const sanitizeScoresMap = (scores, maxMarks, keyFn = (k) => k) => {
  const out = {};
  if (!scores || typeof scores !== "object") return out;
  Object.entries(scores).slice(0, 500).forEach(([sid, val]) => {
    if (val === "" || val === null || val === undefined || typeof val === "boolean") return;
    if (String(val).trim() === "") return;
    const n = Number(val);
    if (!Number.isFinite(n) || n < 0 || n > maxMarks) return;
    out[keyFn(sid)] = n;
  });
  return out;
};

const ADMIN_EMAIL = "raomanish10312002@gmail.com";

function applyThemeToDom(themeId) {
  const valid = normalizeThemeId(themeId);
  const isDark = valid.endsWith("-dark");
  document.documentElement.setAttribute("data-theme-preset", valid);
  document.documentElement.setAttribute("data-theme", isDark ? "dark" : "light");
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    const map = {
      "neutral-light": "#F8F9FA",
      "neutral-dark": "#212529",
      "teal-light": "#F8F9FA",
      "teal-dark": "#0D1415",
      "warm-light": "#F8F9FA",
      "warm-dark": "#171012",
    };
    meta.setAttribute("content", map[valid] || "#F8F9FA");
  }
  setCachedTheme(valid);
}

function applyThemeOptionsToDom(rawOpts) {
  const opts = normalizeThemeOptions(rawOpts);
  const el = document.documentElement;
  el.setAttribute("data-glow", opts.glow);
  el.setAttribute("data-surface", opts.surface);
  el.setAttribute("data-radius", opts.radius);
  el.setAttribute("data-density", opts.density);
  el.setAttribute("data-shell", opts.shell);
  el.setAttribute("data-motion", opts.motion);
  setCachedThemeOptions(opts);
}

export function StoreProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [showOpenInBrowser, setShowOpenInBrowser] = useState(false);

  const [profile, setProfile] = useState(null);
  const [settings, setSettings] = useState(() => ({
    ...DEFAULT_SETTINGS,
    theme: getCachedTheme(),
  }));
  const [themeOptions, setThemeOptions] = useState(() => getCachedThemeOptions());

  const [students, setStudents] = useState([]);
  const [payments, setPayments] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [homework, setHomework] = useState([]);
  const [tests, setTests] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [syllabus, setSyllabus] = useState([]);
  const [teachingLogs, setTeachingLogs] = useState([]);
  const [sources, setSources] = useState([]);
  const [updateTemplates, setUpdateTemplates] = useState([]);
  const [updateLogs, setUpdateLogs] = useState([]);
  const [dataLoading, setDataLoading] = useState(false);

  const [online, setOnline] = useState(() => (typeof navigator !== "undefined" ? navigator.onLine : true));
  const [pendingWrites, setPendingWrites] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);

  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);

  const showToast = useCallback((msg, kind = "info") => {
    setToast({ msg, kind, id: Date.now() });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }, []);

  // Apply initial cached theme & customization options immediately on mount
  useEffect(() => {
    applyThemeToDom(settings.theme);
  }, [settings.theme]);

  useEffect(() => {
    applyThemeOptionsToDom(themeOptions);
  }, [themeOptions]);

  const updateThemeOptions = useCallback((patch) => {
    setThemeOptions((prev) => {
      const next = normalizeThemeOptions({ ...prev, ...patch });
      applyThemeOptionsToDom(next);
      return next;
    });
  }, []);

  const resetThemeOptions = useCallback(() => {
    const next = { ...THEME_OPTIONS_DEFAULTS };
    setThemeOptions(next);
    applyThemeOptionsToDom(next);
    showToast("Theme options reset to spec defaults", "info");
  }, [showToast]);

  // Network online/offline listeners
  useEffect(() => {
    const onOnline = () => {
      setOnline(true);
      showToast("Back online — syncing changes automatically", "success");
    };
    const onOffline = () => {
      setOnline(false);
      showToast("Offline mode — changes are saved locally", "warn");
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [showToast]);

  // Ensure auth state & scoped Firestore listeners
  useEffect(() => {
    if (ensureLocalhostOrigin()) return;
    let unsubs = [];

    const clearListeners = () => {
      unsubs.forEach((fn) => fn && fn());
      unsubs = [];
    };

    const unsubAuth = onAuthStateChanged(auth, async (u) => {
      clearListeners();
      setUser(u);
      setAuthReady(true);

      if (!u) {
        setProfile(null);
        setStudents([]);
        setPayments([]);
        setAttendance([]);
        setHomework([]);
        setTests([]);
        setExpenses([]);
        setSyllabus([]);
        setTeachingLogs([]);
        setSources([]);
        setUpdateTemplates([]);
        setUpdateLogs([]);
        setDataLoading(false);
        setPendingWrites(false);
        return;
      }

      setDataLoading(true);
      setShowOpenInBrowser(false);
      setAuthError("");

      // 1. Listen to owner's private profile doc /users/{uid}
      const userRef = doc(db, "users", u.uid);
      unsubs.push(
        onSnapshot(
          userRef,
          { includeMetadataChanges: true },
          (snap) => {
            if (snap.exists()) {
              const data = snap.data();
              setProfile(data);
              setSettings((prev) => ({
                ...DEFAULT_SETTINGS,
                ...prev,
                tuitionName: data.tuitionName ?? DEFAULT_SETTINGS.tuitionName,
                upiId: data.upiId ?? "",
                currency: data.currency ?? "₹",
                countryCode: data.countryCode ?? "91",
                waLang: data.waLang ?? "english",
                defaultDueDay: data.defaultDueDay ?? 5,
                defaultLateFee: data.defaultLateFee ?? 0,
                customFeeTemplate: data.customFeeTemplate ?? "",
                customLogo: data.customLogo ?? "",
                theme: normalizeThemeId(data.theme ?? getCachedTheme()),
                geminiModel: data.geminiModel ?? "gemini-2.5-flash",
              }));
            } else {
              // Initialize owner profile doc on first sign-in
              const initDoc = {
                uid: u.uid,
                displayName: (u.displayName || "").slice(0, 120),
                email: u.emailVerified ? String(u.email || "").slice(0, 254) : "",
                photoURL: safeUrl(u.photoURL || "", true),
                ...DEFAULT_SETTINGS,
                theme: getCachedTheme(),
                createdAt: clampTs(Date.now()),
                updatedAt: clampTs(Date.now()),
              };
              setProfile(initDoc);
              setDoc(userRef, initDoc).catch((err) => {
                handleFirestoreError(err, OperationType.CREATE, `users/${u.uid}`);
              });
            }
            if (snap.metadata.hasPendingWrites) setPendingWrites(true);
            else {
              setPendingWrites(false);
              setLastSyncedAt(Date.now());
            }
          },
          (err) => {
            handleFirestoreError(err, OperationType.GET, `users/${u.uid}`);
          }
        )
      );

      // 2. Listen to all owner-scoped flat collections
      const setters = {
        students: setStudents,
        payments: setPayments,
        attendance: setAttendance,
        homework: setHomework,
        tests: setTests,
        expenses: setExpenses,
        syllabus: setSyllabus,
        teachingLogs: setTeachingLogs,
        sources: setSources,
        updateTemplates: setUpdateTemplates,
        updateLogs: setUpdateLogs,
      };

      let settled = 0;
      const markSettled = () => {
        settled += 1;
        if (settled >= COLLECTIONS.length) setDataLoading(false);
      };

      for (const colName of COLLECTIONS) {
        const q = query(collection(db, colName), where("ownerId", "==", u.uid));
        unsubs.push(
          onSnapshot(
            q,
            { includeMetadataChanges: true },
            (snap) => {
              const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
              setters[colName](items);
              if (snap.metadata.hasPendingWrites) setPendingWrites(true);
              else if (!snap.metadata.fromCache) setLastSyncedAt(Date.now());
              markSettled();
            },
            (err) => {
              markSettled();
              handleFirestoreError(err, OperationType.LIST, colName);
            }
          )
        );
      }
    });

    return () => {
      unsubAuth();
      clearListeners();
    };
  }, []);

  // Auth actions (signInWithPopup only)
  const signInWithGoogle = useCallback(async () => {
    if (ensureLocalhostOrigin()) return;
    setSigningIn(true);
    setAuthError("");
    if (isEmbeddedFrame()) {
      setShowOpenInBrowser(true);
    }
    try {
      await signInWithPopup(auth, googleProvider);
      showToast("Signed in successfully", "success");
    } catch (err) {
      const code = err?.code || "";
      if (
        code === "auth/popup-blocked" ||
        code === "auth/popup-closed-by-user" ||
        code === "auth/cancelled-popup-request" ||
        code === "auth/unauthorized-domain"
      ) {
        setShowOpenInBrowser(true);
      }
      if (code === "auth/unauthorized-domain") {
        setAuthError("This preview domain is not authorized for sign-in yet. Open the live app URL or open in a browser tab.");
      } else if (code === "auth/popup-blocked") {
        setAuthError("Sign-in popup was blocked. Allow popups or use the link below.");
      } else if (code === "auth/popup-closed-by-user") {
        setAuthError("Sign-in window was closed before completing.");
      } else {
        setAuthError(err?.message || "Could not sign in with Google.");
      }
    } finally {
      setSigningIn(false);
    }
  }, [showToast]);

  // Complete Android APK Google Sign-In round-trip directly inside the app via signInWithCredential
  useEffect(() => {
    const completeNativeAuth = async (idToken) => {
      if (!idToken || typeof idToken !== "string") return;
      setSigningIn(true);
      setAuthError("");
      try {
        const cred = GoogleAuthProvider.credential(idToken);
        await signInWithCredential(auth, cred);
        showToast("Signed in inside TuitionDesk", "success");
      } catch (err) {
        setAuthError(err?.message || "Could not complete Google Sign-In inside the app.");
      } finally {
        setSigningIn(false);
      }
    };

    window.__tdCompleteNativeAuth = (idToken) => {
      completeNativeAuth(idToken);
    };

    if (typeof window !== "undefined" && window.TuitionNative?.consumePendingNativeAuth) {
      try {
        const pending = window.TuitionNative.consumePendingNativeAuth();
        if (pending) completeNativeAuth(pending);
      } catch {
        // ignore bridge error
      }
    }

    const onVisibility = () => {
      if (document.visibilityState === "visible" && !auth.currentUser) {
        setSigningIn(false);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      if (window.__tdCompleteNativeAuth) delete window.__tdCompleteNativeAuth;
    };
  }, [showToast]);

  const signOutUser = useCallback(async () => {
    try {
      await signOut(auth);
      showToast("Signed out", "info");
    } catch (err) {
      showToast("Sign-out failed: " + (err?.message || ""), "error");
    }
  }, [showToast]);

  // Helper to get current uid safely
  const requireUid = useCallback(() => {
    const uid = auth.currentUser?.uid;
    if (!uid) {
      throw new Error("Please sign in with Google to save changes.");
    }
    return uid;
  }, []);

  // Profile & Settings update (uses updateDoc once profile exists to never touch immutable uid/email/createdAt)
  const updateSettings = useCallback(
    async (patch) => {
      const safePatch = patch.theme !== undefined ? { ...patch, theme: normalizeThemeId(patch.theme) } : patch;
      if (safePatch.theme) {
        applyThemeToDom(safePatch.theme);
      }
      setSettings((prev) => ({ ...prev, ...safePatch }));
      const uid = auth.currentUser?.uid;
      if (!uid) return;
      const mutable = {
        displayName: String(auth.currentUser.displayName || profile?.displayName || "").slice(0, 120),
        photoURL: safeUrl(auth.currentUser.photoURL || profile?.photoURL || "", true),
        tuitionName: String(patch.tuitionName ?? settings.tuitionName ?? "TuitionDesk").slice(0, 120),
        upiId: String(patch.upiId ?? settings.upiId ?? "").slice(0, 120),
        currency: String(patch.currency ?? settings.currency ?? "₹").slice(0, 8),
        countryCode: String(patch.countryCode ?? settings.countryCode ?? "91").slice(0, 6),
        waLang: ["english", "hinglish"].includes(patch.waLang ?? settings.waLang) ? (patch.waLang ?? settings.waLang) : "english",
        defaultDueDay: clampInt(patch.defaultDueDay ?? settings.defaultDueDay, 1, 31, 5),
        defaultLateFee: clampNum(patch.defaultLateFee ?? settings.defaultLateFee, 0, 100000, 0),
        customFeeTemplate: String(patch.customFeeTemplate ?? settings.customFeeTemplate ?? "").slice(0, 2000),
        customLogo: safeLogo(patch.customLogo ?? settings.customLogo ?? ""),
        theme: normalizeThemeId(patch.theme ?? settings.theme),
        geminiModel: String(patch.geminiModel ?? settings.geminiModel ?? "gemini-2.5-flash").slice(0, 80),
        updatedAt: clampTs(Date.now()),
      };
      try {
        const userRef = doc(db, "users", uid);
        if (profile && profile.uid === uid && profile.createdAt !== undefined) {
          await updateDoc(userRef, mutable);
        } else {
          const emailVal = auth.currentUser.emailVerified ? String(auth.currentUser.email || profile?.email || "").slice(0, 254) : "";
          await setDoc(userRef, {
            uid,
            email: emailVal,
            createdAt: clampTs(profile?.createdAt ?? Date.now()),
            ...mutable,
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
      }
    },
    [profile, settings]
  );

  // Generic owner-scoped CRUD
  const saveStudent = useCallback(
    async (studentData) => {
      const uid = requireUid();
      const id = studentData.id || genId("stu");
      const now = clampTs(Date.now());
      const existing = students.find((s) => s.id === id);
      const name = String(studentData.name || "").trim().slice(0, 120);
      if (!name) throw new Error("Student name is required.");
      const monthlyFee = clampNum(studentData.monthlyFee, 0, 1000000, 0);
      const discount = clampNum(studentData.discount, 0, monthlyFee, 0);
      const payload = {
        ownerId: uid,
        name,
        studentClass: String(studentData.studentClass || "").trim().slice(0, 40),
        batch: String(studentData.batch || "").trim().slice(0, 60),
        parentName: String(studentData.parentName || "").trim().slice(0, 120),
        phone: String(studentData.phone || "").trim().slice(0, 24),
        phone2: String(studentData.phone2 || "").trim().slice(0, 24),
        dob: safeIso(studentData.dob, ""),
        school: String(studentData.school || "").trim().slice(0, 120),
        board: String(studentData.board || "").trim().slice(0, 40),
        joinDate: safeIso(studentData.joinDate, getTodayISO()),
        monthlyFee,
        discount,
        dueDay: clampInt(studentData.dueDay ?? settings.defaultDueDay, 1, 31, 5),
        feeCycle: studentData.feeCycle === "lastmonth" ? "lastmonth" : "advance",
        feeStart: ["same", "next", "after1month", "custom"].includes(studentData.feeStart) ? studentData.feeStart : "same",
        feeStartDate: computeFeeStartDate(
          safeIso(studentData.joinDate, getTodayISO()),
          ["same", "next", "after1month", "custom"].includes(studentData.feeStart) ? studentData.feeStart : "same",
          safeIso(studentData.feeStartDate, "")
        ),
        advanceStartDate: safeIso(studentData.advanceStartDate, ""),
        status: studentData.status === "left" ? "left" : "active",
        nextExamDate: safeIso(studentData.nextExamDate, ""),
        remarks: String(studentData.remarks || "").slice(0, 1000),
        notes: String(studentData.notes || "").slice(0, 2000),
        createdAt: clampTs(existing?.createdAt ?? now),
        updatedAt: now,
      };
      try {
        await setDoc(doc(db, "students", id), payload);
        return { id, ...payload };
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `students/${id}`);
      }
    },
    [requireUid, students, settings.defaultDueDay]
  );

  const deleteStudent = useCallback(
    async (studentId) => {
      const uid = requireUid();
      try {
        await deleteDoc(doc(db, "students", studentId));
        const linked = payments.filter((p) => p.studentId === studentId && p.ownerId === uid);
        if (linked.length) {
          const batch = writeBatch(db);
          linked.forEach((p) => batch.delete(doc(db, "payments", p.id)));
          await batch.commit();
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `students/${studentId}`);
      }
    },
    [requireUid, payments]
  );

  const savePayment = useCallback(
    async (payData) => {
      const uid = requireUid();
      const monthKey = safeYm(payData.monthKey, getCurrentMonthKey());
      const existing = payments.find((p) => p.id === payData.id) ||
        payments.find((p) => p.studentId === payData.studentId && p.monthKey === monthKey);
      const id = existing?.id || payData.id || genId("pay");
      const studentId = String(existing?.studentId || payData.studentId || "").trim().slice(0, 128);
      if (!studentId) throw new Error("Student ID is required.");
      const payload = {
        ownerId: uid,
        studentId,
        monthKey,
        amount: clampNum(payData.amount, 0, 10000000, 0),
        lateFee: clampNum(payData.lateFee, 0, 1000000, 0),
        date: safeIso(payData.date, getTodayISO()),
        mode: String(payData.mode || "UPI").slice(0, 30),
        note: String(payData.note || "").slice(0, 500),
        recNo: String(existing?.recNo || payData.recNo || genReceiptNo(monthKey)).slice(0, 40),
        proofMeta: String(payData.proofMeta ?? existing?.proofMeta ?? "").slice(0, 200),
        isAdvance: Boolean(payData.isAdvance ?? existing?.isAdvance ?? false),
        advanceStartDate: safeIso(payData.advanceStartDate ?? existing?.advanceStartDate ?? "", ""),
        updatedAt: clampTs(Date.now()),
      };
      try {
        await setDoc(doc(db, "payments", id), payload);
        return { id, ...payload };
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `payments/${id}`);
      }
    },
    [requireUid, payments]
  );

  const deletePayment = useCallback(
    async (paymentId) => {
      requireUid();
      try {
        await deleteDoc(doc(db, "payments", paymentId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `payments/${paymentId}`);
      }
    },
    [requireUid]
  );

  const setAttendanceForDate = useCallback(
    async (date, records) => {
      const uid = requireUid();
      const iso = safeIso(date, getTodayISO());
      const id = `${uid}_${iso}`;
      const payload = {
        ownerId: uid,
        date: iso,
        records: sanitizeStatusMap(records, ATT_VALUES),
        updatedAt: clampTs(Date.now()),
      };
      try {
        await setDoc(doc(db, "attendance", id), payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `attendance/${id}`);
      }
    },
    [requireUid]
  );

  const setHomeworkForDate = useCallback(
    async (date, records) => {
      const uid = requireUid();
      const iso = safeIso(date, getTodayISO());
      const id = `${uid}_${iso}`;
      const payload = {
        ownerId: uid,
        date: iso,
        records: sanitizeStatusMap(records, HW_VALUES),
        updatedAt: clampTs(Date.now()),
      };
      try {
        await setDoc(doc(db, "homework", id), payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `homework/${id}`);
      }
    },
    [requireUid]
  );

  const saveTest = useCallback(
    async (testData) => {
      const uid = requireUid();
      const id = testData.id || genId("tst");
      const title = String(testData.title || "").trim().slice(0, 160);
      if (!title) throw new Error("Test title is required.");
      const maxMarks = clampNum(testData.maxMarks, 1, 10000, 25);
      const payload = {
        ownerId: uid,
        title,
        subject: String(testData.subject || "").trim().slice(0, 60),
        date: safeIso(testData.date, getTodayISO()),
        studentClass: String(testData.studentClass || "").trim().slice(0, 40),
        batch: String(testData.batch || "").trim().slice(0, 60),
        maxMarks,
        scores: sanitizeScoresMap(testData.scores, maxMarks),
        paperMeta: String(testData.paperMeta || "").slice(0, 200),
        updatedAt: clampTs(Date.now()),
      };
      try {
        await setDoc(doc(db, "tests", id), payload);
        return { id, ...payload };
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `tests/${id}`);
      }
    },
    [requireUid]
  );

  const deleteTest = useCallback(
    async (testId) => {
      requireUid();
      try {
        await deleteDoc(doc(db, "tests", testId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `tests/${testId}`);
      }
    },
    [requireUid]
  );

  const saveExpense = useCallback(
    async (expData) => {
      const uid = requireUid();
      const id = expData.id || genId("exp");
      const category = String(expData.category || "Other").trim().slice(0, 60) || "Other";
      const payload = {
        ownerId: uid,
        date: safeIso(expData.date, getTodayISO()),
        category,
        amount: clampNum(expData.amount, 0, 10000000, 0),
        note: String(expData.note || "").slice(0, 500),
        updatedAt: clampTs(Date.now()),
      };
      try {
        await setDoc(doc(db, "expenses", id), payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `expenses/${id}`);
      }
    },
    [requireUid]
  );

  const deleteExpense = useCallback(
    async (expId) => {
      requireUid();
      try {
        await deleteDoc(doc(db, "expenses", expId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `expenses/${expId}`);
      }
    },
    [requireUid]
  );

  const saveSyllabusItem = useCallback(
    async (item) => {
      const uid = requireUid();
      const id = item.id || genId("syl");
      const studentClass = String(item.studentClass || "").trim().slice(0, 40) || "General";
      const subject = String(item.subject || "").trim().slice(0, 60) || "General";
      const chapter = String(item.chapter || "").trim().slice(0, 200);
      if (!chapter) throw new Error("Chapter name is required.");
      const payload = {
        ownerId: uid,
        studentClass,
        subject,
        book: String(item.book || "").slice(0, 120),
        chapter,
        pdfUrl: safeUrl(item.pdfUrl, false),
        done: Boolean(item.done),
        upcomingTest: Boolean(item.upcomingTest),
        updatedAt: clampTs(Date.now()),
      };
      try {
        await setDoc(doc(db, "syllabus", id), payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `syllabus/${id}`);
      }
    },
    [requireUid]
  );

  const deleteSyllabusItem = useCallback(
    async (id) => {
      requireUid();
      try {
        await deleteDoc(doc(db, "syllabus", id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `syllabus/${id}`);
      }
    },
    [requireUid]
  );

  const saveTeachingLog = useCallback(
    async (entry) => {
      const uid = requireUid();
      const id = entry.id || genId("log");
      const topic = String(entry.topic || "").trim().slice(0, 500);
      if (!topic) throw new Error("Teaching topic is required.");
      const payload = {
        ownerId: uid,
        date: safeIso(entry.date, getTodayISO()),
        classLabel: String(entry.classLabel || "").slice(0, 80),
        topic,
        updatedAt: clampTs(Date.now()),
      };
      try {
        await setDoc(doc(db, "teachingLogs", id), payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `teachingLogs/${id}`);
      }
    },
    [requireUid]
  );

  const deleteTeachingLog = useCallback(
    async (id) => {
      requireUid();
      try {
        await deleteDoc(doc(db, "teachingLogs", id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `teachingLogs/${id}`);
      }
    },
    [requireUid]
  );

  const saveSource = useCallback(
    async (src) => {
      const uid = requireUid();
      const id = src.id || genId("src");
      const existing = sources.find((s) => s.id === id);
      const title = String(src.title || "").trim().slice(0, 200);
      if (!title) throw new Error("Source title is required.");
      const payload = {
        ownerId: uid,
        studentClass: String(src.studentClass || "").slice(0, 40),
        subject: String(src.subject || "").slice(0, 60),
        title,
        link: safeUrl(src.link, false),
        fileMeta: String(src.fileMeta || "").slice(0, 200),
        createdAt: clampTs(existing?.createdAt ?? src.createdAt ?? Date.now()),
      };
      try {
        await setDoc(doc(db, "sources", id), payload);
        return { id, ...payload };
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `sources/${id}`);
      }
    },
    [requireUid, sources]
  );

  const deleteSource = useCallback(
    async (id) => {
      requireUid();
      try {
        await deleteDoc(doc(db, "sources", id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `sources/${id}`);
      }
    },
    [requireUid]
  );

  const saveUpdateTemplate = useCallback(
    async (tpl) => {
      const uid = requireUid();
      const id = tpl.id || genId("tpl");
      const name = String(tpl.name || "").trim().slice(0, 80);
      const text = String(tpl.text || "").trim().slice(0, 2000);
      if (!name || !text) throw new Error("Template name and text are required.");
      const payload = {
        ownerId: uid,
        name,
        text,
        updatedAt: clampTs(Date.now()),
      };
      try {
        await setDoc(doc(db, "updateTemplates", id), payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `updateTemplates/${id}`);
      }
    },
    [requireUid]
  );

  const deleteUpdateTemplate = useCallback(
    async (id) => {
      requireUid();
      try {
        await deleteDoc(doc(db, "updateTemplates", id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `updateTemplates/${id}`);
      }
    },
    [requireUid]
  );

  const addUpdateLog = useCallback(
    async (entry) => {
      const uid = requireUid();
      const id = entry.id || genId("ulog");
      const text = String(entry.text || "").trim().slice(0, 2000);
      if (!text) return null;
      const total = clampInt(entry.total, 0, 10000, 0);
      const sent = clampInt(entry.sent, 0, total, 0);
      const payload = {
        ownerId: uid,
        text,
        sent,
        total,
        ts: clampTs(entry.ts ?? Date.now()),
      };
      try {
        await setDoc(doc(db, "updateLogs", id), payload);
        return id;
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `updateLogs/${id}`);
      }
    },
    [requireUid]
  );

  const deleteUpdateLog = useCallback(
    async (id) => {
      requireUid();
      try {
        await deleteDoc(doc(db, "updateLogs", id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `updateLogs/${id}`);
      }
    },
    [requireUid]
  );

  const loadSampleWorkspace = useCallback(async () => {
    const uid = requireUid();
    const sample = buildSampleDocs(uid);
    const batch = writeBatch(db);
    sample.students.forEach(({ id, ...rest }) => batch.set(doc(db, "students", id), { ...rest, ownerId: uid }));
    sample.payments.forEach(({ id, ...rest }) => batch.set(doc(db, "payments", id), { ...rest, ownerId: uid }));
    sample.attendance.forEach(({ id, ...rest }) => batch.set(doc(db, "attendance", id), { ...rest, ownerId: uid }));
    sample.homework.forEach(({ id, ...rest }) => batch.set(doc(db, "homework", id), { ...rest, ownerId: uid }));
    sample.tests.forEach(({ id, ...rest }) => batch.set(doc(db, "tests", id), { ...rest, ownerId: uid }));
    sample.expenses.forEach(({ id, ...rest }) => batch.set(doc(db, "expenses", id), { ...rest, ownerId: uid }));
    sample.teachingLogs.forEach(({ id, ...rest }) => batch.set(doc(db, "teachingLogs", id), { ...rest, ownerId: uid }));
    try {
      await batch.commit();
      showToast("Sample workspace loaded into your account!", "success");
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, "batch/sample");
    }
  }, [requireUid, showToast]);

  const importJsonBackup = useCallback(
    async (raw) => {
      const uid = requireUid();
      const data = typeof raw === "string" ? JSON.parse(raw) : raw;
      const now = clampTs(Date.now());
      let ops = [];

      const idMap = (oldId) => (oldId ? `${uid.slice(0, 5)}_${String(oldId).replace(/[^a-zA-Z0-9_-]/g, "")}`.slice(0, 128) : genId("x"));
      const existingStuMap = new Map(students.map((s) => [s.id, s]));

      if (Array.isArray(data.students)) {
        data.students.forEach((s) => {
          const id = s.id ? idMap(s.id) : genId("stu");
          const prev = existingStuMap.get(id);
          const monthlyFee = clampNum(s.monthlyFee, 0, 1000000, 0);
          const discount = clampNum(s.discount, 0, monthlyFee, 0);
          ops.push(["students", id, {
            ownerId: uid,
            name: String(s.name || "Student").trim().slice(0, 120) || "Student",
            studentClass: String(s.studentClass || "").slice(0, 40),
            batch: String(s.batch || "").slice(0, 60),
            parentName: String(s.parentName || "").slice(0, 120),
            phone: String(s.phone || "").slice(0, 24),
            phone2: String(s.phone2 || "").slice(0, 24),
            dob: safeIso(s.dob, ""),
            school: String(s.school || "").slice(0, 120),
            board: String(s.board || "").slice(0, 40),
            joinDate: safeIso(s.joinDate, getTodayISO()),
            monthlyFee,
            discount,
            dueDay: clampInt(s.dueDay, 1, 31, 5),
            feeCycle: s.feeCycle === "lastmonth" ? "lastmonth" : "advance",
            feeStart: ["same", "next", "after1month", "custom"].includes(s.feeStart) ? s.feeStart : "same",
            feeStartDate: computeFeeStartDate(safeIso(s.joinDate, getTodayISO()), ["same", "next", "after1month", "custom"].includes(s.feeStart) ? s.feeStart : "same", safeIso(s.feeStartDate, "")),
            advanceStartDate: safeIso(s.advanceStartDate, ""),
            status: s.status === "left" ? "left" : "active",
            nextExamDate: safeIso(s.nextExamDate, ""),
            remarks: String(s.remarks || "").slice(0, 1000),
            notes: String(s.notes || "").slice(0, 2000),
            createdAt: clampTs(prev?.createdAt ?? s.createdAt ?? now),
            updatedAt: now,
          }]);
        });
      }

      // Support both v2 map format ({ "stu_1|2026-12": {...} }) and v3 array format consistently with idMap
      if (data.payments && !Array.isArray(data.payments) && typeof data.payments === "object") {
        Object.entries(data.payments).forEach(([k, p]) => {
          const [oldStu, mKey] = k.split("|");
          if (!oldStu || !p || !isMonthKey(mKey)) return;
          const pid = idMap(`${oldStu}_${mKey}`);
          ops.push(["payments", pid, {
            ownerId: uid,
            studentId: idMap(oldStu),
            monthKey: mKey,
            amount: clampNum(p.amount, 0, 10000000, 0),
            lateFee: clampNum(p.lateFee, 0, 1000000, 0),
            date: safeIso(p.date, getTodayISO()),
            mode: String(p.mode || "UPI").slice(0, 30),
            note: String(p.note || "").slice(0, 500),
            recNo: String(p.recNo || genReceiptNo(mKey)).slice(0, 40),
            proofMeta: "",
            isAdvance: Boolean(p.isAdvance),
            advanceStartDate: safeIso(p.advanceStartDate, ""),
            updatedAt: now,
          }]);
        });
      } else if (Array.isArray(data.payments)) {
        data.payments.forEach((p) => {
          const mKey = safeYm(p.monthKey, getCurrentMonthKey());
          const pid = p.id ? idMap(p.id) : genId("pay");
          ops.push(["payments", pid, {
            ownerId: uid,
            studentId: idMap(p.studentId),
            monthKey: mKey,
            amount: clampNum(p.amount, 0, 10000000, 0),
            lateFee: clampNum(p.lateFee, 0, 1000000, 0),
            date: safeIso(p.date, getTodayISO()),
            mode: String(p.mode || "UPI").slice(0, 30),
            note: String(p.note || "").slice(0, 500),
            recNo: String(p.recNo || genReceiptNo(mKey)).slice(0, 40),
            proofMeta: "",
            isAdvance: Boolean(p.isAdvance),
            advanceStartDate: safeIso(p.advanceStartDate, ""),
            updatedAt: now,
          }]);
        });
      }

      if (data.attendance && !Array.isArray(data.attendance) && typeof data.attendance === "object") {
        Object.entries(data.attendance).forEach(([date, map]) => {
          if (!isIsoDate(date)) return;
          const mapped = sanitizeStatusMap(map, ATT_VALUES, idMap);
          ops.push(["attendance", `${uid}_${date}`, { ownerId: uid, date, records: mapped, updatedAt: now }]);
        });
      } else if (Array.isArray(data.attendance)) {
        data.attendance.forEach((a) => {
          if (!isIsoDate(a?.date)) return;
          const mapped = sanitizeStatusMap(a.records, ATT_VALUES, idMap);
          ops.push(["attendance", `${uid}_${a.date}`, { ownerId: uid, date: a.date, records: mapped, updatedAt: now }]);
        });
      }

      if (data.homework && !Array.isArray(data.homework) && typeof data.homework === "object") {
        Object.entries(data.homework).forEach(([date, map]) => {
          if (!isIsoDate(date)) return;
          const mapped = sanitizeStatusMap(map, HW_VALUES, idMap);
          ops.push(["homework", `${uid}_${date}`, { ownerId: uid, date, records: mapped, updatedAt: now }]);
        });
      } else if (Array.isArray(data.homework)) {
        data.homework.forEach((h) => {
          if (!isIsoDate(h?.date)) return;
          const mapped = sanitizeStatusMap(h.records, HW_VALUES, idMap);
          ops.push(["homework", `${uid}_${h.date}`, { ownerId: uid, date: h.date, records: mapped, updatedAt: now }]);
        });
      }

      if (Array.isArray(data.tests)) {
        data.tests.forEach((t) => {
          const maxMarks = clampNum(t.maxMarks, 1, 10000, 25);
          const scores = sanitizeScoresMap(t.scores, maxMarks, idMap);
          ops.push(["tests", t.id ? idMap(t.id) : genId("tst"), {
            ownerId: uid,
            title: String(t.title || "Test").trim().slice(0, 160) || "Test",
            subject: String(t.subject || "").slice(0, 60),
            date: safeIso(t.date, getTodayISO()),
            studentClass: String(t.studentClass || "").slice(0, 40),
            batch: String(t.batch || "").slice(0, 60),
            maxMarks,
            scores,
            paperMeta: "",
            updatedAt: now,
          }]);
        });
      }

      if (Array.isArray(data.expenses)) {
        data.expenses.forEach((e) => {
          ops.push(["expenses", e.id ? idMap(e.id) : genId("exp"), {
            ownerId: uid,
            date: safeIso(e.date, getTodayISO()),
            category: String(e.category || "Other").trim().slice(0, 60) || "Other",
            amount: clampNum(e.amount, 0, 10000000, 0),
            note: String(e.note || "").slice(0, 500),
            updatedAt: now,
          }]);
        });
      }

      if (Array.isArray(data.teachingLogs)) {
        data.teachingLogs.forEach((l) => {
          ops.push(["teachingLogs", l.id ? idMap(l.id) : genId("log"), {
            ownerId: uid,
            date: safeIso(l.date, getTodayISO()),
            classLabel: String(l.classLabel || "").slice(0, 80),
            topic: String(l.topic || "Lesson").trim().slice(0, 500) || "Lesson",
            updatedAt: now,
          }]);
        });
      }

      for (let i = 0; i < ops.length; i += 400) {
        const batch = writeBatch(db);
        ops.slice(i, i + 400).forEach(([col, id, payload]) => {
          batch.set(doc(db, col, id), payload);
        });
        await batch.commit();
      }

      if (data.settings && typeof data.settings === "object") {
        await updateSettings({
          tuitionName: data.settings.tuitionName || settings.tuitionName,
          upiId: data.settings.upiId ?? settings.upiId,
          currency: data.settings.currency || settings.currency,
          countryCode: data.settings.countryCode || settings.countryCode,
          waLang: data.settings.waLang === "hinglish" ? "hinglish" : "english",
          defaultDueDay: clampInt(data.settings.defaultDueDay ?? settings.defaultDueDay, 1, 31, 5),
          defaultLateFee: clampNum(data.settings.defaultLateFee, 0, 100000, 0),
          customFeeTemplate: String(data.settings.customFeeTemplate || "").slice(0, 2000),
          theme: normalizeThemeId(data.settings.theme),
        });
      }

      return ops.length;
    },
    [requireUid, students, settings, updateSettings]
  );

  const exportFullBackup = useCallback(() => {
    return {
      format: "v3",
      exportedAt: new Date().toISOString(),
      settings,
      students,
      payments,
      attendance,
      homework,
      tests,
      expenses,
      syllabus,
      teachingLogs,
      sources,
      updateTemplates,
      updateLogs,
    };
  }, [settings, students, payments, attendance, homework, tests, expenses, syllabus, teachingLogs, sources, updateTemplates, updateLogs]);

  const clearAllAccountData = useCallback(async () => {
    const uid = requireUid();
    try {
      for (const colName of COLLECTIONS) {
        const q = query(collection(db, colName), where("ownerId", "==", uid));
        const snap = await getDocs(q);
        for (let i = 0; i < snap.docs.length; i += 400) {
          const batch = writeBatch(db);
          snap.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
          await batch.commit();
        }
      }
      showToast("All account records deleted", "info");
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, "batch/clear");
    }
  }, [requireUid, showToast]);

  const isAdmin = Boolean(user?.emailVerified && String(user?.email || "").toLowerCase() === ADMIN_EMAIL);

  const value = {
    user,
    isAdmin,
    authReady,
    authError,
    signingIn,
    showOpenInBrowser,
    standaloneUrl: typeof window !== "undefined" ? getStandaloneUrl() : "/",
    signInWithGoogle,
    signOutUser,
    profile,
    settings,
    updateSettings,
    themeOptions,
    updateThemeOptions,
    resetThemeOptions,
    students,
    payments,
    attendance,
    homework,
    tests,
    expenses,
    syllabus,
    teachingLogs,
    sources,
    updateTemplates,
    updateLogs,
    dataLoading,
    online,
    pendingWrites,
    lastSyncedAt,
    toast,
    showToast,
    saveStudent,
    deleteStudent,
    savePayment,
    deletePayment,
    setAttendanceForDate,
    setHomeworkForDate,
    saveTest,
    deleteTest,
    saveExpense,
    deleteExpense,
    saveSyllabusItem,
    deleteSyllabusItem,
    saveTeachingLog,
    deleteTeachingLog,
    saveSource,
    deleteSource,
    saveUpdateTemplate,
    deleteUpdateTemplate,
    addUpdateLog,
    deleteUpdateLog,
    loadSampleWorkspace,
    importJsonBackup,
    exportFullBackup,
    clearAllAccountData,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside StoreProvider");
  return ctx;
}
