// src/components/Header.tsx
import { Link, useLocation, useNavigate } from "react-router-dom";
import { BookOpen, LogOut, User as UserIcon } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import iskcon from "@/assets/image.png";

const Header = () => {
  const { user, isLoading, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const isActive = (path: string) =>
    location.pathname === path ? "text-primary" : "text-foreground/70";

  // while auth is checking, keep header stable
  if (isLoading) {
    return (
      <header className="w-full bg-[#fff7ef]/70 backdrop-blur border-b border-orange-100 sticky top-0 z-40 h-16 flex items-center">
        <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-full bg-orange-200 animate-pulse" />
            <div className="h-4 w-24 bg-orange-200 rounded animate-pulse" />
          </div>
          <div className="flex gap-6">
            <div className="h-4 w-10 bg-orange-200 rounded animate-pulse" />
            <div className="h-4 w-12 bg-orange-200 rounded animate-pulse" />
          </div>
          <div className="h-8 w-24 bg-orange-200 rounded animate-pulse" />
        </div>
      </header>
    );
  }

  const isMentor = user?.role === "mentor";

  return (
    <header className="w-full bg-[#fff7ef]/70 backdrop-blur border-b border-orange-100 sticky top-0 z-40">
      <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 flex h-16 items-center justify-between">
        {/* left brand */}
        <div className="flex items-center gap-2">
          <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-[#f59f0b] to-[#e05920] flex items-center justify-center shadow-sm">
            <img src={iskcon} />
          </div>
          <span className="font-semibold text-lg tracking-tight text-[#c35a1c]">
            DharmaFlow
          </span>
        </div>

        {/* center nav */}
        <nav className="flex items-center gap-8 text-sm font-medium">
          <Link to="/" className={isActive("/")}>
            Home
          </Link>
          <Link to="/courses" className={isActive("/courses")}>
            Courses
          </Link>

          {user && !isMentor && (
            <Link to="/dashboard" className={isActive("/dashboard")}>
              Dashboard
            </Link>
          )}

          {user && isMentor && (
            <Link to="/mentor" className={isActive("/mentor")}>
              Mentor Area
            </Link>
          )}
        </nav>

        {/* right auth area */}
        {!user ? (
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate("/login")}
              className="flex items-center gap-1 text-sm text-foreground/80 hover:text-primary"
            >
              <UserIcon className="w-4 h-4" />
              Login
            </button>
            <Button
              onClick={() => navigate("/signup")}
              className="bg-[#e97c26] hover:bg-[#d46b19] text-white rounded-full px-5 py-1.5 text-sm shadow-md"
            >
              Join Now
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-4">
            <span className="text-sm text-foreground/70">
              Welcome, <span className="font-medium">{user.name}</span>
            </span>
            <button
              onClick={logout}
              className="flex items-center gap-1 text-sm text-foreground/80 hover:text-destructive"
            >
              <LogOut className="w-4 h-4" />
              Logout
            </button>
          </div>
        )}
      </div>
    </header>
  );
};

export default Header;
