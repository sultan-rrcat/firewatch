import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { Bell, Flame, Info, CheckCircle2 } from "lucide-react";
import { Button } from "./ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "./ui/popover";
import { ScrollArea } from "./ui/scroll-area";
import { BACKEND_API } from "../config";
import type { Incident } from "../types/incident";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

type NotificationItem = {
  id: string;
  title: string;
  message: string;
  time: string;
  isUnread: boolean;
  type: "alert" | "info" | "resolved";
  rawStatus: string;
};

function formatRelativeTime(dateString: string) {
  const date = new Date(dateString);
  const now = new Date();
  const diff = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (diff < 60) return "Just now";
  if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} hr ago`;
  return `${Math.floor(diff / 86400)} d ago`;
}

function mapIncidentToNotification(
  incident: Incident,
  isUnread: boolean
): NotificationItem {
  let type: NotificationItem["type"] = "info";
  let title = "System Alert";

  if (incident.status === "clear") {
    type = "resolved";
    title = "Alarm Cleared";
  } else if (
    incident.status === "escalated" ||
    incident.status === "confirmed"
  ) {
    type = "alert";
    title =
      incident.status.charAt(0).toUpperCase() +
      incident.status.slice(1) +
      " Detection";
  } else {
    type = "info";
    title = "Suspicious Activity";
  }

  const detectionsList =
    incident.detections?.length
      ? incident.detections.join(", ")
      : "activity";

  return {
    id: incident.id,
    title,
    message: `Camera ${incident.camera_id} detected ${detectionsList}.`,
    time: formatRelativeTime(incident.started_at),
    isUnread,
    type,
    rawStatus: incident.status,
  };
}

function useReadIds() {
  const [readIds, setReadIds] = useState<Set<string>>(() => {
    const saved = localStorage.getItem("readNotifications");
    return saved ? new Set(JSON.parse(saved)) : new Set();
  });

  const markAsRead = useCallback((ids: string[]) => {
    setReadIds(prev => {
      const next = new Set(prev);
      ids.forEach(id => next.add(id));
      localStorage.setItem(
        "readNotifications",
        JSON.stringify(Array.from(next))
      );
      return next;
    });
  }, []);

  return { readIds, markAsRead };
}

export function NotificationMenu() {
  const navigate = useNavigate();
  const { token } = useAuth();

  const [isOpen, setIsOpen] = useState(false);
  const [incidents, setIncidents] = useState<Incident[]>([]);

  const { readIds, markAsRead } = useReadIds();

  const previousIncidentIds = useRef<Set<string>>(new Set());
  const isFirstFetch = useRef(true);

  useEffect(() => {
    if (
      "Notification" in window &&
      Notification.permission === "default"
    ) {
      Notification.requestPermission();
    }
  }, []);

  // UPDATED: Filter out incidents that are already in readIds
  const notifications = useMemo<NotificationItem[]>(
    () =>
      incidents
        .filter(incident => !readIds.has(incident.id))
        .map(incident => mapIncidentToNotification(incident, true)),
    [incidents, readIds]
  );

  const triggerSystemAlert = useCallback(
    (alert: NotificationItem) => {
      if (
        "Notification" in window &&
        Notification.permission === "granted"
      ) {
        const browserNotification = new Notification(alert.title, {
          body: alert.message,
          icon: "/favicon.svg",
        });

        browserNotification.onclick = () => {
          window.focus();
          navigate("/logs");
        };
      }
    },
    [navigate]
  );

  const fetchIncidents = useCallback(async () => {
    if (!token) return;

    try {
      const response = await fetch(
        `${BACKEND_API}/incidents?limit=10&offset=0`,
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (!response.ok) throw new Error("Failed to fetch incidents");

      const data: Incident[] = await response.json();

      const newCriticalIncidents = data.filter(
        incident =>
          (incident.status === "escalated" || incident.status === "confirmed") &&
          !previousIncidentIds.current.has(incident.id)
      );

      previousIncidentIds.current = new Set(data.map(i => i.id));

      if (!isFirstFetch.current) {
        newCriticalIncidents.forEach(incident => {
          triggerSystemAlert(
            mapIncidentToNotification(incident, true)
          );
        });
      } else {
        isFirstFetch.current = false;
      }

      setIncidents(data);
    } catch (error) {
      console.error("Error fetching notifications:", error);
    }
  }, [token, triggerSystemAlert]);

  useEffect(() => {
    if (!token) return;

    fetchIncidents();
    const intervalId = setInterval(fetchIncidents, 15000);
    return () => clearInterval(intervalId);
  }, [token, fetchIncidents]);

  const handleNotificationClick = useCallback(
    (notification: NotificationItem) => {
      markAsRead([notification.id]);
      setIsOpen(false);
      navigate("/logs");
    },
    [markAsRead, navigate]
  );

  const markAllAsRead = useCallback(() => {
    markAsRead(notifications.map(n => n.id));
  }, [markAsRead, notifications]);

  // UPDATED: Since read notifications are filtered out, unreadCount is simply the length of the array
  const unreadCount = notifications.length;

  const getIcon = (type: NotificationItem["type"]) => {
    switch (type) {
      case "alert":
        return <Flame className="h-4 w-4 text-red-500" />;
      case "resolved":
        return <CheckCircle2 className="h-4 w-4 text-emerald-500" />;
      default:
        return <Info className="h-4 w-4 text-blue-500" />;
    }
  };

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative text-zinc-500 hover:text-white hover:bg-zinc-900"
          title="Notifications"
        >
          <Bell className="h-4 w-4" />

          {unreadCount > 0 && (
            <span className="absolute top-1.5 right-1.5 flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-red-500" />
            </span>
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent
        className="w-80 p-0 border-zinc-800 bg-zinc-950 text-zinc-100"
        align="end"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800">
          <span className="text-sm font-semibold">Notifications</span>

          {unreadCount > 0 && (
            <button
              onClick={markAllAsRead}
              className="text-xs text-zinc-400 hover:text-white transition-colors"
            >
              Clear all
            </button>
          )}
        </div>

        <ScrollArea className="h-72">
          {notifications.length === 0 ? (
            <div className="p-4 text-center text-sm text-zinc-500">
              No notifications
            </div>
          ) : (
            <div className="flex flex-col">
              {notifications.map(notification => (
                <div
                  key={notification.id}
                  onClick={() => handleNotificationClick(notification)}
                  className={`flex gap-3 p-4 border-b border-zinc-800/50 last:border-0 hover:bg-zinc-900 cursor-pointer transition-colors ${
                    notification.isUnread ? "bg-zinc-900/40" : ""
                  }`}
                >
                  <div className="mt-0.5 shrink-0">
                    {getIcon(notification.type)}
                  </div>

                  <div className="flex flex-col gap-1 w-full">
                    <div className="flex justify-between items-start">
                      <p
                        className={`text-sm ${
                          notification.isUnread
                            ? "font-medium text-zinc-100"
                            : "text-zinc-400"
                        }`}
                      >
                        {notification.title}
                      </p>

                      {notification.isUnread && (
                        <span className="h-1.5 w-1.5 rounded-full bg-blue-500 mt-1.5 shrink-0" />
                      )}
                    </div>

                    <p className="text-xs text-zinc-500 line-clamp-2">
                      {notification.message}
                    </p>

                    <span className="text-[10px] text-zinc-600 mt-1">
                      {notification.time}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}