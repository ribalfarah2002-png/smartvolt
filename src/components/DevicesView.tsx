import React, { useState } from "react";
import { Device } from "../types";
import { 
  Plus, Trash2, Power, Settings, Clock, CreditCard, RotateCw, 
  HelpCircle, Zap, ShieldAlert, Award, ChevronDown, Check,
  Edit3, Lock, Unlock
} from "lucide-react";
import { motion } from "motion/react";

function polarToCartesian(centerX: number, centerY: number, radius: number, angleInDegrees: number) {
  const angleInRadians = (angleInDegrees - 90) * Math.PI / 180.0;
  return {
    x: centerX + (radius * Math.cos(angleInRadians)),
    y: centerY + (radius * Math.sin(angleInRadians))
  };
}

function describeDonutSegment(x: number, y: number, innerRadius: number, outerRadius: number, startAngle: number, endAngle: number) {
  if (Math.abs(startAngle - endAngle) < 0.1) return "";
  let diff = endAngle - startAngle;
  if (diff < 0) diff += 360;
  if (diff >= 359.9) {
    return `M ${x} ${y - outerRadius} 
            A ${outerRadius} ${outerRadius} 0 1 1 ${x - 0.01} ${y - outerRadius} 
            Z 
            M ${x} ${y - innerRadius} 
            A ${innerRadius} ${innerRadius} 0 1 0 ${x - 0.01} ${y - innerRadius} 
            Z`;
  }

  const startOuter = polarToCartesian(x, y, outerRadius, startAngle);
  const endOuter = polarToCartesian(x, y, outerRadius, endAngle);
  const startInner = polarToCartesian(x, y, innerRadius, startAngle);
  const endInner = polarToCartesian(x, y, innerRadius, endAngle);
  
  const largeArcFlag = diff <= 180 ? "0" : "1";
  
  return [
    "M", startOuter.x, startOuter.y,
    "A", outerRadius, outerRadius, 0, largeArcFlag, 1, endOuter.x, endOuter.y,
    "L", endInner.x, endInner.y,
    "A", innerRadius, innerRadius, 0, largeArcFlag, 0, startInner.x, startInner.y,
    "Z"
  ].join(" ");
}

interface DevicesViewProps {
  devices: Device[];
  selectedDeviceId: string;
  onSelectDevice: (id: string) => void;
  onAddDevice: (name: string, tariff: number) => void;
  onDeleteDevice: (id: string) => void;
  onUpdateDeviceSettings: (id: string, updates: Partial<Device>) => void;
}

export default function DevicesView({
  devices,
  selectedDeviceId,
  onSelectDevice,
  onAddDevice,
  onDeleteDevice,
  onUpdateDeviceSettings
}: DevicesViewProps) {
  const [newDeviceName, setNewDeviceName] = useState("");
  const [newTariff, setNewTariff] = useState(250);
  const [showAddForm, setShowAddForm] = useState(false);

  // Form states for Selected Device Settings
  const [costLimitInput, setCostLimitInput] = useState("");
  
  // Cyclic scheduler states
  const [runValue, setRunValue] = useState(60);
  const [pauseValue, setPauseValue] = useState(30);

  // High precision dynamic circular schedule states
  const [intervals, setIntervals] = useState<{ startMin: number; endMin: number }[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStartMin, setDragStartMin] = useState<number | null>(null);
  const [dragCurrentMin, setDragCurrentMin] = useState<number | null>(null);
  const [hoveredMin, setHoveredMin] = useState<number | null>(null);
  const [isEditingSchedule, setIsEditingSchedule] = useState(false);

  const svgRef = React.useRef<SVGSVGElement>(null);

  const selectedDevice = devices.find(d => d.id === selectedDeviceId) || devices[0];

  if (!selectedDevice) {
    return (
      <div className="text-center py-10 text-slate-400">
        لم يتم العثور على أي أجهزة مضافة بعد.
      </div>
    );
  }

  // Handle add device click
  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeviceName.trim()) return;
    onAddDevice(newDeviceName, newTariff);
    setNewDeviceName("");
    setShowAddForm(false);
  };

  // Reconstruct intervals from existing schedule24h as a fallback
  const reconstructIntervalsFrom24h = () => {
    if (!selectedDevice) return;
    const temp: { startMin: number; endMin: number }[] = [];
    let currentStart: number | null = null;
    for (let h = 0; h < 24; h++) {
      if (selectedDevice.schedule24h[h]) {
        if (currentStart === null) currentStart = h * 60;
      } else {
        if (currentStart !== null) {
          temp.push({ startMin: currentStart, endMin: h * 60 - 1 });
          currentStart = null;
        }
      }
    }
    if (currentStart !== null) {
      temp.push({ startMin: currentStart, endMin: 1439 });
    }
    setIntervals(temp);
  };

  // Sync selected device properties and load precise intervals on change
  React.useEffect(() => {
    if (selectedDevice) {
      setRunValue(selectedDevice.runDuration);
      setPauseValue(selectedDevice.pauseDuration);
      setIsEditingSchedule(false);
      
      const saved = localStorage.getItem(`device_intervals_${selectedDevice.id}`);
      if (saved) {
        try {
          setIntervals(JSON.parse(saved));
        } catch (e) {
          reconstructIntervalsFrom24h();
        }
      } else {
        reconstructIntervalsFrom24h();
      }
    }
  }, [selectedDevice?.id]);

  const updateIntervals = (newIntervals: { startMin: number; endMin: number }[]) => {
    setIntervals(newIntervals);
    if (!selectedDevice) return;
    localStorage.setItem(`device_intervals_${selectedDevice.id}`, JSON.stringify(newIntervals));
    
    // Map intervals to 24x boolean array
    const activeHours = Array(24).fill(false);
    for (let h = 0; h < 24; h++) {
      const hourStart = h * 60;
      const hourEnd = h * 60 + 59;
      activeHours[h] = newIntervals.some(interval => {
        const { startMin, endMin } = interval;
        if (startMin <= endMin) {
          return (hourEnd >= startMin && hourStart <= endMin);
        } else {
          // Cross Midnight
          return (hourEnd >= startMin || hourStart <= endMin);
        }
      });
    }
    onUpdateDeviceSettings(selectedDevice.id, { schedule24h: activeHours });
  };

  // Save settings directly in seconds
  const handleSaveCyclicTimer = () => {
    onUpdateDeviceSettings(selectedDevice.id, {
      runDuration: runValue,
      pauseDuration: pauseValue,
      scheduleActive: true
    });
  };

  // 24-hour hour helper
  const hourLabels = Array.from({ length: 24 }, (_, i) => {
    const ampm = i >= 12 ? "م" : "ص";
    const displayHour = i % 12 === 0 ? 12 : i % 12;
    return `${displayHour} ${ampm}`;
  });

  const isCoordinatesInRing = (e: React.MouseEvent<SVGSVGElement> | React.TouchEvent<SVGSVGElement>) => {
    if (!svgRef.current) return false;
    const rect = svgRef.current.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    
    let clientX, clientY;
    if ('touches' in e) {
      if (e.touches && e.touches.length > 0) {
        clientX = e.touches[0].clientX;
        clientY = e.touches[0].clientY;
      } else if ('changedTouches' in e && e.changedTouches && e.changedTouches.length > 0) {
        clientX = e.changedTouches[0].clientX;
        clientY = e.changedTouches[0].clientY;
      } else {
        return false;
      }
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }
    
    const dx = clientX - centerX;
    const dy = clientY - centerY;
    const pxDistance = Math.sqrt(dx * dx + dy * dy);
    // Convert screen px distance to SVG coordinate units (where 142 is center to outer edge of bounding box)
    const svgDistance = rect.width ? (pxDistance * (284 / rect.width)) : pxDistance;
    
    // Accept only within the ring's active visual width (inner radius ~75 to outer limit ~142)
    return svgDistance >= 75 && svgDistance <= 142;
  };

  const getMinuteFromCoordinates = (e: React.MouseEvent<SVGSVGElement> | React.TouchEvent<SVGSVGElement>) => {
    if (!svgRef.current) return 0;
    const rect = svgRef.current.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    
    let clientX, clientY;
    if ('touches' in e) {
      if (e.touches && e.touches.length > 0) {
        clientX = e.touches[0].clientX;
        clientY = e.touches[0].clientY;
      } else if ('changedTouches' in e && e.changedTouches && e.changedTouches.length > 0) {
        clientX = e.changedTouches[0].clientX;
        clientY = e.changedTouches[0].clientY;
      } else {
        return 0;
      }
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }
    
    const dx = clientX - centerX;
    const dy = clientY - centerY;
    
    let angleRad = Math.atan2(dy, dx);
    let angleDeg = angleRad * (180 / Math.PI);
    
    // Align 0 deg with -90 (the top)
    let angle = angleDeg + 90;
    if (angle < 0) angle += 360;
    angle = angle % 360;
    
    const totalMinutes = Math.round((angle / 360) * 1440);
    // Snap to 5 minutes
    const snapped = (Math.round(totalMinutes / 5) * 5) % 1440;
    return snapped;
  };

  const handleMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!isEditingSchedule) return;
    if (e.button !== 0) return; // Left click only
    if (!isCoordinatesInRing(e)) return; // Only trigger if click is on the ring
    const min = getMinuteFromCoordinates(e);
    setDragStartMin(min);
    setDragCurrentMin(min);
    setIsDragging(true);
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!isEditingSchedule) {
      setHoveredMin(null);
      return;
    }
    const min = getMinuteFromCoordinates(e);
    if (isCoordinatesInRing(e)) {
      setHoveredMin(min);
    } else {
      setHoveredMin(null);
    }
    if (isDragging && dragStartMin !== null) {
      setDragCurrentMin(min);
    }
  };

  const handleMouseUp = () => {
    if (isDragging && dragStartMin !== null && dragCurrentMin !== null) {
      if (Math.abs(dragStartMin - dragCurrentMin) >= 5) {
        const newInterval = { startMin: dragStartMin, endMin: dragCurrentMin };
        updateIntervals([...intervals, newInterval]);
      }
    }
    setIsDragging(false);
    setDragStartMin(null);
    setDragCurrentMin(null);
  };

  React.useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const handleNativeTouchStart = (e: TouchEvent) => {
      if (!isEditingSchedule) return;
      if (!isCoordinatesInRing(e as any)) return;
      
      if (e.cancelable) e.preventDefault();
      const min = getMinuteFromCoordinates(e as any);
      setDragStartMin(min);
      setDragCurrentMin(min);
      setIsDragging(true);
    };

    const handleNativeTouchMove = (e: TouchEvent) => {
      if (!isEditingSchedule) {
        setHoveredMin(null);
        return;
      }
      const min = getMinuteFromCoordinates(e as any);
      if (isCoordinatesInRing(e as any)) {
        setHoveredMin(min);
      } else {
        setHoveredMin(null);
      }
      if (isDragging && dragStartMin !== null) {
        if (e.cancelable) e.preventDefault();
        setDragCurrentMin(min);
      }
    };

    const handleNativeTouchEnd = () => {
      if (isDragging && dragStartMin !== null && dragCurrentMin !== null) {
        if (Math.abs(dragStartMin - dragCurrentMin) >= 5) {
          const newInterval = { startMin: dragStartMin, endMin: dragCurrentMin };
          updateIntervals([...intervals, newInterval]);
        }
      }
      setIsDragging(false);
      setDragStartMin(null);
      setDragCurrentMin(null);
    };

    svgEl.addEventListener('touchstart', handleNativeTouchStart, { passive: false });
    svgEl.addEventListener('touchmove', handleNativeTouchMove, { passive: false });
    svgEl.addEventListener('touchend', handleNativeTouchEnd, { passive: false });

    return () => {
      svgEl.removeEventListener('touchstart', handleNativeTouchStart);
      svgEl.removeEventListener('touchmove', handleNativeTouchMove);
      svgEl.removeEventListener('touchend', handleNativeTouchEnd);
    };
  }, [isEditingSchedule, isDragging, dragStartMin, dragCurrentMin, intervals]);

  const formatMinutes = (m: number | null) => {
    if (m === null) return "";
    const h = Math.floor(m / 60);
    const min = Math.floor(m % 60);
    const displayHour = String(h).padStart(2, "0");
    const displayMin = String(min).padStart(2, "0");
    return `${displayHour}:${displayMin}`;
  };

  // Set all hours helper
  const setAll24Hours = (state: boolean) => {
    if (!isEditingSchedule) return;
    if (state) {
      updateIntervals([{ startMin: 0, endMin: 1439 }]);
    } else {
      updateIntervals([]);
    }
  };

  // Calculate price dynamically for circle SVG
  const deviceCost = Math.round((selectedDevice.energyWh / 1000) * selectedDevice.tariffSYP);
  const costPercent = selectedDevice.costLimitValue > 0 
    ? Math.min(100, Math.round((deviceCost / selectedDevice.costLimitValue) * 100))
    : 0;

  // SVG parameters for progress circle
  const radius = 60;
  const strokeWidth = 10;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (costPercent / 100) * circumference;

  return (
    <div id="devices-view-main" className="space-y-6 pb-20 font-sans" style={{ direction: "rtl" }}>
      
      {/* Selector and Adding Section */}
      <div id="device-selection-box" className="bg-[#111827] border border-[#1f2937] rounded-xl p-5 shadow-lg">
        <label className="block text-xs text-slate-400 mb-2 font-bold uppercase tracking-wider">اختر الجهاز لتهيئة وضع العمل والقراءات:</label>
        
        <div className="flex flex-wrap gap-3 items-center">
          <div className="relative flex-1 min-w-[180px]">
            <select
              value={selectedDeviceId}
              onChange={(e) => onSelectDevice(e.target.value)}
              className="w-full bg-[#0a0c0e] border border-[#374151] text-white rounded py-3 px-4 pr-10 text-sm focus:outline-none focus:border-sky-500 appearance-none cursor-pointer font-bold"
            >
              {devices.map(d => (
                <option key={d.id} value={d.id}>
                  {d.name} {d.isConnected ? "🔌" : "⚙️"}
                </option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-slate-400 absolute left-4 top-3.5 pointer-events-none" />
          </div>

          <button
            onClick={() => setShowAddForm(!showAddForm)}
            className="flex items-center gap-2 bg-sky-600 hover:bg-sky-500 text-white font-bold text-sm px-4 py-3 rounded transition active:scale-95 uppercase tracking-wider"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة جهاز جديد</span>
          </button>

          {devices.length > 1 && (
            <button
              onClick={() => onDeleteDevice(selectedDevice.id)}
              className="p-3 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 rounded transition"
              title="حذف الجهاز الحالي"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Adding Form Section */}
        {showAddForm && (
          <motion.form
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            onSubmit={handleCreate}
            className="mt-4 p-4 bg-[#0a0c0e] border border-[#1f2937] rounded-lg space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1 font-semibold">اسم الجهاز الكهربائي (مثال: المدفأة):</label>
                <input
                  type="text"
                  required
                  value={newDeviceName}
                  onChange={(e) => setNewDeviceName(e.target.value)}
                  placeholder="أدخل اسم الجهاز هنا..."
                  className="w-full bg-[#111827] border border-[#374151] text-white placeholder-slate-650 text-xs rounded p-2.5 focus:outline-none focus:border-sky-500 font-bold"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1 font-semibold">تعرفة الكيلوواط الساعي (ل.س):</label>
                <input
                  type="number"
                  required
                  value={newTariff}
                  onChange={(e) => setNewTariff(Number(e.target.value))}
                  placeholder="250"
                  className="w-full bg-[#111827] border border-[#374151] text-white rounded p-2.5 text-xs focus:outline-none focus:border-sky-500 font-bold"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 text-xs pt-1">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="bg-[#111827] border border-[#374151] text-slate-350 hover:bg-slate-800 px-3 py-2 rounded font-bold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold px-4 py-2 rounded transition"
              >
                حفظ الجهاز
              </button>
            </div>
          </motion.form>
        )}
      </div>

      {/* Selected Device Core Controller Widget */}
      <div id="selected-device-dashboard" className="bg-[#111827] border border-[#1f2937] rounded-xl p-6 space-y-6">
        <div id="widget-header-row" className="flex items-center justify-between border-b border-[#1f2937] pb-4">
          <div>
            <h3 className="text-lg font-extrabold text-white">{selectedDevice.name}</h3>
            <span className="text-xs text-slate-400">
              التعرفة المالية الخاصة: {selectedDevice.tariffSYP} ليرة سورية/كيلوواط
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-400">{selectedDevice.state ? "يعمل الآن" : "مطفأ"}</span>
            <button
              onClick={() => onUpdateDeviceSettings(selectedDevice.id, { state: !selectedDevice.state })}
              className={`p-3 rounded-full transition-all duration-300 ${
                selectedDevice.state 
                  ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40" 
                  : "bg-[#0a0c0e] text-slate-400 border border-[#374151]"
              }`}
            >
              <Power className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Mode Toggles: Manual vs Auto */}
        <div className="space-y-4">
          <label className="block text-xs text-slate-400 font-bold uppercase tracking-wider">طريقة تشغيل الجهاز ونظام الأتمتة:</label>
          <div className="grid grid-cols-2 gap-4">
            <button
              onClick={() => onUpdateDeviceSettings(selectedDevice.id, { mode: "manual" })}
              className={`p-4 rounded-xl text-center border font-bold transition-all ${
                selectedDevice.mode === "manual"
                  ? "bg-sky-600/10 text-sky-400 border-sky-500/40"
                  : "bg-[#0a0c0e] text-slate-450 border border-[#1f2937] hover:bg-slate-900/80"
              }`}
            >
              ⚙️ تحكم يدوي (Manual)
            </button>
            
            <button
              onClick={() => onUpdateDeviceSettings(selectedDevice.id, { mode: "auto" })}
              className={`p-4 rounded-xl text-center border font-bold transition-all ${
                selectedDevice.mode === "auto"
                  ? "bg-amber-600/10 text-amber-400 border-amber-500/40 animate-pulse"
                  : "bg-[#0a0c0e] text-slate-455 border border-[#1f2937] hover:bg-slate-900/80"
              }`}
            >
              🤖 تحكّم تلقائي (Auto)
            </button>
          </div>
        </div>

        {/* Detailed Auto Mode Options */}
        {selectedDevice.mode === "auto" && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6 pt-4 border-t border-[#1f2937]"
          >
            {/* 1. Limit Cost Automation */}
            <div id="cost-automation-panel" className="bg-[#0a0c0e] p-5 rounded-lg border border-[#1f2937] space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-amber-400" />
                  <span className="font-bold text-sm text-white">1. الحد الأقصى لتكلفة الكهرباء</span>
                </div>
                
                <button
                  onClick={() => onUpdateDeviceSettings(selectedDevice.id, { costLimitActive: !selectedDevice.costLimitActive })}
                  className={`px-3 py-1.5 rounded text-xs font-bold ${
                    selectedDevice.costLimitActive 
                      ? "bg-amber-500/20 text-amber-400 border border-amber-500/30" 
                      : "bg-[#111827] text-slate-400 border border-[#1f2937]"
                  }`}
                >
                  {selectedDevice.costLimitActive ? "مفعّل" : "غير مفعّل"}
                </button>
              </div>

              {selectedDevice.costLimitActive && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
                  
                  {/* Circle Fill Ring Animation */}
                  <div className="flex flex-col items-center justify-center p-4 bg-[#111827] rounded-lg border border-[#1f2937]">
                    <div className="relative w-36 h-36 flex items-center justify-center">
                      <svg className="w-full h-full transform -rotate-90">
                        {/* Background ring */}
                        <circle
                          cx="72"
                          cy="72"
                          r={radius}
                          stroke="#1f2937"
                          strokeWidth={strokeWidth}
                          fill="transparent"
                        />
                        {/* Fill progress ring */}
                        <motion.circle
                          cx="72"
                          cy="72"
                          r={radius}
                          stroke="#38bdf8"
                          strokeWidth={strokeWidth}
                          fill="transparent"
                          strokeDasharray={circumference}
                          initial={{ strokeDashoffset: circumference }}
                          animate={{ strokeDashoffset }}
                          transition={{ duration: 1, ease: "easeInOut" }}
                        />
                      </svg>
                      
                      {/* Metric text inside */}
                      <div className="absolute text-center">
                        <span className="text-[10px] text-gray-500 block uppercase font-bold tracking-wider">المصروف الحالي</span>
                        <span className="text-base font-extrabold text-white font-mono">{deviceCost}</span>
                        <span className="text-[9px] text-gray-400 block font-bold">ل.س</span>
                        <span className="text-xs font-bold text-sky-450 text-sky-400 block mt-1 font-mono">%{costPercent}</span>
                      </div>
                    </div>
                    
                    <span className="text-[10px] text-slate-400 text-center mt-2 font-medium">
                      تم استهلاك {deviceCost.toLocaleString("ar-SY")} ل.س من أصل {selectedDevice.costLimitValue.toLocaleString("ar-SY")} ل.س كحد أقصى.
                    </span>
                  </div>

                  {/* Settings Slider with Remaining Cost Indicator */}
                  <div className="space-y-4">
                    <p className="text-xs text-slate-350 leading-relaxed">
                      حرّك المؤشر أدناه لتحديد الحد المالي الأقصى لاستهلاك الجهاز بالليرة السورية. عند تجاوز هذا الحد سنعطي أمر الفصل فوراً لحماية فاتورتك.
                    </p>

                    <div className="space-y-2">
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-slate-400 font-bold">الحد المالي الأقصى:</span>
                        <span className="text-base font-black text-sky-450 text-sky-400 font-mono">
                          {selectedDevice.costLimitValue.toLocaleString("ar-SY")} ل.س
                        </span>
                      </div>
                      <input
                        type="range"
                        min="1000"
                        max="500000"
                        step="1000"
                        value={selectedDevice.costLimitValue || 10000}
                        onChange={(e) => onUpdateDeviceSettings(selectedDevice.id, { costLimitValue: Number(e.target.value) })}
                        className="w-full h-2 bg-[#0a0c0e] rounded-lg appearance-none cursor-pointer accent-sky-500 border border-[#1f2937]"
                      />
                      <div className="flex justify-between text-[10px] text-gray-500 font-mono font-bold">
                        <span>1,000 ل.س</span>
                        <span>250,000 ل.س</span>
                        <span>500,000 ل.س</span>
                      </div>
                    </div>

                    {/* Remaining funds badge */}
                    {(() => {
                      const costRemaining = Math.max(0, selectedDevice.costLimitValue - deviceCost);
                      return (
                        <div className="p-3 bg-[#111827] rounded border border-[#1f2937] flex flex-col justify-center items-center gap-1">
                          <span className="text-[10px] text-slate-400 font-semibold uppercase">الميزانية المالية المتبقية:</span>
                          {costRemaining > 0 ? (
                            <div className="text-center">
                              <span className="text-base font-extrabold text-[#10b981] font-mono">
                                {costRemaining.toLocaleString("ar-SY")} ل.س
                              </span>
                              <span className="text-[10px] text-emerald-400 block mt-0.5 font-bold">
                                متبقية قبل بلوغ الحد المالي
                              </span>
                            </div>
                          ) : (
                            <div className="text-center">
                              <span className="text-xs font-black text-rose-500 animate-pulse block">
                                ⚠️ تم تجاوز الحد الأقصى للميزانية المرصودة!
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                </div>
              )}
            </div>

            {/* 2. Cyclic timers Settings (Run-Pause Durations) */}
            <div id="cyclic-automation-panel" className="bg-[#0a0c0e] p-5 rounded-lg border border-[#1f2937] space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="w-5 h-5 text-sky-400" />
                  <span className="font-bold text-sm text-white">2. أتمتة توقيت التشغيل والإطفاء (Cyclic Scheduler)</span>
                </div>

                <button
                  onClick={() => onUpdateDeviceSettings(selectedDevice.id, { scheduleActive: !selectedDevice.scheduleActive })}
                  className={`px-3 py-1.5 rounded text-xs font-bold ${
                    selectedDevice.scheduleActive 
                      ? "bg-sky-500/20 text-sky-450 text-sky-400 border border-sky-500/30" 
                      : "bg-[#111827] text-slate-400 border border-[#1f2937]"
                  }`}
                >
                  {selectedDevice.scheduleActive ? "مفعّل" : "غير مفعّل"}
                </button>
              </div>

              {selectedDevice.scheduleActive && (
                <div className="space-y-4">
                  <p className="text-xs text-slate-350 leading-relaxed">
                    يعمل التوقيت التلقائي اللولبي على تحديد ثواني تشغيل وإطفاء دقيقة متتالية لتوفير الطاقة وحماية الأجهزة.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Run Duration config using slider for seconds */}
                    <div className="p-4 bg-[#111827] rounded border border-[#1f2937] space-y-3">
                      <div className="flex justify-between items-center">
                        <label className="text-xs text-slate-400 font-bold">مدة التشغيل المستمر (بالثواني):</label>
                        <span className="text-xs font-black text-sky-400 font-mono bg-[#0a0c0e] px-2 py-0.5 rounded border border-[#1f2937]">
                          {runValue} ثانية
                        </span>
                      </div>
                      <input
                        type="range"
                        min="5"
                        max="600"
                        step="1"
                        value={runValue}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setRunValue(val);
                          onUpdateDeviceSettings(selectedDevice.id, { runDuration: val });
                        }}
                        className="w-full h-1.5 bg-[#0a0c0e] rounded-lg appearance-none cursor-pointer accent-sky-500"
                      />
                      <div className="flex justify-between text-[9px] text-gray-500 font-mono">
                        <span>5 ثواني</span>
                        <span>10 دقائق (600 ثانية)</span>
                      </div>
                    </div>

                    {/* Pause Duration config using slider for seconds */}
                    <div className="p-4 bg-[#111827] rounded border border-[#1f2937] space-y-3">
                      <div className="flex justify-between items-center">
                        <label className="text-xs text-slate-400 font-bold">مدة الإيقاف / الإراحة (بالثواني):</label>
                        <span className="text-xs font-black text-amber-500 font-mono bg-[#0a0c0e] px-2 py-0.5 rounded border border-[#1f2937]">
                          {pauseValue} ثانية
                        </span>
                      </div>
                      <input
                        type="range"
                        min="5"
                        max="600"
                        step="1"
                        value={pauseValue}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setPauseValue(val);
                          onUpdateDeviceSettings(selectedDevice.id, { pauseDuration: val });
                        }}
                        className="w-full h-1.5 bg-[#0a0c0e] rounded-lg appearance-none cursor-pointer accent-amber-500"
                      />
                      <div className="flex justify-between text-[9px] text-gray-500 font-mono">
                        <span>5 ثواني</span>
                        <span>10 دقائق (600 ثانية)</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    {selectedDevice.cycleState !== "idle" && (
                      <div className="flex items-center gap-2 text-xs">
                        <RotateCw className="w-3.5 h-3.5 text-sky-400 animate-spin" />
                        <span className="text-sky-450 text-sky-400 font-bold font-mono">
                          الوضع النشط: {selectedDevice.cycleState === 'run' ? 'تشغيل أحمال' : 'إراحة / مطفأ'}
                          {" "} (باقي {selectedDevice.cycleTimeLeft} ثواني)
                        </span>
                      </div>
                    )}
                    
                    <button
                      type="button"
                      onClick={handleSaveCyclicTimer}
                      className="bg-sky-600 hover:bg-sky-500 text-white font-extrabold px-4 py-2 text-xs rounded transition uppercase tracking-wider"
                    >
                      تحديث إعدادات المؤقت اللولبي
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* 3. 24-Clock Circular Scheduler dial with Precise minute-dragging */}
            <div id="hourly-automation-panel" className="bg-[#0a0c0e] p-5 rounded-lg border border-[#1f2937] space-y-6">
              <div className="flex justify-between items-center flex-wrap gap-3">
                <div className="flex items-center gap-2">
                  <Clock className="w-5 h-5 text-emerald-400" />
                  <span className="font-bold text-sm text-white">3. جدولة ساعات العمل اليومية بالجر والسحب الدقيق (بدقة دقيقة)</span>
                </div>
                
                <div className="flex items-center gap-2 flex-wrap">
                  {/* Edit / Done Toggle button */}
                  {isEditingSchedule ? (
                    <button
                      type="button"
                      onClick={() => setIsEditingSchedule(false)}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg transition-all scale-105 active:scale-95 shadow-md shadow-emerald-950 font-sans"
                      style={{ backgroundColor: "#059669" }}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>تم التثبيت</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsEditingSchedule(true)}
                      className="bg-amber-600 hover:bg-amber-500 text-white font-extrabold flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg transition-all active:scale-95 shadow-md shadow-amber-950 font-sans"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>تعديل</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={!isEditingSchedule}
                    onClick={() => setAll24Hours(true)}
                    className={`text-[10px] px-2.5 py-1.5 rounded font-bold transition-all ${
                      isEditingSchedule 
                        ? "bg-[#111827] border border-[#374151] hover:bg-slate-800 text-slate-300 cursor-pointer" 
                        : "bg-[#111827]/40 border border-[#1f2937]/55 text-slate-500 cursor-not-allowed"
                    }`}
                  >
                    تشغيل الكل
                  </button>
                  <button
                    type="button"
                    disabled={!isEditingSchedule}
                    onClick={() => setAll24Hours(false)}
                    className={`text-[10px] px-2.5 py-1.5 rounded font-bold transition-all ${
                      isEditingSchedule 
                        ? "bg-[#111827] border border-[#374151] hover:bg-slate-800 text-slate-300 cursor-pointer" 
                        : "bg-[#111827]/40 border border-[#1f2937]/55 text-slate-500 cursor-not-allowed"
                    }`}
                  >
                    إطفاء الكل
                  </button>
                </div>
              </div>

              <p className="text-xs text-slate-400 leading-relaxed font-semibold">
                {isEditingSchedule ? (
                  <span className="text-amber-400 font-extrabold block mb-1">⚠️ وضع التعديل نَشِط الآن: اسحب وحرّك لتلوين فترات العمل على القرص.</span>
                ) : (
                  <span className="text-slate-500 block mb-1">🔒 وضع العرض محمي: اضغط على زر "تعديل" لتتمكن من تغيير أو مسح فترات العمل على ساعة الجدولة لمنع التعديلات الخاطئة باللمس.</span>
                )}
                اسحب وحرك إصبعك أو مؤشر الماوس مباشرة فوق قرص الساعة الدائري لتحديد فترة التشغيل بالدقائق واللحظة المطلوبة. باقي المساحة الفاضية تمثل وقت إطفاء الجهاز لحماية الطاقة.
              </p>

              {/* Precise interactive calendar split columns: Clock Left & Details Right */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                
                {/* Visual Intersective Clock SVG */}
                <div className="md:col-span-6 flex flex-col items-center justify-center p-3 bg-slate-900 bg-opacity-35 rounded-xl border border-[#1f2937]/45 relative">
                  <svg
                    ref={svgRef}
                    width="285"
                    height="285"
                    viewBox="0 0 284 284"
                    className={`select-none touch-auto ${isEditingSchedule ? 'cursor-crosshair' : 'cursor-default opacity-90'} overflow-visible relative transition-all duration-300`}
                    onMouseDown={handleMouseDown}
                    onMouseMove={handleMouseMove}
                    onMouseUp={handleMouseUp}
                    onMouseLeave={handleMouseUp}
                  >
                    {/* Ring Background Track */}
                    <circle cx="142" cy="142" r="120" fill="none" stroke="#111827" strokeWidth="35" />
                    <circle cx="142" cy="142" r="121" fill="none" stroke="#1f2937" strokeWidth="1" opacity="0.4" />
                    <circle cx="142" cy="142" r="84" fill="none" stroke="#1f2937" strokeWidth="1" opacity="0.4" />

                    {/* Outer clock dial frame circle */}
                    <circle cx="142" cy="142" r="135" fill="none" stroke="#1f2937" strokeWidth="1" strokeDasharray="4 4" opacity="0.3" />

                    {/* Hourly Tick Marks around the dial */}
                    {Array.from({ length: 24 }).map((_, idx) => {
                      const angle = idx * 15;
                      const pStart = polarToCartesian(142, 142, 120, angle);
                      const pEnd = polarToCartesian(142, 142, 125, angle);
                      return (
                        <line
                          key={idx}
                          x1={pStart.x}
                          y1={pStart.y}
                          x2={pEnd.x}
                          y2={pEnd.y}
                          stroke={idx % 3 === 0 ? "#38bdf8" : "#374151"}
                          strokeWidth={idx % 3 === 0 ? "2" : "1"}
                          className="pointer-events-none"
                        />
                      );
                    })}

                    {/* 24 Hour digit tags */}
                    {Array.from({ length: 24 }).map((_, idx) => {
                      const angle = idx * 15;
                      const isMajor = idx % 3 === 0;
                      const rad = 72;
                      const p = polarToCartesian(142, 142, rad, angle);
                      return (
                        <text
                          key={idx}
                          x={p.x}
                          y={p.y}
                          fill={isMajor ? "#38bdf8" : "#64748b"}
                          fontSize={isMajor ? "10" : "8"}
                          fontWeight="900"
                          textAnchor="middle"
                          dominantBaseline="middle"
                          className="select-none pointer-events-none font-mono"
                        >
                          {String(idx).padStart(2, "0")}
                        </text>
                      );
                    })}

                    {/* Saved Active Operating Intervals */}
                    {intervals.map((interval, idx) => {
                      const { startMin, endMin } = interval;
                      const startAngle = (startMin / 1440) * 360;
                      let endAngle = (endMin / 1440) * 360;
                      
                      if (startMin <= endMin) {
                        return (
                          <path
                            key={idx}
                            d={describeDonutSegment(142, 142, 85, 120, startAngle, endAngle)}
                            fill="rgba(16, 185, 129, 0.45)"
                            stroke="#10b981"
                            strokeWidth="1.5"
                            className="transition-all hover:fill-emerald-500/70"
                          />
                        );
                      } else {
                        return (
                          <g key={idx}>
                            <path
                              d={describeDonutSegment(142, 142, 85, 120, startAngle, 360)}
                              fill="rgba(16, 185, 129, 0.45)"
                              stroke="#10b981"
                              strokeWidth="1.5"
                              className="transition-all hover:fill-emerald-500/70"
                            />
                            <path
                              d={describeDonutSegment(142, 142, 85, 120, 0, endAngle)}
                              fill="rgba(16, 185, 129, 0.45)"
                              stroke="#10b981"
                              strokeWidth="1.5"
                              className="transition-all hover:fill-emerald-500/70"
                            />
                          </g>
                        );
                      }
                    })}

                    {/* Real-time drag segment active draft preview */}
                    {isDragging && dragStartMin !== null && dragCurrentMin !== null && (() => {
                      const startAngle = (dragStartMin / 1440) * 360;
                      const endAngle = (dragCurrentMin / 1440) * 360;
                      
                      if (dragStartMin <= dragCurrentMin) {
                        return (
                          <path
                            d={describeDonutSegment(142, 142, 85, 120, startAngle, endAngle)}
                            fill="rgba(56, 189, 248, 0.5)"
                            stroke="#38bdf8"
                            strokeWidth="2"
                            strokeDasharray="3 3"
                            className="pointer-events-none"
                          />
                        );
                      } else {
                        return (
                          <g className="pointer-events-none">
                            <path
                              d={describeDonutSegment(142, 142, 85, 120, startAngle, 360)}
                              fill="rgba(56, 189, 248, 0.5)"
                              stroke="#38bdf8"
                              strokeWidth="2"
                              strokeDasharray="3 3"
                            />
                            <path
                              d={describeDonutSegment(142, 142, 85, 120, 0, endAngle)}
                              fill="rgba(56, 189, 248, 0.5)"
                              stroke="#38bdf8"
                              strokeWidth="2"
                              strokeDasharray="3 3"
                            />
                          </g>
                        );
                      }
                    })()}

                    {/* Clock Central Hub Info Panel */}
                    <circle cx="142" cy="142" r="60" fill="#07090b" stroke="#1f2937" strokeWidth="2" />
                    
                    {isDragging && dragStartMin !== null && dragCurrentMin !== null ? (
                      <g className="select-none pointer-events-none">
                        <text x="142" y="122" fill="#94a3b8" fontSize="9" fontWeight="bold" textAnchor="middle">فترة الجر:</text>
                        <text x="142" y="142" fill="#38bdf8" fontSize="13" fontWeight="900" textAnchor="middle" className="font-mono">{formatMinutes(dragStartMin)}</text>
                        <text x="142" y="156" fill="#10b981" fontSize="13" fontWeight="900" textAnchor="middle" className="font-mono">← {formatMinutes(dragCurrentMin)}</text>
                        <text x="142" y="172" fill="#64748b" fontSize="8" fontWeight="bold" textAnchor="middle">أفلت لحفظ الفترة</text>
                      </g>
                    ) : hoveredMin !== null ? (
                      <g className="select-none pointer-events-none mt-2">
                        <text x="142" y="130" fill="#94a3b8" fontSize="10" fontWeight="bold" textAnchor="middle">موقع المؤشر</text>
                        <text x="142" y="152" fill="#38bdf8" fontSize="15" fontWeight="900" textAnchor="middle" className="font-mono">{formatMinutes(hoveredMin)}</text>
                      </g>
                    ) : (
                      <g className="select-none pointer-events-none">
                        <text x="142" y="128" fill="#64748b" fontSize="9" fontWeight="bold" textAnchor="middle">فترات العمل</text>
                        <text x="142" y="150" fill="#10b981" fontSize="18" fontWeight="900" textAnchor="middle" className="font-mono">{intervals.length}</text>
                        {isEditingSchedule ? (
                          <text x="142" y="164" fill="#475569" fontSize="8" textAnchor="middle">اسحب لتحديد فترة</text>
                        ) : (
                          <text x="142" y="164" fill="#d97706" fontSize="8" fontWeight="bold" textAnchor="middle">اضغط "تعديل" للضبط 🔒</text>
                        )}
                      </g>
                    )}
                  </svg>
                </div>

                {/* Left Columns details widget */}
                <div className="md:col-span-6 space-y-4">
                  <div className="p-4 bg-slate-900 bg-opacity-40 border border-[#1f2937] rounded-lg">
                    <span className="text-xs text-slate-400 block mb-1 font-bold">التوقيت الفعلي تحت إبهامك بالضبط:</span>
                    {isDragging && dragStartMin !== null && dragCurrentMin !== null ? (
                      <div className="flex items-center gap-2 p-2 bg-sky-500/10 border border-sky-500/25 rounded">
                        <span className="w-2.5 h-2.5 rounded-full bg-sky-400 animate-pulse"></span>
                        <p className="text-xs font-semibold text-slate-200">
                          جاري تعيين تبدأ من الساعة <span className="font-mono text-sky-400 font-bold">{formatMinutes(dragStartMin)}</span> إلى <span className="font-mono text-sky-400 font-bold">{formatMinutes(dragCurrentMin)}</span>
                        </p>
                      </div>
                    ) : hoveredMin !== null ? (
                      <p className="text-xs font-semibold text-emerald-400">
                        مستهدف بالدقة: <span className="font-mono text-sm leading-none bg-[#111827] px-2 py-1 rounded border border-[#1f2937] text-white ml-1 font-extrabold">{formatMinutes(hoveredMin)}</span>
                      </p>
                    ) : (
                      <p className="text-xs text-slate-500 font-medium italic">
                        {isEditingSchedule ? "حرك يدك فوق قرص الساعة الدائري لرصد الزمن التفصيلي بالضبط." : "🔒 وضع العرض محمي. اضغط على زر تعديل للتحكم."}
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <h5 className="text-xs font-bold text-slate-300 uppercase tracking-widest flex items-center gap-1">
                      <span>🎯</span> فترات وأوقات التشغيل المجدولة حالياً:
                    </h5>

                    {intervals.length > 0 ? (
                      <div className="max-h-[145px] overflow-y-auto pr-1 space-y-1.5 custom-scrollbar">
                        {intervals.map((interval, idx) => (
                          <div key={idx} className="flex items-center justify-between p-2 bg-[#111827] border border-[#1f2937] rounded-lg hover:border-[#374151] transition duration-150">
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] text-slate-500">فترة {idx + 1}</span>
                              <div className="flex items-center gap-1 font-mono text-xs font-bold text-emerald-400">
                                <span className="bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">{formatMinutes(interval.startMin)}</span>
                                <span className="text-slate-600">إلى</span>
                                <span className="bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">{formatMinutes(interval.endMin)}</span>
                              </div>
                            </div>
                            
                            {isEditingSchedule ? (
                              <button
                                type="button"
                                onClick={() => {
                                  const filtered = intervals.filter((_, i) => i !== idx);
                                  updateIntervals(filtered);
                                }}
                                className="p-1 text-rose-500 hover:text-rose-450 transition cursor-pointer"
                                title="إلغاء هذه الفترة"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            ) : (
                              <span className="text-[10px] text-slate-500 font-mono bg-[#1c2431]/20 px-1.5 py-0.5 rounded border border-[#1f2937] flex items-center gap-1 select-none">
                                🔒 محمي
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="p-4 bg-[#111827]/60 text-center border border-dashed border-[#1f2937] text-slate-500 text-xs font-semibold italic rounded-lg">
                        مطفأ بالكامل على مدار اليوم. اسحب لتلوين فترات العمل على القرص.
                      </div>
                    )}
                  </div>
                </div>

              </div>
            </div>
          </motion.div>
        )}

        {/* Real-time electrical measurements (القراءات الستة) */}
        <div id="live-measurements-section" className="space-y-4 pt-4 border-t border-[#1f2937]">
          <div className="flex items-center justify-between">
            <h4 className="text-base font-bold text-slate-200 uppercase tracking-wide">الأداء الكهربائي والقراءات الآنية للجهاز:</h4>
            <span className="text-xs text-sky-405 text-sky-400 animate-pulse font-mono flex items-center gap-1.5 font-bold">
              <span className="w-2 h-2 rounded-full bg-sky-400"></span>
              مستشعر فعّال من ESP8266
            </span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
            
            {/* 1. Voltage */}
            <div className="p-3 bg-[#0a0c0e] rounded border border-[#1f2937] space-y-1">
              <span className="text-[10px] text-gray-400 uppercase font-semibold">الجهد الكهربائي (Voltage)</span>
              <div className="flex items-baseline gap-1">
                <span className="text-lg font-bold text-white font-mono">{selectedDevice.voltage}</span>
                <span className="text-[10px] text-slate-400">فولت (V)</span>
              </div>
              <div className="w-full bg-[#111827] h-1 rounded overflow-hidden mt-2">
                <div 
                  className={`h-full ${selectedDevice.voltage < 200 ? 'bg-amber-500' : 'bg-emerald-500'}`} 
                  style={{ width: `${(selectedDevice.voltage / 250) * 100}%` }}
                ></div>
              </div>
            </div>

            {/* 2. Current */}
            <div className="p-3 bg-[#0a0c0e] rounded border border-[#1f2937] space-y-1">
              <span className="text-[10px] text-gray-400 uppercase font-semibold">شدة التيار الكهربائي (Current)</span>
              <div className="flex items-baseline gap-1">
                <span className="text-lg font-bold text-white font-mono">{selectedDevice.current}</span>
                <span className="text-[10px] text-slate-400">أمبير (A)</span>
              </div>
              <div className="w-full bg-[#111827] h-1 rounded overflow-hidden mt-2">
                <div className="h-full bg-sky-500" style={{ width: `${(selectedDevice.current / 16) * 100}%` }}></div>
              </div>
            </div>

            {/* 3. Power */}
            <div className="p-3 bg-[#0a0c0e] rounded border border-[#1f2937] space-y-1">
              <span className="text-[10px] text-gray-400 uppercase font-semibold">الاستطاعة الكهربائية (Power)</span>
              <div className="flex items-baseline gap-1">
                <span className="text-lg font-bold text-amber-400 font-mono">{selectedDevice.power}</span>
                <span className="text-[10px] text-amber-500/80">واط (W)</span>
              </div>
              <div className="w-full bg-[#111827] h-1 rounded overflow-hidden mt-2">
                <div className="h-full bg-amber-500" style={{ width: `${(selectedDevice.power / 2500) * 100}%` }}></div>
              </div>
            </div>

            {/* 4. Total Consumption Wh */}
            <div className="p-3 bg-[#0a0c0e] rounded border border-[#1f2937] space-y-1">
              <span className="text-[10px] text-gray-400 uppercase font-semibold">الاستهلاك الكلي التراكمي</span>
              <div className="flex items-baseline gap-1">
                <span className="text-lg font-bold text-white font-mono">{selectedDevice.energyWh}</span>
                <span className="text-[10px] text-slate-400 font-bold">Wh</span>
              </div>
              <div className="text-[10px] text-slate-500 font-mono font-bold">
                = {(selectedDevice.energyWh / 1000).toFixed(2)} kWh
              </div>
            </div>

            {/* 5. Frequency */}
            <div className="p-3 bg-[#0a0c0e] rounded border border-[#1f2937] space-y-1">
              <span className="text-[10px] text-gray-400 uppercase font-semibold">تردد شبكة التوزيع (Frequency)</span>
              <div className="flex items-baseline gap-1">
                <span className="text-lg font-bold text-white font-mono">{selectedDevice.frequency}</span>
                <span className="text-[10px] text-slate-400">هرتز (Hz)</span>
              </div>
            </div>

            {/* 6. Power Factor */}
            <div className="p-3 bg-[#0a0c0e] rounded border border-[#1f2937] space-y-1">
              <span className="text-[10px] text-gray-400 uppercase font-semibold">عامل الاستطاعة (Power Factor)</span>
              <div className="flex items-baseline gap-1">
                <span className="text-lg font-bold text-white font-mono">{selectedDevice.powerFactor}</span>
                <span className="text-[10px] text-slate-400 font-mono">cos φ</span>
              </div>
            </div>

          </div>
        </div>

      </div>

    </div>
  );
}
