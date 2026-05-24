import React from "react";
import { Device } from "../types";
import { Power, Zap, Coins, Wifi, WifiOff, AlertTriangle, ChevronLeft, Cpu } from "lucide-react";
import { motion } from "motion/react";

interface HomeViewProps {
  devices: Device[];
  onToggleDevice: (id: string, state: boolean) => void;
  onOpenESPConfig: () => void;
  onSelectDeviceAndNavigate?: (id: string) => void;
}

export default function HomeView({ devices, onToggleDevice, onOpenESPConfig, onSelectDeviceAndNavigate }: HomeViewProps) {
  // Calculations
  const totalKwh = Number((devices.reduce((acc, d) => acc + d.energyWh, 0) / 1000).toFixed(2));
  const totalCost = Math.round(devices.reduce((acc, d) => acc + (d.energyWh / 1000) * d.tariffSYP, 0));
  const activeCount = devices.filter(d => d.state).length;

  // Let's analyze average Syrian grid voltage from active devices to show state
  const activeWithVoltage = devices.filter(d => d.voltage > 0);
  const avgVoltage = activeWithVoltage.length > 0 
    ? Math.round(activeWithVoltage.reduce((sum, d) => sum + d.voltage, 0) / activeWithVoltage.length)
    : 220;

  return (
    <div id="home-view-container" className="space-y-6 pb-20 font-sans" style={{ direction: "rtl" }}>
      {/* Top Banner Dashboard Card */}
      <div id="home-hero-card" className="relative overflow-hidden bg-[#111827] text-[#e0e2e5] rounded-xl p-5 shadow-xl border border-[#1f2937]">
        <div className="absolute top-0 right-0 w-64 h-64 bg-sky-500/5 rounded-full blur-3xl -mr-16 -mt-16 pointer-events-none"></div>
        
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2 bg-[#0a0c0e] border border-[#374151] px-3 py-1 rounded text-xs text-sky-400">
            <Zap className="w-4 h-4 text-emerald-400 animate-pulse" />
            <span className="font-bold tracking-wider">SMARTVOLT LIVE CONNECTION</span>
          </div>
          <span className="text-[10px] uppercase font-bold text-gray-400 font-mono tracking-wider">Damascus, SYP Grid</span>
        </div>

        {/* Total Cost and Consumption Display */}
        <div id="consumption-top-grid" className="grid grid-cols-2 gap-4 pb-4 border-b border-[#1f2937] mb-4">
          <div className="space-y-1">
            <span className="text-[10px] uppercase text-gray-500 font-semibold block">إجمالي الاستهلاك الحالي</span>
            <div className="flex items-baseline gap-1">
              <span className="text-3xl font-extrabold tracking-tight font-mono text-sky-400">{totalKwh.toLocaleString("ar-SY")}</span>
              <span className="text-xs text-gray-450 font-sans">kWh</span>
            </div>
          </div>
          
          <div className="space-y-1 border-r border-[#1f2937] pr-4">
            <span className="text-[10px] uppercase text-gray-500 font-semibold block">إجمالي التكلفة الكهربائية</span>
            <div className="flex items-baseline gap-1">
              <span className="text-3xl font-bold tracking-tight text-emerald-400 font-mono">{totalCost.toLocaleString("ar-SY")}</span>
              <span className="text-xs text-emerald-300">ل.س</span>
            </div>
          </div>
        </div>

        {/* Micro System Ticker */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-300 font-mono">
          <div className="flex items-center gap-1.5">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <span className="text-[11px] text-gray-450">الأجهزة الشغالة: <span className="text-sky-400 font-bold">{activeCount}</span> من أصل <span className="text-gray-300 font-bold">{devices.length}</span></span>
          </div>

          <div className="flex items-center gap-1.5 bg-[#0a0c0e] px-2.5 py-1 rounded border border-[#1f2937] text-slate-300">
            <span className="text-[10px] text-gray-500 uppercase">متوسط جهد التغذية: </span>
            <span className={`font-bold ${avgVoltage < 200 ? 'text-amber-400' : 'text-emerald-400'}`}>
              {avgVoltage}V VAC
            </span>
            {avgVoltage < 200 && <AlertTriangle className="w-3.5 h-3.5 text-amber-500 inline" />}
          </div>
        </div>
      </div>

      {/* Hardware Connection Card */}
      <div 
        id="quick-hardware-gateway" 
        onClick={onOpenESPConfig}
        className="group flex items-center justify-between p-4 bg-[#111827] border border-[#1f2937] hover:border-sky-500/40 rounded-xl cursor-pointer transition-all duration-300 shadow-md active:scale-[0.99]"
      >
        <div className="flex items-center gap-3">
          <div className="p-3 bg-[#0a0c0e] border border-[#1f2937] text-sky-400 rounded-lg group-hover:border-sky-500/40 transition-all duration-300">
            <Cpu className="w-5 h-5 animate-pulse" />
          </div>
          <div>
            <h4 className="font-bold text-sm text-white group-hover:text-sky-400 transition-colors">تكوين عتاد الاتصال ESP8266 والمنفذ المادي</h4>
            <p className="text-xs text-gray-400">مشاهدة كود البث الحي (C++ / Arduino) لربط المودم والتحكم بالريليه الحقيقية</p>
          </div>
        </div>
        <ChevronLeft className="w-4 h-4 text-slate-500 group-hover:text-sky-400 transition-colors transform group-hover:-translate-x-1" />
      </div>

      {/* Individual Devices Monitoring Section */}
      <div id="devices-list-section" className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
            <span className="w-2 rounded bg-sky-500 h-4 inline-block"></span>
            مراقبة الأحمال واستطاعة الأجهزة
          </h3>
          <span className="text-[10px] bg-[#111827] border border-[#1f2937] text-sky-400 px-2.5 py-1 rounded font-mono uppercase font-bold tracking-wider">Updates Live</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {devices.map((device, idx) => {
            const devKwh = Number((device.energyWh / 1000).toFixed(3));
            const devCost = Math.round(devKwh * device.tariffSYP);
            
            return (
              <motion.div
                key={device.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.05 }}
                onClick={() => onSelectDeviceAndNavigate?.(device.id)}
                className={`group relative overflow-hidden bg-[#111827] border rounded-xl p-5 hover:shadow-lg transition-all duration-300 cursor-pointer hover:border-sky-500/40 ${
                  device.state 
                    ? "border-sky-500/30 bg-[#111827]" 
                    : "border-[#1f2937] bg-[#111827]/60"
                }`}
              >
                {/* Connection Status Icon */}
                <span className="absolute top-4 left-4 flex items-center gap-1 z-10">
                  {device.isConnected ? (
                    <span className="flex items-center gap-1 bg-emerald-500/10 text-emerald-400 text-[10px] px-2 py-0.5 rounded border border-emerald-500/20 font-bold font-mono">
                      <Wifi className="w-3 h-3" />
                      <span>متصل (ESP)</span>
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 bg-[#0a0c0e] border border-[#1f2937] text-slate-400 text-[10px] px-2 py-0.5 rounded font-mono">
                      <WifiOff className="w-3 h-3" />
                      <span>محاكاة</span>
                    </span>
                  )}
                </span>

                <div className="flex items-start justify-between mb-4">
                  <div className="space-y-1">
                    <h4 className="font-bold text-base text-white group-hover:text-sky-450 group-hover:text-sky-400 transition-colors">{device.name}</h4>
                    <span className={`text-[10px] px-2 py-0.5 rounded inline-block font-mono font-bold ${
                      device.mode === 'auto' 
                        ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20' 
                        : 'bg-sky-500/10 text-sky-400 border border-sky-500/20'
                    }`}>
                      {device.mode === 'auto' ? 'تحكّم تلقائي' : 'تحكّم يدوي'}
                    </span>
                  </div>

                  {/* Switch toggle control */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleDevice(device.id, !device.state);
                    }}
                    className={`relative inline-flex h-7 w-13 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      device.state ? "bg-sky-600" : "bg-[#0a0c0e] border-[#374151]"
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                        device.state ? "-translate-x-6" : "translate-x-0"
                      } flex items-center justify-center`}
                    >
                      <Power className={`w-3 h-3 ${device.state ? 'text-sky-600' : 'text-slate-500'}`} />
                    </span>
                  </button>
                </div>

                {/* Individual Device Consumption details */}
                <div id={`device-stat-grid-${device.id}`} className="grid grid-cols-2 gap-3 border-t border-[#1f2937] pt-3">
                  <div className="space-y-0.5">
                    <span className="text-[10px] text-gray-500 uppercase font-semibold">الاستهلاك المنفصل</span>
                    <div className="flex items-baseline gap-1">
                      <span className="text-sm font-bold text-slate-100 font-mono text-sky-400">{devKwh}</span>
                      <span className="text-[10px] text-gray-400">kWh</span>
                    </div>
                  </div>

                  <div className="space-y-0.5 border-r border-[#1f2937] pr-3">
                    <span className="text-[10px] text-gray-400 uppercase font-semibold">التكلفة المالية المقدرة</span>
                    <div className="flex items-baseline gap-1">
                      <span className="text-sm font-bold text-emerald-400 font-mono">{devCost.toLocaleString("ar-SY")}</span>
                      <span className="text-[10px] text-emerald-500">ل.س</span>
                    </div>
                  </div>
                </div>

                {/* Sub cost limits meter display */}
                {device.costLimitActive && device.costProgress > 0 && (
                  <div className="mt-3 bg-[#0a0c0e] p-2.5 rounded border border-[#1f2937]">
                    <div className="flex justify-between items-center text-[10px] mb-1">
                      <span className="text-slate-400 font-medium">الحد الأقصى للتكلفة ({device.costLimitValue} ل.س)</span>
                      <span className={`font-mono font-bold ${device.costProgress >= 90 ? 'text-rose-450 text-rose-400' : device.costProgress >= 70 ? 'text-amber-450 text-amber-400' : 'text-sky-450 text-sky-400'}`}>
                        {device.costProgress}%
                      </span>
                    </div>
                    <div className="w-full bg-[#111827] h-1.5 rounded overflow-hidden">
                      <div 
                        className={`h-full rounded transition-all duration-300 ${
                          device.costProgress >= 90 ? 'bg-rose-500' : device.costProgress >= 70 ? 'bg-amber-500' : 'bg-sky-500'
                        }`}
                        style={{ width: `${device.costProgress}%` }}
                      ></div>
                    </div>
                  </div>
                )}
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
