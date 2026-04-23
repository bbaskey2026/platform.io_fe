export default function Optimization({ items }) {
  return (
    <div
      style={{
        padding: 16,
        border: "1px solid #ddd",
        borderRadius: 8,
        marginBottom: 20
      }}
    >
      <h2>Optimization Suggestions</h2>
      {items.length === 0 ? (
        <p>No suggestions yet.</p>
      ) : (
        <ul>
          {items.map((s) => (
            <li key={s.device_id} style={{ marginBottom: 8 }}>
              <strong>{s.device}</strong> — Rating: {s.rating_watts} W — Total:{" "}
              {s.total_energy.toFixed(2)} kWh
              <br />
              <span>{s.suggestion}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
