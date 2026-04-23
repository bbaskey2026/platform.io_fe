import { useState } from "react";
import { addUsage } from "../api";

export default function AddUsage({ devices, onAdded }) {
  const [form, setForm] = useState({
    device_id: "",
    power_watts: "",
    energy_kwh: ""
  });

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.device_id || !form.power_watts || !form.energy_kwh) return;

    await addUsage({
      device_id: parseInt(form.device_id),
      power_watts: parseFloat(form.power_watts),
      energy_kwh: parseFloat(form.energy_kwh)
    });

    setForm({ device_id: "", power_watts: "", energy_kwh: "" });
    onAdded && onAdded();
  };

  return (
    <form
      onSubmit={handleSubmit}
      style={{
        marginBottom: 20,
        padding: 16,
        border: "1px solid #ddd",
        borderRadius: 8
      }}
    >
      <h2>Add Energy Usage (Manual)</h2>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <select
          name="device_id"
          value={form.device_id}
          onChange={handleChange}
          required
        >
          <option value="">Select Device</option>
          {devices.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name} ({d.location || "No location"})
            </option>
          ))}
        </select>

        <input
          name="power_watts"
          type="number"
          placeholder="Power (W)"
          value={form.power_watts}
          onChange={handleChange}
          required
        />

        <input
          name="energy_kwh"
          type="number"
          placeholder="Energy (kWh)"
          step="0.01"
          value={form.energy_kwh}
          onChange={handleChange}
          required
        />

        <button type="submit">Add Usage</button>
      </div>
    </form>
  );
}
