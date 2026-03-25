import { useReducedMotion } from "framer-motion";
import { ReactLenis } from "lenis/react";
import AnimatedOutlet from "./AnimatedOutlet";
import { LENIS_OPTIONS } from "../lib/lenisOptions";

/**
 * Document-level smooth scroll for auth / public routes (window + html).
 */
export default function PublicScroll() {
  const reduceMotion = useReducedMotion();

  if (reduceMotion) {
    return <AnimatedOutlet className="min-h-screen w-full" />;
  }

  return (
    <ReactLenis root options={LENIS_OPTIONS}>
      <AnimatedOutlet className="min-h-screen w-full" />
    </ReactLenis>
  );
}
