// src/components/Header.jsx

import { Menu, LogOut } from "lucide-react";
import { toast } from "react-toastify";
import { useAdminLogoutMutation } from "@/redux/api/userApi";

export default function Header({ setMobileOpen }) {
  const [logoutUser, { isLoading: isAdminLogoutLoading }] =
    useAdminLogoutMutation();

  const handleLogout = async () => {
    try {
      const response = await logoutUser().unwrap();

      if (response?.success) {
        toast.success(response?.message || "Logout successful");
        window.location.href = "/login";
      }
    } catch (err) {
      console.error("Logout error:", err);
      toast.error(err?.data?.message || "Logout failed");
    }
  };

  return (
    <header className="sticky top-0 z-30 w-full border-b border-gray-200 bg-white shadow-sm">
      {/*
        Small screens: [menu] [title (shrinks/truncates)] [avatar + logout]
        Large screens: three equal columns so the title is truly centred
      */}
      <div className="grid h-14 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 px-3 sm:gap-3 sm:px-6 lg:grid-cols-[1fr_auto_1fr]">

        {/* Left: Mobile menu */}
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-lg p-2 text-gray-600 transition-colors hover:bg-gray-100 lg:hidden"
            aria-label="Open sidebar"
          >
            <Menu size={22} />
          </button>
        </div>

        {/* Centre: Title */}
        <h1 className="min-w-0 truncate text-center text-sm font-bold text-black sm:text-lg lg:text-xl">
          TRAINEE MANAGEMENT
        </h1>

        {/* Right: Admin avatar and logout */}
        <div className="flex items-center justify-end gap-1 sm:gap-2">
          <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-green-500 text-sm font-bold text-white">
            A
          </div>

          <button
            type="button"
            onClick={handleLogout}
            disabled={isAdminLogoutLoading}
            aria-label="Logout"
            title="Logout"
            className="flex flex-shrink-0 items-center gap-2 rounded-lg p-2 text-sm text-red-600 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 sm:px-3"
          >
            <LogOut size={16} />

            {/* Text hidden on phones to save space */}
            <span className="hidden sm:inline">
              {isAdminLogoutLoading ? "Logging out..." : "Logout"}
            </span>
          </button>
        </div>

      </div>
    </header>
  );
}