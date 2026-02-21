import { Navigate } from "react-router-dom";
import ProtectedRoute from "./ProtectedRoute";

import Layout from "../components/layout/Layout";
import Login from "../pages/Login";
import Register from "../pages/Register";
import RegisterOrganization from "../pages/RegisterOrganization";
import Dashboard from "../pages/Dashboard";
import AllBids from "../pages/AllBids";
import Profile from "../pages/Profile";
import Stats from "../pages/Stats";
import Keywords from "../pages/Keywords";
import PlacedBids from "../pages/PlacedBids";

export const routes = [
  { path: "/", element: <Login /> },
  { path: "/register", element: <Register /> },
  {
    path: "/register-organization",
    element: (
      <ProtectedRoute>
        <Layout><RegisterOrganization /></Layout>
      </ProtectedRoute>
    ),
  },

  {
    path: "/dashboard",
    element: (
      <ProtectedRoute>
        <Layout><Dashboard /></Layout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/bids",
    element: (
      <ProtectedRoute>
        <Layout><AllBids /></Layout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/profile",
    element: (
      <ProtectedRoute>
        <Layout><Profile /></Layout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/stats",
    element: (
      <ProtectedRoute>
        <Layout><Stats /></Layout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/keywords",
    element: (
      <ProtectedRoute>
        <Layout><Keywords /></Layout>
      </ProtectedRoute>
    ),
  },
  {
    path: "/placed",
    element: (
      <ProtectedRoute>
        <Layout><PlacedBids /></Layout>
      </ProtectedRoute>
    ),
  },
];
