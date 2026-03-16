// ========================
// FILE UPLOAD HANDLER
// ========================
document.getElementById("csv-input").addEventListener("change", function(e) {
  const file = e.target.files[0];
  if (!file) return;
  uploadFile(file);
});

// Drag and drop
const uploadBox = document.getElementById("upload-box");

uploadBox.addEventListener("dragover", (e) => {
  e.preventDefault();
  uploadBox.style.borderColor = "#58a6ff";
});

uploadBox.addEventListener("dragleave", () => {
  uploadBox.style.borderColor = "#21262d";
});

uploadBox.addEventListener("drop", (e) => {
  e.preventDefault();
  uploadBox.style.borderColor = "#21262d";
  const file = e.dataTransfer.files[0];
  if (file) uploadFile(file);
});

// ========================
// UPLOAD FILE TO FLASK
// ========================
function uploadFile(file) {
  const formData = new FormData();
  formData.append("file", file);

  document.getElementById("filename-display").textContent = "⏳ Uploading...";

  fetch("/upload", {
    method: "POST",
    body: formData
  })
  .then(res => res.json())
  .then(data => {
    if (data.error) {
      alert("Error: " + data.error);
      return;
    }
    document.getElementById("filename-display").textContent = "📄 " + file.name;
    showKPIs(data);
    showTable(data);
    showCharts(data);
    showChatSection();
    loadCleanInfo();
    document.getElementById("export-section").style.display = "flex";
    loadTrendColumns(data.numeric_labels);
     document.getElementById("compare-section").style.display = "block";
    document.getElementById("compare-file1-name").textContent = "✅ " + file.name;
  })
  .catch(err => {
    alert("Something went wrong. Please try again.");
    console.error(err);
  });
}

// ========================
// SHOW KPI CARDS
// ========================
function showKPIs(data) {
  document.getElementById("kpi-section").style.display = "grid";
  document.getElementById("kpi-rows").textContent = data.rows;
  document.getElementById("kpi-cols").textContent = data.cols;
  document.getElementById("kpi-numeric").textContent = data.numeric_cols;
  document.getElementById("kpi-missing").textContent = data.missing;
}

// ========================
// SHOW DATA TABLE
// ========================
function showTable(data) {
  document.getElementById("table-section").style.display = "block";

  const thead = document.getElementById("table-head");
  thead.innerHTML = "<tr>" +
    data.columns.map(col => `<th>${col}</th>`).join("") +
    "</tr>";

  const tbody = document.getElementById("table-body");
  tbody.innerHTML = data.preview.map(row =>
    "<tr>" + data.columns.map(col =>
      `<td>${row[col] !== undefined ? row[col] : "NULL"}</td>`
    ).join("") + "</tr>"
  ).join("");
}

// ========================
// SHOW CHARTS
// ========================
let mainChartInstance = null;
let pieChartInstance = null;
let currentChartData = null;

function showCharts(data) {
  document.getElementById("charts-section").style.display = "block";
  currentChartData = data;

  if (pieChartInstance) pieChartInstance.destroy();

  // PIE CHART
  const pieCtx = document.getElementById("pieChart").getContext("2d");
  pieChartInstance = new Chart(pieCtx, {
    type: "doughnut",
    data: {
      labels: ["Numeric Columns", "Text Columns"],
      datasets: [{
        data: [data.numeric_cols, data.cols - data.numeric_cols],
        backgroundColor: ["#58a6ff", "#3fb950"],
        borderWidth: 0
      }]
    },
    options: {
      responsive: true,
      plugins: {
        legend: { labels: { color: "#8b949e" } }
      }
    }
  });

  // Default bar chart
  buildChart('bar');
}

// ========================
// SWITCH CHART TYPE
// ========================
function switchChart(type, btn) {
  document.querySelectorAll(".chart-type-btn").forEach(b => {
    b.classList.remove("active");
  });
  btn.classList.add("active");
  buildChart(type);
}
function buildChart(type) {
  if (!currentChartData) return;
  if (mainChartInstance) mainChartInstance.destroy();

  const ctx = document.getElementById("mainChart").getContext("2d");
  const data = currentChartData;
  const colors = [
    "#58a6ff","#3fb950","#f78166",
    "#d2a8ff","#ffa657","#79c0ff"
  ];

  if (type === "bar") {
    document.getElementById("main-chart-title").textContent = "📊 Column Averages";
    mainChartInstance = new Chart(ctx, {
      type: "bar",
      data: {
        labels: data.numeric_labels,
        datasets: [{
          label: "Average Value",
          data: data.numeric_averages,
          backgroundColor: colors,
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: "#8b949e" }, grid: { color: "#21262d" } },
          y: { ticks: { color: "#8b949e" }, grid: { color: "#21262d" } }
        }
      }
    });
  }

  else if (type === "line") {
    document.getElementById("main-chart-title").textContent = "📈 Trend Over Columns";
    mainChartInstance = new Chart(ctx, {
      type: "line",
      data: {
        labels: data.numeric_labels,
        datasets: [{
          label: "Average Value",
          data: data.numeric_averages,
          borderColor: "#58a6ff",
          backgroundColor: "rgba(88,166,255,0.1)",
          tension: 0.4,
          fill: true,
          pointBackgroundColor: "#58a6ff"
        }]
      },
      options: {
        responsive: true,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: "#8b949e" }, grid: { color: "#21262d" } },
          y: { ticks: { color: "#8b949e" }, grid: { color: "#21262d" } }
        }
      }
    });
  }

  else if (type === "scatter") {
    document.getElementById("main-chart-title").textContent = "🔵 Scatter Plot";
    const scatterData = data.numeric_averages.map((val, i) => ({
      x: i + 1,
      y: val
    }));
    mainChartInstance = new Chart(ctx, {
      type: "scatter",
      data: {
        datasets: [{
          label: "Data Points",
          data: scatterData,
          backgroundColor: "#f78166"
        }]
      },
      options: {
        responsive: true,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: "#8b949e" }, grid: { color: "#21262d" } },
          y: { ticks: { color: "#8b949e" }, grid: { color: "#21262d" } }
        }
      }
    });
  }

  else if (type === "histogram") {
    document.getElementById("main-chart-title").textContent = "📉 Histogram";
    mainChartInstance = new Chart(ctx, {
      type: "bar",
      data: {
        labels: data.numeric_labels,
        datasets: [{
          label: "Distribution",
          data: data.numeric_averages,
          backgroundColor: "rgba(63,185,80,0.7)",
          borderColor: "#3fb950",
          borderWidth: 1,
          borderRadius: 0
        }]
      },
      options: {
        responsive: true,
        plugins: { legend: { display: false } },
        scales: {
          x: {
            ticks: { color: "#8b949e" },
            grid: { color: "#21262d" },
            categoryPercentage: 1.0,
            barPercentage: 1.0
          },
          y: { ticks: { color: "#8b949e" }, grid: { color: "#21262d" } }
        }
      }
    });
  }
}

// ========================
// SHOW CHAT SECTION
// ========================
function showChatSection() {
  document.getElementById("chat-section").style.display = "block";
}

// ========================
// AI CHAT
// ========================
function askAI() {
  const input = document.getElementById("chat-input");
  const question = input.value.trim();
  if (!question) return;

  addMessage(question, "user");
  input.value = "";
  addMessage("⏳ Thinking...", "ai");

  fetch("/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question: question })
  })
  .then(res => res.json())
  .then(data => {
    const chatBox = document.getElementById("chat-box");
    chatBox.removeChild(chatBox.lastChild);
    addMessage(data.answer, "ai");
  })
  .catch(() => {
    const chatBox = document.getElementById("chat-box");
    chatBox.removeChild(chatBox.lastChild);
    addMessage("Sorry, something went wrong. Please try again.", "ai");
  });
}

function addMessage(text, sender) {
  const chatBox = document.getElementById("chat-box");
  const msg = document.createElement("div");
  msg.className = "chat-msg " + sender;
  msg.textContent = text;
  chatBox.appendChild(msg);
  chatBox.scrollTop = chatBox.scrollHeight;
}

// Enter key to send
document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("chat-input").addEventListener("keydown", (e) => {
    if (e.key === "Enter") askAI();
  });
});
// ========================
// DATA CLEANING
// ========================
function loadCleanInfo() {
  fetch("/clean-info")
  .then(res => res.json())
  .then(data => {
    document.getElementById("clean-section").style.display = "block";
    document.getElementById("clean-missing").textContent = data.missing;
    document.getElementById("clean-dupes").textContent = data.dupes;
    document.getElementById("clean-text").textContent = data.text_cols;
  });
}

function showCleanMessage(msg) {
  const box = document.getElementById("clean-message");
  box.textContent = msg;
  box.style.display = "block";
  setTimeout(() => { box.style.display = "none"; }, 4000);
}

function fixMissing() {
  fetch("/fix-missing", { method: "POST" })
  .then(res => res.json())
  .then(data => {
    showCleanMessage(data.message);
    loadCleanInfo();
  });
}

function fixDuplicates() {
  fetch("/fix-duplicates", { method: "POST" })
  .then(res => res.json())
  .then(data => {
    showCleanMessage(data.message);
    loadCleanInfo();
  });
}

function fixText() {
  fetch("/fix-text", { method: "POST" })
  .then(res => res.json())
  .then(data => {
    showCleanMessage(data.message);
    loadCleanInfo();
  });
}
// ========================
// EXPORT PDF
// ========================
function exportPDF() {
  const btn = document.querySelector(".export-btn");
  btn.textContent = "⏳ Generating PDF...";
  btn.disabled = true;

  fetch("/export-pdf")
  .then(res => res.blob())
  .then(blob => {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "dashboard_report.pdf";
    a.click();
    window.URL.revokeObjectURL(url);
    btn.textContent = "📄 Export PDF Report";
    btn.disabled = false;
  })
  .catch(() => {
    alert("PDF export failed. Please try again.");
    btn.textContent = "📄 Export PDF Report";
    btn.disabled = false;
  });
}
// ========================
// TREND PREDICTION
// ========================
let trendChartInstance = null;

function loadTrendColumns(columns) {
  const select = document.getElementById("trend-col");
  select.innerHTML = '<option value="">-- Select a Column --</option>';
  columns.forEach(col => {
    const option = document.createElement("option");
    option.value = col;
    option.textContent = col;
    select.appendChild(option);
  });
  document.getElementById("trend-section").style.display = "block";
}

function predictTrend() {
  const col = document.getElementById("trend-col").value;
  if (!col) {
    alert("Please select a column first!");
    return;
  }

  const msg = document.getElementById("trend-message");
  msg.textContent = "⏳ Running ML prediction...";
  msg.style.display = "block";

  fetch("/predict", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ column: col })
  })
  .then(res => res.json())
  .then(data => {
    if (data.error) {
      msg.textContent = "❌ " + data.error;
      return;
    }

    msg.textContent = `✅ Predicted next 5 values for "${data.column}": ${data.predictions.join(", ")}`;

    // Show chart
    document.getElementById("trend-chart-card").style.display = "block";
    if (trendChartInstance) trendChartInstance.destroy();

    const labels = [
      ...data.actual.map((_, i) => `Row ${i + 1}`),
      ...data.predictions.map((_, i) => `Pred ${i + 1}`)
    ];

    const actualData = [
      ...data.actual,
      ...Array(5).fill(null)
    ];

    const predData = [
      ...Array(data.actual.length).fill(null),
      ...data.predictions
    ];

    const ctx = document.getElementById("trendChart").getContext("2d");
    trendChartInstance = new Chart(ctx, {
      type: "line",
      data: {
        labels: labels,
        datasets: [
          {
            label: "Actual",
            data: actualData,
            borderColor: "#58a6ff",
            backgroundColor: "rgba(88,166,255,0.1)",
            tension: 0.4,
            fill: true,
            pointBackgroundColor: "#58a6ff",
            spanGaps: false
          },
          {
            label: "Predicted",
            data: predData,
            borderColor: "#a371f7",
            backgroundColor: "rgba(163,113,247,0.1)",
            tension: 0.4,
            fill: true,
            borderDash: [5, 5],
            pointBackgroundColor: "#a371f7",
            spanGaps: false
          }
        ]
      },
      options: {
        responsive: true,
        plugins: {
          legend: {
            labels: { color: "#8b949e" }
          }
        },
        scales: {
          x: {
            ticks: { color: "#8b949e" },
            grid: { color: "#21262d" }
          },
          y: {
            ticks: { color: "#8b949e" },
            grid: { color: "#21262d" }
          }
        }
      }
    });
  })
  .catch(() => {
    msg.textContent = "❌ Prediction failed. Please try again.";
  });
}
// ========================
// COMPARE 2 CSV FILES
// ========================
let compareChart1Instance = null;
let compareChart2Instance = null;

document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("csv-input-2")
    .addEventListener("change", function(e) {
      const file = e.target.files[0];
      if (!file) return;

      const formData = new FormData();
      formData.append("file", file);

      document.getElementById("compare-file2-name")
        .textContent = "⏳ Uploading...";

      fetch("/upload2", {
        method: "POST",
        body: formData
      })
      .then(res => res.json())
      .then(data => {
        if (data.error) {
          alert("Error: " + data.error);
          return;
        }
        document.getElementById("compare-file2-name")
          .textContent = "✅ " + file.name;
        document.getElementById("compare-btn")
          .style.display = "block";
      });
  });
});

function compareFiles() {
  fetch("/compare")
  .then(res => res.json())
  .then(data => {
    if (data.error) {
      alert(data.error);
      return;
    }

    const f1 = data.file1;
    const f2 = data.file2;

    // Show KPI comparison cards
    const kpiGrid = document.getElementById("compare-kpi-grid");
    kpiGrid.innerHTML = `
      <div class="compare-kpi-card">
        <p class="compare-kpi-label">Total Rows</p>
        <div class="compare-kpi-values">
          <span class="compare-kpi-val val-file1">${f1.rows}</span>
          <span style="color:#6e7681;">vs</span>
          <span class="compare-kpi-val val-file2">${f2.rows}</span>
        </div>
      </div>
      <div class="compare-kpi-card">
        <p class="compare-kpi-label">Total Columns</p>
        <div class="compare-kpi-values">
          <span class="compare-kpi-val val-file1">${f1.cols}</span>
          <span style="color:#6e7681;">vs</span>
          <span class="compare-kpi-val val-file2">${f2.cols}</span>
        </div>
      </div>
      <div class="compare-kpi-card">
        <p class="compare-kpi-label">Missing Values</p>
        <div class="compare-kpi-values">
          <span class="compare-kpi-val val-file1">${f1.missing}</span>
          <span style="color:#6e7681;">vs</span>
          <span class="compare-kpi-val val-file2">${f2.missing}</span>
        </div>
      </div>
      <div class="compare-kpi-card">
        <p class="compare-kpi-label">Numeric Columns</p>
        <div class="compare-kpi-values">
          <span class="compare-kpi-val val-file1">${f1.numeric_cols}</span>
          <span style="color:#6e7681;">vs</span>
          <span class="compare-kpi-val val-file2">${f2.numeric_cols}</span>
        </div>
      </div>
    `;

    // Show charts
    if (compareChart1Instance) compareChart1Instance.destroy();
    if (compareChart2Instance) compareChart2Instance.destroy();

    const colors = [
      "#58a6ff","#3fb950","#f78166",
      "#d2a8ff","#ffa657","#79c0ff"
    ];

    const ctx1 = document.getElementById("compareChart1").getContext("2d");
    compareChart1Instance = new Chart(ctx1, {
      type: "bar",
      data: {
        labels: f1.numeric_labels,
        datasets: [{
          label: "File 1 Averages",
          data: f1.numeric_averages,
          backgroundColor: "#58a6ff",
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: "#8b949e" }, grid: { color: "#21262d" } },
          y: { ticks: { color: "#8b949e" }, grid: { color: "#21262d" } }
        }
      }
    });

    const ctx2 = document.getElementById("compareChart2").getContext("2d");
    compareChart2Instance = new Chart(ctx2, {
      type: "bar",
      data: {
        labels: f2.numeric_labels,
        datasets: [{
          label: "File 2 Averages",
          data: f2.numeric_averages,
          backgroundColor: "#f78166",
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: "#8b949e" }, grid: { color: "#21262d" } },
          y: { ticks: { color: "#8b949e" }, grid: { color: "#21262d" } }
        }
      }
    });

    document.getElementById("compare-results").style.display = "block";
  });
}