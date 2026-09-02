import { Navigate, Route, Routes } from "react-router-dom";
import { AppLayout } from "@/layouts/AppLayout";
import { AuthProvider } from "@/context/AuthContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import Login from "@/pages/Login";
import Dashboard from "@/pages/Dashboard";
import Transactions from "@/pages/Transactions";
import Settlements from "@/pages/Settlements";
import Reconciliation from "@/pages/Reconciliation";
import Refunds from "@/pages/Refunds";
import Disputes from "@/pages/Disputes";
import Payouts from "@/pages/Payouts";
import Vendors from "@/pages/Vendors";
import Invoices from "@/pages/Invoices";
import CashFlow from "@/pages/CashFlow";
import Risk from "@/pages/Risk";
import Decisions from "@/pages/Decisions";
import Approvals from "@/pages/Approvals";
import AIController from "@/pages/AIController";
import Scenario from "@/pages/Scenario";
import Reports from "@/pages/Reports";
import Audit from "@/pages/Audit";
import Settings from "@/pages/Settings";

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />

          <Route element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/transactions" element={<Transactions />} />
              <Route path="/settlements" element={<Settlements />} />
              <Route path="/reconciliation" element={<Reconciliation />} />
              <Route path="/refunds" element={<Refunds />} />
              <Route path="/disputes" element={<Disputes />} />
              <Route path="/payouts" element={<Payouts />} />
              <Route path="/vendors" element={<Vendors />} />
              <Route path="/invoices" element={<Invoices />} />
              <Route path="/cash-flow" element={<CashFlow />} />
              <Route path="/risk" element={<Risk />} />
              <Route path="/decisions" element={<Decisions />} />
              <Route path="/approvals" element={<Approvals />} />
              <Route path="/ai-controller" element={<AIController />} />
              <Route path="/scenario" element={<Scenario />} />
              <Route path="/reports" element={<Reports />} />
              <Route path="/audit" element={<Audit />} />
              <Route path="/settings" element={<Settings />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </AuthProvider>
    </ErrorBoundary>
  );
}
