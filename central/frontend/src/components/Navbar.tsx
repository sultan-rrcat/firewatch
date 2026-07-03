// src/components/Navbar.tsx
import Logo from "../assets/fire_logo.png";
import { UserCircle, ShieldAlert, Settings, LayoutDashboard, ScrollText } from "lucide-react";
import { Button } from "./ui/button";
import { useNavigate, useLocation } from "react-router-dom";
import { NotificationMenu } from "./NotificationMenu";
import { SettingsMenu } from "./SettingsMenu";
import { UserMenu } from "./UserMenu";

export default function Navbar() {
    const navigate = useNavigate();
    const location = useLocation();

    const navItem = (path: string, label: string, Icon: React.ElementType) => {
        const active = location.pathname === path;
        return (
            <Button
                variant="ghost"
                size="sm"
                onClick={() => navigate(path)}
                className={`gap-2 text-xs font-semibold tracking-widest uppercase transition-all duration-200 cursor-pointer
                    ${active
                        ? "text-white bg-zinc-800"
                        : "text-zinc-500 hover:text-white hover:bg-zinc-900"
                    }`}
            >
                <Icon className="h-3.5 w-3.5" />
                {label}
            </Button>
        );
    };

    return (
        <header className="h-14 px-6 border-b border-zinc-800 bg-zinc-950 flex justify-between items-center">

            {/* ── Left — Brand ── */}
            <div className="flex items-center gap-3">
                <img
                    src={Logo}
                    alt="Logo"
                    className="w-8 h-8 rounded-full border border-zinc-700 shrink-0"
                />
                <div className="hidden sm:flex flex-col leading-tight">
                    <span className="text-xs font-bold tracking-widest text-white uppercase">
                        FireWatch
                    </span>
                    <span className="text-[10px] text-zinc-500 tracking-wide">
                        AI Detection System
                    </span>
                </div>
            </div>

            {/* ── Center — Nav ── */}
            <nav className="flex items-center gap-1 ">
                {navItem("/dashboard", "Dashboard", LayoutDashboard)}
                {navItem("/logs", "Logs", ScrollText)}
            </nav>

            {/* ── Right — Actions ── */}
            <div className="flex items-center gap-1">
                
                <NotificationMenu />

                <SettingsMenu />

                <UserMenu />
            </div>
        </header>
    );
}