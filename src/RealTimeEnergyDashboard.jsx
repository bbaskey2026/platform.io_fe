import React, { useEffect, useState, useCallback, useRef } from 'react';
import { 
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, 
  ResponsiveContainer, AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell 
} from 'recharts';
import { 
  Zap, Activity, TrendingUp, Power, AlertTriangle, CheckCircle, 
  WifiOff, Wifi, Menu, X, RefreshCw, Download, Camera, Database, 
  Trash2, Lightbulb, Tv, Wind, Thermometer, Waves, Coffee, Router, Home
} from 'lucide-react';
import io from 'socket.io-client';

// Configuration
const CONFIG = {
  BACKEND_URL: 'http://localhost:5000',
  MAX_DATA_POINTS: 500,
  COST_PER_KWH: 8,
  STORAGE_KEY: 'energy_dashboard_data',
  OPTIMIZATION_KEY: 'energy_dashboard_optimization',
  APPLIANCES_KEY: 'energy_dashboard_appliances',
  AUTO_SAVE_INTERVAL: 5000,
};

let socket = null;

// Appliance icons mapping
const APPLIANCE_ICONS = {
  'AC': Thermometer,
  'Refrigerator': Coffee,
  'Lights': Lightbulb,
  'TV': Tv,
  'Washing Machine': Waves,
  'Water Heater': Thermometer,
  'Fan': Wind,
  'Router': Router,
};

// Appliance colors for charts
const APPLIANCE_COLORS = {
  'AC': '#ef4444',
  'Refrigerator': '#3b82f6',
  'Lights': '#eab308',
  'TV': '#8b5cf6',
  'Washing Machine': '#06b6d4',
  'Water Heater': '#f97316',
  'Fan': '#22c55e',
  'Router': '#6b7280',
};

// Utility functions for localStorage
const saveToLocalStorage = (key, data) => {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch (err) {
    console.warn('Failed to save to localStorage:', err);
  }
};

const loadFromLocalStorage = (key, defaultValue = null) => {
  try {
    const stored = localStorage.getItem(key);
    return stored ? JSON.parse(stored) : defaultValue;
  } catch (err) {
    console.warn('Failed to load from localStorage:', err);
    return defaultValue;
  }
};

const clearLocalStorage = (keys) => {
  keys.forEach(key => {
    try {
      localStorage.removeItem(key);
    } catch (err) {
      console.warn('Failed to clear localStorage:', err);
    }
  });
};

export default function EnergyDashboard() {
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [chartData, setChartData] = useState([]);
  const [latestReading, setLatestReading] = useState(null);
  const [optimization, setOptimization] = useState(null);
  const [appliances, setAppliances] = useState([]);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [savingChart, setSavingChart] = useState(null);
  const [dataStats, setDataStats] = useState({ totalSaved: 0, oldestTimestamp: null });
  const [activeTab, setActiveTab] = useState('dashboard');
  const [togglingAppliance, setTogglingAppliance] = useState(null);
  const reconnectTimeoutRef = useRef(null);

  // Chart refs
  const powerChartRef = useRef(null);
  const energyChartRef = useRef(null);
  const voltageChartRef = useRef(null);
  const currentChartRef = useRef(null);

  // Format timestamp
  const formatTime = useCallback((timestamp) => {
    return new Date(timestamp).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  }, []);

  // Load persisted data on mount
  useEffect(() => {
    const loadPersistedData = () => {
      const savedData = loadFromLocalStorage(CONFIG.STORAGE_KEY, []);
      const savedOptimization = loadFromLocalStorage(CONFIG.OPTIMIZATION_KEY, null);
      const savedAppliances = loadFromLocalStorage(CONFIG.APPLIANCES_KEY, []);
      
      if (savedData.length > 0) {
        console.log(`📦 Restored ${savedData.length} data points from localStorage`);
        setChartData(savedData);
        setLatestReading(savedData[savedData.length - 1]);
        setDataStats({
          totalSaved: savedData.length,
          oldestTimestamp: savedData[0]?.timestamp
        });
      }
      
      if (savedOptimization) {
        setOptimization(savedOptimization);
      }

      if (savedAppliances.length > 0) {
        setAppliances(savedAppliances);
      }
    };

    loadPersistedData();
  }, []);

  // Auto-save data
  useEffect(() => {
    if (chartData.length > 0) {
      const saveTimeout = setTimeout(() => {
        saveToLocalStorage(CONFIG.STORAGE_KEY, chartData);
        setDataStats(prev => ({ ...prev, totalSaved: chartData.length }));
      }, 1000);
      return () => clearTimeout(saveTimeout);
    }
  }, [chartData]);

  useEffect(() => {
    if (optimization) {
      saveToLocalStorage(CONFIG.OPTIMIZATION_KEY, optimization);
    }
  }, [optimization]);

  useEffect(() => {
    if (appliances.length > 0) {
      saveToLocalStorage(CONFIG.APPLIANCES_KEY, appliances);
    }
  }, [appliances]);

  // Get filtered ticks for charts
  const getFilteredTicks = useCallback(() => {
    if (chartData.length <= 5) {
      return chartData.map(d => d.time);
    }
    const interval = Math.floor(chartData.length / 4);
    const ticks = [];
    for (let i = 0; i < chartData.length; i += interval) {
      if (chartData[i]) ticks.push(chartData[i].time);
    }
    if (chartData.length > 0 && !ticks.includes(chartData[chartData.length - 1].time)) {
      ticks.push(chartData[chartData.length - 1].time);
    }
    return ticks.slice(0, 5);
  }, [chartData]);

  // Save chart as image
  const saveChartAsImage = useCallback(async (chartRef, chartName) => {
    if (!chartRef.current) return;
    setSavingChart(chartName);

    try {
      const element = chartRef.current;
      const rect = element.getBoundingClientRect();
      const canvas = document.createElement('canvas');
      const scale = 2;
      canvas.width = rect.width * scale;
      canvas.height = rect.height * scale;

      const ctx = canvas.getContext('2d');
      ctx.scale(scale, scale);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, rect.width, rect.height);

      const svgElement = element.querySelector('svg');
      if (svgElement) {
        const svgData = new XMLSerializer().serializeToString(svgElement);
        const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
        const svgUrl = URL.createObjectURL(svgBlob);

        const img = new Image();
        img.onload = () => {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, rect.width, rect.height);

          ctx.fillStyle = '#1f2937';
          ctx.font = 'bold 16px Arial';
          ctx.fillText(chartName, 10, 20);

          const link = document.createElement('a');
          link.download = `${chartName.replace(/\s+/g, '_')}_${Date.now()}.png`;
          link.href = canvas.toDataURL('image/png');
          link.click();

          URL.revokeObjectURL(svgUrl);
          setSavingChart(null);
        };
        img.src = svgUrl;
      }
    } catch (err) {
      console.error('Error saving chart:', err);
      setSavingChart(null);
    }
  }, []);

  // Merge data helper
  const mergeData = useCallback((existingData, newData) => {
    const existingTimestamps = new Set(existingData.map(d => d.timestamp));
    const uniqueNewData = newData.filter(d => !existingTimestamps.has(d.timestamp));
    const merged = [...existingData, ...uniqueNewData];
    merged.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
    return merged.slice(-CONFIG.MAX_DATA_POINTS);
  }, []);

  // Socket connection
  const connectSocket = useCallback(() => {
    try {
      if (socket) socket.disconnect();

      socket = io(CONFIG.BACKEND_URL, {
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionDelay: 1000,
        reconnectionAttempts: 10
      });

      socket.on('connect', () => {
        console.log('✅ Connected to server');
        setIsConnected(true);
        setError(null);
      });

      socket.on('disconnect', () => {
        console.log('❌ Disconnected from server');
        setIsConnected(false);
      });

      socket.on('connect_error', (err) => {
        console.error('Connection error:', err);
        setError(`Connection failed: ${err.message}`);
        setIsConnected(false);
      });

      socket.on('history:init', (data) => {
        console.log('📊 Received history:', data);

        if (data.readings && data.readings.length > 0) {
          const formattedData = data.readings.map(r => ({
            time: formatTime(r.timestamp),
            timestamp: r.timestamp,
            power: r.power,
            energy: r.energy,
            voltage: r.voltage,
            current: r.current,
          }));

          setChartData(prev => {
            const merged = mergeData(prev, formattedData);
            return merged;
          });

          setLatestReading(formattedData[formattedData.length - 1]);
        }

        if (data.optimization) {
          setOptimization(data.optimization);
          if (data.optimization.appliances) {
            setAppliances(data.optimization.appliances);
          }
        }
      });

      socket.on('reading:update', (data) => {
        console.log('📡 New reading:', data);

        if (data.reading) {
          const newDataPoint = {
            time: formatTime(data.reading.timestamp),
            timestamp: data.reading.timestamp,
            power: data.reading.power,
            energy: data.reading.energy,
            voltage: data.reading.voltage,
            current: data.reading.current,
          };

          setChartData(prev => {
            const exists = prev.some(d => d.timestamp === newDataPoint.timestamp);
            if (exists) return prev;
            const updated = [...prev, newDataPoint];
            return updated.slice(-CONFIG.MAX_DATA_POINTS);
          });

          setLatestReading(newDataPoint);
        }

        if (data.optimization) {
          setOptimization(data.optimization);
          if (data.optimization.appliances) {
            setAppliances(data.optimization.appliances);
          }
        }
      });

    } catch (err) {
      console.error('Socket initialization error:', err);
      setError('Failed to initialize connection');
      setIsConnected(false);
    }
  }, [formatTime, mergeData]);

  // Cleanup
  useEffect(() => {
    return () => {
      if (socket) {
        socket.off('connect');
        socket.off('disconnect');
        socket.off('connect_error');
        socket.off('history:init');
        socket.off('reading:update');
        socket.disconnect();
      }
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
    };
  }, []);

  // API Handlers
  const handleStartStream = useCallback(async () => {
    try {
      setIsConnecting(true);
      setError(null);
      connectSocket();

      const response = await fetch(`${CONFIG.BACKEND_URL}/api/iot/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });

      const data = await response.json();
      console.log('Stream started:', data);

      setIsStreaming(true);
      setIsConnecting(false);
    } catch (err) {
      console.error('Start stream error:', err);
      setError(`Failed to start stream: ${err.message}`);
      setIsConnecting(false);
    }
  }, [connectSocket]);

  const handleStopStream = useCallback(async () => {
    try {
      const response = await fetch(`${CONFIG.BACKEND_URL}/api/iot/stop`);
      const data = await response.json();
      console.log('Stream stopped:', data);

      if (socket) socket.disconnect();
      setIsStreaming(false);
      setIsConnected(false);
      setError(null);
    } catch (err) {
      console.error('Stop stream error:', err);
      setError(`Failed to stop stream: ${err.message}`);
    }
  }, []);

  const handleReset = useCallback(async () => {
    try {
      const response = await fetch(`${CONFIG.BACKEND_URL}/api/iot/reset`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });

      const data = await response.json();
      console.log('Reset:', data);

      clearLocalStorage([CONFIG.STORAGE_KEY, CONFIG.OPTIMIZATION_KEY, CONFIG.APPLIANCES_KEY]);

      setChartData([]);
      setLatestReading(null);
      setAppliances([]);
      setDataStats({ totalSaved: 0, oldestTimestamp: null });
      setOptimization({
        avgPower: 0,
        predictedUsage: 0,
        mlPrediction: 0,
        expectedUsage: 0,
        currentPower: 0,
        usageDeviation: 0,
        dynamicPeakThreshold: 2000,
        highUsage: false,
        isAnomalous: false,
        totalEnergyKWh: 0,
        estimatedCost: 0,
        recommendation: 'System reset. Ready for monitoring.',
        optimizationScore: 0,
        riskLevel: 'Low',
        modelStatus: 'Learning',
        appliances: []
      });
    } catch (err) {
      console.error('Reset error:', err);
      setError(`Failed to reset: ${err.message}`);
    }
  }, []);

  const handleClearLocalData = useCallback(() => {
    clearLocalStorage([CONFIG.STORAGE_KEY, CONFIG.OPTIMIZATION_KEY, CONFIG.APPLIANCES_KEY]);
    setChartData([]);
    setLatestReading(null);
    setDataStats({ totalSaved: 0, oldestTimestamp: null });
  }, []);

  // Toggle appliance
  const handleToggleAppliance = useCallback(async (applianceId) => {
    try {
      setTogglingAppliance(applianceId);
      
      const response = await fetch(`${CONFIG.BACKEND_URL}/api/iot/appliance/${applianceId}/toggle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });

      const data = await response.json();
      console.log('Appliance toggled:', data);

      if (data.appliance) {
        setAppliances(prev => prev.map(a => 
          a.id === applianceId ? { ...a, isOn: data.appliance.isOn } : a
        ));
      }

      setTogglingAppliance(null);
    } catch (err) {
      console.error('Toggle appliance error:', err);
      setError(`Failed to toggle appliance: ${err.message}`);
      setTogglingAppliance(null);
    }
  }, []);

  // Fetch appliances status
  const fetchAppliances = useCallback(async () => {
    try {
      const response = await fetch(`${CONFIG.BACKEND_URL}/api/iot/appliances`);
      const data = await response.json();
      if (data.appliances) {
        setAppliances(data.appliances);
      }
    } catch (err) {
      console.error('Fetch appliances error:', err);
    }
  }, []);

  // Export data
  const handleExportData = useCallback(() => {
    const exportData = {
      exportedAt: new Date().toISOString(),
      dataPoints: chartData.length,
      readings: chartData,
      optimization: optimization,
      appliances: appliances,
      stats: {
        maxPower: chartData.length > 0 ? Math.max(...chartData.map(d => d.power)) : 0,
        avgPower: chartData.length > 0 ? (chartData.reduce((sum, d) => sum + d.power, 0) / chartData.length) : 0,
        totalEnergy: optimization?.totalEnergyKWh || 0,
        maxVoltage: chartData.length > 0 ? Math.max(...chartData.map(d => d.voltage)) : 0,
        minVoltage: chartData.length > 0 ? Math.min(...chartData.map(d => d.voltage)) : 0,
      }
    };

    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = `energy_data_${Date.now()}.json`;
    link.href = url;
    link.click();
    URL.revokeObjectURL(url);
  }, [chartData, optimization, appliances]);

  // Calculate stats
  const maxPower = chartData.length > 0 ? Math.max(...chartData.map(d => d.power)) : 0;
  const avgPower = chartData.length > 0 ? (chartData.reduce((sum, d) => sum + d.power, 0) / chartData.length) : 0;
  const maxVoltage = chartData.length > 0 ? Math.max(...chartData.map(d => d.voltage)) : 0;
  const minVoltage = chartData.length > 0 ? Math.min(...chartData.map(d => d.voltage)) : 0;
  const avgVoltage = chartData.length > 0 ? (chartData.reduce((sum, d) => sum + d.voltage, 0) / chartData.length) : 0;
  const filteredTicks = getFilteredTicks();

  // Prepare appliance pie chart data
  const activeAppliances = appliances.filter(a => a.isOn && a.currentPower > 0);
  const pieChartData = activeAppliances.map(a => ({
    name: a.name,
    value: a.currentPower,
    color: APPLIANCE_COLORS[a.name] || '#6b7280'
  }));

  const totalActivePower = activeAppliances.reduce((sum, a) => sum + a.currentPower, 0);

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Sidebar */}
      <div className={`${sidebarOpen ? 'w-64' : 'w-20'} bg-white transition-all duration-300 border-r border-gray-200 flex flex-col shadow-sm`}>
        <div className="p-4 flex items-center justify-between border-b border-gray-200">
          {sidebarOpen && <h2 className="text-lg font-semibold text-gray-900">Energy Monitor</h2>}
          <button onClick={() => setSidebarOpen(!sidebarOpen)} className="hover:bg-gray-100 p-2 rounded transition-colors">
            {sidebarOpen ? <X size={20} className="text-gray-600" /> : <Menu size={20} className="text-gray-600" />}
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          <SidebarItem 
            icon={<Home size={18} />} 
            label="Dashboard" 
            open={sidebarOpen} 
            active={activeTab === 'dashboard'}
            onClick={() => setActiveTab('dashboard')}
          />
          <SidebarItem 
            icon={<Lightbulb size={18} />} 
            label="Appliances" 
            open={sidebarOpen}
            active={activeTab === 'appliances'}
            onClick={() => setActiveTab('appliances')}
          />
          <SidebarItem 
            icon={<Zap size={18} />} 
            label="Analytics" 
            open={sidebarOpen}
            active={activeTab === 'analytics'}
            onClick={() => setActiveTab('analytics')}
          />
          <SidebarItem 
            icon={<TrendingUp size={18} />} 
            label="Reports" 
            open={sidebarOpen}
            active={activeTab === 'reports'}
            onClick={() => setActiveTab('reports')}
          />
        </nav>

        {/* Active Appliances Count */}
        {sidebarOpen && (
          <div className="p-4 border-t border-gray-200 bg-gray-50">
            <div className="flex items-center gap-2 mb-2">
              <Power size={16} className="text-green-500" />
              <span className="text-xs font-semibold text-gray-600 uppercase">Active Devices</span>
            </div>
            <p className="text-2xl font-bold text-gray-900">{activeAppliances.length}</p>
            <p className="text-xs text-gray-500 mt-1">of {appliances.length} appliances</p>
          </div>
        )}

        {/* Data Stats */}
        {sidebarOpen && (
          <div className="p-4 border-t border-gray-200 bg-gray-50">
            <div className="flex items-center gap-2 mb-2">
              <Database size={16} className="text-gray-500" />
              <span className="text-xs font-semibold text-gray-600 uppercase">Stored Data</span>
            </div>
            <p className="text-sm text-gray-900 font-medium">{dataStats.totalSaved} readings</p>
          </div>
        )}

        <div className="p-4 border-t border-gray-200">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gray-200 rounded-full flex items-center justify-center">
              <span className="text-sm font-semibold text-gray-700">U</span>
            </div>
            {sidebarOpen && <span className="text-sm text-gray-700">User</span>}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-auto">
        {/* Top Bar */}
        <div className="bg-white border-b border-gray-200 sticky top-0 z-10 shadow-sm">
          <div className="px-8 py-6">
            <div className="mb-4">
              <h1 className="text-4xl font-bold text-gray-900">
                {activeTab === 'dashboard' && 'Energy Dashboard'}
                {activeTab === 'appliances' && 'Appliance Control'}
                {activeTab === 'analytics' && 'Analytics'}
                {activeTab === 'reports' && 'Reports'}
              </h1>
              <p className="text-gray-600 text-base mt-2">Real-time IoT Power Management with Multi-Load Simulation</p>
            </div>
            <div className="flex items-center justify-between">
              <ConnectionStatus isConnected={isConnected} isStreaming={isStreaming} dataCount={chartData.length} />
              <div className="flex gap-2">
                {chartData.length > 0 && (
                  <button
                    onClick={handleExportData}
                    className="px-4 py-2 bg-green-600 text-white font-medium rounded-lg hover:bg-green-700 transition-colors flex items-center gap-2 text-sm"
                  >
                    <Download size={16} />
                    Export
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Content Area */}
        <div className="p-8 max-w-7xl mx-auto space-y-8">
          {/* Control Panel */}
          <div className="bg-white rounded-lg p-6 border border-gray-200 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-lg font-semibold text-gray-900 mb-1">IoT Connection</p>
                <p className="text-gray-600 text-sm">
                  {isConnecting ? 'Connecting to ESP32...' : isStreaming ? 'Live data streaming' : 'Ready to connect'}
                </p>
              </div>
              <div className="flex gap-3">
                {!isStreaming ? (
                  <button
                    onClick={handleStartStream}
                    disabled={isConnecting}
                    className="px-8 py-2.5 bg-gray-900 text-white font-medium rounded-lg hover:bg-black disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors flex items-center gap-2 text-sm"
                  >
                    <Wifi size={16} />
                    {isConnecting ? 'Connecting...' : 'Start Stream'}
                  </button>
                ) : (
                  <button
                    onClick={handleStopStream}
                    className="px-8 py-2.5 bg-gray-400 text-white font-medium rounded-lg hover:bg-gray-500 transition-colors flex items-center gap-2 text-sm"
                  >
                    <WifiOff size={16} />
                    Stop Stream
                  </button>
                )}
                {chartData.length > 0 && (
                  <button
                    onClick={handleClearLocalData}
                    className="px-6 py-2.5 bg-orange-500 text-white font-medium rounded-lg hover:bg-orange-600 transition-colors flex items-center gap-2 text-sm"
                  >
                    <Trash2 size={16} />
                    Clear Data
                  </button>
                )}
                <button
                  onClick={handleReset}
                  className="px-6 py-2.5 bg-red-600 text-white font-medium rounded-lg hover:bg-red-700 transition-colors flex items-center gap-2 text-sm"
                >
                  <RefreshCw size={16} />
                  Full Reset
                </button>
              </div>
            </div>
          </div>

          {/* Error Alert */}
          {error && (
            <div className="bg-red-50 border-l-4 border-red-400 p-4 rounded-r-lg">
              <div className="flex items-start gap-3">
                <AlertTriangle className="text-red-600 flex-shrink-0 mt-0.5" size={18} />
                <div>
                  <p className="font-semibold text-red-900">Connection Error</p>
                  <p className="text-sm text-red-700 mt-1">{error}</p>
                </div>
              </div>
            </div>
          )}

          {/* Dashboard Tab */}
          {activeTab === 'dashboard' && (
            <>
              {/* Main Metrics Grid */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <MetricBox
                  title="Total Power"
                  value={latestReading?.power || 0}
                  unit="W"
                  icon={<Power size={20} />}
                  color="text-red-600"
                />
                <MetricBox
                  title="Voltage"
                  value={latestReading?.voltage || 0}
                  unit="V"
                  icon={<Zap size={20} />}
                  color="text-yellow-600"
                  subtitle={`Range: ${minVoltage.toFixed(1)}V - ${maxVoltage.toFixed(1)}V`}
                />
                <MetricBox
                  title="Current"
                  value={latestReading?.current || 0}
                  unit="A"
                  icon={<Activity size={20} />}
                  decimals={3}
                  color="text-blue-600"
                />
                <MetricBox
                  title="Energy"
                  value={latestReading?.energy || 0}
                  unit="kWh"
                  icon={<TrendingUp size={20} />}
                  decimals={4}
                  color="text-green-600"
                />
              </div>

              {/* Voltage Stats Row */}
              <div className="grid grid-cols-4 gap-4">
                <StatCardSmall title="Min Voltage" value={minVoltage} unit="V" color="text-orange-600" />
                <StatCardSmall title="Max Voltage" value={maxVoltage} unit="V" color="text-red-600" />
                <StatCardSmall title="Avg Voltage" value={avgVoltage} unit="V" color="text-blue-600" />
                <StatCardSmall title="Active Loads" value={activeAppliances.length} unit="devices" decimals={0} color="text-green-600" />
              </div>

              {/* Active Appliances Quick View */}
              {activeAppliances.length > 0 && (
                <div className="bg-white rounded-lg p-6 border border-gray-200 shadow-sm">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">Active Appliances</h3>
                  <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-3">
                    {appliances.map(appliance => {
                      const IconComponent = APPLIANCE_ICONS[appliance.name] || Power;
                      const isActive = appliance.isOn && appliance.currentPower > 0;
                      return (
                        <div
                          key={appliance.id}
                          className={`p-3 rounded-lg border ${isActive ? 'bg-green-50 border-green-200' : 'bg-gray-50 border-gray-200'} transition-colors`}
                        >
                          <div className="flex flex-col items-center text-center">
                            <IconComponent 
                              size={24} 
                              className={isActive ? 'text-green-600' : 'text-gray-400'} 
                            />
                            <span className="text-xs font-medium text-gray-700 mt-1 truncate w-full">
                              {appliance.name}
                            </span>
                            {isActive && (
                              <span className="text-xs text-green-600 font-semibold">
                                {appliance.currentPower.toFixed(0)}W
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Charts Row 1 */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Power Chart */}
                <ChartCard
                  title="Power Consumption"
                  subtitle={`Real-time power usage (${chartData.length} points)`}
                  chartRef={powerChartRef}
                  onSave={() => saveChartAsImage(powerChartRef, 'Power_Consumption')}
                  isSaving={savingChart === 'Power_Consumption'}
                  hasData={chartData.length > 0}
                >
                  {chartData.length > 0 ? (
                    <div ref={powerChartRef}>
                      <ResponsiveContainer width="100%" height={280}>
                        <LineChart data={chartData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                          <XAxis
                            dataKey="time"
                            stroke="#6b7280"
                            style={{ fontSize: '11px' }}
                            ticks={filteredTicks}
                            interval="preserveStartEnd"
                            tickLine={false}
                          />
                          <YAxis stroke="#6b7280" style={{ fontSize: '11px' }} tickLine={false} />
                          <Tooltip
                            contentStyle={{ backgroundColor: '#fff', border: '1px solid #e5e7eb', borderRadius: '6px', fontSize: '12px' }}
                            formatter={(value) => [value.toFixed(2) + ' W', 'Power']}
                          />
                          <Line type="monotone" dataKey="power" stroke="#ef4444" dot={false} strokeWidth={2} isAnimationActive={false} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <EmptyChart message="Start streaming to see power data" />
                  )}
                </ChartCard>

                {/* Voltage Chart with Dynamic Range */}
                <ChartCard
                  title="Voltage Levels"
                  subtitle={`Dynamic voltage variation (${minVoltage.toFixed(1)}V - ${maxVoltage.toFixed(1)}V)`}
                  chartRef={voltageChartRef}
                  onSave={() => saveChartAsImage(voltageChartRef, 'Voltage_Levels')}
                  isSaving={savingChart === 'Voltage_Levels'}
                  hasData={chartData.length > 0}
                >
                  {chartData.length > 0 ? (
                    <div ref={voltageChartRef}>
                      <ResponsiveContainer width="100%" height={280}>
                        <LineChart data={chartData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                          <XAxis
                            dataKey="time"
                            stroke="#6b7280"
                            style={{ fontSize: '11px' }}
                            ticks={filteredTicks}
                            interval="preserveStartEnd"
                            tickLine={false}
                          />
                          <YAxis 
                            stroke="#6b7280" 
                            style={{ fontSize: '11px' }} 
                            domain={[minVoltage - 5, maxVoltage + 5]} 
                            tickLine={false}
                          />
                          <Tooltip
                            contentStyle={{ backgroundColor: '#fff', border: '1px solid #e5e7eb', borderRadius: '6px', fontSize: '12px' }}
                            formatter={(value) => [value.toFixed(2) + ' V', 'Voltage']}
                          />
                          {/* Reference lines for voltage limits */}
                          <Line type="monotone" dataKey="voltage" stroke="#eab308" dot={false} strokeWidth={2} isAnimationActive={false} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <EmptyChart message="Start streaming to see voltage data" />
                  )}
                </ChartCard>
              </div>

              {/* Charts Row 2 */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Energy Chart */}
                <ChartCard
                  title="Energy Usage"
                  subtitle="Cumulative energy consumption"
                  chartRef={energyChartRef}
                  onSave={() => saveChartAsImage(energyChartRef, 'Energy_Usage')}
                  isSaving={savingChart === 'Energy_Usage'}
                  hasData={chartData.length > 0}
                >
                  {chartData.length > 0 ? (
                    <div ref={energyChartRef}>
                      <ResponsiveContainer width="100%" height={280}>
                        <AreaChart data={chartData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                          <XAxis
                            dataKey="time"
                            stroke="#6b7280"
                            style={{ fontSize: '11px' }}
                            ticks={filteredTicks}
                            interval="preserveStartEnd"
                            tickLine={false}
                          />
                          <YAxis stroke="#6b7280" style={{ fontSize: '11px' }} tickLine={false} />
                          <Tooltip
                            contentStyle={{ backgroundColor: '#fff', border: '1px solid #e5e7eb', borderRadius: '6px', fontSize: '12px' }}
                            formatter={(value) => [value.toFixed(4) + ' kWh', 'Energy']}
                          />
                          <Area type="monotone" dataKey="energy" fill="#dcfce7" stroke="#22c55e" strokeWidth={2} isAnimationActive={false} />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <EmptyChart message="Start streaming to see energy data" />
                  )}
                </ChartCard>

                {/* Appliance Power Distribution Pie Chart */}
                <ChartCard
                  title="Power Distribution"
                  subtitle={`Active loads breakdown (${totalActivePower.toFixed(0)}W total)`}
                  hasData={pieChartData.length > 0}
                >
                  {pieChartData.length > 0 ? (
                    <ResponsiveContainer width="100%" height={280}>
                      <PieChart>
                        <Pie
                          data={pieChartData}
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={100}
                          paddingAngle={2}
                          dataKey="value"
                          isAnimationActive={false}
                        >
                          {pieChartData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(value, name) => [`${value.toFixed(1)}W (${((value/totalActivePower)*100).toFixed(1)}%)`, name]}
                        />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  ) : (
                    <EmptyChart message="No active appliances" />
                  )}
                </ChartCard>
              </div>

              {/* Current Draw Chart */}
              <ChartCard
                title="Current Draw"
                subtitle="Current in Amperes (last 30 readings)"
                chartRef={currentChartRef}
                onSave={() => saveChartAsImage(currentChartRef, 'Current_Draw')}
                isSaving={savingChart === 'Current_Draw'}
                hasData={chartData.length > 0}
              >
                {chartData.length > 0 ? (
                  <div ref={currentChartRef}>
                    <ResponsiveContainer width="100%" height={280}>
                      <BarChart data={chartData.slice(-30)}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                        <XAxis
                          dataKey="time"
                          stroke="#6b7280"
                          style={{ fontSize: '11px' }}
                          interval={Math.max(0, Math.floor(Math.min(chartData.length, 30) / 6))}
                          tickLine={false}
                        />
                        <YAxis stroke="#6b7280" style={{ fontSize: '11px' }} tickLine={false} />
                        <Tooltip
                          contentStyle={{ backgroundColor: '#fff', border: '1px solid #e5e7eb', borderRadius: '6px', fontSize: '12px' }}
                          formatter={(value) => [value.toFixed(3) + ' A', 'Current']}
                        />
                        <Bar dataKey="current" fill="#3b82f6" isAnimationActive={false} radius={[2, 2, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <EmptyChart message="Start streaming to see current data" />
                )}
              </ChartCard>

              {/* ML Optimization Panel */}
              {optimization && (
                <MLOptimizationPanel optimization={optimization} />
              )}
            </>
          )}

          {/* Appliances Tab */}
          {activeTab === 'appliances' && (
            <AppliancesPanel
              appliances={appliances}
              onToggle={handleToggleAppliance}
              togglingAppliance={togglingAppliance}
              isStreaming={isStreaming}
              onRefresh={fetchAppliances}
            />
          )}

          {/* Analytics Tab */}
          {activeTab === 'analytics' && (
            <AnalyticsPanel
              chartData={chartData}
              appliances={appliances}
              optimization={optimization}
            />
          )}

          {/* Reports Tab */}
          {activeTab === 'reports' && (
            <ReportsPanel
              chartData={chartData}
              appliances={appliances}
              optimization={optimization}
              onExport={handleExportData}
            />
          )}

          {/* Footer */}
          <div className="text-center pt-8 pb-4 border-t border-gray-200 mt-12">
            <p className="text-gray-600 text-sm">ESP32 Energy Monitoring with Multi-Load Simulation</p>
            <p className="text-gray-500 text-xs mt-2">Powered by React, Recharts & Socket.io</p>
          </div>
        </div>
      </div>
    </div>
  );
}

// ==================== COMPONENTS ====================

// Sidebar Item
function SidebarItem({ icon, label, open, active, onClick }) {
  return (
    <div 
      onClick={onClick}
      className={`flex items-center gap-3 px-4 py-2.5 rounded-lg cursor-pointer transition-colors
        ${active ? 'bg-gray-900 text-white' : 'text-gray-700 hover:bg-gray-100 hover:text-gray-900'}`}
    >
      {icon}
      {open && <span className="text-sm font-medium">{label}</span>}
    </div>
  );
}

// Connection Status
function ConnectionStatus({ isConnected, isStreaming, dataCount }) {
  return (
    <div className="flex items-center gap-4">
      <div className="flex items-center gap-2 px-4 py-2 bg-gray-100 rounded-lg border border-gray-200">
        {isConnected ? (
          <CheckCircle className="text-green-600" size={18} />
        ) : (
          <WifiOff className="text-gray-500" size={18} />
        )}
        <span className="font-semibold text-gray-900 text-sm">
          {isStreaming ? 'STREAMING' : isConnected ? 'CONNECTED' : 'OFFLINE'}
        </span>
      </div>
      {dataCount > 0 && (
        <div className="flex items-center gap-2 px-4 py-2 bg-green-50 rounded-lg border border-green-200">
          <Database className="text-green-600" size={16} />
          <span className="font-medium text-green-700 text-sm">{dataCount} readings</span>
        </div>
      )}
    </div>
  );
}

// Metric Box
function MetricBox({ title, value, unit, icon, decimals = 2, color = 'text-gray-700', subtitle }) {
  return (
    <div className="bg-white rounded-lg p-4 border border-gray-200 shadow-sm hover:shadow-md transition-shadow">
      <div className="flex items-center justify-between mb-2">
        <p className="text-gray-600 text-xs font-semibold uppercase tracking-wide">{title}</p>
        <div className={color}>{icon}</div>
      </div>
      <p className={`text-3xl font-bold ${color}`}>
        {typeof value === 'number' ? value.toFixed(decimals) : value}
      </p>
      <p className="text-gray-500 text-xs font-medium mt-1">{unit}</p>
      {subtitle && <p className="text-gray-400 text-xs mt-1">{subtitle}</p>}
    </div>
  );
}

// Stat Card Small
function StatCardSmall({ title, value, unit, decimals = 2, color = 'text-gray-900' }) {
  return (
    <div className="bg-white rounded-lg p-4 border border-gray-200 shadow-sm">
      <p className="text-gray-600 text-xs font-semibold uppercase tracking-wide mb-1">{title}</p>
      <p className={`text-xl font-bold ${color}`}>
        {typeof value === 'number' ? value.toFixed(decimals) : value}
        <span className="text-sm font-normal text-gray-500 ml-1">{unit}</span>
      </p>
    </div>
  );
}

// Chart Card
function ChartCard({ title, subtitle, children, chartRef, onSave, isSaving, hasData }) {
  return (
    <div className="bg-white rounded-lg p-6 border border-gray-200 shadow-sm">
      <div className="flex items-start justify-between mb-1">
        <div>
          <h3 className="text-lg font-semibold text-gray-900">{title}</h3>
          <p className="text-gray-600 text-sm mb-4">{subtitle}</p>
        </div>
        {hasData && onSave && (
          <button
            onClick={onSave}
            disabled={isSaving}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors text-gray-600 hover:text-gray-900 disabled:opacity-50 flex items-center gap-1 text-xs"
            title="Save as Image"
          >
            {isSaving ? <RefreshCw size={16} className="animate-spin" /> : <Download size={16} />}
          </button>
        )}
      </div>
      {children}
    </div>
  );
}

// Empty Chart Placeholder
function EmptyChart({ message }) {
  return (
    <div className="h-[280px] flex items-center justify-center text-gray-400">
      <p>{message}</p>
    </div>
  );
}

// ML Optimization Panel
function MLOptimizationPanel({ optimization }) {
  return (
    <div className="bg-white rounded-lg p-6 border border-gray-200 shadow-sm">
      <div className="flex items-center gap-3 mb-6">
        {optimization.isAnomalous ? (
          <AlertTriangle className="text-red-600" size={24} />
        ) : optimization.highUsage ? (
          <AlertTriangle className="text-orange-600" size={24} />
        ) : (
          <CheckCircle className="text-green-600" size={24} />
        )}
        <h3 className="text-2xl font-semibold text-gray-900">ML-Powered Optimization</h3>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
        <OptimizationMetric 
          label="Risk Level" 
          value={optimization.riskLevel}
          valueClass={
            optimization.riskLevel === 'Critical' ? 'text-red-600' :
            optimization.riskLevel === 'High' ? 'text-orange-600' :
            optimization.riskLevel === 'Medium' ? 'text-yellow-600' : 'text-green-600'
          }
        />
        <OptimizationMetric label="Optimization Score" value={`${optimization.optimizationScore}/100`} />
        <OptimizationMetric label="ML Prediction" value={`${optimization.mlPrediction} W`} />
        <OptimizationMetric label="Total Energy" value={`${optimization.totalEnergyKWh} kWh`} />
        <OptimizationMetric label="Total Bill" value={`₹${optimization.estimatedCost}`} />
      </div>

      <div className="p-4 bg-gray-50 rounded-lg border border-gray-200">
        <p className="text-gray-600 text-xs font-semibold uppercase tracking-wide mb-2">AI Recommendation</p>
        <p className="text-gray-900 font-medium text-base">{optimization.recommendation}</p>
      </div>
    </div>
  );
}

function OptimizationMetric({ label, value, valueClass = 'text-gray-900' }) {
  return (
    <div className="border-l-2 border-gray-400 pl-4">
      <p className="text-gray-600 text-xs font-semibold uppercase tracking-wide">{label}</p>
      <p className={`text-lg font-semibold mt-2 ${valueClass}`}>{value}</p>
    </div>
  );
}

// Appliances Panel
function AppliancesPanel({ appliances, onToggle, togglingAppliance, isStreaming, onRefresh }) {
  const totalPower = appliances.reduce((sum, a) => sum + (a.isOn ? a.currentPower : 0), 0);
  const activeCount = appliances.filter(a => a.isOn).length;

  return (
    <div className="space-y-6">
      {/* Summary */}
      <div className="bg-white rounded-lg p-6 border border-gray-200 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-xl font-semibold text-gray-900">Appliance Control Panel</h3>
          <button
            onClick={onRefresh}
            className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors flex items-center gap-2 text-sm"
          >
            <RefreshCw size={16} />
            Refresh
          </button>
        </div>
        <div className="grid grid-cols-3 gap-4">
          <div className="bg-green-50 rounded-lg p-4 border border-green-200">
            <p className="text-green-600 text-xs font-semibold uppercase">Active Devices</p>
            <p className="text-3xl font-bold text-green-700 mt-1">{activeCount}</p>
          </div>
          <div className="bg-blue-50 rounded-lg p-4 border border-blue-200">
            <p className="text-blue-600 text-xs font-semibold uppercase">Total Power</p>
            <p className="text-3xl font-bold text-blue-700 mt-1">{totalPower.toFixed(0)} W</p>
          </div>
          <div className="bg-purple-50 rounded-lg p-4 border border-purple-200">
            <p className="text-purple-600 text-xs font-semibold uppercase">Total Devices</p>
            <p className="text-3xl font-bold text-purple-700 mt-1">{appliances.length}</p>
          </div>
        </div>
      </div>

      {/* Appliances Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {appliances.map(appliance => {
          const IconComponent = APPLIANCE_ICONS[appliance.name] || Power;
          const color = APPLIANCE_COLORS[appliance.name] || '#6b7280';
          const isActive = appliance.isOn;
          const isToggling = togglingAppliance === appliance.id;

          return (
            <div
              key={appliance.id}
              className={`bg-white rounded-lg p-5 border-2 transition-all ${
                isActive ? 'border-green-400 shadow-md' : 'border-gray-200'
              }`}
            >
              <div className="flex items-start justify-between mb-4">
                <div 
                  className="w-12 h-12 rounded-full flex items-center justify-center"
                  style={{ backgroundColor: isActive ? `${color}20` : '#f3f4f6' }}
                >
                  <IconComponent size={24} style={{ color: isActive ? color : '#9ca3af' }} />
                </div>
                <button
                  onClick={() => onToggle(appliance.id)}
                  disabled={isToggling || !isStreaming}
                  className={`w-14 h-7 rounded-full transition-colors relative ${
                    isActive ? 'bg-green-500' : 'bg-gray-300'
                  } ${(!isStreaming || isToggling) ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                >
                  <div
                    className={`absolute top-1 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                      isActive ? 'translate-x-8' : 'translate-x-1'
                    }`}
                  />
                  {isToggling && (
                    <RefreshCw size={12} className="absolute top-1.5 left-1/2 -translate-x-1/2 animate-spin text-white" />
                  )}
                </button>
              </div>

              <h4 className="font-semibold text-gray-900">{appliance.name}</h4>
              <p className="text-sm text-gray-500 mt-1">Base: {appliance.basePower}W</p>

              {isActive && (
                <div className="mt-3 pt-3 border-t border-gray-100">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-600">Current:</span>
                    <span className="text-lg font-bold" style={{ color }}>
                      {appliance.currentPower.toFixed(1)} W
                    </span>
                  </div>
                  <div className="mt-2 h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ 
                        width: `${Math.min(100, (appliance.currentPower / appliance.basePower) * 100)}%`,
                        backgroundColor: color 
                      }}
                    />
                  </div>
                </div>
              )}

              <div className="mt-3 flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full ${isActive ? 'bg-green-500' : 'bg-gray-400'}`} />
                <span className={`text-xs font-medium ${isActive ? 'text-green-600' : 'text-gray-500'}`}>
                  {isActive ? 'Active' : 'Standby'}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {appliances.length === 0 && (
        <div className="bg-white rounded-lg p-12 border border-gray-200 text-center">
          <Power size={48} className="mx-auto text-gray-300 mb-4" />
          <p className="text-gray-500">No appliances data available. Start streaming to see appliances.</p>
        </div>
      )}
    </div>
  );
}

// Analytics Panel
function AnalyticsPanel({ chartData, appliances, optimization }) {
  const activeAppliances = appliances.filter(a => a.isOn && a.currentPower > 0);
  
  // Calculate hourly averages from chart data
  const hourlyData = {};
  chartData.forEach(d => {
    const hour = new Date(d.timestamp).getHours();
    if (!hourlyData[hour]) {
      hourlyData[hour] = { sum: 0, count: 0 };
    }
    hourlyData[hour].sum += d.power;
    hourlyData[hour].count++;
  });

  const hourlyAverages = Object.entries(hourlyData).map(([hour, data]) => ({
    hour: `${hour}:00`,
    avgPower: data.sum / data.count
  })).sort((a, b) => parseInt(a.hour) - parseInt(b.hour));

  return (
    <div className="space-y-6">
      {/* Summary Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCardSmall 
          title="Peak Power" 
          value={chartData.length > 0 ? Math.max(...chartData.map(d => d.power)) : 0} 
          unit="W" 
          color="text-red-600"
        />
        <StatCardSmall 
          title="Avg Power" 
          value={chartData.length > 0 ? chartData.reduce((sum, d) => sum + d.power, 0) / chartData.length : 0} 
          unit="W" 
          color="text-blue-600"
        />
        <StatCardSmall 
          title="Min Power" 
          value={chartData.length > 0 ? Math.min(...chartData.map(d => d.power)) : 0} 
          unit="W" 
          color="text-green-600"
        />
        <StatCardSmall 
          title="Data Points" 
          value={chartData.length} 
          unit="readings" 
          decimals={0}
        />
      </div>

      {/* Hourly Pattern Chart */}
      {hourlyAverages.length > 0 && (
        <ChartCard
          title="Hourly Power Pattern"
          subtitle="Average power consumption by hour"
          hasData={hourlyAverages.length > 0}
        >
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={hourlyAverages}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
              <XAxis dataKey="hour" stroke="#6b7280" style={{ fontSize: '11px' }} />
              <YAxis stroke="#6b7280" style={{ fontSize: '11px' }} />
              <Tooltip
                contentStyle={{ backgroundColor: '#fff', border: '1px solid #e5e7eb', borderRadius: '6px' }}
                formatter={(value) => [value.toFixed(2) + ' W', 'Avg Power']}
              />
              <Bar dataKey="avgPower" fill="#3b82f6" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      )}

      {/* Appliance Usage Bar Chart */}
      {appliances.length > 0 && (
        <ChartCard
          title="Appliance Power Comparison"
          subtitle="Current power consumption by appliance"
          hasData={appliances.length > 0}
        >
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={appliances} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
              <XAxis type="number" stroke="#6b7280" style={{ fontSize: '11px' }} />
              <YAxis dataKey="name" type="category" stroke="#6b7280" style={{ fontSize: '11px' }} width={100} />
              <Tooltip
                contentStyle={{ backgroundColor: '#fff', border: '1px solid #e5e7eb', borderRadius: '6px' }}
                formatter={(value) => [value.toFixed(2) + ' W', 'Power']}
              />
              <Bar dataKey="currentPower" radius={[0, 4, 4, 0]}>
                {appliances.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={APPLIANCE_COLORS[entry.name] || '#6b7280'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      )}

      {chartData.length === 0 && (
        <div className="bg-white rounded-lg p-12 border border-gray-200 text-center">
          <Activity size={48} className="mx-auto text-gray-300 mb-4" />
          <p className="text-gray-500">No data available for analytics. Start streaming to collect data.</p>
        </div>
      )}
    </div>
  );
}

// Reports Panel
function ReportsPanel({ chartData, appliances, optimization, onExport }) {
  const stats = {
    totalReadings: chartData.length,
    totalEnergy: optimization?.totalEnergyKWh || 0,
    estimatedCost: optimization?.estimatedCost || 0,
    peakPower: chartData.length > 0 ? Math.max(...chartData.map(d => d.power)) : 0,
    avgPower: chartData.length > 0 ? chartData.reduce((sum, d) => sum + d.power, 0) / chartData.length : 0,
    activeAppliances: appliances.filter(a => a.isOn).length,
    maxVoltage: chartData.length > 0 ? Math.max(...chartData.map(d => d.voltage)) : 0,
    minVoltage: chartData.length > 0 ? Math.min(...chartData.map(d => d.voltage)) : 0,
  };

  return (
    <div className="space-y-6">
      {/* Report Summary */}
      <div className="bg-white rounded-lg p-6 border border-gray-200 shadow-sm">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-xl font-semibold text-gray-900">Energy Report Summary</h3>
          <button
            onClick={onExport}
            disabled={chartData.length === 0}
            className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-gray-400 transition-colors flex items-center gap-2"
          >
            <Download size={16} />
            Export Full Report
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
          <ReportMetric label="Total Readings" value={stats.totalReadings} />
          <ReportMetric label="Total Energy" value={`${stats.totalEnergy.toFixed(4)} kWh`} />
          <ReportMetric label="Estimated Cost" value={`₹${stats.estimatedCost.toFixed(2)}`} />
          <ReportMetric label="Peak Power" value={`${stats.peakPower.toFixed(2)} W`} />
          <ReportMetric label="Average Power" value={`${stats.avgPower.toFixed(2)} W`} />
          <ReportMetric label="Active Devices" value={stats.activeAppliances} />
          <ReportMetric label="Voltage Range" value={`${stats.minVoltage.toFixed(1)} - ${stats.maxVoltage.toFixed(1)} V`} />
          <ReportMetric label="ML Status" value={optimization?.modelStatus || 'Learning'} />
        </div>
      </div>

      {/* Appliances Report */}
      {appliances.length > 0 && (
        <div className="bg-white rounded-lg p-6 border border-gray-200 shadow-sm">
          <h3 className="text-xl font-semibold text-gray-900 mb-4">Appliances Report</h3>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="text-left py-3 px-4 font-semibold text-gray-600">Appliance</th>
                  <th className="text-left py-3 px-4 font-semibold text-gray-600">Status</th>
                  <th className="text-right py-3 px-4 font-semibold text-gray-600">Base Power</th>
                  <th className="text-right py-3 px-4 font-semibold text-gray-600">Current Power</th>
                  <th className="text-right py-3 px-4 font-semibold text-gray-600">% of Total</th>
                </tr>
              </thead>
              <tbody>
                {appliances.map(appliance => {
                  const totalPower = appliances.reduce((sum, a) => sum + a.currentPower, 0);
                  const percentage = totalPower > 0 ? (appliance.currentPower / totalPower) * 100 : 0;
                  
                  return (
                    <tr key={appliance.id} className="border-b border-gray-100 hover:bg-gray-50">
                      <td className="py-3 px-4">
                        <span className="font-medium text-gray-900">{appliance.name}</span>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                          appliance.isOn ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'
                        }`}>
                          {appliance.isOn ? 'Active' : 'Standby'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right text-gray-600">{appliance.basePower} W</td>
                      <td className="py-3 px-4 text-right font-medium text-gray-900">
                        {appliance.currentPower.toFixed(1)} W
                      </td>
                      <td className="py-3 px-4 text-right text-gray-600">{percentage.toFixed(1)}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {chartData.length === 0 && (
        <div className="bg-white rounded-lg p-12 border border-gray-200 text-center">
          <TrendingUp size={48} className="mx-auto text-gray-300 mb-4" />
          <p className="text-gray-500">No data available for reports. Start streaming to collect data.</p>
        </div>
      )}
    </div>
  );
}

function ReportMetric({ label, value }) {
  return (
    <div className="border-l-2 border-gray-300 pl-4">
      <p className="text-gray-600 text-xs font-semibold uppercase">{label}</p>
      <p className="text-lg font-semibold text-gray-900 mt-1">{value}</p>
    </div>
  );
}