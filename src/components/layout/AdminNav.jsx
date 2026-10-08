import { useState, useEffect, useMemo } from "react";
import { Link, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import { ChevronRight } from "@/lib/icons";
import { AnimatePresence, motion } from "framer-motion";

/**
 * Collapsible admin navigation with independently expandable category groups
 * and a compact icon-rail mode. Admin-only — teacher/parent sidebars are unchanged.
 */
export default function AdminNav({ navSections, folded, onUnfold, pendingPhotoCount, onNavigate }) {
  const location = useLocation();

  const activeSectionName = useMemo(
    () => navSections.find((s) => s.items.some((i) => i.path === location.pathname))?.section,
    [navSections, location.pathname]
  );

  const [openGroups, setOpenGroups] = useState(() => {
    const initial = new Set();
    if (activeSectionName) initial.add(activeSectionName);
    else if (navSections[0]) initial.add(navSections[0].section);
    return initial;
  });

  // Auto-open the group containing the active route on navigation
  useEffect(() => {
    if (!activeSectionName) return;
    setOpenGroups((prev) => {
      if (prev.has(activeSectionName)) return prev;
      const next = new Set(prev);
      next.add(activeSectionName);
      return next;
    });
  }, [activeSectionName]);

  const toggleGroup = (section) => {
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (next.has(section)) next.delete(section);
      else next.add(section);
      return next;
    });
  };

  const handleRailClick = (section) => {
    setOpenGroups((prev) => new Set([...prev, section.section]));
    onUnfold();
  };

  // ── Folded icon rail ──────────────────────────────────────────────
  if (folded) {
    return (
      <nav className="flex-1 px-1.5 py-3 overflow-y-auto scrollbar-thin">
        <div className="space-y-1">
          {navSections.map((section) => {
            const hasActive = section.items.some((i) => i.path === location.pathname);
            const SectionIcon = section.icon;
            return (
              <button
                key={section.section}
                onClick={() => handleRailClick(section)}
                title={section.section}
                aria-label={section.section}
                className={cn(
                  "w-full flex items-center justify-center h-9 rounded-lg transition-colors duration-200 active:scale-95",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D4EF0] focus-visible:ring-offset-1",
                  hasActive
                    ? "bg-[#2D4EF0] text-white"
                    : "text-[#52658f] hover:bg-white hover:text-[#2D4EF0]"
                )}
              >
                <SectionIcon className="h-[15px] w-[15px]" />
              </button>
            );
          })}
        </div>
      </nav>
    );
  }

  // ── Expanded collapsible groups ───────────────────────────────────
  return (
    <nav className="flex-1 px-2 py-3 overflow-y-auto scrollbar-thin">
      {navSections.map((section) => {
        const isOpen = openGroups.has(section.section);
        const SectionIcon = section.icon;
        return (
          <div key={section.section} className="mb-1.5">
            <button
              onClick={() => toggleGroup(section.section)}
              aria-expanded={isOpen}
              className={cn(
                "w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg",
                "text-[10px] font-bold uppercase tracking-[0.12em] text-[#52658f]",
                "transition-colors duration-200 hover:bg-white hover:text-[#2D4EF0]",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D4EF0] focus-visible:ring-offset-1"
              )}
            >
              <SectionIcon className="h-[15px] w-[15px] shrink-0 text-[#6680bf]" />
              <span>{section.section}</span>
              <ChevronRight
                className={cn(
                  "h-3 w-3 ml-auto transition-transform duration-200 text-[#8293bd]",
                  isOpen && "rotate-90"
                )}
              />
            </button>
            <AnimatePresence initial={false}>
              {isOpen && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.24, ease: "easeOut" }}
                  className="overflow-hidden"
                >
                  <div className="relative ml-4 mt-0.5 mb-1 pl-3 border-l border-[#bdccef] space-y-0.5">
                    {section.items.map((item) => {
                      const isActive = location.pathname === item.path;
                      const photoBadge = item.path === "/admin/teacher-attendance" ? pendingPhotoCount : 0;
                      const ItemIcon = item.icon;
                      return (
                        <Link
                          key={item.path}
                          to={item.path}
                          onClick={() => {
                            if (window.innerWidth < 1024) onNavigate();
                          }}
                          className={cn(
                            "flex items-center gap-2 px-2.5 py-1.5 rounded-md",
                            "text-[12px] font-medium leading-tight transition-all duration-200",
                            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D4EF0] focus-visible:ring-offset-1",
                            isActive
                              ? "bg-[#2D4EF0] text-white shadow-[0_3px_8px_#2d4ef033]"
                              : "text-[#394d78] hover:bg-white hover:text-[#2D4EF0] active:translate-x-0.5"
                          )}
                        >
                          <ItemIcon className={cn("h-[15px] w-[15px] shrink-0", isActive ? "opacity-100" : "opacity-80")} />
                          <span className="flex-1">{item.label}</span>
                          {photoBadge > 0 && (
                            <span
                              className={cn(
                                "text-[10px] font-bold rounded h-4 min-w-4 flex items-center justify-center px-1 font-mono",
                                isActive ? "bg-white/20 text-white" : "bg-[#2D4EF0] text-white"
                              )}
                            >
                              {photoBadge > 99 ? "99+" : photoBadge}
                            </span>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </nav>
  );
}