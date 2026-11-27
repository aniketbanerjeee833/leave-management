
import { useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  X,
  LayoutDashboard,
  Users,
  CalendarDays,
  Database,
  Gavel,
  Stethoscope,
  Award,
} from "lucide-react";

export default function Sidebar({ mobileOpen, setMobileOpen }) {
  const location = useLocation();
  const scrollRef = useRef(null);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname, setMobileOpen]);

  const isActive = (path) => location.pathname === path;

  const menuItems = [
    {
      label: "Dashboard",
      path: "/dashboard",
      icon: LayoutDashboard,
    },
    {
      label: "Leave",
      path: "/leave",
      icon: CalendarDays,
    },
    {
      label: "Punishment",
      path: "/punishment",
      icon: Gavel,
    },
    
    {
      label: "Reward",
      path: "/reward",
      icon: Award,
    },
    {
      label: "Medical Leave",
      path: "/medical-leave",
      icon: Stethoscope,
    },
    {
      label: "Database",
      path: "/database",
      icon: Database,
    },
    {
      label: "Upload database",
      path: "/upload",
      icon: Users,
    },
  ];

  const SidebarContent = () => (
    <div className="flex h-full flex-col">

      {/* Logo and Header */}
      <div className="relative flex items-center justify-center border-b border-gray-700 px-4 py-6">
        <div className="flex flex-col items-center gap-2">
          <span className="text-lg font-bold text-white">
            Admin Panel
          </span>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="absolute right-4 top-4 rounded p-1 text-white hover:bg-gray-700 lg:hidden"
          aria-label="Close sidebar"
        >
          <X size={20} />
        </button>
      </div>

      {/* Navigation */}
      <nav
        ref={scrollRef}
        className="flex-1 space-y-2 overflow-y-auto px-3 py-4"
      >
        {menuItems.map(({ label, path, icon: Icon }) => (
          <Link
            key={path}
            to={path}
            className={`flex items-center gap-3 rounded-lg px-3 py-3 transition-colors ${
              isActive(path)
                ? "bg-green-600 text-white"
                : "text-gray-300 hover:bg-gray-700 hover:text-white"
            }`}
          >
            <Icon className="h-5 w-5 flex-shrink-0" />

            <span className="font-medium">
              {label}
            </span>
          </Link>
        ))}
      </nav>
    </div>
  );

  return (
    <>
      {/* Mobile Overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Mobile Sidebar */}
      <aside
        className={`fixed left-0 top-0 z-50 h-full w-72 bg-gray-900 text-white shadow-2xl transition-transform duration-300 lg:hidden ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <SidebarContent />
      </aside>

      {/* Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 flex-shrink-0 flex-col bg-gray-900 text-white lg:flex">
        <SidebarContent />
      </aside>
    </>
  );
}
