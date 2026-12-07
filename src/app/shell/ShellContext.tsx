import { createContext, useContext } from "react";

export interface ShellApi {
  openPalette: () => void;
  openPause: () => void;
  openResume: () => void;
  openNavDrawer: () => void;
}

export const ShellContext = createContext<ShellApi>({
  openPalette: () => undefined,
  openPause: () => undefined,
  openResume: () => undefined,
  openNavDrawer: () => undefined,
});
export const useShell = () => useContext(ShellContext);
