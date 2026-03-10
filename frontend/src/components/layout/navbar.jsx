import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, ChevronDown, LogOut, Search } from "lucide-react";
import { useAuth } from "../../store/AuthContext";
import { useOrganisation } from "../../store/OrganisationContext";
import {
  getNotifications,
  getUnreadCount,
  markNotificationRead,
  markAllNotificationsRead,
} from "../../services/notificationService";

export default function Navbar() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { organisations, selected, selectedId, setSelectedId } = useOrganisation();
  const [searchQuery, setSearchQuery] = useState("");
  const [orgOpen, setOrgOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const wsRef = useRef(null);
  const pollRef = useRef(null);

  const loadNotifs = useCallback(async () => {
    try {
      const [listRes, countRes] = await Promise.all([
        getNotifications({ limit: 10 }),
        getUnreadCount(),
      ]);
      setNotifications(listRes?.data ?? []);
      setUnreadCount(countRes?.count ?? 0);
    } catch {
      setNotifications([]);
      setUnreadCount(0);
    }
  }, []);

  const startPolling = useCallback(() => {
    if (pollRef.current) return;
    pollRef.current = setInterval(loadNotifs, 60000);
  }, [loadNotifs]);

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const connectWs = useCallback(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      startPolling();
      return;
    }

    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const host = window.location.host;
    const url = `${proto}//${host}/api/v1/notifications/ws?token=${encodeURIComponent(token)}`;

    try {
      const ws = new WebSocket(url);
      wsRef.current = ws;

      const pingInterval = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) ws.send("ping");
      }, 30000);

      ws.onopen = () => {
        stopPolling();
      };

      ws.onmessage = (evt) => {
        if (evt.data === "ping" || evt.data === "pong") return;
        try {
          const notif = JSON.parse(evt.data);
          setNotifications((prev) => [notif, ...prev].slice(0, 50));
          if (!notif.read) setUnreadCount((c) => c + 1);
        } catch { /* non-JSON keepalive */ }
      };

      ws.onclose = () => {
        clearInterval(pingInterval);
        wsRef.current = null;
        startPolling();
      };

      ws.onerror = () => {
        ws.close();
      };
    } catch {
      startPolling();
    }
  }, [startPolling, stopPolling]);

  useEffect(() => {
    loadNotifs();
    connectWs();
    return () => {
      stopPolling();
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [loadNotifs, connectWs, stopPolling]);

  const openNotifPanel = () => {
    setNotifOpen((o) => !o);
    if (!notifOpen) loadNotifs();
  };

  const handleMarkRead = async (id) => {
    try {
      await markNotificationRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {}
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsRead();
      setUnreadCount(0);
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch {}
  };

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

          <div className="relative">
            <button
              type="button"
              onClick={openNotifPanel}
              className="relative p-2 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-700"
              aria-label="Notifications"
            >
              <Bell className="h-5 w-5" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 h-4 min-w-[1rem] px-1 flex items-center justify-center text-[10px] font-medium bg-red-500 text-white rounded-full">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </button>
            {notifOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  aria-hidden
                  onClick={() => setNotifOpen(false)}
                />
                <div className="absolute right-0 top-full mt-1 w-80 max-h-[320px] overflow-hidden bg-white rounded-lg shadow-lg border border-gray-200 z-20 flex flex-col">
                  <div className="flex items-center justify-between px-4 py-2 border-b border-gray-100">
                    <span className="font-medium text-gray-900">Notifications</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="text-xs text-primary-600 hover:text-primary-700"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <ul className="overflow-y-auto flex-1">
                    {notifications.length === 0 ? (
                      <li className="px-4 py-6 text-sm text-gray-500 text-center">
                        No notifications
                      </li>
                    ) : (
                      notifications.map((n) => (
                        <li
                          key={n.id}
                          className={`px-4 py-3 border-b border-gray-50 last:border-0 ${
                            !n.read ? "bg-primary-50/50" : ""
                          }`}
                        >
                          <div className="flex justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium text-gray-900 truncate">{n.title}</p>
                              {n.body && (
                                <p className="text-xs text-gray-600 mt-0.5 line-clamp-2">{n.body}</p>
                              )}
                              {n.created_at && (
                                <p className="text-xs text-gray-400 mt-1">
                                  {new Date(n.created_at).toLocaleString()}
                                </p>
                              )}
                            </div>
                            {!n.read && (
                              <button
                                type="button"
                                onClick={() => handleMarkRead(n.id)}
                                className="shrink-0 text-xs text-primary-600 hover:text-primary-700"
                              >
                                Mark read
                              </button>
                            )}
                          </div>
                        </li>
                      ))
                    )}
                  </ul>
                </div>
              </>
            )}
          </div>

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
