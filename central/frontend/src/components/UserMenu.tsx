import { UserCircle, LogOut, Shield, LifeBuoy, Phone } from "lucide-react";
import { User, Users, UserPlus } from "lucide-react"
import { Button } from "./ui/button";
import { CreateUserDialog } from "./CreateUserDialog";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "./ui/popover";
import { useAuth } from "../context/AuthContext"
import { useNavigate } from "react-router-dom"

export function UserMenu() {
    const { user, logout } = useAuth();
    const navigate = useNavigate();

    const handleLogout = () => {
        logout();
        navigate("/login");
    };

    // falllback
    if (!user) return null;

    return (
        <Popover>
            <PopoverTrigger asChild>
                <Button
                    variant="ghost"
                    size="icon"
                    className="text-zinc-500 hover:text-white hover:bg-zinc-900 cursor-pointer"
                    title="Account"
                >
                    <UserCircle className="h-4 w-4" />
                </Button>
            </PopoverTrigger>

            <PopoverContent className="w-64 p-2 border-zinc-800 bg-zinc-950 text-zinc-100" align="end">
                 <div className="flex flex-col space-y-1 p-3 border-b border-zinc-800/50 mb-2">
                    {/* Use the dynamic user data */}
                    {/* <p className="text-sm font-medium leading-none text-zinc-100">
                        {user.email.split('@')} {/* Simple name fallback */}
                    {/* </p> */} 
                    <p className="text-xs leading-none text-zinc-500">
                        {user.email}
                    </p>
                    <div className="mt-2 inline-flex items-center rounded-full border border-zinc-700 bg-zinc-800/50 px-2.5 py-0.5 text-[10px] font-semibold uppercase transition-colors">
                        {user.role}
                    </div>
                </div>
                {/* Menu Items */}
                <div className="flex flex-col space-y-1">
                    <Button
                        variant="ghost"
                        onClick={() => navigate("/profile")}
                        className="w-full justify-start text-xs text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900 cursor-pointer h-8"
                    >
                        <User className="mr-2 h-3.5 w-3.5" />
                        Profile
                    </Button>
                    {user.role == 'admin' && (
                        <Button
                            variant="ghost"
                            onClick={() => {
                                navigate("/users");
                            }}
                            className="w-full justify-start text-xs text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900 cursor-pointer h-8"
                        >
                            <Users className="mr-2 h-3.5 w-3.5" />
                            User Management
                        </Button>

                    )}

                    <Button
                        variant="ghost"
                        onClick={() => navigate("/emergency-contact")}
                        className="w-full justify-start text-xs text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900 cursor-pointer h-8"
                    >
                        <Phone className="mr-2 h-3.5 w-3.5" />
                        Emergency Contact
                    </Button>
                    <Button
                        variant="ghost"
                        onClick={() => navigate("/support")}
                        className="w-full justify-start text-xs text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900 cursor-pointer h-8"
                    >
                        <LifeBuoy className="mr-2 h-3.5 w-3.5" />
                        Support
                    </Button>
                </div>

                <div className="h-px bg-zinc-800/50 my-2" />

                {/* Logout Action */}
                <Button
                    variant="ghost"
                    onClick={handleLogout}
                    className="w-full justify-start text-xs text-red-500 hover:text-red-400 hover:bg-red-500/10 cursor-pointer h-8"
                >
                    <LogOut className="mr-2 h-3.5 w-3.5" />
                    Log out
                </Button>
            </PopoverContent>
        </Popover>
    );
}