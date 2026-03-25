import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { Bell, ChevronDown, LogOut, Search, FileText, Send, Building2, FileStack, ExternalLink, FolderOpen } from "lucide-react";
import { useAuth } from "../../store/AuthContext";
import { useOrganisation } from "../../store/OrganisationContext";
import { usePreferences } from "../../store/PreferencesContext";
import {
  getNotifications,
  getUnreadCount,
  markNotificationRead,
  markAllNotificationsRead,
  clearAllNotifications,
} from "../../services/notificationService";
import { globalSearch } from "../../services/searchService";
import { getAvatarUrl } from "../../services/profileService";
import { playNotificationTone } from "../../utils/notificationSound";
import { getNotificationDestination, goToNotificationDestination } from "../../utils/notificationNavigation";
import { API_BASE_URL, STORAGE_KEYS } from "../../config/constants";
import { getItem } from "../../utils/safeStorage";

export default function Navbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();
  const { formatDate } = usePreferences();
  const { organisations, selected, selectedId, setSelectedId } = useOrganisation();
  const [searchQuery, setSearchQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchResults, setSearchResults] = useState(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const searchDebounceRef = useRef(null);
  const searchContainerRef = useRef(null);
  const [orgOpen, setOrgOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [toastNotif, setToastNotif] = useState(null);
  const wsRef = useRef(null);
  const pollRef = useRef(null);
  const initialLoadDone = useRef(false);

  const prevUnreadRef = useRef(0);

  const loadNotifs = useCallback(async () => {
    try {
      const [listRes, countRes] = await Promise.all([
        getNotifications({ limit: 10 }),
        getUnreadCount(),
      ]);
      const data = listRes?.data ?? [];
      const count = countRes?.count ?? 0;
      const hadData = initialLoadDone.current;
      setNotifications(data);
      setUnreadCount(count);
      initialLoadDone.current = true;
      if (hadData && count > prevUnreadRef.current && data[0]) {
        const newest = data[0];
        if (!newest.read) {
          playNotificationTone();
          setToastNotif(newest);
          setTimeout(() => setToastNotif(null), 5000);
        }
      }
      prevUnreadRef.current = count;
    } catch {
      setNotifications([]);
      setUnreadCount(0);
      prevUnreadRef.current = 0;
    }
  }, []);

  const startPolling = useCallback(() => {
    if (pollRef.current) return;
    pollRef.current = setInterval(loadNotifs, 15000);
  }, [loadNotifs]);

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const showNewNotification = useCallback((notif) => {
    if (!notif?.read) {
      playNotificationTone();
      setToastNotif(notif);
      setTimeout(() => setToastNotif(null), 8000);
    }
  }, []);

  const loadNotifsRef = useRef(loadNotifs);
  loadNotifsRef.current = loadNotifs;
  const showNewNotificationRef = useRef(showNewNotification);
  showNewNotificationRef.current = showNewNotification;

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const q = params.get("q");
    if (location.pathname === "/bids") {
      setSearchQuery(q ?? "");
    }
  }, [location.pathname, location.search]);

  // Debounced global search
  useEffect(() => {
    const q = searchQuery?.trim();
    if (!q) {
      setSearchResults(null);
      return;
    }
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(async () => {
      setSearchLoading(true);
      try {
        const data = await globalSearch(q);
        setSearchResults(data);
      } catch {
        setSearchResults({ bids: [], responses: [], organizations: [], templates: [], quick_links: [] });
      } finally {
        setSearchLoading(false);
      }
    }, 280);
    return () => {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    };
  }, [searchQuery]);

  // Close search dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (!user) {
      stopPolling();
      if (wsRef.current) {
        try {
          wsRef.current.onclose = null;
          wsRef.current.close();
        } catch {
          /* ignore */
        }
        wsRef.current = null;
      }
      return;
    }

    let cancelled = false;
    let reconnectTimer = null;
    let backoffMs = 2000;
    let pingInterval = null;

    const clearPing = () => {
      if (pingInterval) {
        clearInterval(pingInterval);
        pingInterval = null;
      }
    };

    const teardownWs = () => {
      clearPing();
      if (wsRef.current) {
        try {
          wsRef.current.onclose = null;
          wsRef.current.close();
        } catch {
          /* ignore */
        }
        wsRef.current = null;
      }
    };

    const scheduleReconnect = () => {
      if (cancelled || reconnectTimer) return;
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null;
        if (cancelled || !getItem(STORAGE_KEYS.TOKEN)) return;
        backoffMs = Math.min(Math.round(backoffMs * 1.5), 60000);
        openSocket();
      }, backoffMs);
    };

    const openSocket = () => {
      if (cancelled) return;
      const token = getItem(STORAGE_KEYS.TOKEN);
      if (!token) {
        startPolling();
        return;
      }

      teardownWs();

      const baseURL = API_BASE_URL || "/api/v1";
      const fullUrl = baseURL.startsWith("http") ? baseURL : `${window.location.origin}${baseURL}`;
      let apiUrl;
      try {
        apiUrl = new URL(fullUrl);
      } catch {
        startPolling();
        return;
      }
      const proto = apiUrl.protocol === "https:" ? "wss:" : "ws:";
      const wsPath = `${apiUrl.pathname.replace(/\/$/, "")}/notifications/ws`;
      const url = `${proto}//${apiUrl.host}${wsPath}?token=${encodeURIComponent(token)}`;

      let ws;
      try {
        ws = new WebSocket(url);
      } catch {
        startPolling();
        scheduleReconnect();
        return;
      }

      wsRef.current = ws;

      ws.onopen = () => {
        backoffMs = 2000;
        stopPolling();
        loadNotifsRef.current();
      };

      ws.onmessage = (evt) => {
        if (evt.data === "ping" || evt.data === "pong") return;
        try {
          const notif = JSON.parse(evt.data);
          setNotifications((prev) => [notif, ...prev].slice(0, 50));
          if (!notif.read) {
            setUnreadCount((c) => c + 1);
            showNewNotificationRef.current(notif);
          }
        } catch {
          /* non-JSON keepalive */
        }
      };

      ws.onerror = () => {
        try {
          ws.close();
        } catch {
          /* ignore */
        }
      };

      ws.onclose = () => {
        clearPing();
        wsRef.current = null;
        startPolling();
        if (!cancelled && getItem(STORAGE_KEYS.TOKEN)) {
          scheduleReconnect();
        }
      };

      pingInterval = window.setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) ws.send("ping");
      }, 25000);
    };

    loadNotifs();
    openSocket();

    const onVisible = () => {
      if (document.visibilityState !== "visible" || !getItem(STORAGE_KEYS.TOKEN)) return;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      backoffMs = 2000;
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
        openSocket();
      } else {
        loadNotifsRef.current();
      }
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      teardownWs();
      stopPolling();
    };
  }, [user, startPolling, stopPolling]);

  const openNotifPanel = () => {
    const next = !notifOpen;
    setNotifOpen(next);
    if (next) { setOrgOpen(false); setProfileOpen(false); loadNotifs(); }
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

  const handleNotificationActivate = async (n, { closePanel = true } = {}) => {
    if (!n) return;
    if (n.id && !n.read) {
      try {
        await markNotificationRead(n.id);
        setNotifications((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
        setUnreadCount((c) => Math.max(0, c - 1));
      } catch {
        /* ignore */
      }
    }
    if (closePanel) setNotifOpen(false);
    setToastNotif(null);
    const dest = getNotificationDestination(n);
    if (dest) goToNotificationDestination(navigate, dest);
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsRead();
      setUnreadCount(0);
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch {}
  };

  const handleClearAll = async () => {
    try {
      await clearAllNotifications();
      setNotifications([]);
      setUnreadCount(0);
    } catch {}
  };

  const displayName = user?.full_name ?? user?.name ?? user?.email ?? "User";
  const displayRole = user?.role ?? "Member";

  const handleLogout = () => {
    logout();
    navigate("/");
  };

  const handleSearchSelect = (item) => {
    navigate(item.url);
    setSearchOpen(false);
    setSearchQuery("");
  };

  const handleSearchSubmit = (e) => {
    e?.preventDefault();
    const q = searchQuery?.trim();
    if (!q) {
      setSearchOpen(false);
      return;
    }
    // If we have a bid result, go to bids with filter; else go to first result or bids
    const r = searchResults;
    if (r?.bids?.length) {
      navigate(`/bids?q=${encodeURIComponent(q)}`);
    } else if (r?.quick_links?.length) {
      navigate(r.quick_links[0].url);
    } else {
      navigate(`/bids?q=${encodeURIComponent(q)}`);
    }
    setSearchOpen(false);
  };

  return (
    <>
      {/* Notification toast */}
      {toastNotif && (
        <div
          role="alert"
          className="fixed top-20 right-6 z-[100] max-w-sm bg-white rounded-lg shadow-lg border border-gray-200 p-4 flex items-start gap-3 ring-2 ring-primary-500/20 cursor-pointer hover:shadow-xl transition-shadow"
          onClick={() => {
            void handleNotificationActivate(toastNotif, { closePanel: false });
          }}
        >
          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
            toastNotif.type === "success" ? "bg-emerald-100 text-emerald-600" :
            toastNotif.type === "alert" ? "bg-red-100 text-red-600" :
            toastNotif.type === "warning" ? "bg-amber-100 text-amber-600" :
            "bg-primary-100 text-primary-600"
          }`}>
            <Bell className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-medium text-gray-900 truncate">{toastNotif.title}</p>
            {toastNotif.body && (
              <p className="text-sm text-gray-600 mt-0.5 line-clamp-2">{toastNotif.body}</p>
            )}
            {getNotificationDestination(toastNotif) && (
              <p className="text-xs text-primary-600 font-medium mt-1.5">Click to open</p>
            )}
          </div>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); setToastNotif(null); }}
            className="shrink-0 text-gray-400 hover:text-gray-600 text-lg leading-none"
            aria-label="Dismiss"
          >
            ×
          </button>
        </div>
      )}

      <header className="relative z-40 h-16 bg-white flex items-center justify-between px-6 border-b border-gray-200 shrink-0 shadow-sm">
        <div className="flex items-center gap-8 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => navigate("/dashboard")}
            className="flex items-center gap-2 shrink-0"
          >
            <img src="/gem-logo.png" alt="GeM" className="h-9 w-auto object-contain" />
            <div className="text-left">
              <span className="block text-[#0D47A1] font-bold text-lg leading-tight">GeM</span>
              <span className="block text-[#9E9E9E] text-xs font-normal">Bid Automation</span>
            </div>
          </button>

          <div ref={searchContainerRef} className="flex-1 max-w-md relative">
            <form onSubmit={handleSearchSubmit}>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9E9E9E]" />
                <input
                  type="search"
                  placeholder="Search bids, responses, organizations…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onFocus={() => setSearchOpen(true)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") setSearchOpen(false);
                  }}
                  className="w-full rounded-lg pl-10 pr-4 py-2.5 text-sm bg-[#F5F5F5] border border-[#E0E0E0] text-[#212121] placeholder:text-[#9E9E9E] focus:outline-none focus:ring-2 focus:ring-[#2196F3]/30 focus:border-[#2196F3]"
                />
              </div>
            </form>
            {searchOpen && (
              <div className="absolute left-0 right-0 top-full mt-1 bg-white rounded-lg shadow-lg border border-gray-200 py-2 z-50 max-h-[400px] overflow-y-auto">
                {!searchQuery?.trim() ? (
                  <p className="px-4 py-3 text-sm text-gray-500">Type to search bids, responses, organizations, templates…</p>
                ) : searchLoading ? (
                  <p className="px-4 py-3 text-sm text-gray-500">Searching…</p>
                ) : searchResults ? (
                  <>
                    {[
                      { key: "quick_links", label: "Quick links", icon: ExternalLink, items: searchResults.quick_links },
                      { key: "bids", label: "Bids", icon: FileText, items: searchResults.bids },
                      { key: "responses", label: "Responses", icon: Send, items: searchResults.responses },
                      { key: "organizations", label: "Organizations", icon: Building2, items: searchResults.organizations },
                      { key: "templates", label: "Templates", icon: FileStack, items: searchResults.templates },
                    ].map(({ key, label, icon: Icon, items }) =>
                      items?.length ? (
                        <div key={key} className="mb-2 last:mb-0">
                          <p className="px-4 py-1.5 text-xs font-medium text-gray-500 uppercase tracking-wide">{label}</p>
                          {items.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => handleSearchSelect(item)}
                              className="w-full flex items-center gap-3 px-4 py-2 text-left text-sm hover:bg-gray-50"
                            >
                              <Icon className="h-4 w-4 text-gray-400 shrink-0" />
                              <div className="min-w-0 flex-1">
                                <p className="font-medium text-gray-900 truncate">{item.title}</p>
                                {item.subtitle && (
                                  <p className="text-xs text-gray-500 truncate">{item.subtitle}</p>
                                )}
                              </div>
                            </button>
                          ))}
                        </div>
                      ) : null
                    )}
                    {[
                      ...(searchResults.quick_links || []),
                      ...(searchResults.bids || []),
                      ...(searchResults.responses || []),
                      ...(searchResults.organizations || []),
                      ...(searchResults.templates || []),
                    ].length === 0 && (
                      <p className="px-4 py-3 text-sm text-gray-500">No results. Try different keywords.</p>
                    )}
                  </>
                ) : null}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-4 shrink-0">
          {/* Organization selector */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
              setOrgOpen((o) => !o);
              if (!orgOpen) { setNotifOpen(false); setProfileOpen(false); }
            }}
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
                  className="fixed inset-0 z-40"
                  aria-hidden
                  onClick={() => setOrgOpen(false)}
                />
                <div className="absolute right-0 top-full mt-1 w-56 bg-white rounded-lg shadow-lg border border-gray-200 py-1 z-50">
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
                <span className="absolute -top-0.5 -right-0.5 h-4 min-w-[1rem] px-1 flex items-center justify-center text-[10px] font-medium bg-[#F44336] text-white rounded-full">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </button>
            {notifOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  aria-hidden
                  onClick={() => setNotifOpen(false)}
                />
                <div className="absolute right-0 top-full mt-1 w-80 max-h-[320px] overflow-hidden bg-white rounded-lg shadow-lg border border-gray-200 z-50 flex flex-col">
                  <div className="flex items-center justify-between gap-2 px-4 py-2 border-b border-gray-100 flex-wrap">
                    <span className="font-medium text-gray-900">Notifications</span>
                    <div className="flex items-center gap-2">
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={handleMarkAllRead}
                          className="text-xs text-primary-600 hover:text-primary-700"
                        >
                          Mark all reviewed
                        </button>
                      )}
                      {notifications.length > 0 && (
                        <button
                          type="button"
                          onClick={handleClearAll}
                          className="text-xs text-gray-500 hover:text-red-600"
                        >
                          Clear all
                        </button>
                      )}
                    </div>
                  </div>
                  <ul className="overflow-y-auto flex-1">
                    {notifications.length === 0 ? (
                      <li className="px-4 py-6 text-sm text-gray-500 text-center">
                        No notifications
                      </li>
                    ) : (
                      notifications.map((n) => {
                        const typeColors = {
                          info: "bg-blue-500",
                          success: "bg-emerald-500",
                          warning: "bg-amber-500",
                          alert: "bg-red-500",
                        };
                        const badgeColor = typeColors[n.type] ?? typeColors.info;
                        return (
                          <li
                            key={n.id}
                            onClick={() => void handleNotificationActivate(n)}
                            className={`px-4 py-3 border-b border-gray-50 last:border-0 hover:bg-gray-50 transition-colors ${
                              !n.read ? "bg-primary-50/50" : ""
                            } cursor-pointer`}
                          >
                            <div className="flex justify-between gap-2">
                              <div className="min-w-0 flex-1 flex gap-2">
                                <span
                                  className={`shrink-0 mt-1.5 h-2 w-2 rounded-full ${badgeColor}`}
                                  title={n.type}
                                  aria-hidden
                                />
                                <div className="min-w-0 flex-1">
                                  <p className="text-sm font-medium text-gray-900 truncate">{n.title}</p>
                                  {n.body && (
                                    <p className="text-xs text-gray-600 mt-0.5 line-clamp-2">{n.body}</p>
                                  )}
                                  {n.created_at && (
                                    <p className="text-xs text-gray-400 mt-1">
                                      {formatDate(n.created_at, { dateTime: true })}
                                    </p>
                                  )}
                                </div>
                              </div>
                              {!n.read && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleMarkRead(n.id);
                                  }}
                                  className="shrink-0 text-xs text-primary-600 hover:text-primary-700"
                                >
                                  Mark as reviewed
                                </button>
                              )}
                            </div>
                          </li>
                        );
                      })
                    )}
                  </ul>
                </div>
              </>
            )}
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => {
              setProfileOpen((p) => !p);
              if (!profileOpen) { setOrgOpen(false); setNotifOpen(false); }
            }}
              className="flex items-center gap-3 px-2 py-1.5 rounded-lg hover:bg-gray-100"
            >
              <img
                src={getAvatarUrl(user?.avatar_url) ?? "/avatar.png"}
                alt=""
                className="h-9 w-9 rounded-full border border-gray-200 object-cover"
                onError={(e) => { e.target.src = "/avatar.png"; }}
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
                  className="fixed inset-0 z-40"
                  aria-hidden
                  onClick={() => setProfileOpen(false)}
                />
                <div className="absolute right-0 top-full mt-1 w-56 bg-white rounded-lg shadow-lg border border-gray-200 py-1 z-50">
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
                    onClick={() => {
                      navigate("/tender-documents");
                      setProfileOpen(false);
                    }}
                    className="w-full flex items-center gap-2 text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                  >
                    <FolderOpen className="h-4 w-4 text-gray-500 shrink-0" />
                    Tender documents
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

      <div className="h-1 bg-[#2196F3] shrink-0" />
    </>
  );
}
