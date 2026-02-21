import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./store/AuthContext";
import { BidProvider } from "./store/BidContext";
import { ResponseProvider } from "./store/ResponseContext";
import ProtectedRoute from "./routes/ProtectedRoute";

import Layout from "./components/layout/Layout";
import Login from "./pages/Login";
import Register from "./pages/Register";
import RegisterOrganization from "./pages/RegisterOrganization";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import Dashboard from "./pages/Dashboard";
import AllBids from "./pages/AllBids";
import Profile from "./pages/Profile";
import Keywords from "./pages/Keywords";
import Reports from "./pages/Reports";
import Analytics from "./pages/Analytics";
import Settings from "./pages/Settings";
import Help from "./pages/Help";
import Organisation from "./pages/Organisation";

export default function App() {
  return (
    <AuthProvider>
      <BidProvider>
        <ResponseProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password" element={<ResetPassword />} />

              <Route
                element={
                  <ProtectedRoute>
                    <Layout />
                  </ProtectedRoute>
                }
              >
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/bids" element={<AllBids />} />
                <Route path="/profile" element={<Profile />} />
                <Route path="/keywords" element={<Keywords />} />
                <Route path="/reports" element={<Reports />} />
                <Route path="/analytics" element={<Analytics />} />
                <Route path="/settings" element={<Settings />} />
                <Route path="/help" element={<Help />} />
                <Route path="/organization" element={<Organisation />} />
                <Route path="/register-organization" element={<RegisterOrganization />} />
              </Route>

              <Route path="*" element={<Navigate to="/" />} />
            </Routes>
          </BrowserRouter>
        </ResponseProvider>
      </BidProvider>
    </AuthProvider>
  );
}
