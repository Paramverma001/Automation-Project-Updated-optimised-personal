import { LayoutDashboard, FileText, BarChart2, Settings, HelpCircle, Building2, Send } from "lucide-react";
import { NavLink } from "react-router-dom";

const Item = ({ to, icon: Icon, label }) => (
  <NavLink
    to={to}
    className={({ isActive }) =>
      `flex items-center gap-3 px-5 py-3 text-sm font-medium rounded-r-lg transition-colors ${
        isActive
          ? "bg-primary-50 text-primary-700 border-l-4 border-primary-500"
          : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
      }`
    }
  >
    <Icon size={18} />
    {label}
  </NavLink>
);

export default function Sidebar() {
  return (
    <div className="w-60 bg-white h-screen shadow-sm border-r border-gray-100">
      <p className="px-5 py-4 text-xs font-medium text-gray-400 uppercase tracking-wider">Navigation</p>
      <Item to="/dashboard" icon={LayoutDashboard} label="Dashboard" />
      <Item to="/organization" icon={Building2} label="Organization" />
      <Item to="/bids" icon={FileText} label="Bids" />
      <Item to="/responses" icon={Send} label="Responses" />
      <Item to="/reports" icon={FileText} label="Reports" />
      <Item to="/analytics" icon={BarChart2} label="Analytics" />
      <Item to="/settings" icon={Settings} label="Settings" />
      <Item to="/help" icon={HelpCircle} label="Help" />
    </div>
  );
}
