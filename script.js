
/*
 * Student Grade Lookup Portal
 * Displays Quiz (1) and Assignment (1).
 *
 * Uses JSONP to avoid common Apps Script CORS/redirect issues.
 *
 * IMPORTANT:
 * - The Google Apps Script Web App must return both assessments.
 * - Student-ID-only lookup does not authenticate students.
 * - JSONP should only be used for public, non-sensitive data.
 */

const API_URL =
  "https://script.google.com/macros/s/AKfycbxRs4cR4u4tMAMCgHn0PyetFNNsHBJGubf8Vu8IdwJAQe_4YhiNaqSUUFX2V2qzdBBy/exec";

// HTML elements
const form = document.getElementById("lookup-form");
const studentIdInput = document.getElementById("student-id");
const showButton = document.getElementById("show-button");
const statusBox = document.getElementById("status");
const resultsBox = document.getElementById("results");

// Assessments to display
const REQUIRED_ASSESSMENTS = [
  {
    label: "Quiz (1)",
    keywords: ["quiz (1)", "quiz 1"]
  },
  {
    label: "Assignment (1)",
    keywords: ["assignment (1)", "assignment 1"]
  }
];

// Handle form submission
form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const studentId = studentIdInput.value.trim();

  resultsBox.hidden = true;
  resultsBox.replaceChildren();

  if (!studentId) {
    showStatus("Please enter your Student ID.", "error");
    studentIdInput.focus();
    return;
  }

  if (!API_URL || API_URL.startsWith("PASTE_")) {
    showStatus(
      "The grade service has not been configured. Please contact the course administrator.",
      "error"
    );
    return;
  }

  showButton.disabled = true;
  showButton.textContent = "Searching...";

  showStatus("Retrieving your published grades...", "info");

  try {
    const url = new URL(API_URL);

    url.searchParams.set("studentId", studentId);

    const payload = await lookupWithJsonp(url);

    if (!payload || payload.ok !== true) {
      handleApiError(payload);
      return;
    }

    renderResults(
      payload.student || {},
      Array.isArray(payload.assessments)
        ? payload.assessments
        : [],
      payload.updatedAt || ""
    );

    statusBox.hidden = true;
    resultsBox.hidden = false;

  } catch (error) {
    console.error("Grade lookup failed:", error);

    showStatus(
      "Unable to retrieve grades right now. Check the Apps Script deployment URL, permissions, and internet connection.",
      "error"
    );

  } finally {
    showButton.disabled = false;
    showButton.textContent = "Show Grades";
  }
});

// Display API errors
function handleApiError(payload) {
  if (payload && payload.error === "NOT_FOUND") {
    showStatus(
      "No records found for this Student ID. Check your ID and try again.",
      "error"
    );

  } else if (payload && payload.error === "DUPLICATE_ID") {
    showStatus(
      "Multiple records use this Student ID. Please contact the course administrator.",
      "error"
    );

  } else if (payload && payload.error === "INVALID_ID") {
    showStatus(
      "Please enter a valid Student ID.",
      "error"
    );

  } else {
    showStatus(
      "The grade service could not complete the request. Please try again later.",
      "error"
    );
  }
}

// JSONP request
function lookupWithJsonp(url) {
  return new Promise((resolve, reject) => {
    const callbackName =
      "gradeLookup_" +
      Date.now() +
      "_" +
      Math.random().toString(36).slice(2);

    const script = document.createElement("script");

    let timeoutId = null;
    let settled = false;

    const cleanup = () => {
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
      }

      try {
        delete window[callbackName];
      } catch (_) {
        window[callbackName] = undefined;
      }

      script.onerror = null;
      script.remove();
    };

    window[callbackName] = (data) => {
      if (settled) return;

      settled = true;
      cleanup();
      resolve(data);
    };

    url.searchParams.set("callback", callbackName);

    // Avoid stale cached responses after grade updates.
    url.searchParams.set("_", String(Date.now()));

    script.async = true;
    script.src = url.toString();

    script.onerror = () => {
      if (settled) return;

      settled = true;
      cleanup();

      reject(
        new Error("The grade service script could not be loaded.")
      );
    };

    timeoutId = window.setTimeout(() => {
      if (settled) return;

      settled = true;
      cleanup();

      reject(
        new Error("The grade service request timed out.")
      );
    }, 20000);

    document.head.appendChild(script);
  });
}

// Display status messages
function showStatus(message, type) {
  statusBox.textContent = message;
  statusBox.className = `status ${type}`;
  statusBox.hidden = false;
}

// Safely create an HTML element containing text
function addTextElement(parent, tag, className, text) {
  const element = document.createElement(tag);

  if (className) {
    element.className = className;
  }

  element.textContent =
    text === null || text === undefined
      ? ""
      : String(text);

  parent.appendChild(element);

  return element;
}

// Render the student's grades
function renderResults(student, assessments, updatedAt) {
  resultsBox.replaceChildren();

  // Student information
  const head = document.createElement("div");
  head.className = "results-head";

  const identity = document.createElement("div");

  addTextElement(
    identity,
    "h2",
    "",
    "Your Grades"
  );

  addTextElement(
    identity,
    "p",
    "student-meta",
    `${student.name || "Student"} · ID: ${student.id || ""}`
  );

  head.appendChild(identity);

  addTextElement(
    head,
    "span",
    "badge",
    "Record found"
  );

  resultsBox.appendChild(head);

  // Grades table container
  const wrap = document.createElement("div");
  wrap.className = "grade-table-wrap";

  const table = document.createElement("table");

  // Table header
  const thead = document.createElement("thead");
  const headerRow = document.createElement("tr");

  addTextElement(headerRow, "th", "", "Assessment");
  addTextElement(headerRow, "th", "", "Grade");

  thead.appendChild(headerRow);
  table.appendChild(thead);

  // Table body
  const tbody = document.createElement("tbody");

  REQUIRED_ASSESSMENTS.forEach((required) => {
    const row = document.createElement("tr");

    addTextElement(
      row,
      "td",
      "",
      required.label
    );

    // Find the matching assessment
    const item = assessments.find((assessment) => {
      const name = String(assessment.name || "")
        .trim()
        .toLowerCase();

      return required.keywords.some(
        keyword => name === keyword
      );
    });

    let gradeText = "Not found";

    if (item) {
      const isMissing =
        item.published === false ||
        item.value === null ||
        item.value === undefined ||
        item.value === "";

      if (isMissing) {
        gradeText = "Not published";

      } else if (
        item.max !== null &&
        item.max !== undefined &&
        item.max !== ""
      ) {
        gradeText = `${item.value} / ${item.max}`;

      } else {
        gradeText = String(item.value);
      }
    }

    addTextElement(
      row,
      "td",
      "",
      gradeText
    );

    tbody.appendChild(row);
  });

  table.appendChild(tbody);
  wrap.appendChild(table);

  resultsBox.appendChild(wrap);

  // Last grade update information
  if (updatedAt) {
    addTextElement(
      resultsBox,
      "p",
      "updated",
      `Grade data updated: ${updatedAt}`
    );
  }

  // Print report button
  const printButton = document.createElement("button");

  printButton.type = "button";
  printButton.textContent = "Print Grade Report";
  printButton.style.marginTop = "18px";

  printButton.addEventListener("click", () => {
    window.print();
  });

  resultsBox.appendChild(printButton);
}
