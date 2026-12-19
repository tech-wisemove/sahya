/**
 * SAHYA Contact Enquiry — Google Apps Script
 *
 * Deploy as a Web App, then paste the /exec URL into js/config.js (scriptUrl).
 *
 * Setup:
 * 1. Create or open the Google Spreadsheet that will store enquiries.
 * 2. Copy this file's contents into an Apps Script project (Extensions → Apps Script,
 *    or a standalone script bound to / linked with the spreadsheet).
 * 3. Set SPREADSHEET_ID below to that spreadsheet's ID (from the Sheet URL).
 * 4. Deploy → New deployment → Web app
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 5. Copy the Web App URL ending in /exec into js/config.js.
 */

var SPREADSHEET_ID = "REPLACE_WITH_YOUR_SPREADSHEET_ID";
var SHEET_NAME = "Enquiries";
var HEADERS = [
  "Timestamp",
  "Name",
  "Email",
  "Phone",
  "Arrival",
  "Guests",
  "Message"
];

/**
 * Handle enquiry POST from the SAHYA contact form.
 * Body is JSON sent as text/plain from the frontend.
 */
function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse_({
        result: "error",
        error: "Missing request body"
      });
    }

    var data;
    try {
      data = JSON.parse(e.postData.contents);
    } catch (parseError) {
      return jsonResponse_({
        result: "error",
        error: "Invalid JSON payload"
      });
    }

    var name = normalize_(data.name);
    var email = normalize_(data.email);
    var phone = normalize_(data.phone);
    var arrival = normalize_(data.arrival);
    var guests = normalize_(data.guests);
    var message = normalize_(data.message);

    if (!name || !email || !phone) {
      return jsonResponse_({
        result: "error",
        error: "Name, email, and phone are required"
      });
    }

    if (!isValidEmail_(email)) {
      return jsonResponse_({
        result: "error",
        error: "Invalid email address"
      });
    }

    if (!isValidPhone_(phone)) {
      return jsonResponse_({
        result: "error",
        error: "Invalid phone number"
      });
    }

    if (!SPREADSHEET_ID || SPREADSHEET_ID.indexOf("REPLACE_WITH_") === 0) {
      return jsonResponse_({
        result: "error",
        error: "Spreadsheet ID is not configured"
      });
    }

    var sheet = getOrCreateEnquiriesSheet_();
    var timestamp = new Date();

    sheet.appendRow([
      timestamp,
      name,
      email,
      phone,
      arrival,
      guests,
      message
    ]);

    return jsonResponse_({
      result: "success"
    });
  } catch (error) {
    return jsonResponse_({
      result: "error",
      error: error && error.message ? error.message : "Unexpected server error"
    });
  }
}

/**
 * Optional: quick health check in the browser when opening the Web App URL.
 */
function doGet() {
  return jsonResponse_({
    result: "ok",
    service: "SAHYA enquiry endpoint"
  });
}

function getOrCreateEnquiriesSheet_() {
  var spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
  var sheet = spreadsheet.getSheetByName(SHEET_NAME);

  if (!sheet) {
    sheet = spreadsheet.insertSheet(SHEET_NAME);
    sheet.appendRow(HEADERS);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight("bold");
    sheet.setFrozenRows(1);
    return sheet;
  }

  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight("bold");
    sheet.setFrozenRows(1);
  }

  return sheet;
}

function normalize_(value) {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

function isValidEmail_(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidPhone_(phone) {
  return /^[0-9+\-\s()]{7,20}$/.test(phone);
}

function jsonResponse_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}
