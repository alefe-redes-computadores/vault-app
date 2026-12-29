"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowUp } from "lucide-react";
import { useHapticFeedback } from "@/lib/haptics";

interface ScrollToTopProps {
  threshold?: number;
  className?: string;
}

export function ScrollToTop({
  threshold = 300,
  className = "",
}: ScrollToTopProps) {
  const { trigger } = useHapticFeedback();
  const [isVisible, setIsVisible] = useState(false);
  const [suppressed, setSuppressed] = useState(false);
  const [hasFloatingCompose, setHasFloatingCompose] = useState(false);

  useEffect(() => {
    const syncState = () => {
      const modalOpen = document.body.getAttribute("data-vault-modal-open") === "true";
      const vv = window.visualViewport;
      const keyboardOpen = vv ? window.innerHeight - vv.height > 120 : false;
      const floatingFab = Boolean(document.querySelector("nav.vault-bottom-nav button.absolute"));
      setSuppressed(modalOpen || keyboardOpen);
      setHasFloatingCompose(floatingFab);
      setIsVisible(window.scrollY > threshold);
    };

    syncState();
    window.addEventListener("scroll", syncState, { passive: true });
    window.visualViewport?.addEventListener("resize", syncState);
    const observer = new MutationObserver(syncState);
    observer.observe(document.body, { attributes: true, attributeFilter: ["data-vault-modal-open"] });

    return () => {
      window.removeEventListener("scroll", syncState);
      window.visualViewport?.removeEventListener("resize", syncState);
      observer.disconnect();
    };
  }, [threshold]);

  const scrollToTop = () => {
    trigger("vibrate");
    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  return (
    <AnimatePresence>
      {isVisible && !suppressed && (
        <motion.button
          initial={{ opacity: 0, y: 8, scale: 0.92 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.92 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          onClick={scrollToTop}
          aria-label="Voltar ao topo"
          style={{
            bottom: hasFloatingCompose
              ? "calc(var(--vault-footer-obstruction-r03, 5.75rem) + 4.25rem)"
              : "calc(var(--vault-footer-obstruction-r03, 5.75rem) + 0.75rem)",
          }}
          className={`fixed right-3 z-30 flex h-11 w-11 items-center justify-center rounded-full border border-surface-border bg-surface-raised/95 text-ink-primary shadow-xl shadow-black/35 backdrop-blur-xl transition-all active:scale-95 hover:bg-surface-raised ${className}`}
        >
          <ArrowUp size={19} strokeWidth={2.4} />
        </motion.button>
      )}
    </AnimatePresence>
  );
}
