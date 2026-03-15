import { LayoutDashboard, FileText, BarChart2, Settings, HelpCircle, Building2, Send, ChevronsLeft, ChevronsRight } from "lucide-react";
import { NavLink } from "react-router-dom";

const Item = ({ to, icon: Icon, label, collapsed }) => (
  <NavLink
    to={to}
    title={collapsed ? label : undefined}
    className={({ isActive }) =>
      `flex items-center gap-3 px-5 py-3 text-sm font-medium transition-colors ${
        collapsed ? "justify-center px-3" : ""
      } ${
        isActive
          ? "bg-gradient-to-r from-primary-500 to-primary-600 text-white shadow-sm"
          : "text-gray-600 hover:bg-primary-50 hover:text-primary-700"
      }`
    }
  >
    <Icon size={18} className="shrink-0" />
    {!collapsed && <span>{label}</span>}
  </NavLink>
);

export default function Sidebar({ collapsed = false, onToggle }) {
  return (
    <div
      className={`bg-gradient-to-b from-slate-50 to-gray-100 h-screen border-r border-gray-200 flex flex-col transition-all duration-200 shadow-sm ${
        collapsed ? "w-16" : "w-60"
      }`}
    >
      {!collapsed && (
        <p className="px-5 py-4 text-xs font-medium text-[#9E9E9E] uppercase tracking-wider">Navigation</p>
      )}
      <nav className="flex-1">
        <Item to="/dashboard" icon={LayoutDashboard} label="Dashboard" collapsed={collapsed} />
        <Item to="/organization" icon={Building2} label="Organization" collapsed={collapsed} />
        <Item to="/bids" icon={FileText} label="Bids" collapsed={collapsed} />
        <Item to="/responses" icon={Send} label="Responses" collapsed={collapsed} />
        <Item to="/reports" icon={FileText} label="Reports" collapsed={collapsed} />
        <Item to="/analytics" icon={BarChart2} label="Analytics" collapsed={collapsed} />
        <Item to="/settings" icon={Settings} label="Settings" collapsed={collapsed} />
        <Item to="/help" icon={HelpCircle} label="Help" collapsed={collapsed} />
      </nav>
      <button
        type="button"
        onClick={onToggle}
        className="p-4 text-[#9E9E9E] hover:text-[#616161] hover:bg-[#E0E0E0]/50 w-full flex items-center justify-center transition-colors"
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
      >
        {collapsed ? <ChevronsRight className="h-5 w-5" /> : <ChevronsLeft className="h-5 w-5" />}
      </button>
    </div>
  );
}
