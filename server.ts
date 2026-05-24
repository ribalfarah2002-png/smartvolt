import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { Device, ConsumptionRecord, SystemAlert, ReportConfig, ReportMessage } from "./src/types";

const app = express();
const PORT = process.env.PORT || 3000;

// Enable JSON middleware
app.use(express.json());

// In-Memory Database
let devices: Device[] = [
  {
    id: "ac",
    name: "المكيف (AC)",
    state: true,
    mode: "manual",
    costLimitActive: true,
    costLimitValue: 4500,
    costProgress: 35,
    scheduleActive: false,
    runDuration: 3600, // 1 hour
    pauseDuration: 1800, // 30 mins
    cycleState: "idle",
    cycleTimeLeft: 0,
    schedule24h: Array(24).fill(true),
    voltage: 205,
    current: 7.2,
    power: 1400,
    energyWh: 10400, // 10.4 kWh
    frequency: 50.0,
    powerFactor: 0.95,
    tariffSYP: 250, // 250 SYP per kWh
    lastUpdated: Date.now(),
    isConnected: false,
  },
  {
    id: "heater",
    name: "سخان المياه (Geyser)",
    state: false,
    mode: "auto",
    costLimitActive: true,
    costLimitValue: 3000,
    costProgress: 88,
    scheduleActive: true,
    runDuration: 7200, // 2 hours
    pauseDuration: 3600, // 1 hour
    cycleState: "run",
    cycleTimeLeft: 5400, // 1.5 hours left
    schedule24h: [
      false, false, false, false, false, false, // 12 AM - 6 AM OFF
      true, true, true, true, false, false,    // 6 AM - 12 PM
      true, true, true, true, true, true,      // 12 PM - 6 PM
      true, true, false, false, false, false   // 6 PM - midnight
    ],
    voltage: 210,
    current: 0,
    power: 0,
    energyWh: 12000, // 12 kWh
    frequency: 50.1,
    powerFactor: 1.0,
    tariffSYP: 250,
    lastUpdated: Date.now(),
    isConnected: false,
  },
  {
    id: "fridge",
    name: "البراد (Refrigerator)",
    state: true,
    mode: "manual",
    costLimitActive: false,
    costLimitValue: 1000,
    costProgress: 0,
    scheduleActive: false,
    runDuration: 1800,
    pauseDuration: 1800,
    cycleState: "idle",
    cycleTimeLeft: 0,
    schedule24h: Array(24).fill(true),
    voltage: 195, // Common voltage drop in Syria
    current: 1.1,
    power: 200,
    energyWh: 4500, // 4.5 kWh
    frequency: 49.8,
    powerFactor: 0.85,
    tariffSYP: 250,
    lastUpdated: Date.now(),
    isConnected: false,
  },
  {
    id: "washing",
    name: "غسالة الملابس (Washing Machine)",
    state: false,
    mode: "manual",
    costLimitActive: false,
    costLimitValue: 2000,
    costProgress: 0,
    scheduleActive: false,
    runDuration: 3600,
    pauseDuration: 1800,
    cycleState: "idle",
    cycleTimeLeft: 0,
    schedule24h: Array(24).fill(true),
    voltage: 215,
    current: 0,
    power: 0,
    energyWh: 15400, // 15.4 kWh
    frequency: 50.0,
    powerFactor: 0.90,
    tariffSYP: 250,
    lastUpdated: Date.now(),
    isConnected: false,
  },
  {
    id: "lights",
    name: "الإنارة وشواحن الليد",
    state: true,
    mode: "auto",
    costLimitActive: false,
    costLimitValue: 500,
    costProgress: 0,
    scheduleActive: false,
    runDuration: 0,
    pauseDuration: 0,
    cycleState: "idle",
    cycleTimeLeft: 0,
    schedule24h: [
      true, true, true, true, true, false, // 12 AM - 6 AM (OFF at 5)
      false, false, false, false, false, false,
      false, false, false, false, true, true, // ON towards sunset
      true, true, true, true, true, true
    ],
    voltage: 218,
    current: 0.45,
    power: 90,
    energyWh: 1200, // 1.2 kWh
    frequency: 50.0,
    powerFactor: 0.95,
    tariffSYP: 250,
    lastUpdated: Date.now(),
    isConnected: false,
  }
];

// Historical database mock (seeded with realistic readings for the last 12 hours)
let consumptionHistory: ConsumptionRecord[] = [];
let systemAlerts: SystemAlert[] = [
  {
    id: "alert_1",
    timestamp: new Date(Date.now() - 3600000 * 2).toISOString(),
    deviceId: "fridge",
    deviceName: "البراد (Refrigerator)",
    type: "warning",
    message: "انخفاض جهد التغذية إلى 195 فولت! أداء الكومبريسور قد يتأثر.",
    resolved: false,
  },
  {
    id: "alert_2",
    timestamp: new Date(Date.now() - 3600000 * 4).toISOString(),
    deviceId: "heater",
    deviceName: "سخان المياه (Geyser)",
    type: "success",
    message: "تم اكتمال تشغيل حلقة التوقيت التلقائي الأولى (ساعتين عمل).",
    resolved: true,
  }
];

let reportConfig: ReportConfig = {
  intervalMinutes: 5,
  displayMode: "text"
};

let reportMessages: ReportMessage[] = [
  {
    id: "rep_1",
    timestamp: new Date(Date.now() - 300000).toISOString(),
    message: "📊 تقرير الاستهلاك الدوري (منذ 5 دقائق): الاستهلاك الكلي بلغ 43.5 كيلو واط ساعي. التكلفة المتراكمة: 10,875 ليرة سورية. الشبكة مستقرة نسبياً.",
    consumptionWh: 43500,
    costSYP: 10875,
    warningCount: 1,
  }
];

// Seed consumption history (one record per hour for past 12 hours)
const seedHistory = () => {
  const now = Date.now();
  for (let i = 12; i >= 0; i--) {
    const time = new Date(now - i * 3600000).toISOString();
    const records: { [deviceId: string]: number } = {};
    let total = 0;
    
    devices.forEach(d => {
      // Simulate random previous consumption per hour
      const factor = d.id === "ac" ? 1200 : d.id === "heater" ? 1500 : d.id === "fridge" ? 150 : d.id === "washing" ? 600 : 70;
      // Add randomness, and scale relative to whether it is normally ON
      const baseWh = Math.round((Math.random() * 0.4 + 0.6) * factor * (d.state ? 1 : 0.4));
      records[d.id] = baseWh;
      total += baseWh;
    });

    consumptionHistory.push({
      timestamp: time,
      deviceConsumption: records,
      totalConsumption: total
    });
  }
};
seedHistory();

// Simulation loop - ticks every 3 seconds to update real-time readings and execute automation rules
setInterval(() => {
  const currentHour = new Date().getHours();
  
  devices.forEach(device => {
    // 1. If has an ESP8266 actively connected, we do not override its real-time sensor measurements,
    // but we STILL enforce scheduler and limit calculations!
    // If no ESP is connected (isConnected === false), we simulate physical state.

    // 2. Handle 24h schedule automation
    if (device.mode === "auto") {
      const scheduleAllowed = device.schedule24h[currentHour];
      
      // If scheduler specifies OFF for this hour, force turn off the device
      if (!scheduleAllowed && device.state) {
        device.state = false;
        device.cycleState = "idle";
        device.cycleTimeLeft = 0;
        
        // Add alarm notification
        const alertId = "sched_" + device.id + "_" + Date.now();
        systemAlerts.unshift({
          id: alertId,
          timestamp: new Date().toISOString(),
          deviceId: device.id,
          deviceName: device.name,
          type: "info",
          message: `تم إيقاف تشغيل الجهاز تلقائياً بسبب جدول الساعات لـ (الساعة ${currentHour}:00).`,
          resolved: false
        });
      }
    }

    // 3. Handle Work times (Run/Pause) duration if active
    if (device.mode === "auto" && device.scheduleActive && device.schedule24h[currentHour]) {
      // If cycle is not initialized, start it
      if (device.cycleState === "idle" || device.cycleState === null) {
        device.cycleState = "run";
        device.cycleTimeLeft = device.runDuration;
        device.state = true;
      } else {
        // Tick down
        device.cycleTimeLeft -= 3; // ticks every 3 seconds
        if (device.cycleTimeLeft <= 0) {
          if (device.cycleState === "run") {
            device.cycleState = "pause";
            device.cycleTimeLeft = device.pauseDuration;
            device.state = false;
            
            systemAlerts.unshift({
              id: "timer_p_" + device.id + "_" + Date.now(),
              timestamp: new Date().toISOString(),
              deviceId: device.id,
              deviceName: device.name,
              type: "info",
              message: `انتهت فترة تشغيل الجهاز. تم الانتقال إلى فترة الإراحة (${Math.round(device.pauseDuration / 60)} دقيقة).`,
              resolved: false
            });
          } else {
            device.cycleState = "run";
            device.cycleTimeLeft = device.runDuration;
            device.state = true;
            
            systemAlerts.unshift({
              id: "timer_r_" + device.id + "_" + Date.now(),
              timestamp: new Date().toISOString(),
              deviceId: device.id,
              deviceName: device.name,
              type: "success",
              message: `انتهت فترة الإراحة. تم إعادة تشغيل الجهاز تلقائياً بقدرة كاملة للعمل مدة (${Math.round(device.runDuration / 60)} دقيقة).`,
              resolved: false
            });
          }
        }
      }
    } else if (device.mode !== "auto" || !device.scheduleActive) {
      device.cycleState = "idle";
      device.cycleTimeLeft = 0;
    }

    // 4. Calculate cost progress and enforce the Cost Limit
    const costSYP = (device.energyWh / 1000) * device.tariffSYP;
    if (device.costLimitActive && device.costLimitValue > 0) {
      const rawProgress = Math.round((costSYP / device.costLimitValue) * 100);
      device.costProgress = Math.min(100, Math.max(0, rawProgress));
      
      // Enforce physical turnoff if limit reached
      if (device.costProgress >= 100 && device.state) {
        device.state = false;
        
        systemAlerts.unshift({
          id: "cost_limit_reached_" + device.id + "_" + Date.now(),
          timestamp: new Date().toISOString(),
          deviceId: device.id,
          deviceName: device.name,
          type: "warning",
          message: `تجاوز استهلاك الجهاز الحد الأقصى للتكلفة المقررة (${device.costLimitValue} ل.س)! تم إيقافه فوراً لترشيد الصرف.`,
          resolved: false
        });
      }
    } else {
      device.costProgress = 0;
    }

    // 5. Simulate real-time sensors if not connected to a physical ESP8266
    if (!device.isConnected) {
      if (device.state) {
        // Device is ON, simulate fluctuations
        // Syrian voltage ranges from 180V to 225V depending on grid loads
        device.voltage = Math.round(180 + Math.random() * 45);
        device.frequency = Math.round((49.5 + Math.random() * 1.0) * 10) / 10;
        device.powerFactor = Math.round((0.85 + Math.random() * 0.14) * 100) / 100;
        
        // Load characteristics per device id
        let targetPower = 100;
        if (device.id === "ac") targetPower = 1500 + Math.random() * 200;
        else if (device.id === "heater") targetPower = 1200 + Math.random() * 100;
        else if (device.id === "fridge") targetPower = 180 + Math.random() * 40;
        else if (device.id === "washing") targetPower = 600 + Math.random() * 150;
        else if (device.id === "lights") targetPower = 80 + Math.random() * 10;
        
        device.power = Math.round(targetPower);
        device.current = Math.round((device.power / (device.voltage * device.powerFactor)) * 100) / 100;
        
        // Add cumulative Wh (incremental since 3s passes)
        const incrementalWh = (device.power * 3) / 3600;
        device.energyWh = Math.round((device.energyWh + incrementalWh) * 100) / 100;
      } else {
        // Device is OFF
        device.power = 0;
        device.current = 0;
        device.powerFactor = 0;
        
        // Voltage is still detected in active socket
        device.voltage = Math.round(195 + Math.random() * 30);
        device.frequency = Math.round((49.7 + Math.random() * 0.6) * 10) / 10;
      }
      device.lastUpdated = Date.now();
    } else {
      // Active ESP8266 connection: Check for heartbeat timeout (e.g. 15 seconds)
      if (Date.now() - device.lastUpdated > 15000) {
        device.isConnected = false;
        systemAlerts.unshift({
          id: "esp_disconnected_" + device.id + "_" + Date.now(),
          timestamp: new Date().toISOString(),
          deviceId: device.id,
          deviceName: device.name,
          type: "error",
          message: `انقطع الاتصال مع وحدة ESP8266 الخاصة بجهاز ${device.name}! تم التحول للوضع التجريبي الآمن.`,
          resolved: false
        });
      }
    }
  });

  // Periodically log historical consumption record (say append dummy data to keep active or simulated)
  if (Math.random() < 0.1) {
    const timeStr = new Date().toISOString();
    const deviceConsumption: { [deviceId: string]: number } = {};
    let total = 0;
    
    devices.forEach(d => {
      // simulated Wh incremental add (let's say 50 - 300 Wh)
      const wh = d.state ? Math.round(d.power * 0.1) : 0;
      deviceConsumption[d.id] = wh;
      total += wh;
    });

    if (total > 0) {
      consumptionHistory.push({
        timestamp: timeStr,
        deviceConsumption,
        totalConsumption: total
      });
      // Limit to 48 records
      if (consumptionHistory.length > 48) {
        consumptionHistory.shift();
      }
    }
  }

}, 3000);

// Periodically generate reports according to configurations
let reportTimer: NodeJS.Timeout;
const startReportingTimer = () => {
  if (reportTimer) clearInterval(reportTimer);
  
  // Schedule based on interval config
  reportTimer = setInterval(() => {
    generateReportAndAlert();
  }, reportConfig.intervalMinutes * 60000);
};

// Generates report
const generateReportAndAlert = () => {
  const totalWh = devices.reduce((sum, d) => sum + d.energyWh, 0);
  const totalCostSYP = devices.reduce((sum, d) => sum + (d.energyWh / 1000) * d.tariffSYP, 0);
  const unresolvedWarnings = systemAlerts.filter(a => !a.resolved).length;
  
  const formattedTime = new Date().toLocaleTimeString("ar-SY", { hour: '2-digit', minute: '2-digit' });
  const formattedDate = new Date().toLocaleDateString("ar-SY");
  
  const message = `📋 تقرير ذكي (${formattedTime} - ${formattedDate}):\n• الاستهلاك الكلي المجمع: ${(totalWh / 1000).toFixed(2)} كيلو واط ساعي.\n• القيمة المالية الحالية: ${Math.round(totalCostSYP).toLocaleString("ar-SY")} ليرة سورية.\n• الأجهزة النشطة: ${devices.filter(d => d.state).length} من أصل ${devices.length}.\n• تحذيرات حالية غير محلولة: ${unresolvedWarnings}.`;

  reportMessages.unshift({
    id: "rep_" + Date.now(),
    timestamp: new Date().toISOString(),
    message,
    consumptionWh: totalWh,
    costSYP: totalCostSYP,
    warningCount: unresolvedWarnings
  });

  // Notify alerts tab
  systemAlerts.unshift({
    id: "rep_alert_" + Date.now(),
    timestamp: new Date().toISOString(),
    type: unresolvedWarnings > 0 ? "warning" : "success",
    message: `تم إعداد التقرير الدوري بنجاح وإرساله للمستخدم برقم مرجعي REP-${Date.now().toString().slice(-4)}.`,
    resolved: false
  });
};

// Initialize reporting timer
startReportingTimer();


// API Endpoints

// 1. Get devices list
app.get("/api/devices", (req, res) => {
  res.json(devices);
});

// 2. Add new device
app.post("/api/devices/update", (req, res) => {
  const { name, tariffSYP } = req.body;
  if (!name) {
    return res.status(400).json({ error: "اسم الجهاز مطلوب" });
  }

  const id = "dev_" + Math.random().toString(36).substr(2, 6);
  const newDevice: Device = {
    id,
    name,
    state: false,
    mode: "manual",
    costLimitActive: false,
    costLimitValue: 1000,
    costProgress: 0,
    scheduleActive: false,
    runDuration: 1800,
    pauseDuration: 1800,
    cycleState: "idle",
    cycleTimeLeft: 0,
    schedule24h: Array(24).fill(true),
    voltage: 220,
    current: 0,
    power: 0,
    energyWh: 0,
    frequency: 50.0,
    powerFactor: 0.95,
    tariffSYP: tariffSYP || 250,
    lastUpdated: Date.now(),
    isConnected: false
  };

  devices.push(newDevice);
  
  systemAlerts.unshift({
    id: "add_dev_" + Date.now(),
    timestamp: new Date().toISOString(),
    deviceId: id,
    deviceName: name,
    type: "success",
    message: `تمت إضافة جهاز جديد بنجاح: "${name}" بوضع العمل اليدوي.`,
    resolved: false
  });

  res.json({ success: true, device: newDevice });
});

// 3. Toggle device details, states, or configuration
app.post("/api/devices/toggle", (req, res) => {
  const { id, updates } = req.body;
  const idx = devices.findIndex(d => d.id === id);
  if (idx === -1) {
    return res.status(404).json({ error: "الجهاز غير موجود" });
  }

  // Update specified fields safely
  const device = devices[idx];
  
  if (updates.state !== undefined) {
    device.state = updates.state;
    // Log manual/automated actions
    systemAlerts.unshift({
      id: "state_change_" + device.id + "_" + Date.now(),
      timestamp: new Date().toISOString(),
      deviceId: device.id,
      deviceName: device.name,
      type: "info",
      message: `تم ${updates.state ? 'تشغيل' : 'إيقاف'} جهاز ${device.name} عن طريق لوحة التحكم في التطبيق.`,
      resolved: false
    });
  }
  
  if (updates.mode !== undefined) device.mode = updates.mode;
  if (updates.costLimitActive !== undefined) device.costLimitActive = updates.costLimitActive;
  if (updates.costLimitValue !== undefined) device.costLimitValue = Number(updates.costLimitValue);
  if (updates.scheduleActive !== undefined) {
    device.scheduleActive = updates.scheduleActive;
    if (updates.scheduleActive) {
      device.cycleState = "run";
      device.cycleTimeLeft = device.runDuration;
    } else {
      device.cycleState = "idle";
      device.cycleTimeLeft = 0;
    }
  }
  if (updates.runDuration !== undefined) device.runDuration = Number(updates.runDuration);
  if (updates.pauseDuration !== undefined) device.pauseDuration = Number(updates.pauseDuration);
  if (updates.schedule24h !== undefined) device.schedule24h = updates.schedule24h;
  if (updates.tariffSYP !== undefined) device.tariffSYP = Number(updates.tariffSYP);
  
  device.lastUpdated = Date.now();
  res.json({ success: true, device });
});

// DELETE device
app.delete("/api/devices/:id", (req, res) => {
  const { id } = req.params;
  const originalLength = devices.length;
  devices = devices.filter(d => d.id !== id);
  
  if (devices.length < originalLength) {
    res.json({ success: true });
  } else {
    res.status(404).json({ error: "الجهاز غير موجود" });
  }
});

// 4. Get historical logs
app.get("/api/analytics", (req, res) => {
  res.json({
    history: consumptionHistory,
    reports: reportMessages
  });
});

// Update reporting configuration
app.post("/api/report-config", (req, res) => {
  const { intervalMinutes, displayMode } = req.body;
  if (intervalMinutes !== undefined) reportConfig.intervalMinutes = Number(intervalMinutes);
  if (displayMode !== undefined) reportConfig.displayMode = displayMode;
  
  // Re-initialize reporting timer
  startReportingTimer();
  
  res.json({ success: true, reportConfig });
});

// Trigger a manual report generation instantly for testing
app.post("/api/reports/trigger", (req, res) => {
  generateReportAndAlert();
  res.json({ success: true, reports: reportMessages });
});

// 5. Query or resolve alerts
app.get("/api/alerts", (req, res) => {
  res.json(systemAlerts);
});

app.post("/api/alerts/resolve", (req, res) => {
  const { id } = req.body;
  const alert = systemAlerts.find(a => a.id === id);
  if (alert) {
    alert.resolved = true;
    res.json({ success: true, alert });
  } else {
    res.status(404).json({ error: "التنبيه غير موجود" });
  }
});

app.post("/api/alerts/clear-all", (req, res) => {
  systemAlerts = systemAlerts.map(a => ({ ...a, resolved: true }));
  res.json({ success: true });
});


// 6. ESP8266 REST endpoints

// ESP8266 fetches authoritative switch values for its relay control
// URL: GET /api/esp8266/control?deviceId=ac
app.get("/api/esp8266/control", (req, res) => {
  const { deviceId } = req.query;
  const device = devices.find(d => d.id === deviceId);
  if (!device) {
    return res.status(404).json({ error: "Device not found" });
  }
  
  res.json({
    deviceId: device.id,
    state: device.state, // true=Relay ON, false=Relay OFF
    mode: device.mode,
    costLimitActive: device.costLimitActive,
    costProgress: device.costProgress,
  });
});

// ESP8266 posts real sensor data (PZEM or analog reading values) to update the backend
// URL: POST /api/esp8266/update
app.post("/api/esp8266/update", (req, res) => {
  const { deviceId, voltage, current, power, energyWh, frequency, powerFactor } = req.body;
  const device = devices.find(d => d.id === deviceId);
  if (!device) {
    return res.status(404).json({ error: "Device not found" });
  }

  // Update measurements
  if (voltage !== undefined) device.voltage = Number(voltage);
  if (current !== undefined) device.current = Number(current);
  if (power !== undefined) device.power = Number(power);
  if (energyWh !== undefined) device.energyWh = Number(energyWh);
  if (frequency !== undefined) device.frequency = Number(frequency);
  if (powerFactor !== undefined) device.powerFactor = Number(powerFactor);
  
  device.isConnected = true;
  device.lastUpdated = Date.now();

  // Re-check cost limits in real-time
  const costSYP = (device.energyWh / 1000) * device.tariffSYP;
  if (device.costLimitActive && device.costLimitValue > 0) {
    const rawProgress = Math.round((costSYP / device.costLimitValue) * 100);
    device.costProgress = Math.min(100, Math.max(0, rawProgress));
    
    if (device.costProgress >= 100 && device.state) {
      device.state = false;
      
      systemAlerts.unshift({
        id: "cost_limit_pzem_" + device.id + "_" + Date.now(),
        timestamp: new Date().toISOString(),
        deviceId: device.id,
        deviceName: device.name,
        type: "warning",
        message: `[إصدار ESP] تجاوز قراءة المنظومة الحد الأقصى للمصاريف لـ ${device.name}! تم فصل الطاقة الذكية تلقائيًا.`,
        resolved: false
      });
    }
  }

  // Respond with authorized relay state (acknowledgment)
  res.json({
    success: true,
    relayState: device.state, // ESP should check this field and write HIGH or LOW to output relay pin!
    command: device.state ? "ON" : "OFF"
  });
});


// Configure Vite Development Server Middleware
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // Production static serving code
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server loaded operating on port ${PORT}`);
  });
}

startServer();
