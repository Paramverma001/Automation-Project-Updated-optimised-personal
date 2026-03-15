import { Component } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./store/AuthContext";
import { PreferencesProvider } from "./store/PreferencesContext";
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
import BidDetail from "./pages/BidDetail";
import Profile from "./pages/Profile";
import Keywords from "./pages/Keywords";
import Reports from "./pages/Reports";
import Analytics from "./pages/Analytics";
import Responses from "./pages/Responses";
import Settings from "./pages/Settings";
import Help from "./pages/Help";
import Organisation from "./pages/Organisation";

class ErrorBoundary extends Component {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(error, info) {
    console.error("Unhandled React error:", error, info);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center min-h-screen bg-gray-50 p-8 text-center">
          <h1 className="text-2xl font-bold text-red-600 mb-4">Something went wrong</h1>
          <p className="text-gray-600 mb-6">An unexpected error occurred. Please refresh the page.</p>
          <button
            onClick={() => window.location.reload()}
            className="px-6 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700"
          >
            Refresh Page
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <ErrorBoundary>
    <AuthProvider>
      <PreferencesProvider>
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
                <Route path="/bids/:bidId" element={<BidDetail />} />
                <Route path="/profile" element={<Profile />} />
                <Route path="/keywords" element={<Keywords />} />
                <Route path="/reports" element={<Reports />} />
                <Route path="/analytics" element={<Analytics />} />
                <Route path="/responses" element={<Responses />} />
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
      </PreferencesProvider>
    </AuthProvider>
    </ErrorBoundary>
  );
}
