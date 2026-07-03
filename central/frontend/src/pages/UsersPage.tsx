import { useState, useEffect } from "react";
import Navbar from "../components/Navbar";
import { useAuth } from "../context/AuthContext";
import { BACKEND_API } from "../config";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Trash2, UserPlus, Key, AlertCircle, CheckCircle2 } from "lucide-react";

type AppUser = { id: string; email: string; role: string };
type Notification = { type: "success" | "error"; text: string };

export default function UsersPage() {
    const { token, user: currentUser } = useAuth();
    const [users, setUsers] = useState<AppUser[]>([]);
    
    // Form State
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [role, setRole] = useState("viewer");

    // UI Feedback State (Replacing alerts/prompts/confirms)
    const [notification, setNotification] = useState<Notification | null>(null);
    const [userToDelete, setUserToDelete] = useState<AppUser | null>(null);
    const [userToUpdate, setUserToUpdate] = useState<AppUser | null>(null);
    const [newPassword, setNewPassword] = useState("");

    const notify = (type: "success" | "error", text: string) => {
        setNotification({ type, text });
        setTimeout(() => setNotification(null), 4000); // Auto-hide after 4s
    };

    const fetchUsers = async () => {
        const res = await fetch(`${BACKEND_API}/users/`, {
            headers: { "Authorization": `Bearer ${token}` }
        });
        if (res.ok) setUsers(await res.json());
    };

    useEffect(() => { fetchUsers(); }, [token]);

    const handleCreateUser = async (e: React.FormEvent) => {
        e.preventDefault();
        const res = await fetch(`${BACKEND_API}/users/`, {
            method: "POST",
            headers: { 
                "Content-Type": "application/json",
                "Authorization": `Bearer ${token}` 
            },
            body: JSON.stringify({ email, password, role })
        });
        if (res.ok) {
            setEmail(""); setPassword(""); fetchUsers();
            notify("success", "User created successfully.");
        } else {
            const data = await res.json();
            notify("error", data.detail || "Failed to create user.");
        }
    };

    const confirmDelete = async () => {
        if (!userToDelete) return;
        
        const res = await fetch(`${BACKEND_API}/users/${userToDelete.id}`, {
            method: "DELETE",
            headers: { "Authorization": `Bearer ${token}` }
        });
        
        if (res.ok) {
            fetchUsers();
            notify("success", "User deleted successfully.");
        } else {
            notify("error", "Failed to delete user.");
        }
        setUserToDelete(null);
    };

    const confirmUpdatePassword = async () => {
        if (!userToUpdate || !newPassword) return;
        
        const res = await fetch(`${BACKEND_API}/users/${userToUpdate.id}`, {
            method: "PUT",
            headers: { 
                "Content-Type": "application/json",
                "Authorization": `Bearer ${token}` 
            },
            body: JSON.stringify({ password: newPassword })
        });

        if (res.ok) {
            notify("success", `Password updated for ${userToUpdate.email}.`);
        } else {
            notify("error", "Failed to update password.");
        }
        
        setUserToUpdate(null);
        setNewPassword("");
    };

    if (currentUser?.role !== "admin") {
        return (
            <div className="h-screen bg-zinc-950 flex flex-col">
                <Navbar />
                <div className="flex-1 flex items-center justify-center text-zinc-500">
                    Admin privileges required to view this page.
                </div>
            </div>
        );
    }

    return (
        <div className="h-screen bg-zinc-950 flex flex-col overflow-hidden relative">
            <Navbar />
            
            {/* --- Toast Notification System --- */}
            {notification && (
                <div className={`fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-3 rounded-md shadow-lg border animate-in slide-in-from-bottom-5 fade-in duration-300 ${
                    notification.type === 'success' 
                        ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                        : 'bg-red-500/10 border-red-500/20 text-red-400'
                }`}>
                    {notification.type === 'success' ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
                    <span className="text-sm font-medium">{notification.text}</span>
                </div>
            )}

            {/* --- Modals Overlay --- */}
            {(userToDelete || userToUpdate) && (
                <div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
                    
                    {/* Delete Confirmation Modal */}
                    {userToDelete && (
                        <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-6 w-full max-w-md shadow-2xl animate-in zoom-in-95 duration-200">
                            <h2 className="text-lg font-semibold text-white">Delete User</h2>
                            <p className="text-sm text-zinc-400 mt-2">
                                Are you sure you want to permanently delete <strong className="text-zinc-200">{userToDelete.email}</strong>? This action cannot be undone.
                            </p>
                            <div className="flex justify-end gap-3 mt-6">
                                <Button variant="ghost" onClick={() => setUserToDelete(null)} className="text-zinc-400 hover:text-white hover:bg-black">
                                    Cancel
                                </Button>
                                <Button onClick={confirmDelete} className="bg-red-600 text-white hover:bg-red-700">
                                    Delete User
                                </Button>
                            </div>
                        </div>
                    )}

                    {/* Update Password Modal */}
                    {userToUpdate && (
                        <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-6 w-full max-w-md shadow-2xl animate-in zoom-in-95 duration-200">
                            <h2 className="text-lg font-semibold text-white">Update Password</h2>
                            <p className="text-sm text-zinc-400 mt-1 mb-4">
                                Enter a new password for <strong className="text-zinc-200">{userToUpdate.email}</strong>.
                            </p>
                            <Input 
                                type="password" 
                                placeholder="New password"
                                value={newPassword}
                                onChange={(e) => setNewPassword(e.target.value)}
                                className="bg-zinc-900 border-zinc-800 text-white"
                                autoFocus
                            />
                            <div className="flex justify-end gap-3 mt-6">
                                <Button variant="ghost" onClick={() => { setUserToUpdate(null); setNewPassword(""); }} className="text-zinc-400 hover:text-white">
                                    Cancel
                                </Button>
                                <Button onClick={confirmUpdatePassword} disabled={newPassword.length < 5} className="bg-white text-black hover:bg-zinc-200">
                                    Save Password
                                </Button>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* --- Main Content --- */}
            <div className="flex-1 overflow-y-auto p-8 max-w-5xl mx-auto w-full space-y-8">
                <div>
                    <h1 className="text-2xl font-bold text-white tracking-wide">User Management</h1>
                    <p className="text-zinc-500 text-sm mt-1">Manage system access and roles.</p>
                </div>

                {/* Create User Form */}
                <form onSubmit={handleCreateUser} className="bg-zinc-900 border border-zinc-800 p-6 rounded-lg flex items-end gap-4">
                    <div className="space-y-1 flex-1">
                        <label className="text-xs text-zinc-500">Email Address</label>
                        <Input 
                            type="email" required value={email} onChange={e => setEmail(e.target.value)}
                            className="bg-zinc-950 border-zinc-800 text-white" 
                        />
                    </div>
                    <div className="space-y-1 flex-1">
                        <label className="text-xs text-zinc-500">Password</label>
                        <Input 
                            type="password" required minLength={5} value={password} onChange={e => setPassword(e.target.value)}
                            className="bg-zinc-950 border-zinc-800 text-white" 
                        />
                    </div>
                    <div className="space-y-1 w-32">
                        <label className="text-xs text-zinc-500">Role</label>
                        <select 
                            value={role} onChange={e => setRole(e.target.value)}
                            className="w-full h-10 rounded-md border border-zinc-800 bg-zinc-950 px-3 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-700"
                        >
                            <option value="admin">Admin</option>
                            <option value="viewer">Viewer</option>
                        </select>
                    </div>
                    <Button type="submit" className="bg-white text-black hover:bg-zinc-200 h-10">
                        <UserPlus className="h-4 w-4 mr-2" /> Add User
                    </Button>
                </form>

                {/* Users Table */}
                <div className="rounded-lg border border-zinc-800 overflow-hidden">
                    <table className="w-full text-sm text-left text-zinc-300">
                        <thead className="bg-zinc-900 text-zinc-400 uppercase text-xs">
                            <tr>
                                <th className="px-6 py-3">User</th>
                                <th className="px-6 py-3">Role</th>
                                <th className="px-6 py-3 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-800 bg-zinc-950">
                            {users.map(u => (
                                <tr key={u.id} className="hover:bg-zinc-900 transition-colors">
                                    <td className="px-6 py-4">{u.email}</td>
                                    <td className="px-6 py-4">
                                        <span className={`px-2 py-1 rounded text-[10px] font-bold uppercase tracking-wider ${
                                            u.role === 'admin' ? 'bg-red-500/10 text-red-400 border border-red-500/20' : 'bg-blue-500/10 text-blue-400 border border-blue-500/20'
                                        }`}>
                                            {u.role}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 text-right flex justify-end gap-2">
                                        <Button 
                                            variant="ghost" size="sm" onClick={() => setUserToUpdate(u)}
                                            className="h-8 text-zinc-400 hover:text-white hover:bg-zinc-800"
                                            title="Change Password"
                                        >
                                            <Key className="h-3.5 w-3.5" />
                                        </Button>
                                        <Button 
                                            variant="ghost" size="sm" onClick={() => setUserToDelete(u)}
                                            disabled={u.id === currentUser?.id}
                                            className="h-8 text-zinc-400 hover:text-red-400 hover:bg-red-500/10 disabled:opacity-30"
                                            title="Delete User"
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </Button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}