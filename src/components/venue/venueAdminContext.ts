import { createContext, useContext } from "react";

export const VenueAdminPageContext = createContext<{
  target: HTMLElement | null;
} | null>(null);

export const VenueAdminContext = createContext(false);
export const useVenueAdminLayout = () => useContext(VenueAdminContext);
