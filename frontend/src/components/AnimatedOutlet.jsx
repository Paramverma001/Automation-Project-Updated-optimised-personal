import { Outlet, useLocation } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

const fadeSlide = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -6 },
};

/**
 * Minimal page in/out transitions for nested routes (uses pathname as key).
 */
export default function AnimatedOutlet({ className = "" }) {
  const location = useLocation();
  const reduceMotion = useReducedMotion();
  const transition = reduceMotion
    ? { duration: 0 }
    : { duration: 0.22, ease: [0.22, 1, 0.36, 1] };

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={location.pathname}
        className={className}
        variants={fadeSlide}
        initial={reduceMotion ? false : "initial"}
        animate="animate"
        exit="exit"
        transition={transition}
      >
        <Outlet />
      </motion.div>
    </AnimatePresence>
  );
}
