export default function Prediction({ data }) {
  if (!data) return <p>Loading prediction...</p>;

  // Provide fallback values if API fields are missing
  const daily_average = data.daily_average ?? 0;
  const predicted_tomorrow = data.predicted_tomorrow ?? 0;
  const predicted_month = data.predicted_month ?? 0;

  const perUnitCost = 8;
  const estimatedBill = predicted_month * perUnitCost;

  return (
    <div
      style={{
        marginTop: 20,
        padding: 16,
        border: "1px solid #ddd",
        borderRadius: 8
      }}
    >
      <h2>AI-based Energy Prediction 🤖</h2>

      <p>
        <strong>Average daily consumption: </strong>
        {daily_average.toFixed(3)} kWh
      </p>

      <p>
        <strong>Predicted tomorrow's consumption: </strong>
        {predicted_tomorrow.toFixed(3)} kWh
      </p>

      <p>
        <strong>Predicted monthly consumption: </strong>
        {predicted_month.toFixed(2)} kWh
      </p>

      <p>
        <strong>Estimated monthly bill (@ ₹{perUnitCost}/kWh): </strong>
        ₹{estimatedBill.toFixed(0)}
      </p>

      <small style={{ color: "#777" }}>
        Prediction uses simple regression based on your recent usage.
      </small>
    </div>
  );
}
