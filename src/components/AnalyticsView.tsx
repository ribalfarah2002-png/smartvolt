import React, { useState } from "react";
import { Device, ConsumptionRecord, ReportMessage, ReportConfig } from "../types";
import { 
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, 
  Tooltip, Legend, ResponsiveContainer, AreaChart, Area 
} from "recharts";
import { 
  Clock, BellRing, Settings, RefreshCw, Layers, CheckCircle, 
  ChevronLeft, BarChart3, MessageSquareCode, Sparkles 
} from "lucide-react";
import { motion } from "motion/react";

interface AnalyticsViewProps {
  devices: Device[];
  history: ConsumptionRecord[];
  reports: ReportMessage[];
  reportConfig: ReportConfig;
  onUpdateReportConfig: (config: Partial<ReportConfig>) => void;
  onTriggerInstantReport: () => void;
}

export default function AnalyticsView({
  devices,
  history,
  reports,
  reportConfig,
  onUpdateReportConfig,
  onTriggerInstantReport
}: AnalyticsViewProps) {
  const [chartType, setChartType] = useState<"line" | "bar">("line");
  const [activeSegment, setActiveSegment] = useState<"total" | "devices">("total");

  // Format historical coordinates for Recharts
  const formattedHistoryData = history.map(record => {
    const date = new Date(record.timestamp);
    const timeLabel = date.toLocaleTimeString("ar-SY", { hour: '2-digit', minute: '2-digit' });
    
    // Map individual devices names as keys for readability
    const deviceBreakdown: { [key: string]: number } = {};
    devices.forEach(d => {
      // Find the Wh consumed for this device or default
      const rawWh = record.deviceConsumption[d.id] || 0;
      deviceBreakdown[d.name] = Number((rawWh / 1000).toFixed(3)); // convert to kWh
    });

    return {
      time: timeLabel,
      "الاستهلاك الإجمالي (kWh)": Number((record.totalConsumption / 1000).toFixed(2)),
      ...deviceBreakdown
    };
  });

  // Calculate report totals
  const currentTotalWh = devices.reduce((sum, d) => sum + d.energyWh, 0);
  const currentTotalCost = devices.reduce((sum, d) => sum + (d.energyWh / 1000) * d.tariffSYP, 0);

  // Custom tooltips for Arabic charts
  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-slate-900 border border-slate-800 p-3 rounded-xl shadow-xl font-sans text-xs">
          <p className="text-slate-400 mb-1.5 font-semibold">التوقيت: {label}</p>
          {payload.map((p: any, i: number) => (
            <p key={i} className="font-mono" style={{ color: p.color || p.stroke }}>
              {p.name}: <span className="font-extrabold">{p.value.toLocaleString("ar-SY")}</span> كيلوواط ساعة
            </p>
          ))}
        </div>
      );
    }
    return null;
  };

  const reportChartData = [...reports].reverse().map(rep => {
    const time = new Date(rep.timestamp).toLocaleTimeString("ar-SY", { hour: "2-digit", minute: "2-digit" });
    return {
      time,
      "الاستهلاك المالي (ل.س)": Math.round(rep.costSYP),
      "الاستهلاك الكهربائي (kWh)": Number((rep.consumptionWh / 1000).toFixed(2))
    };
  });

  return (
    <div id="analytics-view-main" className="space-y-6 pb-20 font-sans" style={{ direction: "rtl" }}>
      
      {/* Analytics Visualization Panel */}
      <div id="visual-charts-panel" className="bg-[#111827] border border-[#1f2937] rounded-xl p-5 shadow-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#1f2937]">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block"></span>
              تاريخ ومخططات استهلاك الشبكة
            </h3>
            <p className="text-xs text-slate-400 font-medium">مراقبة الأحمال السابقة مقسمةً للأجهزة بالكيلوواط الساعي (kWh)</p>
          </div>

          {/* Controls */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveSegment("total")}
              className={`px-3 py-1.5 rounded text-xs font-bold select-none transition ${
                activeSegment === "total" 
                  ? "bg-sky-600/10 text-sky-450 text-sky-450 text-sky-400 border border-sky-500/20" 
                  : "bg-[#0a0c0e] text-slate-400 border border-[#1f2937] hover:bg-slate-900"
              }`}
            >
              الاستهلاك الكلي
            </button>
            <button
              onClick={() => setActiveSegment("devices")}
              className={`px-3 py-1.5 rounded text-xs font-bold select-none transition ${
                activeSegment === "devices" 
                  ? "bg-sky-600/10 text-sky-450 text-sky-450 text-sky-400 border border-sky-500/20" 
                  : "bg-[#0a0c0e] text-slate-400 border border-[#1f2937] hover:bg-slate-900"
              }`}
            >
              استهلاك كل جهاز
            </button>
          </div>
        </div>

        {/* Dynamic Chart Area */}
        <div className="w-full h-80 bg-[#0a0c0e]/30 rounded p-2 border border-[#1f2937]">
          {formattedHistoryData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              {activeSegment === "total" ? (
                <AreaChart data={formattedHistoryData}>
                  <defs>
                    <linearGradient id="colorTotal" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.2}/>
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="time" stroke="#475569" fontSize={10} tickLine={false} />
                  <YAxis stroke="#475569" fontSize={10} tickLine={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Area 
                    type="monotone" 
                    dataKey="الاستهلاك الإجمالي (kWh)" 
                    stroke="#10b981" 
                    strokeWidth={2}
                    fillOpacity={1} 
                    fill="url(#colorTotal)" 
                  />
                </AreaChart>
              ) : (
                <BarChart data={formattedHistoryData}>
                  <CartesianGrid strokeDasharray="2 2" stroke="#1e293b" />
                  <XAxis dataKey="time" stroke="#475569" fontSize={10} tickLine={false} />
                  <YAxis stroke="#475569" fontSize={10} tickLine={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Legend wrapperStyle={{ fontSize: '10px', paddingTop: '10px' }} />
                  {devices.map((d, index) => {
                    // Set colors for distinct devices
                    const colors = ["#8b5cf6", "#f59e0b", "#06b6d4", "#ec4899", "#10b981"];
                    const color = colors[index % colors.length];
                    return (
                      <Bar 
                        key={d.id} 
                        dataKey={d.name} 
                        stackId="a" 
                        fill={color} 
                        radius={index === devices.length - 1 ? [2, 2, 0, 0] : [0, 0, 0, 0]} 
                      />
                    );
                  })}
                </BarChart>
              )}
            </ResponsiveContainer>
          ) : (
            <div className="w-full h-full flex items-center justify-center text-xs text-slate-500">
              بانتظار تجميع البيانات الأولية للحسابات...
            </div>
          )}
        </div>
      </div>

      {/* Reporting Config and Alarms Delivery */}
      <div id="reports-setup-box" className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Controls Column */}
        <div className="lg:col-span-1 bg-[#111827] border border-[#1f2937] p-5 rounded-xl shadow-md space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-[#1f2937]">
            <BellRing className="w-5 h-5 text-sky-400" />
            <h4 className="font-extrabold text-sm text-white">إعداد الإشعارات الدورية</h4>
          </div>

          <div className="space-y-3">
            <p className="text-xs text-slate-350 leading-relaxed font-semibold">
              عيّن المدة الزمنية المفضلة لإعداد تقارير كفاءة الأحمال والأسعار التلقائية لتصلك رسائل فورية.
            </p>

            <div>
              <label className="block text-[10px] text-slate-400 mb-1 font-bold">دورة إرسال التقارير:</label>
              <select
                value={reportConfig.intervalMinutes}
                onChange={(e) => onUpdateReportConfig({ intervalMinutes: Number(e.target.value) })}
                className="w-full bg-[#0a0c0e] border border-[#374151] text-white rounded p-2.5 text-xs focus:outline-none focus:border-sky-500 font-bold"
              >
                <option value={1}>كل دقيقة (ديمو وتجربة دقيقة)</option>
                <option value={5}>كل 5 دقائق</option>
                <option value={15}>كل ربع ساعة</option>
                <option value={60}>كل ساعة</option>
                <option value={1440}>كل يوم (24 ساعة)</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] text-slate-400 mb-1 font-bold">طبيعة عرض التقارير المتلقاة:</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onUpdateReportConfig({ displayMode: "text" })}
                  className={`py-2 px-3 rounded text-xs font-bold border ${
                    reportConfig.displayMode === "text"
                      ? "bg-sky-600/10 text-sky-450 text-sky-400 border-sky-500/30 font-bold"
                      : "bg-[#0a0c0e] text-slate-400 border border-[#1f2937] hover:bg-slate-900/50"
                  }`}
                >
                  ✉️ رسائل عادية
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateReportConfig({ displayMode: "chart" })}
                  className={`py-2 px-3 rounded text-xs font-bold border ${
                    reportConfig.displayMode === "chart"
                      ? "bg-sky-600/10 text-sky-450 text-sky-400 border-sky-500/30 font-bold"
                      : "bg-[#0a0c0e] text-slate-400 border border-[#1f2937] hover:bg-slate-900/50"
                  }`}
                >
                  📈 مخطط بياني
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={onTriggerInstantReport}
              className="w-full mt-2 flex items-center justify-center gap-2 bg-sky-600 hover:bg-sky-500 text-white font-extrabold text-xs py-2.5 rounded transition active:scale-95 shadow uppercase tracking-wider"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>توليد تقرير فوري اختبارياً</span>
            </button>
          </div>
        </div>

        {/* Display Reports Messages Column */}
        <div className="lg:col-span-2 bg-[#111827] border border-[#1f2937] p-5 rounded-xl shadow-md flex flex-col h-[320px]">
          <div className="flex items-center justify-between pb-3 border-b border-[#1f2937] mb-3">
            <span className="font-bold text-sm text-white">الرسائل وعرض البيانات المستلمة</span>
            <span className="text-[10px] text-slate-400 font-bold">مجموع التقارير: {reports.length}</span>
          </div>

          <div className="flex-1 overflow-y-auto space-y-3 custom-scrollbar pr-1">
            {reportConfig.displayMode === "text" ? (
              // Display normal messages list (رسائل عادية)
              reports.length > 0 ? (
                reports.map(rep => (
                  <div key={rep.id} className="p-3 bg-[#0a0c0e] rounded border border-[#1f2937] hover:border-sky-500/30 transition space-y-2">
                    <div className="flex items-center justify-between text-[10px] text-slate-500">
                      <span className="font-mono bg-[#111827] px-2 py-0.5 rounded text-slate-450 border border-[#1f2937] font-bold">
                        {new Date(rep.timestamp).toLocaleTimeString("ar-SY", { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                      </span>
                      <span className="font-semibold text-emerald-400">التكلفة: {Math.round(rep.costSYP).toLocaleString("ar-SY")} ل.س</span>
                    </div>
                     <p className="text-xs text-slate-350 leading-relaxed whitespace-pre-line font-bold pr-1.5 border-r-2 border-sky-500">
                      {rep.message}
                    </p>
                  </div>
                ))
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-slate-500 text-xs py-10 space-y-2">
                  <MessageSquareCode className="w-8 h-8 text-slate-700" />
                  <span>لا يوجد أي رسائل أو تقارير مدونة بعد.</span>
                </div>
              )
            ) : (
              // Display reports visual chart (مخطط بياني)
              reports.length > 0 ? (
                <div className="w-full h-full min-h-[220px] bg-[#0a0c0e]/10 p-1">
                  <div className="text-[10px] text-slate-500 mb-2 text-center font-bold">إحصائيات تكلفة التقارير المتتالية (فاتورة استهلاك التقرير بالليرة السورية):</div>
                  <ResponsiveContainer width="100%" height="85%">
                    <LineChart data={reportChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
                      <XAxis dataKey="time" stroke="#4b5563" fontSize={9} />
                      <YAxis stroke="#4b5563" fontSize={9} />
                      <Tooltip />
                      <Line 
                        type="monotone" 
                        dataKey="الاستهلاك المالي (ل.س)" 
                        stroke="#f59e0b" 
                        strokeWidth={2.5}
                        activeDot={{ r: 6 }} 
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-full flex items-center justify-center text-slate-500 text-xs font-semibold">
                  لا توجد تقارير كافية لبناء المخطط البياني.
                </div>
              )
            )}
          </div>
        </div>

      </div>

    </div>
  );
}
