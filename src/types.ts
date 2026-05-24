export interface Device {
  id: string;
  name: string;
  state: boolean; // ON / OFF
  mode: 'manual' | 'auto';
  
  // Auto mode settings
  costLimitActive: boolean;
  costLimitValue: number; // SYP
  costProgress: number;   // Percentage of cost limit achieved: 0-100
  
  scheduleActive: boolean;
  runDuration: number;    // In seconds (how long they run)
  pauseDuration: number;  // In seconds (how long they pause)
  cycleState: 'run' | 'pause' | 'idle';
  cycleTimeLeft: number;  // Time left in current cycle state (seconds)
  
  schedule24h: boolean[]; // 24 values, representing each hour: 0 to 23
  
  // Real-time electrical measurements
  voltage: number;      // V
  current: number;      // A
  power: number;        // W
  energyWh: number;     // Wh
  frequency: number;    // Hz
  powerFactor: number;  // cos φ
  
  // Syrian Tariff (SYP per kWh)
  tariffSYP: number;
  
  lastUpdated: number;  // ms timestamp
  isConnected: boolean; // Is ESP8266 actively communicating?
}

export interface ConsumptionRecord {
  timestamp: string; // e.g., '2026-05-20T12:00:00Z'
  deviceConsumption: {
    [deviceId: string]: number; // Wh consumed in this period
  };
  totalConsumption: number;     // Wh consumed in this period
}

export interface SystemAlert {
  id: string;
  timestamp: string;
  deviceId?: string;
  deviceName?: string;
  type: 'info' | 'warning' | 'error' | 'success';
  message: string;
  resolved: boolean;
}

export interface ReportConfig {
  intervalMinutes: number; // Interval for reports (e.g. 1, 5, 60, 1440)
  displayMode: 'text' | 'chart';
}

export interface ReportMessage {
  id: string;
  timestamp: string;
  message: string;
  consumptionWh: number;
  costSYP: number;
  warningCount: number;
}
