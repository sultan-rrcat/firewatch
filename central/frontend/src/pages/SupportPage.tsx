import { useState, useEffect } from "react";
import { Book, MessageSquare, Terminal, ExternalLink } from "lucide-react";
import Navbar from "../components/Navbar";
import { BACKEND_API } from "../config";

export default function SupportPage() {
    const [isOnline, setIsOnline] = useState<boolean | null>(null);
    const [systemVersion, setSystemVersion] = useState<string>("Loading...");

    // Ping the backend health and version endpoints
    useEffect(() => {
        const checkSystemInfo = async () => {
            try {
                // Check Health
                const healthRes = await fetch(`${BACKEND_API}/api/health`);
                setIsOnline(healthRes.ok);

                // Fetch Dynamic Version
                const versionRes = await fetch(`${BACKEND_API}/api/version`);
                if (versionRes.ok) {
                    const data = await versionRes.json();
                    setSystemVersion(data.version);
                } else {
                    setSystemVersion("Unknown");
                }
            } catch (error) {
                setIsOnline(false);
                setSystemVersion("Offline");
            }
        };
        
        checkSystemInfo();
    }, []);

    return (
        <div className="min-h-screen bg-[#09090b] text-zinc-100 flex flex-col font-sans">
            <Navbar />
            
            <div className="flex-1 w-full max-w-2xl mx-auto space-y-6 pt-12 p-6">
                
                {/* Page Header */}
                <div className="px-1">
                    <h1 className="text-xl font-medium tracking-tight text-zinc-50">
                        Support & Resources
                    </h1>
                    <p className="text-sm text-zinc-400 mt-1">
                        Get help, read documentation, and check system status.
                    </p>
                </div>

                {/* Main Content Container */}
                <div className="bg-zinc-900/40 border border-zinc-800/60 shadow-2xl backdrop-blur-xl rounded-2xl overflow-hidden">
                    
                    <div className="p-6">
                        {/* Help Options Grid */}
                        <div className="grid gap-4 sm:grid-cols-2">
                            
                            {/* Documentation Card */}
                            <a 
                                href="http://10.10.30.65:3000/trainee-ai-ml/fire-smoke-engine.git" 
                                target="_blank" 
                                rel="noopener noreferrer" 
                                className="group block cursor-pointer bg-zinc-950/40 rounded-xl border border-zinc-800/40 p-5 hover:bg-zinc-900/50 transition-all duration-200"
                            >
                                <div className="flex items-center justify-between mb-4">
                                    <div className="h-10 w-10 rounded-full bg-zinc-800/50 flex items-center justify-center border border-zinc-700/50 shadow-inner group-hover:bg-zinc-700/50 transition-colors">
                                        <Book className="h-5 w-5 text-zinc-300" />
                                    </div>
                                    <ExternalLink className="h-4 w-4 text-zinc-600 group-hover:text-zinc-400 transition-colors" />
                                </div>
                                <h3 className="text-sm font-medium text-zinc-200">Documentation</h3>
                                <p className="text-xs text-zinc-500 mt-1.5 leading-relaxed">
                                    Browse user guides, API references, and security best practices.
                                </p>
                            </a>

                            {/* Contact Support Card */}
                            <a 
                                href="http://mail.rrcat.gov.in/e-sandesh/" 
                                target="_blank" 
                                rel="noopener noreferrer"
                                className="group block cursor-pointer bg-zinc-950/40 rounded-xl border border-zinc-800/40 p-5 hover:bg-zinc-900/50 transition-all duration-200"
                            >
                                <div className="flex items-center justify-between mb-4">
                                    <div className="h-10 w-10 rounded-full bg-zinc-800/50 flex items-center justify-center border border-zinc-700/50 shadow-inner group-hover:bg-zinc-700/50 transition-colors">
                                        <MessageSquare className="h-5 w-5 text-zinc-300" />
                                    </div>
                                    <ExternalLink className="h-4 w-4 text-zinc-600 group-hover:text-zinc-400 transition-colors" />
                                </div>
                                <h3 className="text-sm font-medium text-zinc-200">Contact Support</h3>
                                <p className="text-xs text-zinc-500 mt-1.5 leading-relaxed">
                                    Open a ticket with our technical support and administration team.
                                </p>
                            </a>
                            
                        </div>
                    </div>

                    {/* System Info Footer */}
                    <div className="bg-zinc-900/20 border-t border-zinc-800/50 px-6 py-4 flex items-center justify-between">
                        <div className="flex items-center space-x-3">
                            <Terminal className="h-4 w-4 text-zinc-500" />
                            <span className="text-xs font-medium uppercase tracking-wider text-zinc-500">
                                System Status & Version
                            </span>
                        </div>
                        <div className="flex items-center space-x-2.5 bg-zinc-950/50 px-2.5 py-1 rounded-md border border-zinc-800/40 shadow-inner">
                            {/* Dynamic Status Indicator */}
                            <span className="relative flex h-2 w-2">
                                {isOnline === null ? (
                                    <span className="relative inline-flex rounded-full h-2 w-2 bg-zinc-500"></span>
                                ) : isOnline ? (
                                    <>
                                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                        <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                                    </>
                                ) : (
                                    <>
                                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                                        <span className="relative inline-flex rounded-full h-2 w-2 bg-red-600"></span>
                                    </>
                                )}
                            </span>
                            {/* Dynamic Version Text */}
                            <span className="text-xs font-medium text-zinc-300 font-mono tracking-tight">
                                {systemVersion}
                            </span>
                        </div>
                    </div>

                </div>
            </div>
        </div>
    );
}