import { Component, Fragment, lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./store/AuthContext";
import { PreferencesProvider } from "./store/PreferencesContext";
import { BidProvider } from "./store/BidContext";
import { ResponseProvider } from "./store/ResponseContext";
import ProtectedRoute from "./routes/ProtectedRoute";
import { PageSkeleton } from "./components/ui/PageSkeleton";

import Layout from "./components/layout/Layout";
import PublicScroll from "./components/PublicScroll";

const Login = lazy(() => import("./pages/Login"));
const Register = lazy(() => import("./pages/Register"));
const RegisterOrganization = lazy(() => import("./pages/RegisterOrganization"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const AllBids = lazy(() => import("./pages/AllBids"));
const BidDetail = lazy(() => import("./pages/BidDetail"));
const Profile = lazy(() => import("./pages/Profile"));
const Keywords = lazy(() => import("./pages/Keywords"));
const Reports = lazy(() => import("./pages/Reports"));
const Analytics = lazy(() => import("./pages/Analytics"));
const Responses = lazy(() => import("./pages/Responses"));
const Settings = lazy(() => import("./pages/Settings"));
const Help = lazy(() => import("./pages/Help"));
const Organisation = lazy(() => import("./pages/Organisation"));
const TenderDocuments = lazy(() => import("./pages/TenderDocuments"));

class ErrorBoundary extends Component {
  state = { hasError: false, error: null, resetKey: 0 };

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error("Unhandled React error:", error, info);
  }

  handleReset = () => {
    this.setState((s) => ({
      hasError: false,
      error: null,
      resetKey: (s.resetKey || 0) + 1,
    }));
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center min-h-screen bg-gradient-to-b from-slate-50 to-slate-100 p-8 text-center">
          <div className="max-w-md w-full rounded-2xl border border-gray-200 bg-white shadow-sm p-8">
            <h1 className="text-xl font-semibold text-gray-900 mb-2">Something went wrong</h1>
            <p className="text-sm text-gray-600 mb-6 leading-relaxed">
              The app hit an unexpected error. You can try again or reload. If this keeps happening, check the browser
              console or contact support with the time of the incident.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <button
                type="button"
                onClick={this.handleReset}
                className="px-5 py-2.5 rounded-lg bg-primary-600 text-white text-sm font-medium hover:bg-primary-700"
              >
                Try again
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-5 py-2.5 rounded-lg border border-gray-300 text-gray-800 text-sm font-medium hover:bg-gray-50"
              >
                Reload page
              </button>
            </div>
            <a href="/dashboard" className="inline-block mt-6 text-sm text-primary-600 hover:text-primary-700 font-medium">
              Go to Dashboard
            </a>
          </div>
        </div>
      );
    }
    return <Fragment key={this.state.resetKey}>{this.props.children}</Fragment>;
  }
}

function RouteFallback() {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <PageSkeleton rows={4} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
    <AuthProvider>
      <PreferencesProvider>
        <BidProvider>
          <ResponseProvider>
          <BrowserRouter>
            <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route element={<PublicScroll />}>
                <Route path="/" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
                <Route path="/reset-password" element={<ResetPassword />} />
              </Route>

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
                <Route path="/tender-documents" element={<TenderDocuments />} />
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
            </Suspense>
          </BrowserRouter>
          </ResponseProvider>
        </BidProvider>
      </PreferencesProvider>
    </AuthProvider>
    </ErrorBoundary>
  );
}
