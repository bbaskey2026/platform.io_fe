import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend
} from "chart.js";
import { Line } from "react-chartjs-2";

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend);

export default function EnergyChart({ usage }) {
  const labels = usage
    .slice()
    .reverse()
    .map((u) => `${u.device} (${new Date(u.timestamp).toLocaleTimeString()})`);

  const data = {
    labels,
    datasets: [
      {
        label: "Power (W)",
        data: usage
          .slice()
          .reverse()
          .map((u) => u.power_watts),
        borderWidth: 2,
        tension: 0.3
      }
    ]
  };

  const options = {
    responsive: true,
    plugins: {
      legend: {
        display: true
      }
    }
  };

  return (
    <div
      style={{
        padding: 16,
        border: "1px solid #ddd",
        borderRadius: 8,
        marginBottom: 20
      }}
    >
      <h2>Recent Power Usage</h2>
      {usage.length === 0 ? <p>No usage data yet.</p> : <Line data={data} options={options} />}
    </div>
  );
}
