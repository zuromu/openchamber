import { create } from 'zustand';

type MobileRowMenuState = {
  openKey: string | null;
  open: (key: string) => void;
  close: (key: string) => void;
};

// Only one row menu may be open at a time; opening another row replaces it.
export const useMobileRowMenuStore = create<MobileRowMenuState>()((set) => ({
  openKey: null,
  open: (key) => set({ openKey: key }),
  close: (key) => set((state) => (state.openKey === key ? { openKey: null } : state)),
}));
