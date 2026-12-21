/**
 * SAHYA Enquiry → Google Sheet + email notification
 *
 * The website saves each enquiry to Firestore, then POSTs the same data here.
 * This script appends it as a row in the "Enquiries" sheet and emails
 * NOTIFY_EMAIL so new enquiries are seen straight away.
 *
 * Setup (one time):
 * 1. Create a Google Sheet (e.g. "SAHYA Enquiries").
 * 2. In the Sheet: Extensions → Apps Script. Replace the editor contents with
 *    this file and save.
 * 3. Deploy → New deployment → type "Web app"
 *      - Execute as: Me
 *      - Who has access: Anyone
 *    Approve the permissions (Sheets + send email as you).
 * 4. Copy the Web app URL (ends in /exec) into SHEET_WEBHOOK_URL in
 *    js/enquiry.js.
 *
 * After editing this script later: Deploy → Manage deployments → Edit →
 * Version "New version" → Deploy (the /exec URL stays the same).
 */

var NOTIFY_EMAIL = "maria.wisemove@gmail.com";
var SHEET_NAME = "Enquiries";
var HEADERS = ["Received", "Name", "Email", "Contact Number", "Arrival", "Guests", "Message"];

var MAX_LEN = { name: 200, email: 320, phone: 20, arrival: 10, guests: 3, message: 5000 };

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) return json_({ result: "error", error: "Missing body" });

    var data = JSON.parse(e.postData.contents);

    var enquiry = {
      name: clean_(data.name, MAX_LEN.name),
      email: clean_(data.email, MAX_LEN.email),
      phone: clean_(data.contactNumber, MAX_LEN.phone),
      arrival: clean_(data.arrival, MAX_LEN.arrival),
      guests: clean_(data.guests, MAX_LEN.guests),
      message: clean_(data.message, MAX_LEN.message)
    };

    if (!enquiry.name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(enquiry.email) ||
        !/^[0-9+\-\s()]{7,20}$/.test(enquiry.phone)) {
      return json_({ result: "error", error: "Invalid enquiry" });
    }

    var received = new Date();

    var lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      getSheet_().appendRow([
        received,
        safeCell_(enquiry.name),
        safeCell_(enquiry.email),
        safeCell_(enquiry.phone),
        safeCell_(enquiry.arrival),
        safeCell_(enquiry.guests),
        safeCell_(enquiry.message)
      ]);
    } finally {
      lock.releaseLock();
    }

    sendNotification_(enquiry, received);

    return json_({ result: "success" });
  } catch (err) {
    console.error(err);
    return json_({ result: "error", error: String(err && err.message || err) });
  }
}

function doGet() {
  return json_({ result: "ok", service: "SAHYA enquiry endpoint" });
}

function sendNotification_(enq, received) {
  var when = Utilities.formatDate(received, "Asia/Kolkata", "dd MMM yyyy, hh:mm a");
  var rows = [
    ["Name", enq.name],
    ["Email", enq.email],
    ["Contact Number", enq.phone],
    ["Arrival", enq.arrival || "—"],
    ["Guests", enq.guests || "—"],
    ["Message", enq.message || "—"],
    ["Received", when + " IST"]
  ];

  var text = "New enquiry from the SAHYA website\n\n" +
    rows.map(function (r) { return r[0] + ": " + r[1]; }).join("\n") +
    "\n\nSheet: " + SpreadsheetApp.getActiveSpreadsheet().getUrl();

  var html = '<p style="font-family:Arial,sans-serif">New enquiry from the SAHYA website</p>' +
    '<table style="font-family:Arial,sans-serif;border-collapse:collapse">' +
    rows.map(function (r) {
      return '<tr><td style="padding:6px 12px;border:1px solid #ddd;font-weight:bold;vertical-align:top">' +
        esc_(r[0]) + '</td><td style="padding:6px 12px;border:1px solid #ddd;white-space:pre-wrap">' +
        esc_(r[1]) + '</td></tr>';
    }).join("") +
    '</table><p style="font-family:Arial,sans-serif"><a href="' +
    esc_(SpreadsheetApp.getActiveSpreadsheet().getUrl()) + '">Open enquiries sheet</a></p>';

  MailApp.sendEmail({
    to: NOTIFY_EMAIL,
    subject: "New SAHYA enquiry — " + enq.name,
    body: text,
    htmlBody: html,
    replyTo: enq.email,
    name: "SAHYA Website"
  });
}

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight("bold");
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function clean_(value, max) {
  if (value === null || value === undefined) return "";
  return String(value).trim().slice(0, max);
}

// Stop guest input from being read as a spreadsheet formula.
function safeCell_(value) {
  return /^[=+\-@]/.test(value) ? "'" + value : value;
}

function esc_(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function json_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(ContentService.MimeType.JSON);
}
