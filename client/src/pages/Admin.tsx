import { useCallback, useEffect, useRef, useState } from "react";
import { getAllBookings, Booking } from "@/services/bookingService";
import { api } from "@/services/api";
import Loader from "@/components/Loader";
import {
  TicketCheck,
  CheckCircle,
  AlertCircle,
  RefreshCw,
  Users as UsersIcon,
  ShieldAlert,
  ShieldCheck,
  Ban,
  Unlock,
  MousePointerClick,
} from "lucide-react";

const Admin = () => {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [adminUsers, setAdminUsers] = useState<any[]>([]);
  const [bannedUsers, setBannedUsers] = useState<any[]>([]);
  const [detectionLogs, setDetectionLogs] = useState<any[]>([]);
  const [detectionEnabled, setDetectionEnabled] = useState<boolean>(true);
  const [detectionUpdatedBy, setDetectionUpdatedBy] = useState<string>("system");
  const [togglingDetection, setTogglingDetection] = useState<boolean>(false);
  const [actionUserId, setActionUserId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const refreshInFlightRef = useRef(false);
  const actionInFlightRef = useRef(false);
  const [tab, setTab] = useState<"detection" | "bookings" | "users">("detection");
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const loadDetectionAndUsers = useCallback(async (forceApply = false) => {
    try {
      const detStatus = await api.getAdminDetectionStatus();
      // Ignore stale background poll responses if an admin action started while this request was in flight
      if (!forceApply && actionInFlightRef.current) return;
      const usersList = Array.isArray(detStatus.users)
        ? detStatus.users
        : await api.getAdminUsers().catch(() => null);
      if (!forceApply && actionInFlightRef.current) return;

      const nextEnabled = Boolean(detStatus.enabled);
      const nextUpdatedBy = detStatus.updatedBy || "system";
      const nextBanned = Array.isArray(detStatus.bannedUsers) ? detStatus.bannedUsers : [];
      const nextLogs = Array.isArray(detStatus.logs) ? detStatus.logs : [];

      setDetectionEnabled((prev) => (prev === nextEnabled ? prev : nextEnabled));
      setDetectionUpdatedBy((prev) => (prev === nextUpdatedBy ? prev : nextUpdatedBy));
      setBannedUsers((prev) =>
        JSON.stringify(prev) === JSON.stringify(nextBanned) ? prev : nextBanned
      );
      setDetectionLogs((prev) =>
        JSON.stringify(prev) === JSON.stringify(nextLogs) ? prev : nextLogs
      );
      if (Array.isArray(usersList)) {
        setAdminUsers((prev) =>
          JSON.stringify(prev) === JSON.stringify(usersList) ? prev : usersList
        );
      }
      setLastUpdated(new Date());
    } catch (err) {
      console.warn("Could not load detection status / users:", err);
    }
  }, []);

  const refreshLiveData = useCallback(async (manual = false) => {
    if (refreshInFlightRef.current || (!manual && actionInFlightRef.current)) return;
    refreshInFlightRef.current = true;
    if (manual) setIsRefreshing(true);
    try {
      const [b] = await Promise.all([
        getAllBookings().catch(() => null),
        loadDetectionAndUsers(manual),
      ]);
      if (b && (manual || !actionInFlightRef.current)) {
        setBookings((prev) => (JSON.stringify(prev) === JSON.stringify(b) ? prev : b));
      }
    } finally {
      refreshInFlightRef.current = false;
      if (manual) setIsRefreshing(false);
    }
  }, [loadDetectionAndUsers]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [b] = await Promise.all([
        getAllBookings().catch(() => []),
        loadDetectionAndUsers(true),
      ]);
      setBookings(b);
      setLastUpdated(new Date());
    } catch (error) {
      console.error("Error loading admin data:", error);
      showMessage("error", "Failed to load data. Please refresh.");
    } finally {
      setLoading(false);
    }
  }, [loadDetectionAndUsers]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Auto-refresh Admin Dashboard every 2 seconds while tab is visible + on tab focus
  useEffect(() => {
    const handleFocusOrVisible = () => {
      if (document.visibilityState === "visible") {
        refreshLiveData(false);
      }
    };

    window.addEventListener("focus", handleFocusOrVisible);
    document.addEventListener("visibilitychange", handleFocusOrVisible);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        refreshLiveData(false);
      }
    }, 2000);

    return () => {
      window.removeEventListener("focus", handleFocusOrVisible);
      document.removeEventListener("visibilitychange", handleFocusOrVisible);
      window.clearInterval(intervalId);
    };
  }, [refreshLiveData]);

  // Show message with auto-dismiss
  const showMessage = (type: "success" | "error", text: string) => {
    setMessage({ type, text });
    setTimeout(() => setMessage(null), 4000);
  };

  // ============ DETECTION SYSTEM CONTROLS ============
  const handleToggleDetection = async (enable: boolean) => {
    actionInFlightRef.current = true;
    setTogglingDetection(true);
    try {
      const res = await api.toggleAdminDetection(enable);
      setDetectionEnabled(Boolean(res.enabled));
      setDetectionUpdatedBy(res.updatedBy || "admin");
      showMessage(
        "success",
        res.enabled
          ? "Detection System ENABLED — automated script/mouse-click detection is active."
          : "Detection System DISABLED — users can book without automated bot blocking."
      );
      await loadDetectionAndUsers(true);
    } catch (error: any) {
      showMessage("error", error?.message || "Failed to update detection system state.");
    } finally {
      setTogglingDetection(false);
      actionInFlightRef.current = false;
    }
  };

  const handleUnbanUser = async (userId: number, username: string) => {
    actionInFlightRef.current = true;
    setActionUserId(userId);
    try {
      await api.unbanAdminUser(userId, username);
      showMessage("success", `User "${username}" has been unbanned and granted direct access.`);
      await loadDetectionAndUsers(true);
    } catch (error: any) {
      showMessage("error", error?.message || "Failed to unban user.");
    } finally {
      setActionUserId(null);
      actionInFlightRef.current = false;
    }
  };

  const handleBanUser = async (userId: number, username: string) => {
    if (!confirm(`Ban user "${username}" from accessing and booking on RailSecurix?`)) return;
    actionInFlightRef.current = true;
    setActionUserId(userId);
    try {
      await api.banAdminUser(userId, "Manually banned by administrator");
      showMessage("success", `User "${username}" has been banned.`);
      await loadDetectionAndUsers(true);
    } catch (error: any) {
      showMessage("error", error?.message || "Failed to ban user.");
    } finally {
      setActionUserId(null);
      actionInFlightRef.current = false;
    }
  };

  if (loading) return <Loader />;

  return (
    <div className="container mx-auto max-w-5xl animate-fade-in px-4 py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Admin Panel</h1>
          <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-2 mt-0.5">
            <span>RailSecurix Operations &amp; Behavioral Bot Detection Control Center</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Auto-sync{lastUpdated ? ` · ${lastUpdated.toLocaleTimeString()}` : ""}
            </span>
            <button
              type="button"
              onClick={() => refreshLiveData(true)}
              disabled={isRefreshing}
              title="Sync now"
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted-foreground hover:text-foreground transition disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3 w-3 ${isRefreshing ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-xl border bg-card px-3.5 py-2 shadow-sm">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${
              detectionEnabled
                ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                : "bg-amber-500/15 text-amber-600 dark:text-amber-400"
            }`}
          >
            {detectionEnabled ? <ShieldCheck className="h-3.5 w-3.5" /> : <ShieldAlert className="h-3.5 w-3.5" />}
            Detection: {detectionEnabled ? "ENABLED" : "DISABLED"}
          </span>
          <button
            onClick={() => handleToggleDetection(true)}
            disabled={togglingDetection || detectionEnabled}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              detectionEnabled
                ? "bg-emerald-600 text-white opacity-90 cursor-default"
                : "bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
            }`}
          >
            Enable Detection
          </button>
          <button
            onClick={() => handleToggleDetection(false)}
            disabled={togglingDetection || !detectionEnabled}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              !detectionEnabled
                ? "bg-rose-600 text-white opacity-90 cursor-default"
                : "bg-secondary hover:bg-rose-600 hover:text-white text-secondary-foreground cursor-pointer"
            }`}
          >
            Disable Detection
          </button>
        </div>
      </div>

      {/* Message Alert */}
      {message && (
        <div
          className={`mb-4 flex items-center gap-2 rounded-lg p-4 ${
            message.type === "success"
              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
              : "bg-destructive/10 text-destructive"
          }`}
        >
          {message.type === "success" ? (
            <CheckCircle className="h-5 w-5" />
          ) : (
            <AlertCircle className="h-5 w-5" />
          )}
          <span className="text-sm font-medium">{message.text}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="mb-6 flex gap-2 flex-wrap">
        <button
          onClick={() => {
            setTab("detection");
            loadDetectionAndUsers(true);
          }}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition flex items-center gap-2 ${
            tab === "detection"
              ? "bg-primary text-primary-foreground"
              : "bg-secondary text-secondary-foreground"
          }`}
        >
          <ShieldAlert className="h-4 w-4" /> Detection System
          {bannedUsers.length > 0 && (
            <span className="rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
              {bannedUsers.length}
            </span>
          )}
        </button>
        <button
          onClick={() => {
            setTab("bookings");
            getAllBookings().then(setBookings).catch(() => {});
          }}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition flex items-center gap-2 ${
            tab === "bookings"
              ? "bg-primary text-primary-foreground"
              : "bg-secondary text-secondary-foreground"
          }`}
        >
          <TicketCheck className="h-4 w-4" /> Bookings
          {bookings.length > 0 && (
            <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
              {bookings.length}
            </span>
          )}
        </button>
        <button
          onClick={() => {
            setTab("users");
            loadDetectionAndUsers(true);
          }}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition flex items-center gap-2 ${
            tab === "users"
              ? "bg-primary text-primary-foreground"
              : "bg-secondary text-secondary-foreground"
          }`}
        >
          <UsersIcon className="h-4 w-4" /> Users
        </button>
      </div>

      {/* DETECTION SYSTEM TAB */}
      {tab === "detection" && (
        <div className="space-y-6">
          {/* Control Panel + Summary Cards */}
          <div className="grid gap-4 md:grid-cols-4">
            <div className="rounded-xl border bg-card p-5 md:col-span-2 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-bold text-base flex items-center gap-2">
                    <MousePointerClick className="h-5 w-5 text-primary" />
                    Mouse-Click &amp; Script Detection System
                  </h2>
                  <p className="text-xs text-muted-foreground mt-1">
                    Analyzes mouse click trajectories, zero-approach pointer jumps, press-release timing, and interaction cadence. Last updated by <strong>{detectionUpdatedBy}</strong>.
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${
                    detectionEnabled
                      ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                      : "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                  }`}
                >
                  {detectionEnabled ? "ACTIVE" : "DISABLED"}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  onClick={() => handleToggleDetection(true)}
                  disabled={togglingDetection || detectionEnabled}
                  className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition ${
                    detectionEnabled
                      ? "bg-emerald-600 text-white ring-2 ring-emerald-500/30 cursor-default"
                      : "bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                  }`}
                >
                  <ShieldCheck className="h-4 w-4" /> Enable Detection System
                </button>
                <button
                  onClick={() => handleToggleDetection(false)}
                  disabled={togglingDetection || !detectionEnabled}
                  className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition ${
                    !detectionEnabled
                      ? "bg-rose-600 text-white ring-2 ring-rose-500/30 cursor-default"
                      : "bg-secondary hover:bg-rose-600 hover:text-white text-secondary-foreground cursor-pointer"
                  }`}
                >
                  <Ban className="h-4 w-4" /> Disable Detection System
                </button>
                <button
                  onClick={() => refreshLiveData(true)}
                  className="ml-auto flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium hover:bg-secondary transition cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Refresh
                </button>
              </div>
            </div>

            <div className="rounded-xl border bg-card p-5">
              <p className="text-xs font-semibold uppercase text-muted-foreground">Banned / Blocked Users</p>
              <p className="mt-2 text-3xl font-bold text-rose-600">{bannedUsers.length}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Held until admin unbans
              </p>
            </div>

            <div className="rounded-xl border bg-card p-5">
              <p className="text-xs font-semibold uppercase text-muted-foreground">Allowed Users (Direct Access)</p>
              <p className="mt-2 text-3xl font-bold text-emerald-600">
                {adminUsers.filter(u => !u.isBanned && u.role !== "admin").length}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Normal travelers active
              </p>
            </div>
          </div>

          {/* Blocked / Banned Accounts Section */}
          <div className="rounded-xl border bg-card p-6">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base flex items-center gap-2 text-rose-600 dark:text-rose-400">
                  <Ban className="h-5 w-5" />
                  Blocked &amp; Banned Users ({bannedUsers.length})
                </h3>
                <p className="text-xs text-muted-foreground">
                  Accounts detected using automated scripts or extensions are banned here. Admin decides whether to unban or keep banned.
                </p>
              </div>
            </div>

            {bannedUsers.length === 0 ? (
              <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                No users are currently banned. When the Detection System catches automated script/mouse-click activity, the account will appear here.
              </div>
            ) : (
              <div className="space-y-3">
                {bannedUsers.map((u) => (
                  <div
                    key={`${u.id ?? "ban"}-${u.username}`}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50/50 dark:bg-rose-950/20 p-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm">{u.username}</span>
                        <span className="text-xs text-muted-foreground">({u.fullName || u.full_name})</span>
                        <span className="rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                          BANNED • Score {u.detectionScore || u.detection_score || 90}/100
                        </span>
                      </div>
                      <p className="text-xs text-rose-700 dark:text-rose-300 font-medium">
                        Reason: {u.bannedReason || u.banned_reason || "Automated script / mouse-click anomaly detected"}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Email: {u.email} • Detected by: {u.bannedBy || u.banned_by || "Detection System"}
                        {u.bannedAt || u.banned_at ? ` • Banned at: ${u.bannedAt || u.banned_at}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="rounded-lg border border-rose-300 dark:border-rose-800 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
                        Remain Banned
                      </span>
                      <button
                        onClick={() => handleUnbanUser(u.id, u.username)}
                        disabled={actionUserId === u.id}
                        className="flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3.5 py-1.5 text-xs font-bold text-white transition cursor-pointer disabled:opacity-50"
                      >
                        <Unlock className="h-3.5 w-3.5" />
                        {actionUserId === u.id ? "Unbanning..." : "Unban User"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Direct Access Users Summary */}
          <div className="rounded-xl border bg-card p-6">
            <h3 className="font-bold text-base mb-1 flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
              <CheckCircle className="h-5 w-5" />
              Non-Bot Users with Direct Access ({adminUsers.filter(u => !u.isBanned && u.role !== "admin").length})
            </h3>
            <p className="text-xs text-muted-foreground mb-4">
              Registered traveler accounts not flagged for automation continue booking normally.
            </p>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {adminUsers.filter(u => !u.isBanned && u.role !== "admin").length === 0 ? (
                <p className="text-sm text-muted-foreground">No active traveler accounts found.</p>
              ) : (
                adminUsers
                  .filter(u => !u.isBanned && u.role !== "admin")
                  .map((u) => (
                    <div
                      key={u.id}
                      className="flex items-center justify-between rounded-lg border bg-secondary/20 px-4 py-2.5 text-sm"
                    >
                      <div>
                        <span className="font-semibold">{u.username}</span>{" "}
                        <span className="text-xs text-muted-foreground">({u.fullName}) • {u.email}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                          Direct Access
                        </span>
                        <button
                          onClick={() => handleBanUser(u.id, u.username)}
                          disabled={actionUserId === u.id}
                          className="rounded-lg border border-rose-300 px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-600 hover:text-white transition cursor-pointer"
                        >
                          Ban
                        </button>
                      </div>
                    </div>
                  ))
              )}
            </div>
          </div>

          {/* Recent Detection & Admin Action Logs */}
          <div className="rounded-xl border bg-card p-6">
            <h3 className="font-bold text-base mb-3">Detection &amp; Enforcement Audit Log</h3>
            {detectionLogs.length === 0 ? (
              <p className="text-sm text-muted-foreground">No detection events recorded yet.</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {detectionLogs.map((log, idx) => (
                  <div
                    key={`${log.id ?? idx}-${log.created_at ?? idx}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-secondary/30 px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <span
                        className={`inline-block rounded px-2 py-0.5 font-bold mr-2 ${
                          log.verdict === "BOT_DETECTED_BANNED"
                            ? "bg-rose-600 text-white"
                            : log.verdict === "UNBANNED_BY_ADMIN"
                            ? "bg-emerald-600 text-white"
                            : "bg-slate-600 text-white"
                        }`}
                      >
                        {log.verdict}
                      </span>
                      <span className="font-bold">{log.username || "system"}</span>
                      {log.risk_score > 0 && (
                        <span className="ml-2 text-rose-600 font-semibold">Risk: {log.risk_score}/100</span>
                      )}
                      <p className="text-muted-foreground mt-1">{log.reason}</p>
                    </div>
                    <span className="text-[11px] text-muted-foreground">{log.created_at}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* BOOKINGS TAB */}
      {tab === "bookings" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-bold text-base flex items-center gap-2">
                <TicketCheck className="h-5 w-5 text-primary" />
                Live Verified Bookings ({bookings.length})
              </h2>
              <p className="text-xs text-muted-foreground">
                Every completed manual ticket booking appears here automatically with full traveler, route, train, and fare details.
              </p>
            </div>
            <button
              onClick={() => getAllBookings().then(setBookings).catch(() => {})}
              className="flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium hover:bg-secondary transition cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh Bookings
            </button>
          </div>

          {bookings.length === 0 ? (
            <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
              No bookings recorded yet. Completed manual ticket reservations will appear here automatically.
            </div>
          ) : (
            bookings.map((b) => {
              const statusUpper = String(b.bookingStatus || "confirmed").toUpperCase();
              const isConfirmed = statusUpper.includes("CONFIRMED") || statusUpper.includes("CNF");
              const isWaitlist = statusUpper.includes("WAIT") || statusUpper.includes("WL");
              const paxList = Array.isArray(b.passengers) ? b.passengers : [];

              return (
                <div
                  key={b.id}
                  className="rounded-xl border bg-card p-5 space-y-4 shadow-sm"
                >
                  {/* Top Header: Booked By + PNR + Status + Fare */}
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-base">
                          {b.bookedByName || b.passengerName}
                        </span>
                        {b.bookedByUsername && (
                          <span className="rounded bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                            @{b.bookedByUsername}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                          <ShieldCheck className="h-3 w-3" /> Manual / Human
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        PNR: <strong className="text-foreground font-mono">{b.PNR}</strong>
                        {b.bookingRef ? ` • Ref: ${b.bookingRef}` : ""}
                        {b.createdAt ? ` • Booked: ${new Date(b.createdAt).toLocaleString()}` : ""}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      {typeof b.totalAmount === "number" && b.totalAmount > 0 && (
                        <div className="text-right">
                          <p className="text-[10px] uppercase font-semibold text-muted-foreground">Total Fare</p>
                          <p className="text-base font-extrabold text-primary">₹{b.totalAmount.toLocaleString("en-IN")}</p>
                        </div>
                      )}
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${
                          isConfirmed
                            ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                            : isWaitlist
                            ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                            : "bg-destructive/10 text-destructive"
                        }`}
                      >
                        {statusUpper}
                      </span>
                    </div>
                  </div>

                  {/* Journey & Train Details Grid */}
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
                    <div className="rounded-lg bg-secondary/30 p-3">
                      <p className="text-[10px] font-semibold uppercase text-muted-foreground">Train</p>
                      <p className="mt-0.5 font-bold text-sm text-foreground">
                        {b.trainName || `Train #${b.trainNumber}`}
                      </p>
                      <p className="text-muted-foreground">#{b.trainNumber}</p>
                    </div>

                    <div className="rounded-lg bg-secondary/30 p-3">
                      <p className="text-[10px] font-semibold uppercase text-muted-foreground">Route (Source → Destination)</p>
                      <p className="mt-0.5 font-bold text-foreground">
                        {b.source || "N/A"} → {b.destination || "N/A"}
                      </p>
                      {(b.departureTime || b.arrivalTime) && (
                        <p className="text-muted-foreground">
                          {b.departureTime || "--:--"} → {b.arrivalTime || "--:--"}
                        </p>
                      )}
                    </div>

                    <div className="rounded-lg bg-secondary/30 p-3">
                      <p className="text-[10px] font-semibold uppercase text-muted-foreground">Journey Date &amp; Class</p>
                      <p className="mt-0.5 font-bold text-foreground">{b.travelDate}</p>
                      <p className="text-muted-foreground">
                        Class: <strong>{b.travelClass || b.coach}</strong> • Quota: <strong>{b.quota || "GN"}</strong>
                      </p>
                    </div>

                    <div className="rounded-lg bg-secondary/30 p-3">
                      <p className="text-[10px] font-semibold uppercase text-muted-foreground">Contact Details</p>
                      <p className="mt-0.5 font-medium text-foreground truncate">
                        {b.contactEmail || b.bookedByEmail || "N/A"}
                      </p>
                      <p className="text-muted-foreground">
                        Mobile: {b.contactMobile || "N/A"}
                      </p>
                    </div>
                  </div>

                  {/* Passengers Roster */}
                  <div className="rounded-lg border bg-secondary/15 p-3">
                    <p className="text-[11px] font-bold uppercase text-muted-foreground mb-2">
                      Passengers ({paxList.length || b.passengerCount || 1})
                    </p>
                    {paxList.length > 0 ? (
                      <div className="grid gap-2 sm:grid-cols-2">
                        {paxList.map((p: any, idx: number) => (
                          <div
                            key={p.id || idx}
                            className="flex items-center justify-between rounded-md bg-background/80 border px-3 py-1.5 text-xs"
                          >
                            <div>
                              <span className="font-semibold">{p.name}</span>{" "}
                              <span className="text-muted-foreground">
                                ({p.age} yrs, {p.gender})
                              </span>
                            </div>
                            <span className="font-mono font-bold text-primary">
                              {p.seat_allocated || p.seat || b.seatNumber || "CNF"}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs">
                        <strong>{b.passengerName}</strong> • Seat/Coach: <span className="font-mono font-semibold">{b.coach}-{b.seatNumber}</span>
                      </p>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* USERS TAB */}
      {tab === "users" && (
        <div className="space-y-6">
          {/* User Statistics */}
          <div className="grid gap-4 md:grid-cols-3">
            <div className="rounded-xl border bg-card p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground mb-1">Registered Accounts</p>
                  <p className="text-3xl font-bold">{adminUsers.length}</p>
                </div>
                <UsersIcon className="h-8 w-8 text-primary opacity-20" />
              </div>
            </div>
            <div className="rounded-xl border bg-card p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground mb-1">Direct Access Users</p>
                  <p className="text-3xl font-bold text-emerald-600">
                    {adminUsers.filter(u => !u.isBanned).length}
                  </p>
                </div>
                <CheckCircle className="h-8 w-8 text-green-500 opacity-20" />
              </div>
            </div>
            <div className="rounded-xl border bg-card p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground mb-1">Banned Accounts</p>
                  <p className="text-3xl font-bold text-rose-600">
                    {adminUsers.filter(u => u.isBanned).length}
                  </p>
                </div>
                <Ban className="h-8 w-8 text-rose-500 opacity-20" />
              </div>
            </div>
          </div>

          {/* Registered Users List */}
          <div className="rounded-xl border bg-card p-6">
            <h3 className="font-bold mb-4">Registered Users &amp; Access Status</h3>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {adminUsers.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4">No registered users found</p>
              ) : (
                adminUsers.map((u) => (
                  <div
                    key={`${u.id ?? "usr"}-${u.username}`}
                    className={`flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg text-sm border ${
                      u.isBanned
                        ? "bg-rose-50/60 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900"
                        : "bg-secondary/20 border-transparent"
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-bold">{u.username}</p>
                        <span className="text-xs text-muted-foreground">({u.fullName})</span>
                        <span className="rounded bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase text-primary">
                          {u.role}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {u.email} • {u.totalBookings ?? 0} booking{(u.totalBookings ?? 0) !== 1 ? "s" : ""}
                      </p>
                      {u.isBanned && u.bannedReason && (
                        <p className="text-xs text-rose-600 dark:text-rose-400 mt-1 font-medium">
                          Banned: {u.bannedReason}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {u.isBanned ? (
                        <>
                          <span className="rounded-full bg-rose-600 px-2.5 py-1 text-xs font-bold text-white">
                            Banned
                          </span>
                          <button
                            onClick={() => handleUnbanUser(u.id, u.username)}
                            disabled={actionUserId === u.id}
                            className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1 text-xs font-bold text-white transition cursor-pointer"
                          >
                            {actionUserId === u.id ? "..." : "Unban"}
                          </button>
                        </>
                      ) : (
                        <>
                          <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                            Direct Access
                          </span>
                          {u.role !== "admin" && (
                            <button
                              onClick={() => handleBanUser(u.id, u.username)}
                              disabled={actionUserId === u.id}
                              className="rounded-lg border border-rose-300 px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-600 hover:text-white transition cursor-pointer"
                            >
                              Ban
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Admin;
