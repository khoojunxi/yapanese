"use client";

// Trips the user made, saved on this device only (no login). SPEC.md: Zustand + localStorage.

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Trip } from "./types";

const MAX_TRIPS = 10;

interface TripStore {
  trips: Record<string, Trip>;
  save: (trip: Trip) => void;
  remove: (id: string) => void;
}

export const useTrips = create<TripStore>()(
  persist(
    (set) => ({
      trips: {},
      save: (trip) =>
        set((s) => {
          const trips = { ...s.trips, [trip.id]: trip };
          // Keep only the newest few so localStorage never fills up.
          const ids = Object.values(trips)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
            .map((t) => t.id);
          for (const old of ids.slice(MAX_TRIPS)) delete trips[old];
          return { trips };
        }),
      remove: (id) =>
        set((s) => {
          const trips = { ...s.trips };
          delete trips[id];
          return { trips };
        }),
    }),
    {
      name: "yapanese:trips",
      version: 1,
      // If storage is blocked (private mode), fall back to memory instead of crashing.
      storage: createJSONStorage(() => {
        try {
          const probe = "yapanese:probe";
          localStorage.setItem(probe, "1");
          localStorage.removeItem(probe);
          return localStorage;
        } catch {
          const mem = new Map<string, string>();
          return {
            getItem: (k: string) => mem.get(k) ?? null,
            setItem: (k: string, v: string) => void mem.set(k, v),
            removeItem: (k: string) => void mem.delete(k),
          };
        }
      }),
    }
  )
);
