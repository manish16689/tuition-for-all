import React, { useState, useEffect } from "react";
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
    setSelectedStudentId(id);
    setRoute("studentProfile");
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  const handleNavigate = (targetRoute, tab) => {
    if (targetRoute === "profile" && tab) setProfileTab(tab);
    else if (targetRoute === "profile" && !tab) setProfileTab("institute");
    setRoute(targetRoute);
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
            onBack={() => setRoute("students")}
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
                  setRoute("students");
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
          onNavigate={setRoute}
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
