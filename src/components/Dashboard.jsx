import { useEffect, useState } from 'react';
import { TrendingUp, Droplets, Zap, Clock, Signal, AlertCircle } from 'lucide-react';

const DashboardCard = ({ icon: Icon, title, value, unit, color, trend }) => (
  <div className={`bg-white rounded-2xl p-8 shadow-lg hover:shadow-2xl transition-all duration-300 transform hover:-translate-y-1 border-l-4 ${color}`}>
    <div className="flex items-center justify-between mb-4">
      <div className={`p-3 rounded-lg bg-gradient-to-br ${color.includes('red') ? 'from-red-100 to-red-50' : color.includes('blue') ? 'from-blue-100 to-blue-50' : color.includes('emerald') ? 'from-emerald-100 to-emerald-50' : 'from-amber-100 to-amber-50'}`}>
        <Icon className={`w-6 h-6 ${color.includes('red') ? 'text-red-600' : color.includes('blue') ? 'text-blue-600' : color.includes('emerald') ? 'text-emerald-600' : 'text-amber-600'}`} />
      </div>
      {trend && (
        <div className="flex items-center gap-1 text-green-600 text-sm font-semibold">
          <TrendingUp className="w-4 h-4" />
          {trend}%
        </div>
      )}
    </div>
    <h3 className="text-gray-600 text-sm font-semibold uppercase tracking-wide mb-2">{title}</h3>
    <div className="flex items-baseline gap-2">
      <p className="text-4xl font-bold text-gray-900">{value}</p>
      <span className="text-gray-500 text-lg font-medium">{unit}</span>
    </div>
  </div>
);

const StatusIndicator = ({ connected }) => (
  <div className={`fixed top-6 right-6 flex items-center gap-3 px-4 py-3 rounded-full backdrop-blur-md border z-50 ${
    connected 
      ? 'bg-emerald-50/80 border-emerald-200' 
      : 'bg-red-50/80 border-red-200'
  }`}>
    <div className={`w-3 h-3 rounded-full ${connected ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'}`}></div>
    <span className={`text-sm font-semibold ${connected ? 'text-emerald-700' : 'text-red-700'}`}>
      {connected ? 'Connected' : 'Disconnected'}
    </span>
  </div>
);

const DataPoint = ({ label, value }) => (
  <div className="flex justify-between items-center py-3 border-b border-gray-100 last:border-b-0">
    <span className="text-gray-600 text-sm font-medium">{label}</span>
    <span className="text-gray-900 font-semibold text-sm">{value}</span>
  </div>
);

export default function Dashboard() {
  const [data, setData] = useState({
    device: '--',
    temperature: '--',
    humidity: '--',
    uptime_ms: '--',
    lastUpdate: '--'
  });

  const [connected, setConnected] = useState(false);
  const [history, setHistory] = useState([]);
  const [stats, setStats] = useState({
    avgTemp: '--',
    maxTemp: '--',
    minTemp: '--'
  });

  useEffect(() => {
    const socket = new (require('socket.io-client')).io('http://localhost:3000', {
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      reconnectionAttempts: 5
    });

    socket.on('connect', () => {
      setConnected(true);
      console.log('✔ Connected to server');
    });

    socket.on('disconnect', () => {
      setConnected(false);
      console.log('❌ Disconnected from server');
    });

    socket.on('sensorData', (newData) => {
      setData({
        ...newData,
        lastUpdate: new Date().toLocaleTimeString()
      });

      // Update history for statistics
      setHistory(prev => {
        const updated = [...prev, newData];
        if (updated.length > 20) updated.shift();

        // Calculate statistics
        const temps = updated.map(d => parseFloat(d.temperature)).filter(t => !isNaN(t));
        if (temps.length > 0) {
          const avg = (temps.reduce((a, b) => a + b, 0) / temps.length).toFixed(1);
          const max = Math.max(...temps).toFixed(1);
          const min = Math.min(...temps).toFixed(1);
          setStats({
            avgTemp: avg,
            maxTemp: max,
            minTemp: min
          });
        }

        return updated;
      });
    });

    socket.on('error', (error) => {
      console.error('Socket error:', error);
    });

    return () => socket.disconnect();
  }, []);

  const getTemperatureColor = (temp) => {
    const t = parseFloat(temp);
    if (isNaN(t)) return 'text-gray-500';
    if (t < 20) return 'text-blue-600';
    if (t < 25) return 'text-emerald-600';
    if (t < 30) return 'text-amber-600';
    return 'text-red-600';
  };

  const getHumidityColor = (humidity) => {
    const h = parseFloat(humidity);
    if (isNaN(h)) return 'text-gray-500';
    if (h < 40) return 'text-orange-600';
    if (h < 60) return 'text-emerald-600';
    return 'text-blue-600';
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-6">
      <StatusIndicator connected={connected} />

      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-12 mt-4">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-3 rounded-xl bg-gradient-to-br from-blue-500 to-purple-600 shadow-lg">
              <Signal className="w-8 h-8 text-white" />
            </div>
            <h1 className="text-4xl font-bold text-white">ESP32 Dashboard</h1>
          </div>
          <p className="text-slate-400 text-lg mt-2">Real-time sensor monitoring</p>
        </div>

        {/* Main Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <DashboardCard
            icon={Zap}
            title="Device"
            value={data.device}
            unit=""
            color="border-blue-500"
          />
          <DashboardCard
            icon={TrendingUp}
            title="Temperature"
            value={data.temperature}
            unit="°C"
            color="border-red-500"
            trend="↑"
          />
          <DashboardCard
            icon={Droplets}
            title="Humidity"
            value={data.humidity}
            unit="%"
            color="border-emerald-500"
          />
          <DashboardCard
            icon={Clock}
            title="Uptime"
            value={(parseInt(data.uptime_ms) / 1000).toFixed(1)}
            unit="s"
            color="border-amber-500"
          />
        </div>

        {/* Detailed Info Section */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Current Status */}
          <div className="lg:col-span-2 bg-white rounded-2xl p-8 shadow-lg">
            <h2 className="text-2xl font-bold text-gray-900 mb-6 flex items-center gap-2">
              <div className="w-1 h-8 bg-gradient-to-b from-blue-500 to-purple-600 rounded"></div>
              Current Status
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <p className="text-gray-500 text-sm font-semibold uppercase mb-3">Temperature Range</p>
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-gray-700">Min</span>
                    <span className={`font-bold ${getTemperatureColor(stats.minTemp)}`}>{stats.minTemp}°C</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-700">Avg</span>
                    <span className={`font-bold ${getTemperatureColor(stats.avgTemp)}`}>{stats.avgTemp}°C</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-700">Max</span>
                    <span className={`font-bold ${getTemperatureColor(stats.maxTemp)}`}>{stats.maxTemp}°C</span>
                  </div>
                </div>
              </div>
              <div>
                <p className="text-gray-500 text-sm font-semibold uppercase mb-3">Live Values</p>
                <DataPoint label="Current Temp" value={`${data.temperature}°C`} />
                <DataPoint label="Current Humidity" value={`${data.humidity}%`} />
                <DataPoint label="Last Update" value={data.lastUpdate} />
              </div>
            </div>
          </div>

          {/* System Info */}
          <div className="bg-gradient-to-br from-slate-800 to-slate-900 rounded-2xl p-8 shadow-lg border border-slate-700">
            <h2 className="text-2xl font-bold text-white mb-6 flex items-center gap-2">
              <div className="w-1 h-8 bg-gradient-to-b from-purple-500 to-pink-600 rounded"></div>
              System Info
            </h2>
            <div className="space-y-4">
              <div className="bg-slate-700/50 rounded-lg p-4">
                <p className="text-slate-400 text-xs uppercase font-semibold mb-2">Device Name</p>
                <p className="text-white font-semibold text-lg">{data.device || 'Connecting...'}</p>
              </div>
              <div className="bg-slate-700/50 rounded-lg p-4">
                <p className="text-slate-400 text-xs uppercase font-semibold mb-2">Server Status</p>
                <div className="flex items-center gap-2">
                  <div className={`w-3 h-3 rounded-full ${connected ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'}`}></div>
                  <p className="text-white font-semibold">{connected ? 'Online' : 'Offline'}</p>
                </div>
              </div>
              <div className="bg-slate-700/50 rounded-lg p-4">
                <p className="text-slate-400 text-xs uppercase font-semibold mb-2">Data Points</p>
                <p className="text-white font-semibold text-lg">{history.length}/20</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}