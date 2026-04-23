import { useState } from "react";
import { addIoTDevice } from "../api";

export default function AddIoTDevice({ refresh }) {
  const [form, setForm] = useState({
    name: "",
    type: "",
    rating_watts: "",
    location: ""
  });

  const [result, setResult] = useState(null);

  const handleChange = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      const res = await addIoTDevice(form);
      setResult(res.data);

      if (refresh) refresh();
    } catch (err) {
      console.error("Error creating device:", err);
    }
  };

  return (
    <div style={{ marginTop: 20, padding: 20, border: "1px solid #ddd", borderRadius: 8 }}>
      <h2>Add IoT Device</h2>

      <form onSubmit={handleSubmit}>
        <input
          name="name"
          placeholder="Device Name"
          onChange={handleChange}
          required
        />
        <br />

        <input
          name="type"
          placeholder="Device Type (AC, Fan, Heater...)"
          onChange={handleChange}
          required
        />
        <br />

        <input
          name="rating_watts"
          placeholder="Power Rating (Watts)"
          type="number"
          onChange={handleChange}
          required
        />
        <br />

        <input
          name="location"
          placeholder="Location (Optional)"
          onChange={handleChange}
        />
        <br />

        <button type="submit">Add Device</button>
      </form>

      {result && (
        <div style={{ marginTop: 20, padding: 10, border: "1px solid green" }}>
          <h3>Device Successfully Registered ✔</h3>

          <p><strong>Device Code:</strong> {result.device_code}</p>
          <p><strong>Secret Key:</strong> {result.secret_key}</p>

          <p style={{ fontSize: "14px", color: "#555" }}>
            Use these keys in your ESP32 / Wokwi firmware:
          </p>

          <pre style={{ background: "#eee", padding: 10 }}>
{`String deviceCode = "${result.device_code}";
String secretKey  = "${result.secret_key}";`}
          </pre>
        </div>
      )}
    </div>
  );
}
