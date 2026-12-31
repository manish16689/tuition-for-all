import React, { useState, useEffect, useRef, useCallback } from "react";
import { StoreProvider, useStore } from "./hooks/useFirestoreStore.jsx";
import AppShell from "./components/AppShell.jsx";
import {
  StudentModal,
  PaymentModal,
  ReceiptModal,
  CsvImportModal,
  FileViewerModal,
  ConfirmModal,
  CommandSearchModal,
  PinLockOverlay,
} from "./components/Modals.jsx";
import LoginPage, { NativeAuthBridge, getNativeAuthParams } from "./pages/LoginPage.jsx";
import HomePage from "./pages/HomePage.jsx";
import StudentsPage from "./pages/StudentsPage.jsx";
import StudentProfilePage from "./pages/StudentProfilePage.jsx";
import FeesPage from "./pages/FeesPage.jsx";
import AttendancePage from "./pages/AttendancePage.jsx";
import TestsPage from "./pages/TestsPage.jsx";
import SyllabusPage from "./pages/SyllabusPage.jsx";
import UpdatesPage from "./pages/UpdatesPage.jsx";
import ProfilePage from "./pages/ProfilePage.jsx";
import { hasPinLock } from "./utils/helpers.js";
import { runTopBackHandler, useBackHandler, setBrowserOverlaySync, consumeSuppressedPop } from "./utils/backNav.js";

function AppContent() {
  const { user, authReady, dataLoading, toast, deleteStudent, clearAllAccountData, showToast } = useStore();
  const [route, setRoute] = useState("home");
  const [profileTab, setProfileTab] = useState("institute");
  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const [locked, setLocked] = useState(() => hasPinLock());
  const nativeAuth = getNativeAuthParams();

  // Modals
  const [studentModal, setStudentModal] = useState(null); // { initial }
  const [paymentModal, setPaymentModal] = useState(null); // { student, monthKey, existing }
  const [receiptModal, setReceiptModal] = useState(null); // { student, payment }
  const [csvOpen, setCsvOpen] = useState(false);
  const [fileViewer, setFileViewer] = useState(null); // { fileKey, fileName }
  const [searchOpen, setSearchOpen] = useState(false);
  const [confirmModal, setConfirmModal] = useState(null);

  // Route history stack for Android APK hardware/gesture back & mobile browser back
  const historyRef = useRef([{ route: "home", studentId: null, profileTab: "institute" }]);
  const currentRef = useRef({ route: "home", studentId: null, profileTab: "institute" });
  const userRef = useRef(user);
  const lockedRef = useRef(locked);
  const lastExitRef = useRef(0);
  const isNativeApk = typeof window !== "undefined" && Boolean(window.TuitionNative);

  currentRef.current = { route, studentId: selectedStudentId, profileTab };
  userRef.current = user;
  lockedRef.current = locked;

  const applyNavSnapshot = useCallback((snap) => {
    setRoute(snap.route || "home");
    setSelectedStudentId(snap.studentId ?? null);
    setProfileTab(snap.profileTab || "institute");
    window.scrollTo({ top: 0, behavior: "instant" });
  }, []);

  const pushNav = useCallback(
    (nextRoute, nextStudentId = null, nextProfileTab = "institute") => {
      const next = { route: nextRoute, studentId: nextStudentId, profileTab: nextProfileTab };
      const stack = historyRef.current;
      const top = stack[stack.length - 1];
      if (top && top.route === next.route && top.studentId === next.studentId && top.profileTab === next.profileTab) {
        return;
      }
      // Keep history lean (cap at 30 entries)
      if (stack.length >= 30) stack.shift();
      stack.push(next);
      lastExitRef.current = 0;
      applyNavSnapshot(next);
      if (!isNativeApk && typeof window !== "undefined") {
        const nextState = { tdNav: true, ...next, depth: stack.length - 1 };
        if (window.history.state?.tdOverlay) {
          window.history.replaceState(nextState, "");
        } else {
          window.history.pushState(nextState, "");
        }
      }
    },
    [applyNavSnapshot, isNativeApk]
  );

  // Register top-level modal back handlers (LIFO — topmost closes first)
  useBackHandler(Boolean(studentModal), () => setStudentModal(null));
  useBackHandler(Boolean(paymentModal), () => setPaymentModal(null));
  useBackHandler(Boolean(receiptModal), () => setReceiptModal(null));
  useBackHandler(csvOpen, () => setCsvOpen(false));
  useBackHandler(Boolean(fileViewer), () => setFileViewer(null));
  useBackHandler(searchOpen, () => setSearchOpen(false));
  useBackHandler(Boolean(confirmModal), () => setConfirmModal(null));

  // Clear stale route stack whenever signed out
  useEffect(() => {
    if (!user) {
      historyRef.current = [{ route: "home", studentId: null, profileTab: "institute" }];
      setRoute("home");
      setSelectedStudentId(null);
      setProfileTab("institute");
      if (!isNativeApk && !nativeAuth.active && typeof window !== "undefined") {
        window.history.replaceState(
          { tdNav: true, route: "home", studentId: null, profileTab: "institute", depth: 0 },
          ""
        );
      }
    }
  }, [user, isNativeApk, nativeAuth.active]);

  // Android APK back button / gesture handler + mobile browser popstate sync
  useEffect(() => {
    const syncBrowser = !isNativeApk && !nativeAuth.active;
    setBrowserOverlaySync(syncBrowser);

    const handleHardwareBack = () => {
      // 1. While behind PIN lock, only allow double-back to exit
      if (!lockedRef.current) {
        // 2. Close topmost open modal, sheet, dropdown, or login panel
        if (runTopBackHandler()) {
          lastExitRef.current = 0;
          return true;
        }
        // 3. Pop in-app navigation history while signed in
        if (userRef.current) {
          const stack = historyRef.current;
          if (stack.length > 1) {
            stack.pop();
            const prev = stack[stack.length - 1];
            lastExitRef.current = 0;
            applyNavSnapshot(prev);
            return true;
          }
          if (currentRef.current.route !== "home") {
            const home = { route: "home", studentId: null, profileTab: "institute" };
            historyRef.current = [home];
            lastExitRef.current = 0;
            applyNavSnapshot(home);
            return true;
          }
        }
      }
      // 4. Double-back within 2s to exit app cleanly
      const now = Date.now();
      if (now - lastExitRef.current < 2000) {
        return false;
      }
      lastExitRef.current = now;
      showToast("Press back again to exit", "info");
      return true;
    };

    window.__tdHandleBack = handleHardwareBack;

    let onPopState = null;
    if (syncBrowser) {
      if (!window.history.state?.tdNav) {
        window.history.replaceState(
          { tdNav: true, route: "home", studentId: null, profileTab: "institute", depth: 0 },
          ""
        );
      }
      onPopState = (ev) => {
        if (consumeSuppressedPop()) return;
        if (lockedRef.current) return;
        if (runTopBackHandler()) {
          return;
        }
        if (userRef.current && ev.state?.tdNav) {
          const target = {
            route: ev.state.route || "home",
            studentId: ev.state.studentId ?? null,
            profileTab: ev.state.profileTab || "institute",
          };
          const stack = historyRef.current;
          if (typeof ev.state.depth === "number" && ev.state.depth >= 0 && ev.state.depth < stack.length) {
            stack.length = ev.state.depth + 1;
            stack[stack.length - 1] = target;
          } else {
            historyRef.current = [target];
          }
          applyNavSnapshot(target);
        } else if (userRef.current && currentRef.current.route !== "home") {
          const home = { route: "home", studentId: null, profileTab: "institute" };
          historyRef.current = [home];
          applyNavSnapshot(home);
        }
      };
      window.addEventListener("popstate", onPopState);
    }

    return () => {
      setBrowserOverlaySync(false);
      if (window.__tdHandleBack === handleHardwareBack) delete window.__tdHandleBack;
      if (onPopState) window.removeEventListener("popstate", onPopState);
    };
  }, [applyNavSnapshot, isNativeApk, nativeAuth.active, showToast]);

  // Cmd/Ctrl+K quick search shortcut
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (user) setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [user]);

  const openStudent = (id) => {
    pushNav("studentProfile", id, profileTab);
  };

  const handleNavigate = (targetRoute, tab) => {
    const nextTab = targetRoute === "profile" ? (tab || "institute") : profileTab;
    pushNav(targetRoute, targetRoute === "studentProfile" ? selectedStudentId : null, nextTab);
  };

  const handleBackButton = () => {
    const stack = historyRef.current;
    if (stack.length > 1) {
      if (!isNativeApk) {
        window.history.back();
        return;
      }
      stack.pop();
      applyNavSnapshot(stack[stack.length - 1]);
      return;
    }
    pushNav("students", null, profileTab);
  };

  // Dedicated web -> Android APK OAuth return bridge (never drop APK users into the browser web app)
  if (nativeAuth.active) {
    return (
      <>
        <NativeAuthBridge stateNonce={nativeAuth.state} />
        {toast && <div className={`toast ${toast.kind}`} role="status">{toast.msg}</div>}
      </>
    );
  }

  if (!authReady) {
    return (
      <div className="boot-screen">
        <div className="boot-card">
          <div className="spinner" />
          <span>Loading TuitionDesk…</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <LoginPage />
        {toast && <div className={`toast ${toast.kind}`} role="status">{toast.msg}</div>}
      </>
    );
  }

  if (locked) {
    return <PinLockOverlay onUnlock={() => setLocked(false)} />;
  }

  const anyModal = Boolean(studentModal || paymentModal || receiptModal || csvOpen || fileViewer || searchOpen || confirmModal);

  return (
    <>
      <AppShell
        route={route}
        onNavigate={handleNavigate}
        onOpenSearch={() => setSearchOpen(true)}
        onAddStudent={() => setStudentModal({ initial: null })}
        hideFab={anyModal}
      >
        {dataLoading && (
          <div className="card card-compact" style={{ display: "flex", alignItems: "center", gap: 10, fontSize: "0.86rem", color: "var(--text-muted)" }}>
            <div className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} />
            <span>Syncing your workspace…</span>
          </div>
        )}

        {route === "home" && (
          <HomePage
            onNavigate={handleNavigate}
            onAddStudent={() => setStudentModal({ initial: null })}
            onOpenStudent={openStudent}
            onRecordPayment={(student, monthKey, existing) => setPaymentModal({ student, monthKey, existing })}
          />
        )}

        {route === "students" && (
          <StudentsPage
            onAddStudent={() => setStudentModal({ initial: null })}
            onOpenStudent={openStudent}
            onImportCsv={() => setCsvOpen(true)}
          />
        )}

        {route === "studentProfile" && (
          <StudentProfilePage
            studentId={selectedStudentId}
            onBack={handleBackButton}
            onEditStudent={(stu) => setStudentModal({ initial: stu })}
            onRecordPayment={(student, monthKey, existing) => setPaymentModal({ student, monthKey, existing })}
            onViewReceipt={(student, payment) => setReceiptModal({ student, payment })}
            onConfirmDelete={(stu) =>
              setConfirmModal({
                title: `Delete ${stu.name}?`,
                message: "This will delete the student record and their payment entries from your account.",
                confirmLabel: "Delete Student",
                danger: true,
                onConfirm: async () => {
                  await deleteStudent(stu.id);
                  showToast("Student deleted", "info");
                  handleNavigate("students");
                },
              })
            }
          />
        )}

        {route === "fees" && (
          <FeesPage
            onOpenStudent={openStudent}
            onRecordPayment={(student, monthKey, existing) => setPaymentModal({ student, monthKey, existing })}
            onViewReceipt={(student, payment) => setReceiptModal({ student, payment })}
          />
        )}

        {(route === "attendance" || route === "homework") && (
          <AttendancePage key={route} initialMode={route} onOpenStudent={openStudent} />
        )}

        {route === "tests" && (
          <TestsPage
            onOpenStudent={openStudent}
            onPreviewFile={(fileKey, fileName) => setFileViewer({ fileKey, fileName })}
          />
        )}

        {(route === "syllabus" || route === "sources") && (
          <SyllabusPage
            key={route}
            initialTab={route === "sources" ? "sources" : "syllabus"}
            onPreviewFile={(fileKey, fileName) => setFileViewer({ fileKey, fileName })}
          />
        )}

        {route === "updates" && <UpdatesPage />}

        {route === "profile" && (
          <ProfilePage
            key={profileTab}
            initialTab={profileTab}
            onConfirmClear={() =>
              setConfirmModal({
                title: "Clear all account data?",
                message: "Every student, fee payment, attendance log, test, syllabus flag, and template in your account will be permanently deleted.",
                confirmLabel: "Delete Everything",
                danger: true,
                onConfirm: clearAllAccountData,
              })
            }
          />
        )}
      </AppShell>

      {studentModal && (
        <StudentModal initial={studentModal.initial} onClose={() => setStudentModal(null)} />
      )}

      {paymentModal && (
        <PaymentModal
          student={paymentModal.student}
          monthKey={paymentModal.monthKey}
          existing={paymentModal.existing}
          onClose={() => setPaymentModal(null)}
          onSavedReceipt={(saved) => setReceiptModal({ student: paymentModal.student, payment: saved })}
        />
      )}

      {receiptModal && (
        <ReceiptModal
          student={receiptModal.student}
          payment={receiptModal.payment}
          onClose={() => setReceiptModal(null)}
        />
      )}

      {csvOpen && <CsvImportModal onClose={() => setCsvOpen(false)} />}

      {fileViewer && (
        <FileViewerModal
          fileKey={fileViewer.fileKey}
          fileName={fileViewer.fileName}
          onClose={() => setFileViewer(null)}
        />
      )}

      {searchOpen && (
        <CommandSearchModal
          onNavigate={handleNavigate}
          onOpenStudent={openStudent}
          onClose={() => setSearchOpen(false)}
        />
      )}

      {confirmModal && (
        <ConfirmModal {...confirmModal} onClose={() => setConfirmModal(null)} />
      )}

      {toast && (
        <div className={`toast ${toast.kind}`} role="status" aria-live="polite">
          {toast.msg}
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <AppContent />
    </StoreProvider>
  );
}
