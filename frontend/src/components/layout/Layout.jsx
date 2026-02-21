import Navbar from "./navbar";
import Sidebar from "./sidebar";
import { Outlet } from "react-router-dom";
import { OrganisationProvider } from "../../store/OrganisationContext";

export default function Layout() {
  return (
    <OrganisationProvider>
      <div className="flex h-screen bg-gray-50">
        <Sidebar />
        <div className="flex-1 flex flex-col min-w-0">
          <Navbar />
          <div className="p-8 overflow-auto flex-1">
            <Outlet />
          </div>
        </div>
      </div>
    </OrganisationProvider>
  );
}
