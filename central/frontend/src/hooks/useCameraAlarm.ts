// hooks/useCameraAlarm.ts
import { useEffect } from "react";
import { useCameraAlarmContext } from "../context/CameraAlarmContext";

export function useCameraAlarm(streamId: string | null, isLive: boolean, token: string | null) {
  const { getState, ensureConnected, acknowledgeAlarm } = useCameraAlarmContext();

  useEffect(() => {
    if (isLive && streamId) ensureConnected(streamId, token);
  }, [isLive, streamId, token, ensureConnected]);

  const data = streamId ? getState(streamId) : null;

  return {
    alarmState: data?.alarmState ?? "clear",
    detections: data?.detections ?? [],
    alarmLog: data?.alarmLog ?? [],
    latestImageUrl: data?.latestImageUrl ?? null,
    acknowledgeAlarm: () => streamId && acknowledgeAlarm(streamId, token),
    resetAlarmState: () => {}, // no-op; state now cleared centrally on "clear" event
  };
}