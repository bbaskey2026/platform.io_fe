import { toggleDevice } from "../api";

export default function DeviceList({ devices, onToggle }) {
  const handleToggle = async (id) => {
    await toggleDevice(id);
    onToggle && onToggle();
  };

  return (
    <div style={{ marginTop: 20 }}>
      <h2>Registered Devices</h2>
      {devices.length === 0 ? (
        <p>No devices yet.</p>
      ) : (
        <table border="1" cellPadding="10" style={{ width: "100%" }}>
          <thead>
            <tr>
              <th>Name</th>
              <th>Type</th>
              <th>Watts</th>
              <th>Location</th>
              <th>Status</th>
              <th>Toggle</th>
            </tr>
          </thead>
          <tbody>
            {devices.map((d) => (
              <tr key={d.id}>
                <td>{d.name}</td>
                <td>{d.type}</td>
                <td>{d.rating_watts}</td>
                <td>{d.location || "-"}</td>
                <td style={{ color: d.active ? "green" : "red" }}>
                  {d.active ? "ON" : "OFF"}
                </td>
                <td>
                  <button onClick={() => handleToggle(d.id)}>
                    {d.active ? "Turn OFF" : "Turn ON"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
