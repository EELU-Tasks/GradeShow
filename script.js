
/*
 * Google Apps Script backend
 * Algorithm Analysis and Design - Student Grade Portal
 *
 * Google Sheet tab: Grades
 *
 * Required columns:
 * StudentID | StudentName | Quiz (1) | Assignment (1)
 *
 * Optional columns:
 * QuizMax | AssignmentMax
 *
 * Deployment:
 * Execute as: Me
 * Who has access: Anyone (if permitted by your institution)
 *
 * IMPORTANT:
 * JSONP does not authenticate students. Anyone who knows a valid
 * Student ID may be able to retrieve that student's grades.
 */

const SHEET_NAME = "Grades";
const HEADER_ROW = 1;

// Only these two assessments are returned.
const ASSESSMENTS = [
  {
    header: "Quiz (1)",
    label: "Quiz (1)",
    maxHeader: "QuizMax"
  },
  {
    header: "Assignment (1)",
    label: "Assignment (1)",
    maxHeader: "AssignmentMax"
  }
];

function doGet(e) {
  const params = e && e.parameter ? e.parameter : {};

  const studentId = String(params.studentId || "").trim();
  const callback = String(params.callback || "");

  // Validate Student ID.
  if (!studentId || studentId.length > 64) {
    return jsonOutput(
      { ok: false, error: "INVALID_ID" },
      callback
    );
  }

  try {
    // Get the spreadsheet containing this bound script.
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();

    if (!spreadsheet) {
      return jsonOutput(
        { ok: false, error: "CONFIGURATION_ERROR" },
        callback
      );
    }

    // Get the Grades worksheet.
    const sheet = spreadsheet.getSheetByName(SHEET_NAME);

    if (!sheet) {
      return jsonOutput(
        { ok: false, error: "CONFIGURATION_ERROR" },
        callback
      );
    }

    // Read all spreadsheet data.
    const values = sheet.getDataRange().getDisplayValues();

    if (values.length < HEADER_ROW + 1) {
      return jsonOutput(
        { ok: false, error: "NO_DATA" },
        callback
      );
    }

    // Read column names from the header row.
    const headers = values[HEADER_ROW - 1].map(
      header => String(header).trim()
    );

    const idIndex = headers.indexOf("StudentID");
    const nameIndex = headers.indexOf("StudentName");

    // Check required columns.
    if (idIndex === -1 || nameIndex === -1) {
      return jsonOutput(
        { ok: false, error: "CONFIGURATION_ERROR" },
        callback
      );
    }

    // Find the student by exact Student ID.
    const matches = values.slice(HEADER_ROW).filter(row =>
      String(row[idIndex]).trim() === studentId
    );

    if (matches.length === 0) {
      return jsonOutput(
        { ok: false, error: "NOT_FOUND" },
        callback
      );
    }

    // Reject duplicated Student IDs.
    if (matches.length > 1) {
      return jsonOutput(
        { ok: false, error: "DUPLICATE_ID" },
        callback
      );
    }

    const row = matches[0];

    // Retrieve a value using its column name.
    const get = header => {
      const index = headers.indexOf(header);

      if (index === -1) {
        return "";
      }

      return String(row[index] ?? "").trim();
    };

    // Convert numeric values safely.
    const numberOrNull = value => {
      if (
        value === null ||
        value === undefined ||
        String(value).trim() === ""
      ) {
        return null;
      }

      const number = Number(value);

      return Number.isFinite(number) ? number : null;
    };

    // Retrieve only Quiz (1) and Assignment (1).
    const assessments = ASSESSMENTS.map(item => {
      const rawValue = get(item.header);

      return {
        name: item.label,
        value: rawValue === "" ? null : rawValue,
        max: numberOrNull(get(item.maxHeader)),
        published: rawValue !== ""
      };
    });

    // Optional grade update timestamp.
    const updatedAt = Utilities.formatDate(
      new Date(),
      Session.getScriptTimeZone(),
      "yyyy-MM-dd HH:mm"
    );

    // Return student information and the two grades.
    return jsonOutput(
      {
        ok: true,

        student: {
          id: get("StudentID"),
          name: get("StudentName")
        },

        assessments: assessments,

        updatedAt: updatedAt
      },
      callback
    );

  } catch (error) {
    // Do not expose internal errors or spreadsheet contents.
    console.error(error);

    return jsonOutput(
      { ok: false, error: "SERVICE_ERROR" },
      callback
    );
  }
}

// Return JSON for normal requests or JSONP for the frontend.
function jsonOutput(data, callback) {
  const json = JSON.stringify(data);

  // Restrict callbacks to valid JavaScript identifiers.
  if (
    callback &&
    /^[A-Za-z_$][0-9A-Za-z_$]*$/.test(callback)
  ) {
    return ContentService
      .createTextOutput(callback + "(" + json + ");")
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }

  return ContentService
    .createTextOutput(json)
    .setMimeType(ContentService.MimeType.JSON);
}
