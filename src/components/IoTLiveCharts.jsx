import React, { useEffect, useState, useRef } from "react";
import { io } from "socket.io-client";
import { Line, Bar, Doughnut } from "react-chartjs-2";
import {
  Chart as ChartJS,
  LineElement,
  CategoryScale,
  LinearScale,
  PointElement,
  BarElement,
  ArcElement,
  Tooltip,
  Legend
} from "chart.js";

ChartJS.register(LineElement, BarElement, ArcElement, CategoryScale, LinearScale, PointElement, Tooltip, Legend);

const API_URL = "http://localhost:5000/api/iot/data";
const SOCKET_URL = "http://localhost:5000";

export default function IoTLiveSocketCharts() {
  const [timestamps, setTimestamps] = useState([]);
  const [powerValues, setPowerValues] = useState([]);
  const [energyValues, setEnergyValues] = useState([]);
  const [isConnected, setIsConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [lastUpdate, setLastUpdate] = useState(null);
  
  const socketRef = useRef(null);
  const pollIntervalRef = useRef(null);

  const processData = (dataArray) => {
    if (!Array.isArray(dataArray) || dataArray.length === 0) {
      console.warn("⚠️ No data to process");
      return;
    }

    // Sort by timestamp (oldest to newest)
    const sorted = [...dataArray].sort((a, b) => 
      new Date(a.timestamp) - new Date(b.timestamp)
    );

    const newTimestamps = sorted.map(r => {
      const date = new Date(r.timestamp);
      return date.toLocaleTimeString('en-US', { 
        hour: '2-digit', 
        minute: '2-digit', 
        second: '2-digit' 
      });
    });

    const newPower = sorted.map(r => {
      const val = Number(r.power_watts);
      return isNaN(val) ? 0 : val;
    });

    const newEnergy = sorted.map(r => {
      const val = Number(r.energy_kwh);
      return isNaN(val) ? 0 : val;
    });

    console.log("📊 Processing data:", {
      count: sorted.length,
      sampleTimestamp: newTimestamps[0],
      samplePower: newPower[0],
      sampleEnergy: newEnergy[0]
    });

    setTimestamps(newTimestamps);
    setPowerValues(newPower);
    setEnergyValues(newEnergy);
    setLastUpdate(new Date().toLocaleTimeString());
  };

  const fetchData = async () => {
    try {
      console.log("🔄 Fetching data from:", API_URL);
      
      const response = await fetch(API_URL, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      
      const data = await response.json();
      console.log("📥 Data received:", data);
      
      if (data.latest && Array.isArray(data.latest)) {
        processData(data.latest);
        setLoading(false);
      } else {
        console.error("❌ Invalid data format:", data);
        setLoading(false);
      }
    } catch (error) {
      console.error("❌ Fetch error:", error.message);
      setLoading(false);
    }
  };

  useEffect(() => {
    // Initial fetch
    fetchData();

    // Set up polling every 3 seconds
    pollIntervalRef.current = setInterval(() => {
      console.log("⏰ Auto-refresh triggered");
      fetchData();
    }, 3000);

    // Initialize socket
    socketRef.current = io(SOCKET_URL, {
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      timeout: 10000
    });

    const socket = socketRef.current;

    socket.on("connect", () => {
      console.log("✅ Socket connected, ID:", socket.id);
      setIsConnected(true);
      fetchData(); // Fetch data when socket connects
    });

    socket.on("disconnect", (reason) => {
      console.log("❌ Socket disconnected:", reason);
      setIsConnected(false);
    });

    socket.on("connect_error", (error) => {
      console.error("❌ Socket connection error:", error.message);
      setIsConnected(false);
    });

    // Listen for single data point updates
    socket.on("usage:new", (data) => {
      console.log("📡 usage:new received:", data);
      
      const time = new Date(data.timestamp).toLocaleTimeString('en-US', { 
        hour: '2-digit', 
        minute: '2-digit', 
        second: '2-digit' 
      });

      setTimestamps(prev => {
        const updated = [...prev.slice(-19), time];
        console.log("Updated timestamps:", updated.length);
        return updated;
      });
      
      setPowerValues(prev => {
        const val = Number(data.power_watts);
        const updated = [...prev.slice(-19), isNaN(val) ? 0 : val];
        console.log("Updated power values:", updated.length);
        return updated;
      });
      
      setEnergyValues(prev => {
        const val = Number(data.energy_kwh);
        const updated = [...prev.slice(-19), isNaN(val) ? 0 : val];
        console.log("Updated energy values:", updated.length);
        return updated;
      });
      
      setLastUpdate(new Date().toLocaleTimeString());
    });

    // Listen for bulk data updates
    socket.on("iot:latest", (latestRows) => {
      console.log("📡 iot:latest received, count:", latestRows?.length);
      if (latestRows && Array.isArray(latestRows)) {
        processData(latestRows);
      }
    });

    // Test event to verify socket is working
    socket.on("test", (data) => {
      console.log("🧪 Test event received:", data);
    });

    return () => {
      console.log("🧹 Cleaning up...");
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
      }
      if (socketRef.current) {
        socketRef.current.removeAllListeners();
        socketRef.current.disconnect();
      }
    };
  }, []);

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: true,
    animation: {
      duration: 750
    },
    plugins: {
      legend: {
        display: true,
        position: "top"
      },
      tooltip: {
        mode: "index",
        intersect: false
      }
    },
    scales: {
      y: {
        beginAtZero: true,
        title: {
          display: true
        }
      },
      x: {
        title: {
          display: true,
          text: "Time"
        }
      }
    }
  };

  return (
    <div style={{ padding: 20, fontFamily: "Arial, sans-serif", maxWidth: 1400, margin: "0 auto" }}>
      {/* Status Bar */}
      <div style={{ 
        padding: 15, 
        marginBottom: 20, 
        backgroundColor: isConnected ? "#d4edda" : "#fff3cd",
        borderRadius: 8,
        border: `2px solid ${isConnected ? "#28a745" : "#ffc107"}`,
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        flexWrap: "wrap",
        gap: 10
      }}>
        <div>
          <span style={{ fontSize: 16, fontWeight: "bold" }}>
            {isConnected ? "🟢 Socket Connected" : "🟡 Socket Disconnected (Polling Active)"}
          </span>
          <br />
          <small style={{ opacity: 0.8 }}>
            Last Update: {lastUpdate || "Never"} | Data Points: {timestamps.length}
          </small>
        </div>
        <button 
          onClick={fetchData}
          style={{
            padding: "10px 20px",
            backgroundColor: "#007bff",
            color: "white",
            border: "none",
            borderRadius: 5,
            cursor: "pointer",
            fontSize: 14,
            fontWeight: "bold"
          }}
        >
          🔄 Refresh Now
        </button>
      </div>

      <h1 style={{ marginBottom: 10 }}>IoT Real-Time Dashboard</h1>
      <p style={{ color: "#6c757d", marginBottom: 30 }}>
        Auto-refreshing every 3 seconds • Endpoint: {API_URL}
      </p>

      {loading && timestamps.length === 0 ? (
        <div style={{ 
          textAlign: "center", 
          padding: 60,
          backgroundColor: "#f8f9fa",
          borderRadius: 8
        }}>
          <h3>⏳ Loading initial data...</h3>
          <p style={{ color: "#6c757d" }}>Connecting to server...</p>
        </div>
      ) : timestamps.length === 0 ? (
        <div style={{ 
          textAlign: "center", 
          padding: 60,
          backgroundColor: "#fff3cd",
          borderRadius: 8,
          border: "2px solid #ffc107"
        }}>
          <h3>📊 No Data Available</h3>
          <p style={{ color: "#856404" }}>
            Make sure your IoT devices are sending data to the backend.
          </p>
          <p style={{ fontSize: 12, color: "#856404" }}>
            Check browser console (F12) for detailed logs.
          </p>
        </div>
      ) : (
        <>
          {/* POWER LINE CHART */}
          <div style={{ 
            marginBottom: 30, 
            padding: 20, 
            backgroundColor: "white",
            borderRadius: 8,
            boxShadow: "0 2px 8px rgba(0,0,0,0.1)"
          }}>
            <h2 style={{ marginBottom: 20, color: "#dc3545" }}>
              ⚡ Power Consumption Over Time (Line Chart)
            </h2>
            <Line
              data={{
                labels: timestamps,
                datasets: [{
                  label: "Power (W)",
                  data: powerValues,
                  borderColor: "#dc3545",
                  backgroundColor: "rgba(220, 53, 69, 0.1)",
                  borderWidth: 2,
                  tension: 0.4,
                  fill: true,
                  pointRadius: 3,
                  pointHoverRadius: 6,
                  pointBackgroundColor: "#dc3545"
                }]
              }}
              options={{
                ...chartOptions,
                scales: {
                  ...chartOptions.scales,
                  y: {
                    ...chartOptions.scales.y,
                    title: {
                      display: true,
                      text: "Power (Watts)"
                    }
                  }
                }
              }}
            />
          </div>

          {/* POWER BAR CHART */}
          <div style={{ 
            marginBottom: 30, 
            padding: 20, 
            backgroundColor: "white",
            borderRadius: 8,
            boxShadow: "0 2px 8px rgba(0,0,0,0.1)"
          }}>
            <h2 style={{ marginBottom: 20, color: "#ff6384" }}>
              📊 Power Consumption (Bar Chart - Last 10 readings)
            </h2>
            <Bar
              data={{
                labels: timestamps.slice(-10),
                datasets: [{
                  label: "Power (W)",
                  data: powerValues.slice(-10),
                  backgroundColor: [
                    'rgba(255, 99, 132, 0.7)',
                    'rgba(54, 162, 235, 0.7)',
                    'rgba(255, 206, 86, 0.7)',
                    'rgba(75, 192, 192, 0.7)',
                    'rgba(153, 102, 255, 0.7)',
                    'rgba(255, 159, 64, 0.7)',
                    'rgba(199, 199, 199, 0.7)',
                    'rgba(83, 102, 255, 0.7)',
                    'rgba(255, 99, 255, 0.7)',
                    'rgba(99, 255, 132, 0.7)'
                  ],
                  borderColor: [
                    'rgba(255, 99, 132, 1)',
                    'rgba(54, 162, 235, 1)',
                    'rgba(255, 206, 86, 1)',
                    'rgba(75, 192, 192, 1)',
                    'rgba(153, 102, 255, 1)',
                    'rgba(255, 159, 64, 1)',
                    'rgba(199, 199, 199, 1)',
                    'rgba(83, 102, 255, 1)',
                    'rgba(255, 99, 255, 1)',
                    'rgba(99, 255, 132, 1)'
                  ],
                  borderWidth: 2
                }]
              }}
              options={{
                responsive: true,
                maintainAspectRatio: true,
                plugins: {
                  legend: {
                    display: true,
                    position: "top"
                  },
                  tooltip: {
                    callbacks: {
                      label: function(context) {
                        return `Power: ${context.parsed.y.toFixed(2)} W`;
                      }
                    }
                  }
                },
                scales: {
                  y: {
                    beginAtZero: true,
                    title: {
                      display: true,
                      text: "Power (Watts)"
                    }
                  },
                  x: {
                    title: {
                      display: true,
                      text: "Time"
                    }
                  }
                }
              }}
            />
          </div>

          {/* ENERGY LINE CHART */}
          <div style={{ 
            marginBottom: 30, 
            padding: 20, 
            backgroundColor: "white",
            borderRadius: 8,
            boxShadow: "0 2px 8px rgba(0,0,0,0.1)"
          }}>
            <h2 style={{ marginBottom: 20, color: "#007bff" }}>
              🔋 Energy Consumption Over Time (Line Chart)
            </h2>
            <Line
              data={{
                labels: timestamps,
                datasets: [{
                  label: "Energy (kWh)",
                  data: energyValues,
                  borderColor: "#007bff",
                  backgroundColor: "rgba(0, 123, 255, 0.1)",
                  borderWidth: 2,
                  tension: 0.4,
                  fill: true,
                  pointRadius: 3,
                  pointHoverRadius: 6,
                  pointBackgroundColor: "#007bff"
                }]
              }}
              options={{
                ...chartOptions,
                scales: {
                  ...chartOptions.scales,
                  y: {
                    ...chartOptions.scales.y,
                    title: {
                      display: true,
                      text: "Energy (kWh)"
                    }
                  }
                }
              }}
            />
          </div>

          {/* ENERGY DISTRIBUTION DOUGHNUT CHART */}
          <div style={{ 
            marginBottom: 30, 
            padding: 20, 
            backgroundColor: "white",
            borderRadius: 8,
            boxShadow: "0 2px 8px rgba(0,0,0,0.1)"
          }}>
            <h2 style={{ marginBottom: 20, color: "#28a745" }}>
              🥧 Energy Distribution (Doughnut Chart - Last 5 readings)
            </h2>
            <div style={{ maxWidth: 500, margin: "0 auto" }}>
              <Doughnut
                data={{
                  labels: timestamps.slice(-5),
                  datasets: [{
                    label: "Energy (kWh)",
                    data: energyValues.slice(-5),
                    backgroundColor: [
                      'rgba(255, 99, 132, 0.8)',
                      'rgba(54, 162, 235, 0.8)',
                      'rgba(255, 206, 86, 0.8)',
                      'rgba(75, 192, 192, 0.8)',
                      'rgba(153, 102, 255, 0.8)'
                    ],
                    borderColor: [
                      'rgba(255, 99, 132, 1)',
                      'rgba(54, 162, 235, 1)',
                      'rgba(255, 206, 86, 1)',
                      'rgba(75, 192, 192, 1)',
                      'rgba(153, 102, 255, 1)'
                    ],
                    borderWidth: 2
                  }]
                }}
                options={{
                  responsive: true,
                  maintainAspectRatio: true,
                  plugins: {
                    legend: {
                      display: true,
                      position: "right"
                    },
                    tooltip: {
                      callbacks: {
                        label: function(context) {
                          const label = context.label || '';
                          const value = context.parsed || 0;
                          const total = context.dataset.data.reduce((a, b) => a + b, 0);
                          const percentage = ((value / total) * 100).toFixed(1);
                          return `${label}: ${value.toFixed(3)} kWh (${percentage}%)`;
                        }
                      }
                    }
                  }
                }}
              />
            </div>
          </div>

          {/* Data Table */}
          <div style={{ 
            padding: 20, 
            backgroundColor: "white",
            borderRadius: 8,
            boxShadow: "0 2px 8px rgba(0,0,0,0.1)"
          }}>
            <h3>📋 Latest Values</h3>
            <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 15 }}>
              <thead>
                <tr style={{ backgroundColor: "#f8f9fa" }}>
                  <th style={{ padding: 10, textAlign: "left", borderBottom: "2px solid #dee2e6" }}>Time</th>
                  <th style={{ padding: 10, textAlign: "right", borderBottom: "2px solid #dee2e6" }}>Power (W)</th>
                  <th style={{ padding: 10, textAlign: "right", borderBottom: "2px solid #dee2e6" }}>Energy (kWh)</th>
                </tr>
              </thead>
              <tbody>
                {timestamps.slice(-5).reverse().map((time, idx) => {
                  const dataIdx = timestamps.length - 5 + idx;
                  return (
                    <tr key={idx} style={{ borderBottom: "1px solid #dee2e6" }}>
                      <td style={{ padding: 10 }}>{time}</td>
                      <td style={{ padding: 10, textAlign: "right", color: "#dc3545", fontWeight: "bold" }}>
                        {powerValues[dataIdx]?.toFixed(2)}
                      </td>
                      <td style={{ padding: 10, textAlign: "right", color: "#007bff", fontWeight: "bold" }}>
                        {energyValues[dataIdx]?.toFixed(3)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}