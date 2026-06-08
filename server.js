const fs = require("fs");
const http = require("http");
const path = require("path");
const tls = require("tls");

loadEnvFile(path.join(__dirname, ".env"));

const port = process.env.PORT || 3000;
const instituteEmail = process.env.INSTITUTE_EMAIL || "123@gmail.com";
const publicDir = __dirname;

const requiredApplicationFields = [
  "student_name",
  "date_of_birth",
  "gender",
  "qualification",
  "email",
  "course",
  "batch",
  "learning_mode",
  "joining_date",
  "address"
];

const mimeTypes = {
  ".html": "text/html; charset=UTF-8",
  ".css": "text/css; charset=UTF-8",
  ".js": "application/javascript; charset=UTF-8",
  ".json": "application/json; charset=UTF-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml"
};

const server = http.createServer(async (req, res) => {
  try {
    setCorsHeaders(res);

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      return res.end();
    }

    if (req.method === "POST" && req.url === "/api/apply") {
      return await handleApplication(req, res);
    }

    if (req.method === "POST" && req.url === "/api/enquiry") {
      return await handleEnquiry(req, res);
    }

    if (req.method === "GET") {
      return serveStatic(req, res);
    }

    return sendJson(res, 405, { message: "Method not allowed." });
  } catch (error) {
    console.error(error);
    return sendJson(res, 500, { message: "Server error. Please try again." });
  }
});

server.listen(port, "0.0.0.0", () => {
  console.log(`Jamuna Training Institute website running at http://localhost:${port}`);
});

async function handleApplication(req, res) {
  const body = await readJsonBody(req);
  const missingFields = getMissingFields(body, requiredApplicationFields);

  if (missingFields.length > 0) {
    return sendJson(res, 400, {
      message: `Missing required fields: ${missingFields.join(", ")}`
    });
  }

  try {
    await sendEmail({
      to: body.email,
      subject: `Course application confirmation - ${body.course}`,
      text: `Dear ${body.student_name},

Thank you for applying to Jamuna Training Institute.

Your course application has been received.

Course: ${body.course}
Preferred Batch: ${body.batch}
Learning Mode: ${body.learning_mode}
Expected Joining Date: ${body.joining_date}

Our team will review your details and contact you through email for the next admission steps.

Regards,
Jamuna Training Institute
Dindigul`
    });

    await sendEmail({
      to: instituteEmail,
      replyTo: body.email,
      subject: `New student application - ${body.course}`,
      text: formatApplicationEmail(body)
    });

    return sendJson(res, 200, {
      message: `Application received. A confirmation email has been sent to ${body.email}.`
    });
  } catch (error) {
    console.error("Application email failed:", error);
    return sendJson(res, 200, {
      emailSent: false,
      message: "Application received. Faculty validation is pending. Email confirmation is not active yet."
    });
  }
}

async function handleEnquiry(req, res) {
  const body = await readJsonBody(req);
  const { name, email, course, message } = body;

  if (!name || !email || !course) {
    return sendJson(res, 400, {
      message: "Name, email, and course are required."
    });
  }

  try {
    await sendEmail({
      to: email,
      subject: `Enquiry received - ${course}`,
      text: `Dear ${name},

Thank you for contacting Jamuna Training Institute.

We received your enquiry for ${course}. Our team will reply to this email with the course details.

Regards,
Jamuna Training Institute
Dindigul`
    });

    await sendEmail({
      to: instituteEmail,
      replyTo: email,
      subject: `New course enquiry - ${course}`,
      text: [`Name: ${name}`, `Email: ${email}`, `Course: ${course}`, `Message: ${message || "None"}`].join("\n")
    });

    return sendJson(res, 200, {
      message: `Enquiry received. A confirmation email has been sent to ${email}.`
    });
  } catch (error) {
    console.error("Enquiry email failed:", error);
    return sendJson(res, 500, {
      message: `Enquiry received, but the email could not be sent. ${error.message}`
    });
  }
}

function sendEmail({ to, subject, text, replyTo }) {
  const host = process.env.SMTP_HOST;
  const portNumber = Number(process.env.SMTP_PORT || 465);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.MAIL_FROM || user;

  if (!host || !user || !pass || !from || pass === "PASTE_GMAIL_APP_PASSWORD_HERE") {
    throw new Error("SMTP settings are incomplete. Add your Gmail App Password in the SMTP_PASS value in .env.");
  }

  return new Promise((resolve, reject) => {
    const socket = tls.connect(portNumber, host, { servername: host });
    let buffer = "";

    socket.setEncoding("utf8");
    socket.setTimeout(30000, () => {
      socket.destroy();
      reject(new Error("SMTP connection timed out."));
    });

    socket.on("error", reject);

    socket.on("data", (chunk) => {
      buffer += chunk;
    });

    socket.on("secureConnect", async () => {
      try {
        await expectCode(socket, () => buffer, (value) => (buffer = value), ["220"]);
        await smtpCommand(socket, () => buffer, (value) => (buffer = value), "EHLO localhost", ["250"]);
        await smtpCommand(
          socket,
          () => buffer,
          (value) => (buffer = value),
          `AUTH PLAIN ${Buffer.from(`\u0000${user}\u0000${pass}`).toString("base64")}`,
          ["235"]
        );
        await smtpCommand(socket, () => buffer, (value) => (buffer = value), `MAIL FROM:<${from}>`, ["250"]);
        await smtpCommand(socket, () => buffer, (value) => (buffer = value), `RCPT TO:<${to}>`, ["250", "251"]);
        await smtpCommand(socket, () => buffer, (value) => (buffer = value), "DATA", ["354"]);
        await smtpCommand(socket, () => buffer, (value) => (buffer = value), buildMessage({ from, to, replyTo, subject, text }), [
          "250"
        ]);
        socket.write("QUIT\r\n");
        socket.end();
        resolve();
      } catch (error) {
        socket.destroy();
        reject(error);
      }
    });
  });
}

function buildMessage({ from, to, replyTo, subject, text }) {
  const headers = [
    `From: Jamuna Training Institute <${sanitizeHeader(from)}>`,
    `To: ${sanitizeHeader(to)}`,
    `Subject: ${sanitizeHeader(subject)}`,
    `Date: ${new Date().toUTCString()}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8"
  ];

  if (replyTo) {
    headers.push(`Reply-To: ${sanitizeHeader(replyTo)}`);
  }

  return `${headers.join("\r\n")}\r\n\r\n${dotStuff(text)}\r\n.`;
}

function smtpCommand(socket, getBuffer, setBuffer, command, expectedCodes) {
  setBuffer("");
  socket.write(`${command}\r\n`);
  return expectCode(socket, getBuffer, setBuffer, expectedCodes);
}

function expectCode(socket, getBuffer, setBuffer, expectedCodes) {
  return new Promise((resolve, reject) => {
    const started = Date.now();

    const timer = setInterval(() => {
      const response = getBuffer();
      const lines = response.split(/\r?\n/).filter(Boolean);
      const lastLine = lines[lines.length - 1] || "";
      const code = lastLine.slice(0, 3);
      const isComplete = /^\d{3} /.test(lastLine);

      if (isComplete && expectedCodes.includes(code)) {
        clearInterval(timer);
        setBuffer("");
        resolve(response);
      } else if (isComplete) {
        clearInterval(timer);
        reject(new Error(`SMTP error: ${response.trim()}`));
      } else if (Date.now() - started > 30000) {
        clearInterval(timer);
        reject(new Error("SMTP response timed out."));
      }
    }, 50);

    socket.once("error", (error) => {
      clearInterval(timer);
      reject(error);
    });
  });
}

function serveStatic(req, res) {
  const urlPath = decodeURIComponent(req.url.split("?")[0]);
  const requestedPath = urlPath === "/" ? "/index.html" : urlPath;
  const filePath = path.join(publicDir, requestedPath);
  const normalizedPath = path.normalize(filePath);

  if (!normalizedPath.startsWith(publicDir)) {
    return sendText(res, 403, "Forbidden");
  }

  fs.readFile(normalizedPath, (error, content) => {
    if (error) {
      fs.readFile(path.join(publicDir, "index.html"), (fallbackError, fallbackContent) => {
        if (fallbackError) {
          return sendText(res, 404, "Not found");
        }

        res.writeHead(200, { "Content-Type": "text/html; charset=UTF-8" });
        res.end(fallbackContent);
      });
      return;
    }

    const extension = path.extname(normalizedPath).toLowerCase();
    res.writeHead(200, { "Content-Type": mimeTypes[extension] || "application/octet-stream" });
    res.end(content);
  });
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";

    req.on("data", (chunk) => {
      body += chunk;

      if (body.length > 100000) {
        req.destroy();
        reject(new Error("Request body is too large."));
      }
    });

    req.on("end", () => {
      try {
        resolve(JSON.parse(body || "{}"));
      } catch (error) {
        reject(new Error("Invalid JSON body."));
      }
    });

    req.on("error", reject);
  });
}

function loadEnvFile(envPath) {
  if (!fs.existsSync(envPath)) {
    return;
  }

  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);

  lines.forEach((line) => {
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith("#")) {
      return;
    }

    const equalIndex = trimmed.indexOf("=");

    if (equalIndex === -1) {
      return;
    }

    const key = trimmed.slice(0, equalIndex).trim();
    const value = trimmed.slice(equalIndex + 1).trim().replace(/^["']|["']$/g, "");
    process.env[key] = process.env[key] || value;
  });
}

function getMissingFields(body, fields) {
  return fields.filter((field) => !String(body[field] || "").trim());
}

function formatApplicationEmail(data) {
  return [
    `Student Name: ${data.student_name}`,
    `Date of Birth: ${data.date_of_birth}`,
    `Gender: ${data.gender}`,
    `Qualification: ${data.qualification}`,
    `Email: ${data.email}`,
    `Course: ${data.course}`,
    `Preferred Batch: ${data.batch}`,
    `Learning Mode: ${data.learning_mode}`,
    `Expected Joining Date: ${data.joining_date}`,
    `Address: ${data.address}`,
    `Notes: ${data.notes || "None"}`
  ].join("\n");
}

function dotStuff(text) {
  return String(text).replace(/\r?\n/g, "\r\n").replace(/^\./gm, "..");
}

function sanitizeHeader(value) {
  return String(value).replace(/[\r\n]/g, " ").trim();
}

function sendJson(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=UTF-8" });
  res.end(JSON.stringify(data));
}

function sendText(res, status, text) {
  res.writeHead(status, { "Content-Type": "text/plain; charset=UTF-8" });
  res.end(text);
}

function setCorsHeaders(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
}
