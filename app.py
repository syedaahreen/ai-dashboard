from flask import Flask, render_template, request, jsonify
import pandas as pd
import os
from dotenv import load_dotenv
from groq import Groq

load_dotenv()

app = Flask(__name__)

# Setup Groq
client = Groq(api_key=os.getenv("GROQ_API_KEY"))

# Store uploaded data globally
uploaded_df = None

# ========================
# HOME ROUTE
# ========================
@app.route("/")
def home():
    return render_template("index.html")

# ========================
# UPLOAD CSV ROUTE
# ========================
@app.route("/upload", methods=["POST"])
def upload():
    global uploaded_df

    if "file" not in request.files:
        return jsonify({"error": "No file uploaded"})

    file = request.files["file"]

    if file.filename == "":
        return jsonify({"error": "No file selected"})

    if not file.filename.endswith(".csv"):
        return jsonify({"error": "Only CSV files are supported"})

    try:
        uploaded_df = pd.read_csv(file)

        rows = len(uploaded_df)
        cols = len(uploaded_df.columns)
        missing = int(uploaded_df.isnull().sum().sum())
        numeric_cols = len(uploaded_df.select_dtypes(include="number").columns)

        preview = uploaded_df.head(10).fillna("NULL").to_dict(orient="records")

        numeric_data = uploaded_df.select_dtypes(include="number")
        numeric_labels = list(numeric_data.columns)
        numeric_averages = [
            round(float(numeric_data[col].mean()), 2)
            for col in numeric_labels
        ]

        return jsonify({
            "rows": rows,
            "cols": cols,
            "missing": missing,
            "numeric_cols": numeric_cols,
            "columns": list(uploaded_df.columns),
            "preview": preview,
            "numeric_labels": numeric_labels,
            "numeric_averages": numeric_averages
        })

    except Exception as e:
        return jsonify({"error": str(e)})

# ========================
# AI CHAT ROUTE (Groq)
# ========================
@app.route("/ask", methods=["POST"])
def ask():
    global uploaded_df

    if uploaded_df is None:
        return jsonify({"answer": "Please upload a CSV file first!"})

    data = request.get_json()
    question = data.get("question", "")

    try:
        # Give Groq info about the dataset
        summary = f"""
You are a helpful data analyst assistant.
The user has uploaded a CSV dataset with the following info:
- Total Rows: {len(uploaded_df)}
- Columns: {list(uploaded_df.columns)}
- Data types: {uploaded_df.dtypes.to_dict()}
- First 5 rows:
{uploaded_df.head(5).to_string()}
- Basic statistics:
{uploaded_df.describe().to_string()}
- Missing values per column: {uploaded_df.isnull().sum().to_dict()}

Answer the user's question clearly and concisely in 2-3 lines.
User question: {question}
        """

        response = client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=[
                {
                    "role": "user",
                    "content": summary
                }
            ]
        )

        answer = response.choices[0].message.content
        return jsonify({"answer": answer})

    except Exception as e:
        return jsonify({"answer": f"AI error: {str(e)}"})
# ========================
# DATA CLEANING ROUTES
# ========================
@app.route("/clean-info", methods=["GET"])
def clean_info():
    global uploaded_df
    if uploaded_df is None:
        return jsonify({"error": "No file uploaded"})
    
    missing = int(uploaded_df.isnull().sum().sum())
    dupes = int(uploaded_df.duplicated().sum())
    text_cols = len(uploaded_df.select_dtypes(include="object").columns)
    
    return jsonify({
        "missing": missing,
        "dupes": dupes,
        "text_cols": text_cols
    })

@app.route("/fix-missing", methods=["POST"])
def fix_missing():
    global uploaded_df
    if uploaded_df is None:
        return jsonify({"error": "No file uploaded"})
    
    numeric_cols = uploaded_df.select_dtypes(include="number").columns
    for col in numeric_cols:
        uploaded_df[col].fillna(uploaded_df[col].mean(), inplace=True)
    
    return jsonify({"message": "✅ Missing values filled with column averages!"})

@app.route("/fix-duplicates", methods=["POST"])
def fix_duplicates():
    global uploaded_df
    if uploaded_df is None:
        return jsonify({"error": "No file uploaded"})
    
    before = len(uploaded_df)
    uploaded_df = uploaded_df.drop_duplicates()
    after = len(uploaded_df)
    removed = before - after
    
    return jsonify({"message": f"✅ Removed {removed} duplicate rows! {after} rows remaining."})

@app.route("/fix-text", methods=["POST"])
def fix_text():
    global uploaded_df
    if uploaded_df is None:
        return jsonify({"error": "No file uploaded"})
    
    text_cols = uploaded_df.select_dtypes(include="object").columns
    for col in text_cols:
        uploaded_df[col] = uploaded_df[col].str.strip()
    
    return jsonify({"message": f"✅ Whitespace trimmed from {len(text_cols)} text columns!"})

    # ========================
# PDF EXPORT ROUTE
# ========================
@app.route("/export-pdf", methods=["GET"])
def export_pdf():
    global uploaded_df
    if uploaded_df is None:
        return jsonify({"error": "No file uploaded"})

    from reportlab.lib.pagesizes import letter
    from reportlab.lib import colors
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
    from reportlab.lib.units import inch
    import io
    from datetime import datetime
    from flask import send_file

    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=letter)
    styles = getSampleStyleSheet()
    story = []

    # Title style
    title_style = ParagraphStyle(
        'CustomTitle',
        parent=styles['Heading1'],
        fontSize=24,
        textColor=colors.HexColor('#1a1a2e'),
        spaceAfter=10
    )

    subtitle_style = ParagraphStyle(
        'Subtitle',
        parent=styles['Normal'],
        fontSize=11,
        textColor=colors.HexColor('#666666'),
        spaceAfter=20
    )

    heading_style = ParagraphStyle(
        'Heading',
        parent=styles['Heading2'],
        fontSize=14,
        textColor=colors.HexColor('#1a1a2e'),
        spaceAfter=8
    )

    # Title
    story.append(Paragraph("AI BI Dashboard — Data Report", title_style))
    story.append(Paragraph(
        f"Generated on {datetime.now().strftime('%B %d, %Y at %I:%M %p')}",
        subtitle_style
    ))
    story.append(Spacer(1, 0.2 * inch))

    # Dataset Overview
    story.append(Paragraph("Dataset Overview", heading_style))
    overview_data = [
        ["Metric", "Value"],
        ["Total Rows", str(len(uploaded_df))],
        ["Total Columns", str(len(uploaded_df.columns))],
        ["Numeric Columns", str(len(uploaded_df.select_dtypes(include="number").columns))],
        ["Text Columns", str(len(uploaded_df.select_dtypes(include="object").columns))],
        ["Missing Values", str(int(uploaded_df.isnull().sum().sum()))],
        ["Duplicate Rows", str(int(uploaded_df.duplicated().sum()))],
    ]

    overview_table = Table(overview_data, colWidths=[3 * inch, 3 * inch])
    overview_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#1a1a2e')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, 0), 12),
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.HexColor('#f5f5f5'), colors.white]),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#cccccc')),
        ('PADDING', (0, 0), (-1, -1), 8),
        ('FONTSIZE', (0, 1), (-1, -1), 11),
    ]))

    story.append(overview_table)
    story.append(Spacer(1, 0.3 * inch))

    # Column Names
    story.append(Paragraph("Columns in Dataset", heading_style))
    cols_text = ", ".join(uploaded_df.columns.tolist())
    story.append(Paragraph(cols_text, styles['Normal']))
    story.append(Spacer(1, 0.3 * inch))

    # Statistics
    numeric_df = uploaded_df.select_dtypes(include="number")
    if not numeric_df.empty:
        story.append(Paragraph("Numeric Column Statistics", heading_style))
        stats = numeric_df.describe().round(2)
        stat_data = [["Stat"] + list(stats.columns)]
        for idx in stats.index:
            row = [str(idx)] + [str(stats.loc[idx, col]) for col in stats.columns]
            stat_data.append(row)

        col_width = 6.5 * inch / len(stat_data[0])
        stat_table = Table(stat_data, colWidths=[col_width] * len(stat_data[0]))
        stat_table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#238636')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
            ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.HexColor('#f5f5f5'), colors.white]),
            ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#cccccc')),
            ('PADDING', (0, 0), (-1, -1), 6),
            ('FONTSIZE', (0, 0), (-1, -1), 9),
        ]))
        story.append(stat_table)
        story.append(Spacer(1, 0.3 * inch))

    # Data Preview
    story.append(Paragraph("Data Preview (First 5 Rows)", heading_style))
    preview_df = uploaded_df.head(5).fillna("NULL")
    preview_data = [list(preview_df.columns)]
    for _, row in preview_df.iterrows():
        preview_data.append([str(val) for val in row])

    col_width = 6.5 * inch / len(preview_data[0])
    preview_table = Table(preview_data, colWidths=[col_width] * len(preview_data[0]))
    preview_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#58a6ff')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.HexColor('#f5f5f5'), colors.white]),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#cccccc')),
        ('PADDING', (0, 0), (-1, -1), 6),
        ('FONTSIZE', (0, 0), (-1, -1), 9),
    ]))
    story.append(preview_table)

    # Build PDF
    doc.build(story)
    buffer.seek(0)

    return send_file(
        buffer,
        mimetype='application/pdf',
        as_attachment=True,
        download_name='dashboard_report.pdf'
    )

    # ========================
# TREND PREDICTION ROUTE
# ========================
@app.route("/predict", methods=["POST"])
def predict():
    global uploaded_df
    if uploaded_df is None:
        return jsonify({"error": "No file uploaded"})

    from sklearn.linear_model import LinearRegression
    import numpy as np

    data = request.get_json()
    col = data.get("column")

    if col not in uploaded_df.columns:
        return jsonify({"error": f"Column '{col}' not found"})

    series = uploaded_df[col].dropna().values

    if len(series) < 3:
        return jsonify({"error": "Not enough data to predict"})

    # Train model
    X = np.arange(len(series)).reshape(-1, 1)
    y = series

    model = LinearRegression()
    model.fit(X, y)

    # Predict next 5 values
    future_X = np.arange(len(series), len(series) + 5).reshape(-1, 1)
    predictions = model.predict(future_X).tolist()
    predictions = [round(p, 2) for p in predictions]

    # Actual values (last 10 for chart)
    actual = series[-10:].tolist()
    actual = [round(a, 2) for a in actual]

    return jsonify({
        "actual": actual,
        "predictions": predictions,
        "column": col
    })

    # ========================
# COMPARE 2 CSV FILES
# ========================
uploaded_df2 = None

@app.route("/upload2", methods=["POST"])
def upload2():
    global uploaded_df2

    if "file" not in request.files:
        return jsonify({"error": "No file uploaded"})

    file = request.files["file"]

    if not file.filename.endswith(".csv"):
        return jsonify({"error": "Only CSV files supported"})

    try:
        uploaded_df2 = pd.read_csv(file)

        numeric_data = uploaded_df2.select_dtypes(include="number")
        numeric_labels = list(numeric_data.columns)
        numeric_averages = [
            round(float(numeric_data[col].mean()), 2)
            for col in numeric_labels
        ]

        return jsonify({
            "rows": len(uploaded_df2),
            "cols": len(uploaded_df2.columns),
            "missing": int(uploaded_df2.isnull().sum().sum()),
            "numeric_labels": numeric_labels,
            "numeric_averages": numeric_averages
        })

    except Exception as e:
        return jsonify({"error": str(e)})

@app.route("/compare", methods=["GET"])
def compare():
    global uploaded_df, uploaded_df2

    if uploaded_df is None or uploaded_df2 is None:
        return jsonify({"error": "Please upload both files first!"})

    try:
        def get_stats(df):
            numeric = df.select_dtypes(include="number")
            return {
                "rows": len(df),
                "cols": len(df.columns),
                "missing": int(df.isnull().sum().sum()),
                "numeric_cols": len(numeric.columns),
                "numeric_labels": list(numeric.columns),
                "numeric_averages": [
                    round(float(numeric[col].mean()), 2)
                    for col in numeric.columns
                ]
            }

        stats1 = get_stats(uploaded_df)
        stats2 = get_stats(uploaded_df2)

        return jsonify({
            "file1": stats1,
            "file2": stats2
        })

    except Exception as e:
        return jsonify({"error": str(e)})
# ========================
# RUN APP
# ========================
if __name__ == "__main__":
    app.run(debug=True)