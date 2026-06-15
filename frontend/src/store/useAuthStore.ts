import { onAuthStateChanged, type User } from "firebase/auth";
import { create } from "zustand";

import { auth } from "../lib/firebase";

interface AuthState {
  user: User | null;
  idToken: string | null;
  isRegistered: boolean;
  isStaff: boolean;
  loading: boolean;
  registrationLoading: boolean;
  setUser: (user: User | null, token: string | null) => void;
  setRegistered: (value: boolean) => void;
  setIsStaff: (value: boolean) => void;
  setLoading: (value: boolean) => void;
  setRegistrationLoading: (value: boolean) => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  idToken: null,
  isRegistered: false,
  isStaff: false,
  loading: true,
  registrationLoading: true,
  setUser: (user, idToken) => set({ user, idToken }),
  setRegistered: (value) => set({ isRegistered: value }),
  setIsStaff: (value) => set({ isStaff: value }),
  setLoading: (value) => set({ loading: value }),
  setRegistrationLoading: (value) => set({ registrationLoading: value }),
}));

onAuthStateChanged(auth, async (user) => {
  if (user) {
    const token = await user.getIdToken();
    useAuthStore.getState().setUser(user, token);
    useAuthStore.getState().setRegistrationLoading(true);
  } else {
    useAuthStore.getState().setUser(null, null);
    useAuthStore.getState().setRegistered(false);
    useAuthStore.getState().setIsStaff(false);
    useAuthStore.getState().setRegistrationLoading(false);
  }
  useAuthStore.getState().setLoading(false);
});
