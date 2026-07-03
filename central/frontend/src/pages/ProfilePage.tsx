import { useAuth } from "../context/AuthContext";
import { Mail, Shield, User } from "lucide-react";
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle
} from "../components/ui/card";
import { Avatar, AvatarFallback } from "../components/ui/avatar";
import { Badge } from "../components/ui/badge";
import Navbar from "../components/Navbar";

export default function ProfilePage() {
    const { user } = useAuth();

    // Fallback initials or standard user icon
    const userInitials = user?.email?.substring(0, 2).toUpperCase();

    return (
        // 1. Change the wrapper to a flex-col min-h-screen container
        <div className="min-h-screen flex flex-col bg-[#09090b] text-zinc-100 font-sans">
            <Navbar />
            
            {/* 2. Add flex-1 to this container so it fills the rest of the screen without overflowing */}
            <div className="flex-1 flex items-start justify-center w-full p-6 pt-12 md:pt-24">
                <Card className="w-full max-w-2xl bg-zinc-900/40 border-zinc-800/60 shadow-2xl backdrop-blur-xl rounded-2xl overflow-hidden">
                    <CardHeader className="pb-6 border-b border-zinc-800/50 bg-zinc-900/20">
                        <CardTitle className="text-xl font-medium tracking-tight text-zinc-50">Profile</CardTitle>
                        <CardDescription className="text-sm text-zinc-400 mt-1">
                            View and manage your account details.
                        </CardDescription>
                    </CardHeader>

                    <CardContent className="p-8 space-y-8">
                        {/* Header Section */}
                        <div className="flex items-center space-x-5">
                            <Avatar className="h-16 w-16 ring-1 ring-zinc-700/50 shadow-inner">
                                <AvatarFallback className="bg-zinc-800/50 text-zinc-300">
                                    {userInitials ? (
                                        <span className="text-lg font-medium tracking-wider">{userInitials}</span>
                                    ) : (
                                        <User className="h-7 w-7 text-zinc-500" />
                                    )}
                                </AvatarFallback>
                            </Avatar>
                            <div>
                                <h3 className="text-base font-medium text-zinc-200 tracking-tight">
                                    Account Information
                                </h3>
                                <p className="text-sm text-zinc-500 mt-1">
                                    Personal details and system permissions
                                </p>
                            </div>
                        </div>

                        {/* Details Container - Modern Inset Look */}
                        <div className="grid gap-8 sm:grid-cols-2 bg-zinc-950/40 rounded-xl p-6 border border-zinc-800/40">
                            {/* Email Field */}
                            <div className="flex flex-col space-y-2.5">
                                <div className="flex items-center space-x-2 text-zinc-500">
                                    <Mail className="h-4 w-4" />
                                    <span className="text-xs font-medium uppercase tracking-wider">Email Address</span>
                                </div>
                                <p className="text-sm text-zinc-200 font-medium truncate">
                                    {user?.email || "No email provided"}
                                </p>
                            </div>

                            {/* Role Field */}
                            <div className="flex flex-col space-y-2.5">
                                <div className="flex items-center space-x-2 text-zinc-500">
                                    <Shield className="h-4 w-4" />
                                    <span className="text-xs font-medium uppercase tracking-wider">System Role</span>
                                </div>
                                <div className="pt-0.5">
                                    <Badge
                                        variant="secondary"
                                        className="bg-zinc-800 text-zinc-300 hover:bg-zinc-700 border-zinc-700/50 font-normal px-2.5 py-0.5 capitalize shadow-sm"
                                    >
                                        {user?.role || "User"}
                                    </Badge>
                                </div>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}