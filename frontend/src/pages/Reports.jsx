import { useState, useEffect } from "react";
import api from "../api/axios";

const monthNames = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function Reports() {
  const today = new Date();
  const [month, setMonth] = useState(today.getMonth() + 1);
  const [year, setYear] = useState(today.getFullYear());
  const [summary, setSummary] = useState(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  // show a small preview of the report when the month changes
  useEffect(() => {
    loadSummary();
  }, [month, year]);

  async function loadSummary() {
    try {
      const res = await api.get("/analytics/summary/?month=" + month + "&year=" + year);
      setSummary(res.data);
    } catch (err) {
      setSummary(null);
    }
  }

  // download the file from the backend and save it
  // type is "pdf" or "excel"
  async function handleDownload(type) {
    setMessage("");
    setLoading(true);

    try {
      const res = await api.get(
        "/reports/" + type + "/?month=" + month + "&year=" + year,
        { responseType: "blob" }
      );

      // make a temporary link and click it
      let extension = "pdf";
      if (type === "excel") {
        extension = "xlsx";
      }

      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href = url;
      link.download = "report-" + month + "-" + year + "." + extension;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      setMessage("Your " + type.toUpperCase() + " report is downloaded.");
    } catch (err) {
      setMessage("Could not download the report. Please try again.");
    }

    setLoading(false);
  }

  return (
    <div className="box wide">
      <h2>Monthly Reports</h2>
      <p className="muted">Choose a month and download your report.</p>

      <div className="row">
        <select value={month} onChange={(e) => setMonth(Number(e.target.value))}>
          {monthNames.map((name, index) => (
            <option key={index} value={index + 1}>{name}</option>
          ))}
        </select>
        <input
          type="number"
          value={year}
          onChange={(e) => setYear(Number(e.target.value))}
        />
      </div>

      {summary && (
        <div className="cards">
          <div className="card">
            <p>Income</p>
            <h3 className="green">{summary.total_income.toFixed(2)}</h3>
          </div>
          <div className="card">
            <p>Expenses</p>
            <h3 className="redtext">{summary.total_expense.toFixed(2)}</h3>
          </div>
          <div className="card">
            <p>Balance</p>
            <h3>{summary.savings.toFixed(2)}</h3>
          </div>
        </div>
      )}

      <div className="row">
        <button onClick={() => handleDownload("pdf")} disabled={loading}>
          Download PDF
        </button>
        <button className="excel" onClick={() => handleDownload("excel")} disabled={loading}>
          Download Excel
        </button>
      </div>

      {loading && <p className="muted">Preparing your report...</p>}
      {message && <p className="report-msg">{message}</p>}
    </div>
  );
}

export default Reports;