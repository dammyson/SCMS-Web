import { useSyncExternalStore } from "react";

export function useOnline(): boolean {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener("online", cb);
      window.addEventListener("offline", cb);
      window.addEventListener("sm-mock-offline", cb);
      return () => {
        window.removeEventListener("online", cb);
        window.removeEventListener("offline", cb);
        window.removeEventListener("sm-mock-offline", cb);
      };
    },
    () => navigator.onLine && !(window as unknown as { __mockOffline?: boolean }).__mockOffline,
    () => true,
  );
}
