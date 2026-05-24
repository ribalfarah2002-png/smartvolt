import React from "react";
import { SystemAlert } from "../types";
import { 
  Bell, AlertTriangle, ShieldCheck, XCircle, Info, Trash2, CheckCircle2 
} from "lucide-react";
import { motion } from "motion/react";

interface AlertsViewProps {
  alerts: SystemAlert[];
  onResolveAlert: (id: string) => void;
  onClearAllAlerts: () => void;
}

export default function AlertsView({ alerts, onResolveAlert, onClearAllAlerts }: AlertsViewProps) {
  
  // Categorize alerts for quick metrics
  const unresolvedAlertsCount = alerts.filter(a => !a.resolved).length;
  const warningCount = alerts.filter(a => a.type === "warning" && !a.resolved).length;
  const errorCount = alerts.filter(a => a.type === "error" && !a.resolved).length;

  return (
    <div id="alerts-view-main" className="space-y-6 pb-20 font-sans" style={{ direction: "rtl" }}>
      
      {/* Alert Center Top Metrics */}
      <div id="alerts-stats-grid" className="grid grid-cols-3 gap-3">
        <div className="bg-[#0a0c0e] border border-[#1f2937] p-4 rounded text-center space-y-1">
          <span className="text-[10px] text-slate-400 block font-bold uppercase">غير معالجة</span>
          <span className="text-xl font-black text-white font-mono">{unresolvedAlertsCount}</span>
        </div>
        
        <div className="bg-[#0a0c0e] border border-[#1f2937] p-4 rounded text-center space-y-1">
          <span className="text-[10px] text-amber-500 block font-bold uppercase">تنبيهات نشطة</span>
          <span className="text-xl font-black text-amber-400 font-mono">{warningCount}</span>
        </div>
        
        <div className="bg-[#0a0c0e] border border-[#1f2937] p-4 rounded text-center space-y-1">
          <span className="text-[10px] text-rose-500 block font-bold uppercase">أخطاء حرجة</span>
          <span className="text-xl font-black text-rose-400 font-mono">{errorCount}</span>
        </div>
      </div>

      {/* Main Alert Inbox */}
      <div id="alerts-inbox-header" className="bg-[#111827] border border-[#1f2937] rounded-xl p-5 shadow-lg space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-[#1f2937]">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-sky-400" />
            <h3 className="font-extrabold text-white text-sm uppercase tracking-wide">صندوق رسائل التحذير والتحكم بالأجهزة</h3>
          </div>

          {alerts.length > 0 && (
            <button
              onClick={onClearAllAlerts}
              className="flex items-center gap-1.5 bg-[#0a0c0e] hover:bg-slate-900 text-slate-400 hover:text-rose-400 text-xs px-3 py-1.5 rounded border border-[#1f2937] transition font-bold"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>أرشفة وحلّ الكل</span>
            </button>
          )}
        </div>

        {/* Alerts Stack */}
        <div className="space-y-3 max-h-[500px] overflow-y-auto custom-scrollbar pl-1">
          {alerts.length > 0 ? (
            alerts.map((alert, idx) => {
              // Icon selector per alert type
              let AlertIcon = Info;
              let iconColor = "text-sky-400";
              let cardBorder = "border-[#1f2937]/50 bg-[#0a0c0e]/30";
              let badgeBg = "bg-[#0a0c0e] text-slate-400 border border-[#1f2937]";
              
              if (alert.type === "warning") {
                AlertIcon = AlertTriangle;
                iconColor = "text-amber-400";
                cardBorder = alert.resolved ? "border-[#1f2937]/50 opacity-60 bg-[#0a0c0e]/10" : "border-amber-500/20 bg-[#0a0c0e]/50";
                badgeBg = "bg-amber-500/10 text-amber-500 border border-amber-500/20";
              } else if (alert.type === "error") {
                AlertIcon = XCircle;
                iconColor = "text-rose-400";
                cardBorder = alert.resolved ? "border-[#1f2937]/50 opacity-60 bg-[#0a0c0e]/10" : "border-rose-500/20 bg-[#0a0c0e]/50";
                badgeBg = "bg-rose-500/10 text-rose-400 border border-rose-500/20";
              } else if (alert.type === "success") {
                AlertIcon = CheckCircle2;
                iconColor = "text-emerald-400";
                cardBorder = "border-[#1f2937]/50 bg-[#0a0c0e]/30";
                badgeBg = "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20";
              }

              return (
                <motion.div
                  key={alert.id}
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.04 }}
                  className={`flex flex-col sm:flex-row items-start sm:items-center justify-between p-4 rounded border gap-4 transition-all duration-300 ${cardBorder} ${
                    alert.resolved ? "opacity-45" : "opacity-100"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className={`p-2 bg-[#0a0c0e] border border-[#1f2937] rounded shrink-0 ${iconColor}`}>
                      <AlertIcon className="w-5 h-5" />
                    </div>
                    
                    <div className="space-y-1 text-right">
                      <div className="flex flex-wrap items-center gap-2">
                        {alert.deviceName && (
                          <span className="text-[10px] bg-[#111827] border border-[#1f2937] px-2 py-0.5 rounded text-slate-300 font-bold">
                            {alert.deviceName}
                          </span>
                        )}
                        <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${badgeBg}`}>
                          {alert.type === "error" ? "خطأ حرج" : alert.type === "warning" ? "تنبيه" : alert.type === "success" ? "تم بنجاح" : "معلومة"}
                        </span>
                        <span className="text-[10px] text-slate-500 font-mono font-bold">
                          {new Date(alert.timestamp).toLocaleTimeString("ar-SY", { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                        </span>
                      </div>
                      
                      <p className="text-xs text-slate-350 leading-relaxed font-bold">
                        {alert.message}
                      </p>
                    </div>
                  </div>

                  {/* Action */}
                  {!alert.resolved && (
                    <button
                      onClick={() => onResolveAlert(alert.id)}
                      className="self-end sm:self-auto flex items-center gap-1.5 bg-[#0a0c0e] hover:bg-[#111827] text-emerald-400 hover:text-emerald-300 text-[10px] font-bold py-1.5 px-3 rounded border border-[#1f2937] transition active:scale-95"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>تحديد كمقروء</span>
                    </button>
                  )}
                </motion.div>
              );
            })
          ) : (
            <div className="flex flex-col items-center justify-center py-12 text-slate-500 text-xs space-y-2">
              <ShieldCheck className="w-10 h-10 text-slate-705 text-emerald-500/40" />
              <span>صندوق التنبيهات فارغ تماماً والمعدات آمنة!</span>
            </div>
          )}
        </div>
      </div>

    </div>
  );
}
