import React, { useState } from "react";
import { Check, Copy, Code, Terminal, Cpu } from "lucide-react";

export default function ESPConfigHelper() {
  const [copied, setCopied] = useState(false);

  // C++ Arduino code snippet
  const arduinoCode = `/*
  كود برمجة ESP8266 للربط التلقائي مع لوحة إدارة الأحمال الذكية
  يتولى هذا السلك قراءة قياسات الطاقة الحقيقية من دارة PZEM-004T V3.0 / V4.0 والتحكم بالمرحل (Relay) كهربائياً.
  المكتبات المطلوبة في Arduino IDE:
  1. PZEM004Tv30 (بواسطة Jakub Mandula - متوفرة بمدير المكتبات المدمج)
  2. ArduinoJson (إصدار 6 فما فوق)
*/

#include <ESP8266WiFi.h>
#include <ESP8266HTTPClient.h>
#include <WiFiClient.h>
#include <ArduinoJson.h>
#include <PZEM004Tv30.h>
#include <SoftwareSerial.h>

// إعدادات شبكة الواي فاي المحلية
const char* ssid = "YOUR_WIFI_SSID";
const char* password = "YOUR_WIFI_PASSWORD";

// رابط الخادم الخاص بلوحة التحكم الإلكترونية
// يمكنك استخدام الرابط المباشر أو الآي بي المحلي للكمبيوتر عند التشغيل على الشبكة المنزلية
// مثال للشبكة المحلية: "http://192.168.1.100:3000/api/esp8266/update" (استبدل الآي بي بآي بي كمبيوترك)
const char* serverUrl = "http://192.168.x.x:3000/api/esp8266/update";

// معرف الجهاز المسجّل في التطبيق (مثال: "ac" أو "heater" أو "sub_panel")
const String deviceId = "ac"; 

// منافذ توصيل دارة PZEM-004T (V3.0 أو V4.0)
// اشبك منفذ TX الخاص بـ PZEM بالمنفذ D5 الخاص بـ ESP8266 (كـ RX)
// اشبك منفذ RX الخاص بـ PZEM بالمنفذ D6 الخاص بـ ESP8266 (كـ TX)
#if defined(ESP8266)
SoftwareSerial pzemSWSerial(D5, D6); // RX, TX
PZEM004Tv30 pzem(pzemSWSerial);
#else
PZEM004Tv30 pzem(Serial1, D5, D6); // لدعم البوردات العتادية الأخرى
#endif

// منفذ التحكم بالمرحل (Relay) أو المقحل الكهربائي تشغيلياً
const int relayPin = D1; 

void setup() {
  Serial.begin(115200);
  
  pinMode(relayPin, OUTPUT);
  digitalWrite(relayPin, LOW); // الإطفاء بشكل افتراضي كأمان عند الإقلاع

  // بدء الاتصال بالواي فاي
  WiFi.begin(ssid, password);
  Serial.print("Connecting to WiFi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\\nConnected to WiFi successfully!");
  Serial.print("IP Address: ");
  Serial.println(WiFi.localIP());
}

void loop() {
  if (WiFi.status() == WL_CONNECTED) {
    WiFiClient client;
    HTTPClient http;

    // القراءات الفعلية الدقيقة من دارة PZEM-004T v4
    float voltage = pzem.voltage();
    float current = pzem.current();
    float power = pzem.power();
    float energyKWh = pzem.energy(); // يعيد القراءة بوحدة كيلوواط ساعي
    float frequency = pzem.frequency();
    float pf = pzem.pf();

    // فحص صحة القراءة لمعالجة حالات عدم تغذية الحساس بالكهرباء AC
    if (isnan(voltage)) {
      Serial.println("PZEM read error! Check AC line power.");
      voltage = 0.0;
    }
    if (isnan(current)) current = 0.0;
    if (isnan(power)) power = 0.0;
    if (isnan(energyKWh)) energyKWh = 0.0;
    if (isnan(frequency)) frequency = 50.0;
    if (isnan(pf)) pf = 1.0;

    // تحويل طاقة الاستهلاك التراكمي من (kWh) لـ (Wh) المطلوبة في خادم اللوحة
    float energyWh = energyKWh * 1000.0;

    Serial.println("--- PZEM-004T Live Data ---");
    Serial.print("V: "); Serial.print(voltage); Serial.println(" V");
    Serial.print("I: "); Serial.print(current); Serial.println(" A");
    Serial.print("P: "); Serial.print(power); Serial.println(" W");
    Serial.print("E: "); Serial.print(energyWh); Serial.println(" Wh");
    Serial.print("F: "); Serial.print(frequency); Serial.println(" Hz");
    Serial.print("PF: "); Serial.println(pf);

    // تجهيز حزمة البيانات كـ JSON لرفع الاستهلاك والحصول على أمر التشغيل الفوري
    DynamicJsonDocument doc(256);
    doc["deviceId"] = deviceId;
    doc["voltage"] = voltage;
    doc["current"] = current;
    doc["power"] = power;
    doc["energyWh"] = energyWh;
    doc["frequency"] = frequency;
    doc["powerFactor"] = pf;

    String jsonString;
    serializeJson(doc, jsonString);

    // إرسال البيانات إلى السيرفر الرئيسي
    http.begin(client, serverUrl);
    http.addHeader("Content-Type", "application/json");

    Serial.print("Sending data to main monitoring system... ");
    int httpResponseCode = http.POST(jsonString);

    if (httpResponseCode > 0) {
      String response = http.getString();
      Serial.println("Success! HTTP: " + String(httpResponseCode));
      Serial.println("Server instructions: " + response);

      // تحليل التوجيهات لتفعيل المرحل عتادياً ومباشرة
      DynamicJsonDocument responseDoc(256);
      deserializeJson(responseDoc, response);
      
      bool relayState = responseDoc["relayState"]; // الأمر التلقائي من السيرفر (تبعاً للجدول والحدود)
      if (relayState) {
        digitalWrite(relayPin, HIGH); // تشغيل المنفذ وتمرير الكهرباء
        Serial.println("Relay energized (ON)");
      } else {
        digitalWrite(relayPin, LOW); // فصل المنفذ كلياً للحماية أو التوفير
        Serial.println("Relay de-energized (OFF) due to rules/limits.");
      }
    } else {
      Serial.print("Error sending POST request: ");
      Serial.println(httpResponseCode);
    }
    http.end();
  } else {
    Serial.println("WiFi Disconnected! Retrying...");
  }

  delay(6000); // إرسال نبضة قياس دقيقة كل 6 ثوانٍ
}`;

  const handleCopy = () => {
    navigator.clipboard.writeText(arduinoCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div id="esp-config-box" className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-slate-100 font-sans shadow-xl">
      <div className="flex items-center justify-between mb-4 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-indigo-500/10 text-indigo-400 rounded-lg">
            <Cpu className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-bold text-lg text-white">الربط العتادي المباشر بـ ESP8266</h3>
            <p className="text-xs text-slate-400">كود أدوينو جاهز للرفع للتحكم بالأجهزة وقياس الأحمال</p>
          </div>
        </div>
        <button
          onClick={handleCopy}
          className="flex items-center gap-2 bg-slate-800 hover:bg-slate-700 active:scale-95 text-xs text-slate-200 px-3 py-1.5 rounded-lg border border-slate-700 transition"
        >
          {copied ? (
            <>
              <Check className="w-4 h-4 text-emerald-400" />
              <span>تم النسخ!</span>
            </>
          ) : (
            <>
              <Copy className="w-4 h-4 text-slate-400" />
              <span>نسخ الكود</span>
            </>
          )}
        </button>
      </div>

      <div className="space-y-4 text-sm text-slate-300">
        <p className="leading-relaxed">
          يمكّنك هذا النظام من ربط متحكم <code className="bg-slate-800 text-indigo-300 dark:text-indigo-400 px-1.5 py-0.5 rounded text-xs font-mono">ESP8266</code> أو <code className="bg-slate-800 text-indigo-300 dark:text-indigo-400 px-1.5 py-0.5 rounded text-xs font-mono">ESP32</code> للتحكم بمرحلات الأحمال (Relays) وسحب قراءات الاستهلاك الحقيقية من حساسات الطاقة <code className="bg-slate-800 text-indigo-300 dark:text-indigo-400 px-1.5 py-0.5 rounded text-xs font-mono">PZEM-004T</code> أو الحساسات التناظرية.
        </p>

        {/* دليل التشغيل المحلي لتجنب الحجب بالـ VPN في سوريا */}
        <div className="bg-yellow-950/20 p-4 rounded-xl border border-yellow-900/40 space-y-2">
          <h4 className="font-semibold text-yellow-400 flex items-center gap-2 text-xs sm:text-sm">
            <span className="w-2 h-2 rounded-full bg-yellow-500 animate-pulse"></span>
            💡 هام جداً للتشغيل المستقر في سوريا (لتجنب حجب الـ VPN):
          </h4>
          <p className="text-xs text-slate-300 leading-relaxed">
            منصات السحاب و Google AI Studio محجوبة في سوريا وتتطلب VPN، ولأن متحكم الـ ESP لا يدعم تشغيل الـ VPN، 
            <strong> فإن الحل الأفضل والعملي 100% هو تشغيل التطبيق محلياً (Offline Home Server)</strong> على حاسوبك الشخصي المتصل بنفس شبكة الواي فاي المنزلية:
          </p>
          <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-400 pr-1 leading-relaxed">
            <li>قم بتحميل التطبيق كملف مضغوط بالذهاب إلى القائمة الجانبية (Settings) ثم اختيار <strong className="text-white">Export ZIP</strong>.</li>
            <li>فك ضغط الملف على حاسوبك وثبّت بيئة <strong className="text-white">Node.js</strong> على نظام التشغيل لديك.</li>
            <li>افتح سطر الأوامر (CMD أو Terminal) بمجلد المشروع ونفّذ الأمر التالي لتثبيت الحزم: <code className="bg-slate-950 text-emerald-400 px-1 py-0.5 rounded text-xs font-mono">npm install</code></li>
            <li>شغّل السيرفر محلياً بالأمر: <code className="bg-slate-950 text-emerald-400 px-1 py-0.5 rounded text-xs font-mono">npm run dev</code></li>
            <li>سيعطيك السيرفر عنوان الآي بي المحلي لشبكتك المنزلية، على سبيل المثال: <code className="bg-slate-800 text-yellow-300 px-1 py-0.5 rounded">http://192.168.1.100:3000</code></li>
            <li>ضع هذا العنوان في كود الـ ESP بالأعلى في خانة <code className="text-yellow-300">serverUrl</code> (مثال: <code className="text-yellow-300">http://192.168.1.100:3000/api/esp8266/update</code>).</li>
            <li><strong>التشغيل والمتابعة من الموبايل:</strong> افتح متصفح هاتفك المحمول المتصل بالواي فاي ذاتها واكتب نفس العنوان ومباشرة ستفتح لك اللوحة وتستقبل بيانات الـ ESP بسرعة فائقة وبدون أي حاجة للإنترنت الخارجي أو الـ VPN!</li>
          </ol>
        </div>

        {/* شرح مبسط لجريان الاتصال المحلي والـ IPs لمنع اللبس */}
        <div className="bg-indigo-950/10 p-4 rounded-xl border border-indigo-900/30 space-y-3">
          <h4 className="font-semibold text-indigo-400 text-xs sm:text-sm flex items-center gap-1.5">
            🌐 فهم آلية الربط المحلي (مين بياخد IP مين؟)
          </h4>
          <p className="text-xs text-slate-300 leading-relaxed">
            لنفترض أنك متصل بشبكة الواي فاي المنزلية وتملك جهاز كمبيوتر، لوحة ESP، وهاتف محمول. إليك الفهم الصحيح لعمل الشبكة المحلية:
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="bg-slate-950/40 p-3 rounded-lg border border-slate-800 space-y-1">
              <span className="text-xs font-bold text-indigo-300 block">1. حاسوبك الشخصي (الخادم 💻)</span>
              <p className="text-[11px] text-slate-400 leading-normal">
                هو الأهم! يمثل <strong>الخادم الرئيسي (Server)</strong> الذي يستقبل البيانات ويخزنها ويعرض واجهة لوحة التحكم. 
                عند تشغيل المشروع ستحصل على الآي بي الخاص به (مثال: <code className="text-white">192.168.1.100</code>).
              </p>
            </div>
            <div className="bg-slate-950/40 p-3 rounded-lg border border-slate-800 space-y-1">
              <span className="text-xs font-bold text-emerald-300 block">2. متحكم الـ ESP (المرسل 🔌)</span>
              <p className="text-[11px] text-slate-400 leading-normal">
                عند تشغيل الـ ESP، سيتصل بالواي فاي ويحصل على آي بي خاص به ويطبع في الـ Serial Monitor (مثال: <code className="text-slate-400">192.168.1.102</code>).
                <strong> الـ ESP يحتاج لإرسال البيانات إلى حاسوبك</strong>، لذلك يجب أن تضع في كوده آي بي <strong>الحاسوب</strong> وليس آي بي الـ ESP نفسه.
              </p>
            </div>
            <div className="bg-slate-950/40 p-3 rounded-lg border border-slate-800 space-y-1">
              <span className="text-xs font-bold text-amber-300 block">3. هاتفك المحمول (العارض 📱)</span>
              <p className="text-[11px] text-slate-400 leading-normal">
                لتصفح اللوحة المذهلة من موبايلك، افتح متصفح الموبايل واكتب عنوان آي بي <strong>حاسوبك</strong> (مثال: <code className="text-white">http://192.168.1.100:3000</code>).
                موبايلك لا يملك السيرفر بل الكمبيوتر هو الذي يملكه، لذلك لا نضع آي بي الموبايل في كود الـ ESP.
              </p>
            </div>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed border-t border-slate-800/60 pt-2">
            📊 <strong>السيرفر (الكمبيوتر)</strong> هو حلقة الوصل المركزية. بمجرد تشغيل المشروع محلياً بالأمر <code className="bg-slate-950 text-emerald-400 px-1 py-0.5 rounded text-[11px] font-mono">npm run dev</code>، ستجد السيرفر يخبرك بوضوح عن الآي بي المحلي لحاسوبك في الشاشة، انسخه وضعه في كود الـ ESP متبوعاً بمنفذ <code className="text-indigo-400">:3000</code> لتكتمل دارة الربط في ثوانٍ وبأمان تام!
          </p>
        </div>

        <div className="bg-slate-900/50 p-4 rounded-xl border border-slate-800 space-y-2">
          <h4 className="font-semibold text-white flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-indigo-400"></span>
            خطوات التجهيز التقليدية:
          </h4>
          <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-400 pr-2">
            <li>قم بنسخ الكود البرمجي الموضح أدناه بالكامل.</li>
            <li>افتح برنامج <span className="text-slate-200">Arduino IDE</span> وثبّت مكتبة <span className="text-indigo-400 font-mono">PZEM004Tv30</span> ومكتبة <span className="text-indigo-400 font-mono">ArduinoJson</span>.</li>
            <li>عدّل إعدادات الواي فاي <span className="text-slate-200">SSID</span> و <span className="text-slate-200">Password</span> لشبكتك المنزلية.</li>
            <li>استبدل الآي بي الافتراضي في الثابت <span className="text-yellow-400 font-mono">serverUrl</span> بالآي بي المحلي لكمبيوترك الشخصي كما هو مشروح في الدليل أعلاه.</li>
            <li>قم بتوصيل دارة <strong className="text-white">PZEM-004T</strong> بالمتحكم: منفذ <strong className="text-sky-400 font-mono">TX</strong> لمنفذ <strong className="text-indigo-400 font-mono">D5</strong>، ومنفذ <strong className="text-sky-400 font-mono">RX</strong> لمنفذ <strong className="text-indigo-400 font-mono">D6</strong>.</li>
            <li>ارفع الكود للمتحكم، واشبك منفذ التحكم للمرحل بالمنفذ <strong className="text-indigo-400 font-mono">D1</strong> للبدء بالتحكم والحماية التلقائية!</li>
          </ol>
        </div>

        <div className="relative mt-4">
          <div className="absolute top-3 left-3 flex items-center gap-1.5 text-slate-500 text-xs font-mono">
            <Terminal className="w-3.5 h-3.5" />
            <span>ESP8266_Telemetry.ino</span>
          </div>
          <pre className="bg-slate-950 font-mono text-xs overflow-x-auto p-4 pt-10 rounded-xl max-h-72 border border-slate-800 text-emerald-400 leading-relaxed text-left" style={{ direction: "ltr" }}>
            {arduinoCode}
          </pre>
        </div>
      </div>
    </div>
  );
}
