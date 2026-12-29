// Contact form endpoint (Vercel function). Sends FAQ page messages to the
// InnovBorders inbox through Gmail. The password is never stored in this repo:
// set GMAIL_APP_PASSWORD in Vercel > Project > Settings > Environment Variables.
const nodemailer = require("nodemailer");

const SENDER = "innovborders@gmail.com";
const RECIPIENT = "contact@innovborders.com";
const LIMITS = { name: 100, email: 200, phone: 40, subject: 150, message: 5000 };
const EMAIL = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]+$/;

// Basic limit per visitor. Held in memory, so it resets when the function restarts.
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 5;
const recent = new Map();

function tooMany(ip) {
  const now = Date.now();
  if (recent.size > 1000) recent.clear();
  const times = (recent.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  times.push(now);
  recent.set(ip, times);
  return times.length > MAX_PER_WINDOW;
}

function sameSite(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.host;
  } catch {
    return false;
  }
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const reply = (status, success, message) => res.status(status).json({ success, message });

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return reply(405, false, "Method not allowed.");
  }
  if (!sameSite(req)) return reply(403, false, "Request not allowed.");

  const body = req.body && typeof req.body === "object" ? req.body : {};
  // Hidden field that people never see. Bots that fill it are ignored quietly.
  if (body._honey) return reply(200, true, "Thank you.");

  const data = {};
  for (const [field, max] of Object.entries(LIMITS)) {
    let value = typeof body[field] === "string" ? body[field].trim() : "";
    if (field !== "message") value = value.replace(/[\r\n\t]+/g, " ");
    if (value.length > max) return reply(400, false, `Your ${field} is too long.`);
    data[field] = value;
  }
  if (!data.name || !data.message || !data.subject || !EMAIL.test(data.email)) {
    return reply(400, false, "Please fill in your name, a valid email address, a subject and a message.");
  }

  const ip = String(req.headers["x-forwarded-for"] || "unknown").split(",")[0].trim();
  if (tooMany(ip)) return reply(429, false, "Too many messages. Please try again in a few minutes.");

  const password = process.env.GMAIL_APP_PASSWORD;
  if (!password) {
    console.error("GMAIL_APP_PASSWORD is not set.");
    return reply(503, false, "The form is not available right now.");
  }

  try {
    const transport = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: { user: SENDER, pass: password.replace(/\s+/g, "") },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 8000,
    });
    await transport.sendMail({
      from: { name: "InnovBorders website", address: SENDER },
      to: RECIPIENT,
      replyTo: { name: data.name, address: data.email },
      subject: `Website message: ${data.subject}`,
      text: [
        `Name: ${data.name}`,
        `Email: ${data.email}`,
        `Phone: ${data.phone || "Not given"}`,
        `Subject: ${data.subject}`,
        "",
        data.message,
        "",
        "Sent from the contact form on www.innovborders.com/faq",
      ].join("\n"),
    });
    return reply(200, true, "Thank you.");
  } catch (error) {
    console.error("Contact form email failed:", error.code || "", error.responseCode || "");
    return reply(502, false, "Your message could not be sent.");
  }
};
