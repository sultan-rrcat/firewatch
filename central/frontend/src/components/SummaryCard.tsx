import {  type LucideIcon } from "lucide-react";

import {Card, CardContent, CardHeader, CardTitle} from "../components/ui/card"

type SummaryCardProps = {
    title: string;
    count?: number;
    lastAlarm?: string;       
    icon?: LucideIcon;
    loading?: boolean;
};

export default function SummaryCard({ title, count, lastAlarm, icon: Icon, loading }: SummaryCardProps) {
    return (
        <Card className="flex-1 bg-zinc-950 border-zinc-800">
            <CardHeader className="pb-2">
                <CardTitle className="text-sm text-zinc-400 flex items-center gap-2">
                    {Icon && <Icon className="h-5 w-5" />}
                    {title}
                </CardTitle>
            </CardHeader>
            <CardContent>
                {loading ? (
                    <div className="h-8 w-16 bg-zinc-800 rounded animate-pulse" />
                ) : (
                    <>
                        {count !== undefined && (
                            <div className="text-3xl text-white font-bold">{count}</div>
                        )}
                        {lastAlarm && (
                            <div className="text-xl text-white font-semibold">
                                {new Date(lastAlarm).toLocaleString()}
                            </div>
                        )}
                    </>
                )}
            </CardContent>
        </Card>
    );
}