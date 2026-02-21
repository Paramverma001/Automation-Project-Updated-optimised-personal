import { LayoutDashboard, FileText, BarChart2, Settings, HelpCircle, Building2 } from "lucide-react";
import { NavLink } from "react-router-dom";

const Item = ({ to, icon: Icon, label }) => (
  <NavLink
    to={to}
    className={({ isActive }) =>
      `flex items-center gap-3 px-5 py-3 text-sm ${
        isActive
          ? "bg-blue-50 text-blue-600 border-l-4 border-blue-600"
          : "text-gray-600"
      }`
    }
  >
    <Icon size={18} />
    {label}
  </NavLink>
);

export default function Sidebar() {
  return (
    <div className="w-60 bg-white h-screen shadow">
      <p className="px-5 py-4 text-xs text-gray-400">Navigation</p>
      <Item to="/dashboard" icon={LayoutDashboard} label="Dashboard" />
      <Item to="/organization" icon={Building2} label="Organization" />
      <Item to="/bids" icon={FileText} label="Bids" />
      <Item to="/reports" icon={FileText} label="Reports" />
      <Item to="/analytics" icon={BarChart2} label="Analytics" />
      <Item to="/settings" icon={Settings} label="Settings" />
      <Item to="/help" icon={HelpCircle} label="Help" />
    </div>
  );
}
