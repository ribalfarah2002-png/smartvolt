import React, { useState, useEffect } from "react";
import { Device, ConsumptionRecord, SystemAlert, ReportConfig, ReportMessage } from "./types";
import HomeView from "./components/HomeView";
import DevicesView from "./components/DevicesView";
import AnalyticsView from "./components/AnalyticsView";
import AlertsView from "./components/AlertsView";
import ESPConfigHelper from "./components/ESPConfigHelper";
import { 
  Home, Cpu, BarChart3, Bell, X, Cpu as ChipIcon, 
  HelpCircle, ShieldAlert, CheckCircle 
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

export default function App() {
  const [activeTab, setActiveTab] = useState<"home" | "devices" | "analytics" | "alerts">("home");
  const [devices, setDevices] = useState<Device[]>([]);
  const [alerts, setAlerts] = useState<SystemAlert[]>([]);
  const [history, setHistory] = useState<ConsumptionRecord[]>([]);
  const [reports, setReports] = useState<ReportMessage[]>([]);
  const [reportConfig, setReportConfig] = useState<ReportConfig>({ intervalMinutes: 5, displayMode: "text" });
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("");
  const [showESPModal, setShowESPModal] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Fetch initial system states
  const fetchAllData = async () => {
    try {
      const devRes = await fetch("/api/devices");
      if (devRes.ok) {
        const devData = await devRes.json();
        setDevices(devData);
        // Set dynamic default selected id
        if (!selectedDeviceId && devData.length > 0) {
          setSelectedDeviceId(devData[0].id);
        }
      }

      const alertRes = await fetch("/api/alerts");
      if (alertRes.ok) {
        const alertData = await alertRes.json();
        setAlerts(alertData);
      }

      const analyticRes = await fetch("/api/analytics");
      if (analyticRes.ok) {
        const analyticData = await analyticRes.json();
        setHistory(analyticData.history || []);
        setReports(analyticData.reports || []);
      }
      
      setErrorBanner(null);
    } catch (err) {
      console.error("Error communicating with management server:", err);
      setErrorBanner("فشل الاتصال بخادم الإدارة الذكي. جاري محاولة إعادة الربط...");
    }
  };

  useEffect(() => {
    fetchAllData();
    
    // Set periodic polling loop for real-time electrical measures (every 2.5s)
    const pollInterval = setInterval(() => {
      fetchAllData();
    }, 2500);

    return () => clearInterval(pollInterval);
  }, [selectedDeviceId]);

  // Operations and Handlers

  // Toggle single device ON/OFF
  const handleToggleDevice = async (id: string, state: boolean) => {
    try {
      const res = await fetch("/api/devices/toggle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, updates: { state } })
      });
      if (res.ok) {
        const data = await res.json();
        setDevices(prev => prev.map(d => d.id === id ? data.device : d));
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Update device automation rules (cost limits, run schedules, 24h blocks)
  const handleUpdateDeviceSettings = async (id: string, updates: Partial<Device>) => {
    try {
      const res = await fetch("/api/devices/toggle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, updates })
      });
      if (res.ok) {
        const data = await res.json();
        setDevices(prev => prev.map(d => d.id === id ? data.device : d));
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Add new device to database
  const handleAddDevice = async (name: string, tariffSYP: number) => {
    try {
      const res = await fetch("/api/devices/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, tariffSYP })
      });
      if (res.ok) {
        const data = await res.json();
        setDevices(prev => [...prev, data.device]);
        setSelectedDeviceId(data.device.id);
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Delete device from list
  const handleDeleteDevice = async (id: string) => {
    try {
      const res = await fetch(`/api/devices/${id}`, {
        method: "DELETE"
      });
      if (res.ok) {
        setDevices(prev => prev.filter(d => d.id !== id));
        // Reset selection index
        const remaining = devices.filter(d => d.id !== id);
        if (remaining.length > 0) {
          setSelectedDeviceId(remaining[0].id);
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Clear or resolve single alert warning
  const handleResolveAlert = async (id: string) => {
    try {
      const res = await fetch("/api/alerts/resolve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id })
      });
      if (res.ok) {
        setAlerts(prev => prev.map(a => a.id === id ? { ...a, resolved: true } : a));
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Clear all alerts
  const handleClearAllAlerts = async () => {
    try {
      const res = await fetch("/api/alerts/clear-all", {
        method: "POST"
      });
      if (res.ok) {
        setAlerts(prev => prev.map(a => ({ ...a, resolved: true })));
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Auto-resolve (mark as read/resolved) all alerts when navigating to or viewing the alerts tab
  useEffect(() => {
    if (activeTab === "alerts") {
      const hasUnresolved = alerts.some(a => !a.resolved);
      if (hasUnresolved) {
        handleClearAllAlerts();
      }
    }
  }, [activeTab, alerts]);

  // Configure alerts deliveries configs
  const handleUpdateReportConfig = async (configUpdates: Partial<ReportConfig>) => {
    try {
      const updatedConfig = { ...reportConfig, ...configUpdates };
      setReportConfig(updatedConfig);
      
      await fetch("/api/report-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatedConfig)
      });
    } catch (err) {
      console.error(err);
    }
  };

  // Manually trigger a test periodic alerts summary report
  const handleTriggerInstantReport = async () => {
    try {
      const res = await fetch("/api/reports/trigger", { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        setReports(data.reports);
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Calc unresolved notifications badge
  const unreadAlertsCount = alerts.filter(a => !a.resolved).length;

  return (
    <div id="application-container" className="min-h-screen bg-[#0a0c0e] text-[#e0e2e5] font-sans flex flex-col antialiased select-none selection:bg-sky-500/30 selection:text-sky-200">
      
      {/* Top Header Navigation Strip */}
      <header id="main-dashboard-header" className="sticky top-0 z-30 bg-[#111827] border-b border-[#1f2937] px-4 py-3.5">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-sky-600 rounded-xl flex items-center justify-center shadow-lg shadow-sky-500/10">
              <ChipIcon className="w-5 h-5 text-white animate-pulse" />
            </div>
            <div>
              <h1 className="text-base font-extrabold text-white leading-tight font-sans tracking-tight">SMARTVOLT <span className="text-xs font-normal text-sky-400 uppercase ml-2 select-none">Live Connection</span></h1>
              <p className="text-[10px] text-slate-400">منظومة ترشيد الاستهلاك والمراقبة الفورية للأحمال الكهربائية</p>
            </div>
          </div>

          {/* Quick link to ESP8266 documentation guide */}
          <button
            onClick={() => setShowESPModal(true)}
            className="flex items-center gap-1.5 bg-[#0a0c0e] border border-[#374151] hover:border-sky-500/40 text-xs px-3 py-2 rounded-lg text-slate-300 transition-all duration-300"
          >
            <HelpCircle className="w-3.5 h-3.5 text-sky-400" />
            <span>ربط العتاد (ESP8266)</span>
          </button>
        </div>
      </header>

      {/* Network offline / server connection loss warning message banner */}
      {errorBanner && (
        <div className="bg-rose-600 text-white text-center py-2 px-4 text-xs font-bold font-sans animate-pulse">
          ⚠️ {errorBanner}
        </div>
      )}

      {/* Primary Scrollable Application Stage Workspace */}
      <main id="viewports-stage" className="flex-1 w-full max-w-4xl mx-auto px-4 pt-6 pb-24">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.2 }}
          >
            {activeTab === "home" && (
              <HomeView
                devices={devices}
                onToggleDevice={handleToggleDevice}
                onOpenESPConfig={() => setShowESPModal(true)}
                onSelectDeviceAndNavigate={(id) => {
                  setSelectedDeviceId(id);
                  setActiveTab("devices");
                }}
              />
            )}
            
            {activeTab === "devices" && (
              <DevicesView
                devices={devices}
                selectedDeviceId={selectedDeviceId}
                onSelectDevice={setSelectedDeviceId}
                onAddDevice={handleAddDevice}
                onDeleteDevice={handleDeleteDevice}
                onUpdateDeviceSettings={handleUpdateDeviceSettings}
              />
            )}

            {activeTab === "analytics" && (
              <AnalyticsView
                devices={devices}
                history={history}
                reports={reports}
                reportConfig={reportConfig}
                onUpdateReportConfig={handleUpdateReportConfig}
                onTriggerInstantReport={handleTriggerInstantReport}
              />
            )}

            {activeTab === "alerts" && (
              <AlertsView
                alerts={alerts}
                onResolveAlert={handleResolveAlert}
                onClearAllAlerts={handleClearAllAlerts}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Floating Modal for ESP8266 integration code blocks */}
      {showESPModal && (
        <div className="fixed inset-0 z-50 bg-[#0a0c0e]/90 backdrop-blur-sm flex items-center justify-center p-4">
          <motion.div 
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="w-full max-w-2xl bg-[#111827] border border-[#1f2937] rounded-2xl p-6 shadow-2xl overflow-y-auto max-h-[90vh] relative custom-scrollbar"
          >
            <button
              onClick={() => setShowESPModal(false)}
              className="absolute top-4 left-4 p-2 bg-[#0a0c0e] hover:bg-[#1f2937] text-slate-400 hover:text-white rounded-lg border border-[#374151] transition"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="mt-2">
              <ESPConfigHelper />
            </div>
          </motion.div>
        </div>
      )}

      {/* Sticky Bottom Tabbed Navigation Menu bar */}
      <nav id="bottom-dock-navbar" className="fixed bottom-0 left-0 right-0 z-40 bg-[#111827] border-t border-[#1f2937] py-2.5 px-4 shadow-2xl">
        <div className="max-w-md mx-auto flex items-center justify-around">
          
          {/* Tab 1: Home (الرئيسية) */}
          <button
            onClick={() => setActiveTab("home")}
            className={`flex flex-col items-center gap-1 text-[11px] font-bold transition-all relative py-1 px-3 ${
              activeTab === "home" ? "text-sky-450 text-sky-400" : "text-slate-500 hover:text-slate-300"
            }`}
          >
            <Home className="w-5 h-5" />
            <span>الرئيسية</span>
            {activeTab === "home" && (
              <motion.div layoutId="activeTabIndicator" className="absolute bottom-0 h-0.5 w-6 bg-sky-400 rounded-full" />
            )}
          </button>

          {/* Tab 2: Devices (الأجهزة والتحكم) */}
          <button
            onClick={() => setActiveTab("devices")}
            className={`flex flex-col items-center gap-1 text-[11px] font-bold transition-all relative py-1 px-3 ${
              activeTab === "devices" ? "text-sky-450 text-sky-400" : "text-slate-500 hover:text-slate-300"
            }`}
          >
            <Cpu className="w-5 h-5" />
            <span>الأجهزة</span>
            {activeTab === "devices" && (
              <motion.div layoutId="activeTabIndicator" className="absolute bottom-0 h-0.5 w-6 bg-sky-400 rounded-full" />
            )}
          </button>

          {/* Tab 3: Analytics (التحليلات والتقارير) */}
          <button
            onClick={() => setActiveTab("analytics")}
            className={`flex flex-col items-center gap-1 text-[11px] font-bold transition-all relative py-1 px-3 ${
              activeTab === "analytics" ? "text-sky-450 text-sky-400" : "text-slate-500 hover:text-slate-300"
            }`}
          >
            <BarChart3 className="w-5 h-5" />
            <span>التحليلات</span>
            {activeTab === "analytics" && (
              <motion.div layoutId="activeTabIndicator" className="absolute bottom-0 h-0.5 w-6 bg-sky-400 rounded-full" />
            )}
          </button>

          {/* Tab 4: Alerts (تنبيهات النظام) */}
          <button
            onClick={() => setActiveTab("alerts")}
            className={`flex flex-col items-center gap-1 text-[11px] font-bold transition-all relative py-1 px-3 ${
              activeTab === "alerts" ? "text-sky-450 text-sky-400" : "text-slate-500 hover:text-slate-300"
            }`}
          >
            <div className="relative">
              <Bell className="w-5 h-5" />
              {unreadAlertsCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 bg-rose-500 text-white font-mono text-[9px] font-black h-4 w-4 rounded-full flex items-center justify-center animate-bounce">
                  {unreadAlertsCount}
                </span>
              )}
            </div>
            <span>التنبيهات</span>
            {activeTab === "alerts" && (
              <motion.div layoutId="activeTabIndicator" className="absolute bottom-0 h-0.5 w-6 bg-sky-400 rounded-full" />
            )}
          </button>

        </div>
      </nav>

    </div>
  );
}
