import { useState } from "react";
import Navbar from "./navbar";
import Sidebar from "./sidebar";
import { Outlet } from "react-router-dom";
import { OrganisationProvider } from "../../store/OrganisationContext";

export default function Layout() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  return (
    <OrganisationProvider>
      <div className="flex h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-gray-50">
        <Sidebar collapsed={sidebarCollapsed} onToggle={() => setSidebarCollapsed((c) => !c)} />
        <div className="flex-1 flex flex-col min-w-0 bg-white/95 backdrop-blur-sm shadow-lg">
          <Navbar />
          <div className="px-8 pb-8 pt-6 overflow-auto flex-1 bg-gradient-to-b from-white/80 to-blue-50/20">
            <Outlet />
          </div>
        </div>
      </div>
    </OrganisationProvider>
  );
}
