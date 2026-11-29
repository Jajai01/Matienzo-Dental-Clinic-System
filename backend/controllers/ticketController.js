import Ticket from '../models/tickets.js';

// ==========================================
// BREVO HTTPS EMAIL HELPER (Bypasses Render SMTP Block)
// ==========================================
const sendBrevoEmail = async ({ senderName = 'Matienzo Dental Support', to, cc, subject, html, replyTo }) => {
  const apiKey = process.env.BREVO_API_KEY ? process.env.BREVO_API_KEY.trim() : '';
  if (!apiKey) {
    throw new Error('BREVO_API_KEY is missing in Render environment variables.');
  }

  const senderEmail = (process.env.EMAIL_USER || 'matienzo.dentalclinic@gmail.com').trim();
  const cleanTo = String(to || '').trim();

  const payload = {
    sender: {
      name: senderName,
      email: senderEmail
    },
    to: [{ email: cleanTo }],
    subject,
    htmlContent: html
  };

  if (cc && String(cc).trim() && String(cc).trim().toLowerCase() !== cleanTo.toLowerCase()) {
    payload.cc = [{ email: String(cc).trim() }];
  }

  if (replyTo && String(replyTo).trim()) {
    payload.replyTo = { email: String(replyTo).trim() };
  }

  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'api-key': apiKey,
      'content-type': 'application/json'
    },
    body: JSON.stringify(payload)
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(`Brevo API Error (${response.status}): ${JSON.stringify(data)}`);
  }

  return data;
};

/**
- @desc    Create a new support ticket and send email notification via Brevo HTTPS API
- @route   POST /api/tickets
- @access  Protected (Patient)
 */
export const createTicket = async (req, res) => {
  try {
    const {
      patientId,
      patientName,
      patientEmail,
      subject,
      message
    } = req.body;

    const normalizedSubject = String(subject || '').trim();
    const normalizedMessage = String(message || '').trim();
    const normalizedPatientId = String(patientId || req.body._id || req.body.id || 'UNKNOWN').trim();
    const normalizedPatientName = String(patientName || 'Patient').trim();
    const normalizedPatientEmail = String(patientEmail || '').trim();

    if (!normalizedSubject || !normalizedMessage || !normalizedPatientEmail) {
      return res.status(400).json({
        success: false,
        message: "Subject, message, and patient email are required."
      });
    }

    console.log(`[Ticket System] Processing support ticket [${normalizedSubject}] from: ${normalizedPatientName} (${normalizedPatientEmail})`);

    // 1. Save the ticket to the MongoDB Database FIRST
    const newTicket = new Ticket({
      patientId: normalizedPatientId,
      patientName: normalizedPatientName,
      patientEmail: normalizedPatientEmail,
      subject: normalizedSubject,
      message: normalizedMessage
    });
    await newTicket.save();
    console.log(`[Ticket System] Ticket successfully saved to database with ID: ${newTicket._id}`);

    // 2. Respond immediately to the client to prevent any HTTP timeout
    res.status(201).json({
      success: true,
      message: "Ticket submitted successfully.",
      ticket: newTicket
    });

    // 3. Handle Email Dispatch Asynchronously in the Background via Brevo HTTPS API
    setImmediate(async () => {
      try {
        const developerEmail = (process.env.DEVELOPER_EMAIL || 'lucillerbnq@gmail.com').trim();
        const dentistEmail = (process.env.DENTIST_EMAIL || 'matienzo.dentalclinic@gmail.com').trim();
        const senderEmail = (process.env.EMAIL_USER || 'matienzo.dentalclinic@gmail.com').trim();

        const isTechTopic =
          normalizedSubject === 'Account Settings' ||
          normalizedSubject === 'Account Settings & Technical';

        // If dentistEmail matches senderEmail, Gmail/Brevo may suppress self-sent mail;
        // ensure delivery by routing/CC'ing so clinic tickets are never silently dropped.
        const destinationEmail = isTechTopic ? developerEmail : dentistEmail;
        const ccEmail =
          !isTechTopic && destinationEmail.toLowerCase() === senderEmail.toLowerCase()
            ? developerEmail
            : undefined;

        const emailHtml = `
          <div style="font-family: sans-serif; padding: 20px; max-width: 600px; border: 1px solid #e2e8f0; border-radius: 10px; background-color: #ffffff;">
            <h2 style="color: #0f172a; margin-top: 0;">New Support Ticket Received</h2>
            <p><strong>Patient Name:</strong> ${normalizedPatientName}</p>
            <p><strong>Patient ID:</strong> ${normalizedPatientId}</p>
            <p><strong>Contact Email:</strong> ${normalizedPatientEmail}</p>
            <p><strong>Category:</strong> ${normalizedSubject}</p>
            <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
            <p><strong>Message Details:</strong></p>
            <p style="white-space: pre-wrap; color: #334155; background: #f8fafc; padding: 15px; border-radius: 8px; line-height: 1.5;">${normalizedMessage}</p>
          </div>
        `;

        const info = await sendBrevoEmail({
          senderName: 'Matienzo Dental Support',
          to: destinationEmail,
          cc: ccEmail,
          replyTo: normalizedPatientEmail || senderEmail,
          subject: `Support Ticket [${normalizedSubject}] - from ${normalizedPatientName}`,
          html: emailHtml
        });

        console.log(`[Ticket System] Support email dispatched via Brevo to: ${destinationEmail}${ccEmail ? ` (CC: ${ccEmail})` : ''} (Message ID: ${info.messageId})`);
      } catch (emailError) {
        console.error("🚨 Background Brevo Email Dispatch Failed:", emailError.message);
      }
    });

  } catch (error) {
    console.error("🚨 Error creating support ticket:", error);
    if (!res.headersSent) {
      return res.status(500).json({
        success: false,
        message: error.message || "Failed to process your request. Please try again later."
      });
    }
  }
};