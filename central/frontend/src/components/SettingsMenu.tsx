import { useState, useEffect } from "react";
import { Settings, Save, Loader2, HardDrive, Clock, ShieldAlert } from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./ui/dialog";
import { BACKEND_API } from "../config";
import { useAuth } from "../context/AuthContext";

type SystemConfig = {
  confirm_after_secs: number;
  clear_after_secs: number;
  escalate_after_secs: number;
  cooldown_confirmed_secs: number;
  cooldown_escalated_secs: number;
  retention_days_limit: number;
  storage_warning_gb: number;
};

export function SettingsMenu() {
  const { token } = useAuth();
  const [config, setConfig] = useState<SystemConfig | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  const fetchConfig = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${BACKEND_API}/settings`, {
        headers: { "Authorization": `Bearer ${token}` }
      });
      if (res.ok) setConfig(await res.json());
    } catch (err) {
      console.error("Failed to load settings:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) fetchConfig();
  }, [isOpen]);

  const handleSave = async () => {
    if (!config) return;
    setSaving(true);
    try {
      await fetch(`${BACKEND_API}/settings`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify(config),
      });
      setIsOpen(false);
    } catch (err) {
      console.error("Failed to save settings:", err);
    } finally {
      setSaving(false);
    }
  };

  const handleChange = (key: keyof SystemConfig, value: string) => {
    setConfig((prev) => prev ? { ...prev, [key]: Number(value) } : null);
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="text-zinc-500 hover:text-zinc-100 hover:bg-zinc-900/50 transition-colors cursor-pointer rounded-full"
          title="Settings"
        >
          <Settings className="h-4 w-4" />
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-120 bg-zinc-950 border border-zinc-800/50 text-zinc-100 p-0 shadow-2xl rounded-2xl overflow-hidden gap-0">
        <div className="px-6 py-5 border-b border-zinc-800/50 bg-zinc-950/50 backdrop-blur-md">
          <DialogHeader>
            <DialogTitle className="text-lg font-medium text-zinc-100">
              System Configuration
            </DialogTitle>
            <DialogDescription className="text-sm text-zinc-500">
              Manage alarm timings, dispatch throttling, and storage retention.
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="p-6 max-h-[60vh] overflow-y-auto hide-scrollbar">
          {loading || !config ? (
            <div className="flex flex-col justify-center items-center h-40 space-y-3">
              <Loader2 className="h-5 w-5 animate-spin text-zinc-600" />
              <span className="text-xs text-zinc-500 font-medium">Loading parameters...</span>
            </div>
          ) : (
            <div className="space-y-8">
              
              {/* State Machine Timings */}
              <section className="space-y-4">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-zinc-400" />
                  <h3 className="text-xs font-medium text-zinc-400 tracking-wide">State Machine Timings</h3>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-2 rounded-lg border border-zinc-800/30 bg-zinc-900/20 p-3">
                    <label className="text-xs text-zinc-400 font-medium">Confirm (s)</label>
                    <Input
                      type="number"
                      value={config.confirm_after_secs}
                      onChange={(e) => handleChange("confirm_after_secs", e.target.value)}
                      className="h-8 bg-zinc-950 border-zinc-800 focus:border-zinc-700 text-sm text-zinc-100 shadow-inner rounded-md"
                    />
                  </div>
                  <div className="space-y-2 rounded-lg border border-zinc-800/30 bg-zinc-900/20 p-3">
                    <label className="text-xs text-zinc-400 font-medium">Clear (s)</label>
                    <Input
                      type="number"
                      value={config.clear_after_secs}
                      onChange={(e) => handleChange("clear_after_secs", e.target.value)}
                      className="h-8 bg-zinc-950 border-zinc-800 focus:border-zinc-700 text-sm text-zinc-100 shadow-inner rounded-md"
                    />
                  </div>
                  <div className="space-y-2 rounded-lg border border-zinc-800/30 bg-zinc-900/20 p-3">
                    <label className="text-xs text-zinc-400 font-medium">Escalate (s)</label>
                    <Input
                      type="number"
                      value={config.escalate_after_secs}
                      onChange={(e) => handleChange("escalate_after_secs", e.target.value)}
                      className="h-8 bg-zinc-950 border-zinc-800 focus:border-zinc-700 text-sm text-zinc-100 shadow-inner rounded-md"
                    />
                  </div>
                </div>
              </section>

              {/* Cooldown Overrides */}
              <section className="space-y-4">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-zinc-400" />
                  <h3 className="text-xs font-medium text-zinc-400 tracking-wide">Dispatch Cooldowns</h3>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2 rounded-lg border border-zinc-800/30 bg-zinc-900/20 p-3">
                    <label className="text-xs text-zinc-400 font-medium">Confirmed Delay (s)</label>
                    <Input
                      type="number"
                      value={config.cooldown_confirmed_secs}
                      onChange={(e) => handleChange("cooldown_confirmed_secs", e.target.value)}
                      className="h-8 bg-zinc-950 border-zinc-800 focus:border-zinc-700 text-sm text-zinc-100 shadow-inner rounded-md"
                    />
                  </div>
                  <div className="space-y-2 rounded-lg border border-zinc-800/30 bg-zinc-900/20 p-3">
                    <label className="text-xs text-zinc-400 font-medium">Escalated Delay (s)</label>
                    <Input
                      type="number"
                      value={config.cooldown_escalated_secs}
                      onChange={(e) => handleChange("cooldown_escalated_secs", e.target.value)}
                      className="h-8 bg-zinc-950 border-zinc-800 focus:border-zinc-700 text-sm text-zinc-100 shadow-inner rounded-md"
                    />
                  </div>
                </div>
              </section>

              {/* Data Retention & Storage */}
              <section className="space-y-4">
                <div className="flex items-center gap-2">
                  <HardDrive className="h-4 w-4 text-zinc-400" />
                  <h3 className="text-xs font-medium text-zinc-400 tracking-wide">Data Retention & Storage</h3>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2 rounded-lg border border-zinc-800/30 bg-zinc-900/20 p-3">
                    <label className="text-xs text-zinc-400 font-medium">Keep Incidents (Days)</label>
                    <Input
                      type="number"
                      value={config.retention_days_limit}
                      onChange={(e) => handleChange("retention_days_limit", e.target.value)}
                      className="h-8 bg-zinc-950 border-zinc-800 focus:border-zinc-700 text-sm text-zinc-100 shadow-inner rounded-md"
                    />
                  </div>
                  <div className="space-y-2 rounded-lg border border-zinc-800/30 bg-zinc-900/20 p-3">
                    <label className="text-xs text-zinc-400 font-medium">Storage Warning (GB)</label>
                    <Input
                      type="number"
                      step="0.5"
                      value={config.storage_warning_gb}
                      onChange={(e) => handleChange("storage_warning_gb", e.target.value)}
                      className="h-8 bg-zinc-950 border-zinc-800 focus:border-zinc-700 text-sm text-zinc-100 shadow-inner rounded-md"
                    />
                  </div>
                </div>
              </section>

            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-zinc-800/50 bg-zinc-950/80 flex justify-end">
          <Button
            onClick={handleSave}
            disabled={loading || saving}
            className="w-full sm:w-auto bg-zinc-100 text-zinc-900 hover:bg-white transition-colors font-medium shadow-sm rounded-lg"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
            Save Configuration
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}