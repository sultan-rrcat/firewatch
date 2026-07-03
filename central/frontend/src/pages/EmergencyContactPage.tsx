import { useState, useEffect } from "react";
import { Phone, Plus, ShieldAlert, MoreVertical, Trash2, Edit2, AlertCircle, CheckCircle2 } from "lucide-react";
import Navbar from "../components/Navbar";
import { useAuth } from "../context/AuthContext";
import { BACKEND_API } from "../config";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";

type Contact = { id: number; name: string; phone_number: string; is_primary: boolean };
type Notification = { type: "success" | "error"; text: string };

export default function EmergencyContactPage() {
    const { token } = useAuth();
    const [contacts, setContacts] = useState<Contact[]>([]);
    const [notification, setNotification] = useState<Notification | null>(null);

    // Form Modal State
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [formData, setFormData] = useState({ name: "", phone_number: "", is_primary: false });

    // Delete Modal State
    const [contactToDelete, setContactToDelete] = useState<Contact | null>(null);

    // Open/Close Dropdown menus
    const [openDropdownId, setOpenDropdownId] = useState<number | null>(null);

    const notify = (type: "success" | "error", text: string) => {
        setNotification({ type, text });
        setTimeout(() => setNotification(null), 4000);
    };

    const fetchContacts = async () => {
        const res = await fetch(`${BACKEND_API}/contacts/`, {
            headers: { "Authorization": `Bearer ${token}` }
        });
        if (res.ok) setContacts(await res.json());
    };

    useEffect(() => { fetchContacts(); }, [token]);

    const openModal = (contact?: Contact) => {
        if (contact) {
            setEditingId(contact.id);
            setFormData({ name: contact.name, phone_number: contact.phone_number, is_primary: contact.is_primary });
        } else {
            setEditingId(null);
            setFormData({ name: "", phone_number: "", is_primary: contacts.length === 0 });
        }
        setIsModalOpen(true);
        setOpenDropdownId(null);
    };

    const closeModal = () => {
        setIsModalOpen(false);
        setFormData({ name: "", phone_number: "", is_primary: false });
        setEditingId(null);
    };

    const handleSaveContact = async (e: React.FormEvent) => {
        e.preventDefault();
        const url = editingId ? `${BACKEND_API}/contacts/${editingId}` : `${BACKEND_API}/contacts/`;
        const method = editingId ? "PUT" : "POST";

        const res = await fetch(url, {
            method,
            headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
            body: JSON.stringify(formData)
        });

        if (res.ok) {
            notify("success", editingId ? "Contact updated." : "Contact added.");
            fetchContacts();
            closeModal();
        } else {
            notify("error", "Failed to save contact.");
        }
    };

    // New API call triggered by the sleek modal
    const confirmDeleteContact = async () => {
        if (!contactToDelete) return;

        const res = await fetch(`${BACKEND_API}/contacts/${contactToDelete.id}`, {
            method: "DELETE",
            headers: { "Authorization": `Bearer ${token}` }
        });

        if (res.ok) {
            notify("success", "Contact deleted.");
            fetchContacts();
        } else {
            notify("error", "Failed to delete contact.");
        }
        setContactToDelete(null);
    };

    const getInitials = (name: string) => {
        return name.split(" ").map(n => n).join("").substring(0, 2).toUpperCase();
    };

    return (
        <div className="min-h-screen bg-[#09090b] text-zinc-100 flex flex-col font-sans relative">
            <Navbar />

            {/* --- Toast Notification System --- */}
            {notification && (
                <div className={`fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-3 rounded-md shadow-lg border animate-in slide-in-from-bottom-5 fade-in duration-300 ${
                    notification.type === 'success' ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' : 'bg-red-500/10 border-red-500/20 text-red-400'
                }`}>
                    {notification.type === 'success' ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
                    <span className="text-sm font-medium">{notification.text}</span>
                </div>
            )}

            {/* --- Modals Overlay --- */}
            {(isModalOpen || contactToDelete) && (
                <div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
                    
                    {/* Form Modal (Add/Edit) */}
                    {isModalOpen && (
                        <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-6 w-full max-w-md shadow-2xl animate-in zoom-in-95 duration-200">
                            <h2 className="text-lg font-semibold text-white mb-4">{editingId ? "Edit Contact" : "Add New Contact"}</h2>
                            <form onSubmit={handleSaveContact} className="space-y-4">
                                <div className="space-y-1">
                                    <label className="text-xs text-zinc-500">Full Name</label>
                                    <Input required value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} className="bg-zinc-900 border-zinc-800 text-white" placeholder="Jane Doe" />
                                </div>
                                <div className="space-y-1">
                                    <label className="text-xs text-zinc-500">Phone Number</label>
                                    <Input required value={formData.phone_number} onChange={e => setFormData({...formData, phone_number: e.target.value})} className="bg-zinc-900 border-zinc-800 text-white" placeholder="+1 (555) 000-0000" />
                                </div>
                                <label className="flex items-center space-x-2 mt-2 cursor-pointer">
                                    <input type="checkbox" checked={formData.is_primary} onChange={e => setFormData({...formData, is_primary: e.target.checked})} className="rounded bg-zinc-900 border-zinc-800 text-red-500 focus:ring-red-500/20" />
                                    <span className="text-sm text-zinc-300">Set as Primary Contact</span>
                                </label>
                                
                                <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-zinc-800/50">
                                    <Button type="button" variant="ghost" onClick={closeModal} className="text-zinc-400 hover:text-white">Cancel</Button>
                                    <Button type="submit" className="bg-white text-black hover:bg-zinc-200">Save Contact</Button>
                                </div>
                            </form>
                        </div>
                    )}

                    {/* Delete Confirmation Modal */}
                    {contactToDelete && (
                        <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-6 w-full max-w-md shadow-2xl animate-in zoom-in-95 duration-200">
                            <h2 className="text-lg font-semibold text-white">Delete Contact</h2>
                            <p className="text-sm text-zinc-400 mt-2">
                                Are you sure you want to permanently delete <strong className="text-zinc-200">{contactToDelete.name}</strong>? This action cannot be undone.
                            </p>
                            <div className="flex justify-end gap-3 mt-6">
                                <Button variant="ghost" onClick={() => setContactToDelete(null)} className="text-zinc-400 hover:text-white">
                                    Cancel
                                </Button>
                                <Button onClick={confirmDeleteContact} className="bg-red-600 text-white hover:bg-red-700">
                                    Delete Contact
                                </Button>
                            </div>
                        </div>
                    )}

                </div>
            )}

            {/* --- Main Content --- */}
            <div className="flex-1 w-full max-w-2xl mx-auto space-y-6 pt-12 z-0">
                <div className="flex items-center justify-between px-1">
                    <div>
                        <h1 className="text-xl font-medium tracking-tight text-zinc-50">Emergency Contacts</h1>
                        <p className="text-sm text-zinc-400 mt-1">Manage trusted contacts for critical system alerts.</p>
                    </div>
                    <button onClick={() => openModal()} className="flex items-center space-x-2 bg-zinc-100 hover:bg-zinc-200 text-zinc-900 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors shadow-sm">
                        <Plus className="h-4 w-4" />
                        <span>Add Contact</span>
                    </button>
                </div>

                <div className="bg-zinc-900/40 border border-zinc-800/60 shadow-2xl backdrop-blur-xl rounded-2xl ">
                    <div className="bg-red-950/20 border-b border-red-900/20 px-6 py-4 flex items-start space-x-3">
                        <ShieldAlert className="h-5 w-5 text-red-500/80 mt-0.5" />
                        <div>
                            <h4 className="text-sm font-medium text-red-200/90 tracking-tight">For Critical Incidents Only</h4>
                            {/* <p className="text-xs text-red-300/60 mt-0.5 leading-relaxed">
                                These contacts will bypass normal notification preferences during severity 1 events.
                            </p> */}
                        </div>
                    </div>

                    <div className="p-6">
                        {contacts.length === 0 ? (
                            <div className="text-center py-10 text-zinc-500 text-sm">No emergency contacts configured yet.</div>
                        ) : (
                            <div className="bg-zinc-950/40 rounded-xl border border-zinc-800/40 divide-y divide-zinc-800/40">
                                {contacts.map((contact, index) => (
                                    <div key={contact.id} className={`flex items-center justify-between p-4 hover:bg-zinc-900/30 transition-colors ${index === 0 ? 'rounded-t-xl' : ''} ${index === contacts.length - 1 ? 'rounded-b-xl' : ''}`}>
                                        <div className="flex items-center space-x-4">
                                            <div className="h-10 w-10 rounded-full bg-zinc-800/50 flex items-center justify-center border border-zinc-700/50 shadow-inner shrink-0">
                                                <span className="text-sm font-medium text-zinc-300 tracking-wider">{getInitials(contact.name)}</span>
                                            </div>
                                            <div>
                                                <p className="text-sm font-medium text-zinc-200">{contact.name}</p>
                                                <div className="flex items-center space-x-2 mt-1 text-zinc-500">
                                                    <Phone className="h-3 w-3" />
                                                    <span className="text-xs tracking-wide">{contact.phone_number}</span>
                                                </div>
                                            </div>
                                        </div>
                                        <div className="flex items-center space-x-4 relative">
                                            {contact.is_primary ? (
                                                <span className="inline-flex items-center rounded-md bg-zinc-800 text-zinc-300 px-2.5 py-0.5 text-xs font-normal border border-zinc-700/50 shadow-sm">
                                                    Primary
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center rounded-md bg-zinc-950/50 text-zinc-500 px-2.5 py-0.5 text-xs font-normal border border-zinc-800/60">
                                                    Secondary
                                                </span>
                                            )}
                                            
                                            <button 
                                                onClick={() => setOpenDropdownId(openDropdownId === contact.id ? null : contact.id)}
                                                className="text-zinc-500 hover:text-zinc-300 transition-colors p-1"
                                            >
                                                <MoreVertical className="h-4 w-4" />
                                            </button>

                                            {/* Action Dropdown Menu */}
                                            {openDropdownId === contact.id && (
                                                <div className="absolute right-0 top-8 w-32 bg-zinc-900 border border-zinc-700 rounded-md shadow-xl py-1 z-10">
                                                    <button onClick={() => { openModal(contact); setOpenDropdownId(null); }} className="w-full flex items-center px-3 py-2 text-xs text-zinc-300 hover:bg-zinc-800 transition-colors">
                                                        <Edit2 className="h-3.5 w-3.5 mr-2" /> Edit
                                                    </button>
                                                    <button 
                                                        onClick={() => { setContactToDelete(contact); setOpenDropdownId(null); }} 
                                                        className="w-full flex items-center px-3 py-2 text-xs text-red-400 hover:bg-red-500/10 transition-colors"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5 mr-2" /> Delete
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}