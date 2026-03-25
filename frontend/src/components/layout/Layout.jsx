import { useState } from "react";
import { useReducedMotion } from "framer-motion";
import { ReactLenis } from "lenis/react";
import Navbar from "./navbar";
import Sidebar from "./sidebar";
import { OrganisationProvider } from "../../store/OrganisationContext";
import ScrollToTop from "../ScrollToTop";
import OfflineBanner from "../OfflineBanner";
import AnimatedOutlet from "../AnimatedOutlet";
import { LENIS_OPTIONS } from "../../lib/lenisOptions";

export default function Layout() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const reduceMotion = useReducedMotion();

  /* overflow-y-auto is required for Lenis: wrapper must be the scroll container (scrollTop / scrollTo). */
  const mainScrollClass =
    "px-8 pb-8 pt-6 flex-1 min-h-0 overflow-x-hidden overflow-y-auto bg-slate-50/80";

  return (
    <OrganisationProvider>
      <div className="flex h-screen bg-slate-100">
        <Sidebar collapsed={sidebarCollapsed} onToggle={() => setSidebarCollapsed((c) => !c)} />
        <div className="flex-1 flex flex-col min-w-0 bg-white shadow-lg">
          <OfflineBanner />
          <Navbar />
          {reduceMotion ? (
            <div data-app-scroll className={mainScrollClass}>
              <ScrollToTop />
              <AnimatedOutlet className="w-full min-h-0" />
            </div>
          ) : (
            <ReactLenis className={mainScrollClass} options={LENIS_OPTIONS} data-app-scroll>
              <ScrollToTop />
              <AnimatedOutlet className="w-full min-h-0" />
            </ReactLenis>
          )}
        </div>
      </div>
    </OrganisationProvider>
  );
}
