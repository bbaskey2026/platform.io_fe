import React, { useState, useEffect } from 'react';
import { Cloud, Zap, Power, AlertCircle, CheckCircle, Trash2 } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

export default function App() {
  const [data, setData] = useState({
    device: 'esp32_01',
    temperature: 0,
    humidity: 0,
    uptime_ms: 0,
    lastUpdate: null,
    ledStatus: 'OFF'
  });

  const [sensorHistory, setSensorHistory] = useState([]);
  const [mqttConnected, setMqttConnected] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [ledLoading, setLedLoading] = useState(false);

  const API_BASE = 'http://localhost:5000';
  const WS_URL = 'ws://localhost:5000';
  const MAX_HISTORY = 60; // Keep last 60 data points

  // WebSocket connection
  useEffect(() => {
    const ws = new WebSocket(WS_URL);

    ws.onopen = () => {
      console.log('WebSocket connected');
      setWsConnected(true);
      setError(null);
    };

    ws.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);
        if (message.type === 'sensor_data') {
          setData(message.data);
          setLoading(false);

          // Add to history with timestamp
          setSensorHistory((prev) => {
            const newEntry = {
              timestamp: new Date().toLocaleTimeString('en-US', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit'
              }),
              temperature: parseFloat(message.data.temperature.toFixed(1)),
              humidity: parseFloat(message.data.humidity.toFixed(1)),
              time: Date.now()
            };

            const updated = [...prev, newEntry];
            // Keep only last MAX_HISTORY entries
            return updated.length > MAX_HISTORY ? updated.slice(-MAX_HISTORY) : updated;
          });
        }
      } catch (e) {
        console.error('Failed to parse WebSocket message:', e);
      }
    };

    ws.onerror = () => {
      setWsConnected(false);
      setError('WebSocket connection failed');
    };

    ws.onclose = () => {
      setWsConnected(false);
      console.log('WebSocket disconnected');
    };

    return () => ws.close();
  }, []);

  // Fetch initial status
  useEffect(() => {
    const fetchStatus = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/status`);
        const status = await res.json();
        setMqttConnected(status.mqtt_connected);
        if (!status.mqtt_connected) {
          setError('MQTT broker disconnected');
        }
      } catch (e) {
        console.error('Failed to fetch status:', e);
        setError('Unable to connect to backend');
      }
    };

    fetchStatus();
    const statusInterval = setInterval(fetchStatus, 5000);
    return () => clearInterval(statusInterval);
  }, []);

  const toggleLED = async () => {
    const newState = data.ledStatus === 'OFF' ? 'ON' : 'OFF';
    setLedLoading(true);

    try {
      const res = await fetch(`${API_BASE}/api/led/${newState}`, {
        method: 'POST'
      });

      if (!res.ok) {
        const err = await res.json();
        setError(err.error || 'Failed to control LED');
      } else {
        setData(prev => ({ ...prev, ledStatus: newState }));
      }
    } catch (e) {
      setError('Network error: ' + e.message);
    } finally {
      setLedLoading(false);
    }
  };

  const clearHistory = () => {
    setSensorHistory([]);
  };

  const formatUptime = (ms) => {
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (days > 0) return `${days}d ${hours % 24}h`;
    if (hours > 0) return `${hours}h ${minutes % 60}m`;
    if (minutes > 0) return `${minutes}m ${seconds % 60}s`;
    return `${seconds}s`;
  };

  const formatTime = (isoString) => {
    if (!isoString) return 'Never';
    const date = new Date(isoString);
    return date.toLocaleTimeString();
  };

  const getAvg = (key) => {
    if (sensorHistory.length === 0) return 0;
    const sum = sensorHistory.reduce((acc, item) => acc + item[key], 0);
    return (sum / sensorHistory.length).toFixed(1);
  };

  const getMax = (key) => {
    if (sensorHistory.length === 0) return 0;
    return Math.max(...sensorHistory.map(item => item[key])).toFixed(1);
  };

  const getMin = (key) => {
    if (sensorHistory.length === 0) return 0;
    return Math.min(...sensorHistory.map(item => item[key])).toFixed(1);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-white p-4 sm:p-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-4xl font-bold mb-2">ESP32 Sensor Dashboard</h1>
          <p className="text-slate-400">Real-time monitoring and control</p>
        </div>

        {/* Status Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
          <div className={`rounded-lg p-4 flex items-center gap-3 ${
            mqttConnected ? 'bg-emerald-500/20 border border-emerald-500/50' : 'bg-red-500/20 border border-red-500/50'
          }`}>
            {mqttConnected ? (
              <CheckCircle className="w-5 h-5 text-emerald-400" />
            ) : (
              <AlertCircle className="w-5 h-5 text-red-400" />
            )}
            <div>
              <p className="text-sm text-slate-300">MQTT Broker</p>
              <p className="font-semibold">{mqttConnected ? 'Connected' : 'Disconnected'}</p>
            </div>
          </div>

          <div className={`rounded-lg p-4 flex items-center gap-3 ${
            wsConnected ? 'bg-blue-500/20 border border-blue-500/50' : 'bg-red-500/20 border border-red-500/50'
          }`}>
            {wsConnected ? (
              <CheckCircle className="w-5 h-5 text-blue-400" />
            ) : (
              <AlertCircle className="w-5 h-5 text-red-400" />
            )}
            <div>
              <p className="text-sm text-slate-300">WebSocket</p>
              <p className="font-semibold">{wsConnected ? 'Connected' : 'Disconnected'}</p>
            </div>
          </div>

          <div className="bg-slate-700/50 border border-slate-600 rounded-lg p-4 flex items-center gap-3">
            <Zap className="w-5 h-5 text-yellow-400" />
            <div>
              <p className="text-sm text-slate-300">Device</p>
              <p className="font-semibold">{data.device}</p>
            </div>
          </div>
        </div>

        {/* Error Message */}
        {error && (
          <div className="bg-red-500/20 border border-red-500/50 rounded-lg p-4 mb-8 flex items-gap-3">
            <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mr-3" />
            <p className="text-red-200">{error}</p>
          </div>
        )}

        {/* Main Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          {/* Temperature */}
          <div className="bg-gradient-to-br from-orange-500/10 to-red-500/10 border border-orange-500/30 rounded-xl p-6">
            <p className="text-orange-300 text-sm font-semibold mb-2">TEMPERATURE</p>
            <p className="text-4xl font-bold mb-2">{data.temperature.toFixed(1)}°C</p>
            <p className="text-slate-400 text-xs">Avg: {getAvg('temperature')}°C</p>
          </div>

          {/* Humidity */}
          <div className="bg-gradient-to-br from-blue-500/10 to-cyan-500/10 border border-blue-500/30 rounded-xl p-6">
            <p className="text-blue-300 text-sm font-semibold mb-2">HUMIDITY</p>
            <p className="text-4xl font-bold mb-2">{data.humidity.toFixed(1)}%</p>
            <p className="text-slate-400 text-xs">Avg: {getAvg('humidity')}%</p>
          </div>

          {/* Uptime */}
          <div className="bg-gradient-to-br from-purple-500/10 to-pink-500/10 border border-purple-500/30 rounded-xl p-6">
            <p className="text-purple-300 text-sm font-semibold mb-2">UPTIME</p>
            <p className="text-3xl font-bold mb-2">{formatUptime(data.uptime_ms)}</p>
            <p className="text-slate-400 text-xs">System running time</p>
          </div>

          {/* LED Control */}
          <div className="bg-gradient-to-br from-green-500/10 to-emerald-500/10 border border-green-500/30 rounded-xl p-6 flex flex-col justify-between">
            <div>
              <p className="text-green-300 text-sm font-semibold mb-2">LED STATUS</p>
              <p className={`text-4xl font-bold mb-2 ${
                data.ledStatus === 'ON' ? 'text-green-400' : 'text-slate-400'
              }`}>
                {data.ledStatus}
              </p>
            </div>
            <button
              onClick={toggleLED}
              disabled={ledLoading || !mqttConnected}
              className={`mt-4 px-4 py-2 rounded-lg font-semibold transition-all flex items-center justify-center gap-2 ${
                ledLoading || !mqttConnected
                  ? 'bg-slate-600 text-slate-400 cursor-not-allowed'
                  : data.ledStatus === 'ON'
                  ? 'bg-red-600 hover:bg-red-700 text-white'
                  : 'bg-green-600 hover:bg-green-700 text-white'
              }`}
            >
              <Power className="w-4 h-4" />
              {ledLoading ? 'Sending...' : `Turn ${data.ledStatus === 'ON' ? 'OFF' : 'ON'}`}
            </button>
          </div>
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          {/* Temperature Chart */}
          <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6">
            <h2 className="text-xl font-bold mb-4 text-orange-300">Temperature Trend</h2>
            {sensorHistory.length > 0 ? (
              <ResponsiveContainer width="100%" height={250}>
                <LineChart data={sensorHistory}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                  <XAxis
                    dataKey="timestamp"
                    tick={{ fontSize: 12, fill: '#94a3b8' }}
                    interval={Math.max(0, Math.floor(sensorHistory.length / 6))}
                  />
                  <YAxis
                    tick={{ fontSize: 12, fill: '#94a3b8' }}
                    domain={['dataMin - 2', 'dataMax + 2']}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#1e293b',
                      border: '1px solid #475569',
                      borderRadius: '8px'
                    }}
                    labelStyle={{ color: '#e2e8f0' }}
                  />
                  <Line
                    type="monotone"
                    dataKey="temperature"
                    stroke="#f97316"
                    dot={false}
                    strokeWidth={2}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-64 flex items-center justify-center text-slate-400">
                Waiting for data...
              </div>
            )}
            <div className="mt-4 grid grid-cols-3 gap-2 text-sm">
              <div className="bg-slate-700/50 rounded p-2">
                <p className="text-slate-400">Max</p>
                <p className="font-bold text-orange-300">{getMax('temperature')}°C</p>
              </div>
              <div className="bg-slate-700/50 rounded p-2">
                <p className="text-slate-400">Avg</p>
                <p className="font-bold text-orange-300">{getAvg('temperature')}°C</p>
              </div>
              <div className="bg-slate-700/50 rounded p-2">
                <p className="text-slate-400">Min</p>
                <p className="font-bold text-orange-300">{getMin('temperature')}°C</p>
              </div>
            </div>
          </div>

          {/* Humidity Chart */}
          <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6">
            <h2 className="text-xl font-bold mb-4 text-blue-300">Humidity Trend</h2>
            {sensorHistory.length > 0 ? (
              <ResponsiveContainer width="100%" height={250}>
                <LineChart data={sensorHistory}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                  <XAxis
                    dataKey="timestamp"
                    tick={{ fontSize: 12, fill: '#94a3b8' }}
                    interval={Math.max(0, Math.floor(sensorHistory.length / 6))}
                  />
                  <YAxis
                    tick={{ fontSize: 12, fill: '#94a3b8' }}
                    domain={['dataMin - 5', 'dataMax + 5']}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#1e293b',
                      border: '1px solid #475569',
                      borderRadius: '8px'
                    }}
                    labelStyle={{ color: '#e2e8f0' }}
                  />
                  <Line
                    type="monotone"
                    dataKey="humidity"
                    stroke="#0ea5e9"
                    dot={false}
                    strokeWidth={2}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-64 flex items-center justify-center text-slate-400">
                Waiting for data...
              </div>
            )}
            <div className="mt-4 grid grid-cols-3 gap-2 text-sm">
              <div className="bg-slate-700/50 rounded p-2">
                <p className="text-slate-400">Max</p>
                <p className="font-bold text-blue-300">{getMax('humidity')}%</p>
              </div>
              <div className="bg-slate-700/50 rounded p-2">
                <p className="text-slate-400">Avg</p>
                <p className="font-bold text-blue-300">{getAvg('humidity')}%</p>
              </div>
              <div className="bg-slate-700/50 rounded p-2">
                <p className="text-slate-400">Min</p>
                <p className="font-bold text-blue-300">{getMin('humidity')}%</p>
              </div>
            </div>
          </div>
        </div>

        {/* Data Table */}
        <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6 mb-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold flex items-center gap-2">
              <Cloud className="w-5 h-5" />
              Sensor Details
            </h2>
            {sensorHistory.length > 0 && (
              <button
                onClick={clearHistory}
                className="px-3 py-1 bg-slate-600 hover:bg-slate-700 rounded text-sm flex items-center gap-2 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                Clear History
              </button>
            )}
          </div>
          <div className="space-y-3">
            <div className="flex justify-between items-center pb-3 border-b border-slate-700">
              <span className="text-slate-400">Device ID</span>
              <span className="font-semibold text-white">{data.device}</span>
            </div>
            <div className="flex justify-between items-center pb-3 border-b border-slate-700">
              <span className="text-slate-400">Temperature</span>
              <span className="font-semibold text-white">{data.temperature.toFixed(1)}°C</span>
            </div>
            <div className="flex justify-between items-center pb-3 border-b border-slate-700">
              <span className="text-slate-400">Humidity</span>
              <span className="font-semibold text-white">{data.humidity.toFixed(1)}%</span>
            </div>
            <div className="flex justify-between items-center pb-3 border-b border-slate-700">
              <span className="text-slate-400">LED Status</span>
              <span className={`font-semibold px-3 py-1 rounded ${
                data.ledStatus === 'ON' ? 'bg-green-600' : 'bg-slate-600'
              }`}>
                {data.ledStatus}
              </span>
            </div>
            <div className="flex justify-between items-center pb-3 border-b border-slate-700">
              <span className="text-slate-400">Data Points</span>
              <span className="font-semibold text-white">{sensorHistory.length}/{MAX_HISTORY}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-400">Last Update</span>
              <span className="font-semibold text-white">{formatTime(data.lastUpdate)}</span>
            </div>
          </div>
        </div>

        {/* Loading State */}
        {loading && (
          <div className="text-center">
            <div className="inline-flex items-center gap-2 text-slate-400">
              <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse"></div>
              Waiting for sensor data...
            </div>
          </div>
        )}
      </div>
    </div>
  );
}