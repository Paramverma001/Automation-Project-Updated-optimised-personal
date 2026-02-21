import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, ChevronDown, LogOut, Search } from "lucide-react";
import { useAuth } from "../../store/AuthContext";
import { useOrganisation } from "../../store/OrganisationContext";

export default function Navbar() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { organisations, selected, selectedId, setSelectedId } = useOrganisation();
  const [searchQuery, setSearchQuery] = useState("");
  const [orgOpen, setOrgOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const displayName = user?.full_name ?? user?.name ?? user?.email ?? "User";
  const displayRole = user?.role ?? "Member";

  const handleLogout = () => {
    logout();
    navigate("/");
  };

  return (
    <>
      <header className="h-16 bg-white flex items-center justify-between px-6 shadow-sm border-b border-gray-100 shrink-0">
        <div className="flex items-center gap-6 min-w-0">
          <button
            type="button"
            onClick={() => navigate("/dashboard")}
            className="flex items-center gap-2 shrink-0"
          >
            <img src="/logo.png" alt="GeM Bid Platform" className="h-10" />
          </button>

          <div className="w-80 max-w-[40%]">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="search"
                placeholder="Search bids..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full border border-gray-200 rounded-lg pl-9 pr-4 py-2 text-sm bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
              />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4 shrink-0">
          {/* Organization selector */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOrgOpen(!orgOpen)}
              className="flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-200 bg-gray-50 hover:bg-gray-100 text-sm font-medium text-gray-700"
            >
              <span className="max-w-[140px] truncate">
                {selected?.name ?? "Organization"}
              </span>
              <ChevronDown className="h-4 w-4 text-gray-500" />
            </button>
            {orgOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  aria-hidden
                  onClick={() => setOrgOpen(false)}
                />
                <div className="absolute right-0 top-full mt-1 w-56 bg-white rounded-lg shadow-lg border border-gray-200 py-1 z-20">
                  {organisations.length === 0 ? (
                    <p className="px-4 py-3 text-sm text-gray-500">
                      No organizations
                    </p>
                  ) : (
                    organisations.map((org) => {
                      const id = org.id ?? org.organisation_id;
                      const isSelected = id === selectedId;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            setSelectedId(id);
                            setOrgOpen(false);
                          }}
                          className={`w-full text-left px-4 py-2 text-sm hover:bg-gray-50 ${
                            isSelected ? "bg-primary-50 text-primary-700 font-medium" : "text-gray-700"
                          }`}
                        >
                          {org.name}
                        </button>
                      );
                    })
                  )}
                  <div className="border-t border-gray-100 mt-1 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        navigate("/organization");
                        setOrgOpen(false);
                      }}
                      className="w-full text-left px-4 py-2 text-sm text-primary-600 hover:bg-primary-50"
                    >
                      Organization profile
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            className="p-2 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-700"
            aria-label="Notifications"
          >
            <Bell className="h-5 w-5" />
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setProfileOpen(!profileOpen)}
              className="flex items-center gap-3 px-2 py-1.5 rounded-lg hover:bg-gray-100"
            >
              <img
                src={user?.avatar_url ?? "/avatar.png"}
                alt=""
                className="h-9 w-9 rounded-full border border-gray-200 object-cover"
              />
              <div className="text-left hidden sm:block">
                <p className="text-sm font-semibold text-gray-900 truncate max-w-[120px]">
                  {displayName}
                </p>
                <p className="text-xs text-gray-500">{displayRole}</p>
              </div>
              <ChevronDown className="h-4 w-4 text-gray-500" />
            </button>
            {profileOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  aria-hidden
                  onClick={() => setProfileOpen(false)}
                />
                <div className="absolute right-0 top-full mt-1 w-48 bg-white rounded-lg shadow-lg border border-gray-200 py-1 z-20">
                  <button
                    type="button"
                    onClick={() => {
                      navigate("/profile");
                      setProfileOpen(false);
                    }}
                    className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                  >
                    Profile
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2 px-4 py-2 text-sm text-red-600 hover:bg-red-50"
                  >
                    <LogOut className="h-4 w-4" />
                    Logout
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      <div className="h-1 bg-gradient-to-r from-primary-500 via-primary-400 to-teal-400 shrink-0" />
    </>
  );
}
