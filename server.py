import json
import mimetypes
import os
import smtplib
from email.message import EmailMessage
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


BASE_DIR = Path(__file__).resolve().parent
ENV_PATH = BASE_DIR / ".env"
PORT = int(os.environ.get("PORT", "3000"))

APPLICATION_FIELDS = [
    "student_name",
    "date_of_birth",
    "gender",
    "qualification",
    "email",
    "course",
    "batch",
    "learning_mode",
    "joining_date",
    "address",
]


def load_env():
    if not ENV_PATH.exists():
        return

    for line in ENV_PATH.read_text(encoding="utf-8").splitlines():
        text = line.strip()
        if not text or text.startswith("#") or "=" not in text:
            continue

        key, value = text.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip("'\""))


load_env()


def get_setting(name, default=""):
    return os.environ.get(name, default)


INSTITUTE_EMAIL = get_setting("INSTITUTE_EMAIL", "123@gmail.com")


class WebsiteHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(BASE_DIR), **kwargs)

    def end_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(204)
        self.end_headers()

    def do_GET(self):
        if self.path == "/":
            self.path = "/index.html"
        return super().do_GET()

    def do_POST(self):
        try:
            if self.path == "/api/apply":
                return self.handle_application()
            if self.path == "/api/enquiry":
                return self.handle_enquiry()

            return self.send_json(404, {"message": "API route not found."})
        except Exception as error:
            print(f"Server error: {error}")
            return self.send_json(500, {"message": "Server error. Please try again."})

    def guess_type(self, path):
        if path.endswith(".js"):
            return "application/javascript; charset=UTF-8"
        if path.endswith(".css"):
            return "text/css; charset=UTF-8"
        if path.endswith(".html"):
            return "text/html; charset=UTF-8"
        return mimetypes.guess_type(path)[0] or "application/octet-stream"

    def handle_application(self):
        data = self.read_json()
        missing = [field for field in APPLICATION_FIELDS if not str(data.get(field, "")).strip()]

        if missing:
            return self.send_json(
                400,
                {"message": f"Missing required fields: {', '.join(missing)}"},
            )

        try:
            send_email(
                to_email=data["email"],
                subject=f"Course application confirmation - {data['course']}",
                body=f"""Dear {data['student_name']},

Thank you for applying to Jamuna Training Institute.

Your course application has been received.

Course: {data['course']}
Preferred Batch: {data['batch']}
Learning Mode: {data['learning_mode']}
Expected Joining Date: {data['joining_date']}

Faculty validation is required before payment. Our team will review your details and contact you through email for the next admission steps.

Regards,
Jamuna Training Institute
Dindigul""",
            )

            send_email(
                to_email=INSTITUTE_EMAIL,
                subject=f"New student application - {data['course']}",
                body=format_application(data),
                reply_to=data["email"],
            )

            return self.send_json(
                200,
                {
                    "message": f"Application received. A confirmation email has been sent to {data['email']}."
                },
            )
        except Exception as error:
            print(f"Application email failed: {error}")
            return self.send_json(
                200,
                {
                    "emailSent": False,
                    "message": "Application received. Faculty validation is pending. Email confirmation is not active yet.",
                },
            )

    def handle_enquiry(self):
        data = self.read_json()
        name = data.get("name", "").strip()
        email = data.get("email", "").strip()
        course = data.get("course", "").strip()
        message = data.get("message", "").strip() or "None"

        if not name or not email or not course:
            return self.send_json(400, {"message": "Name, email, and course are required."})

        try:
            send_email(
                to_email=email,
                subject=f"Enquiry received - {course}",
                body=f"""Dear {name},

Thank you for contacting Jamuna Training Institute.

We received your enquiry for {course}. Our faculty team will validate your details and reply to this email with the course guidance.

Regards,
Jamuna Training Institute
Dindigul""",
            )

            send_email(
                to_email=INSTITUTE_EMAIL,
                subject=f"New course enquiry - {course}",
                body="\n".join(
                    [
                        f"Name: {name}",
                        f"Email: {email}",
                        f"Course: {course}",
                        f"Message: {message}",
                    ]
                ),
                reply_to=email,
            )

            return self.send_json(
                200,
                {"message": f"Enquiry received. A confirmation email has been sent to {email}."},
            )
        except Exception as error:
            print(f"Enquiry email failed: {error}")
            return self.send_json(
                500,
                {"message": f"Enquiry received, but the email could not be sent. {error}"},
            )

    def read_json(self):
        length = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(length).decode("utf-8") if length else "{}"
        return json.loads(body or "{}")

    def send_json(self, status, data):
        content = json.dumps(data).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=UTF-8")
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)


def send_email(to_email, subject, body, reply_to=None):
    smtp_host = get_setting("SMTP_HOST")
    smtp_port = int(get_setting("SMTP_PORT", "465"))
    smtp_user = get_setting("SMTP_USER")
    smtp_pass = get_setting("SMTP_PASS")
    mail_from = get_setting("MAIL_FROM", smtp_user)

    if not smtp_host or not smtp_user or not smtp_pass or smtp_pass == "PASTE_GMAIL_APP_PASSWORD_HERE":
        raise ValueError("Add your Gmail App Password in SMTP_PASS inside the .env file.")

    message = EmailMessage()
    message["From"] = f"Jamuna Training Institute <{mail_from}>"
    message["To"] = to_email
    message["Subject"] = subject
    if reply_to:
        message["Reply-To"] = reply_to
    message.set_content(body)

    if smtp_port == 465:
        with smtplib.SMTP_SSL(smtp_host, smtp_port, timeout=30) as smtp:
            smtp.login(smtp_user, smtp_pass)
            smtp.send_message(message)
    else:
        with smtplib.SMTP(smtp_host, smtp_port, timeout=30) as smtp:
            smtp.starttls()
            smtp.login(smtp_user, smtp_pass)
            smtp.send_message(message)


def format_application(data):
    return "\n".join(
        [
            f"Student Name: {data.get('student_name', '')}",
            f"Date of Birth: {data.get('date_of_birth', '')}",
            f"Gender: {data.get('gender', '')}",
            f"Qualification: {data.get('qualification', '')}",
            f"Email: {data.get('email', '')}",
            f"Course: {data.get('course', '')}",
            f"Preferred Batch: {data.get('batch', '')}",
            f"Learning Mode: {data.get('learning_mode', '')}",
            f"Expected Joining Date: {data.get('joining_date', '')}",
            f"Address: {data.get('address', '')}",
            f"Notes: {data.get('notes', '') or 'None'}",
        ]
    )


if __name__ == "__main__":
    server = ThreadingHTTPServer(("localhost", PORT), WebsiteHandler)
    print(f"Jamuna Training Institute Python backend running at http://localhost:{PORT}")
    server.serve_forever()
