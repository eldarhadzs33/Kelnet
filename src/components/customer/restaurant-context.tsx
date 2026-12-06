"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { PublicRestaurant } from "@/server/services/menu.service";

const RestaurantContext = createContext<PublicRestaurant | null>(null);

export function RestaurantProvider({ value, children }: { value: PublicRestaurant; children: ReactNode }) {
  return <RestaurantContext.Provider value={value}>{children}</RestaurantContext.Provider>;
}

export function useRestaurant(): PublicRestaurant {
  const value = useContext(RestaurantContext);
  if (!value) throw new Error("useRestaurant must be used inside /r/[slug]");
  return value;
}
