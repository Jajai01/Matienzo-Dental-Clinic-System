import Counter from '../models/counter.js';
import User from '../models/user.js';
import MedicalRecord from '../models/MedicalData.js';
import sendWelcomeEmail from '../utils/sendWelcomeEmail.js';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';

// ==========================================
// BREVO HTTPS EMAIL HELPER (Bypasses Render SMTP Block)
// ==========================================
const sendBrevoEmail = async ({ to, subject, html }) => {
  const apiKey = process.env.BREVO_API_KEY ? process.env.BREVO_API_KEY.trim() : '';
  if (!apiKey) {
    throw new Error('BREVO_API_KEY is missing in Render environment variables.');
  }

  const senderEmail = process.env.EMAIL_USER || 'matienzo.dentalclinic@gmail.com';

  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'api-key': apiKey,
      'content-type': 'application/json'
    },
    body: JSON.stringify({
      sender: {
        name: 'Matienzo Dental Clinic',
        email: senderEmail
      },
      to: [{ email: to }],
      subject,
      htmlContent: html
    })
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(`Brevo API Error (${response.status}): ${JSON.stringify(data)}`);
  }

  return data;
};

// Helper: Generate sequential 4-digit ID (0001, 0002, ...)
const getNextPatientId = async () => {
  const counterDoc = await Counter.findOneAndUpdate(
    { id: 'patientId' },
    { $inc: { seq: 1 } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  const nextNumber = counterDoc?.seq || 1;
  return String(nextNumber).padStart(4, '0');
};

// ==========================================
// 📝 REGISTER USER
// ==========================================
export const registerUser = async (req, res) => {
  try {
    // 1. Extract ALL fields sent by the frontend registration form
    const {
      firstName,
      middleName,
      lastName,
      email,
      password,
      contactNumber,
      phone, // Fallback in case frontend sends 'phone'
      birthdate,
      gender,
      sex, // Fallback in case frontend sends 'sex'
      address,
      age,
      weight,
      patientStatus,
      medicalConditions,
      allergies,
      medications,
      emergencyName,
      emergencyRelationship,
      emergencyContact,
      role
    } = req.body;

    if (!email || !password || !firstName || !lastName) {
      return res.status(400).json({
        success: false,
        message: 'First name, last name, email, and password are required.'
      });
    }

    const normalizedEmail = email.toLowerCase().trim();

    // 2. Check if user already exists
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'An account with this email already exists.'
      });
    }

    // 3. Hash password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // 4. Generate sequential 4-digit patientId (e.g., 0001)
    const patientId = await getNextPatientId();
    const fullName = [firstName, middleName, lastName].filter(Boolean).join(' ').trim();

    // 5. Pass all schema fields into new User()
    const newUser = new User({
      firstName: firstName.trim(),
      middleName: middleName ? middleName.trim() : 'N/A',
      lastName: lastName.trim(),
      fullName,
      email: normalizedEmail,
      password: hashedPassword,
      contactNumber: contactNumber || phone || '',
      birthdate,
      gender: gender || sex,
      address: address || '',
      age: age || null,
      weight: weight !== '' && weight !== undefined ? Number(weight) : null,
      patientStatus: patientStatus || 'new',
      medicalConditions: Array.isArray(medicalConditions) ? medicalConditions : [],
      allergies: allergies || '',
      medications: medications || '',
      emergencyName: emergencyName || '',
      emergencyRelationship: emergencyRelationship || '',
      emergencyContact: emergencyContact || '',
      role: role || 'patient',
      patientId
    });

    const savedUser = await newUser.save();

    // 6. Auto-create linked MedicalRecord
    try {
      await MedicalRecord.create({
        patientId: savedUser.patientId || savedUser._id,
        patientName: `${savedUser.firstName} ${savedUser.lastName}`.trim(),
        medicalConditions: Array.isArray(medicalConditions) ? medicalConditions : [],
        allergies: allergies || '',
        medications: medications || '',
        history: [],
        prescriptions: [],
        photos: []
      });
    } catch (medErr) {
      console.error('Warning: Failed to auto-create medical record:', medErr.message);
    }

    return res.status(201).json({
      success: true,
      message: 'Account registered successfully!',
      patientId: savedUser.patientId,
      user: {
        id: savedUser._id,
        firstName: savedUser.firstName,
        middleName: savedUser.middleName,
        lastName: savedUser.lastName,
        fullName: `${savedUser.firstName} ${savedUser.lastName}`.trim(),
        email: savedUser.email,
        patientId: savedUser.patientId,
        patientStatus: savedUser.patientStatus,
        role: savedUser.role
      }
    });
  } catch (error) {
    console.error('🚨 Registration Error:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Server error during registration.'
    });
  }
};

// ==========================================
// 🔑 UNIFIED LOGIN FUNCTION (Handles both Admin & Patient)
// ==========================================
export const loginUser = async (req, res) => {
  const { email, password } = req.body;

  try {
    // 1. Validate inputs exist FIRST
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required.' });
    }

    if (!email.includes('@')) {
      return res.status(400).json({ message: 'Invalid email format.' });
    }

    // 2. Check if credentials belong to the Admin via environmental variables
    if (email === process.env.ADMIN_EMAIL && password === process.env.ADMIN_PASSWORD) {
      const token = jwt.sign(
        { role: 'admin', email: process.env.ADMIN_EMAIL },
        process.env.JWT_SECRET || 'fallback_secret_key',
        { expiresIn: '24h' }
      );

      return res.status(200).json({
        success: true,
        message: 'Admin login successful.',
        role: 'admin',
        token,
        user: {
          email: process.env.ADMIN_EMAIL,
          role: 'admin',
          firstName: 'System',
          lastName: 'Administrator'
        }
      });
    }

    // 3. If not admin, check for a regular Patient account in the database
    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) {
      console.log(`Login failure: Account matching ${email} does not exist.`);
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    // 4. Securely compare the hashed password using bcrypt
    const isPasswordMatch = await bcrypt.compare(password, user.password);
    if (!isPasswordMatch) {
      return res.status(401).json({ message: 'Password does not match with email.' });
    }

    // Update status to online upon successful password match
    await User.findByIdAndUpdate(user._id, { isOnline: true });

    // 5. Generate a JWT token for session management
    const token = jwt.sign(
      { userId: user._id, patientId: user.patientId, role: 'patient' },
      process.env.JWT_SECRET || 'fallback_secret_key',
      { expiresIn: '1d' }
    );

    // 6. Respond with success, role, token, and non-sensitive user data
    return res.status(200).json({
      success: true,
      message: 'Login successful.',
      role: 'patient',
      token,
      user: {
        id: user._id,
        patientId: user.patientId,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        app_version: process.env.APP_VERSION || '0.1',
        emergencyName: user.emergencyName,
        emergencyContact: user.emergencyContact,
        emergencyRelationship: user.emergencyRelationship
      }
    });
  } catch (error) {
    console.log('Login Error:', error);
    return res.status(500).json({ message: 'Server error during login.' });
  }
};

export const adminAuth = async (req, res) => {
  return loginUser(req, res);
};

export const getPatientProfile = async (req, res) => {
  try {
    const { patientId } = req.params;
    const user = await User.findOne({ patientId }).select('-password');

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.status(200).json({ success: true, user });
  } catch (error) {
    console.log('Profile fetch error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

export const logoutUser = async (req, res) => {
  try {
    const { userId } = req.body;
    if (userId) {
      await User.findByIdAndUpdate(userId, { isOnline: false });
    }
    res.status(200).json({ success: true, message: 'Logged out' });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};

export const updateOnlineStatus = async (req, res) => {
  try {
    const { patientId } = req.params;
    const { isOnline } = req.body;

    await User.findOneAndUpdate({ patientId }, { isOnline });
    res.status(200).json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false });
  }
};

// ==========================================
// 🔑 PASSWORD RESET FUNCTIONS (Converted to Brevo HTTPS API)
// ==========================================

export const forgotPassword = async (req, res) => {
  try {
    const user = await User.findOne({ email: req.body.email });
    if (!user) {
      // Return 200 even if user not found to prevent email enumeration
      return res.status(200).json({
        success: true,
        message: 'If an account with that email exists, a reset link has been sent.'
      });
    }

    // Generate a secure random reset token
    const resetToken = crypto.randomBytes(32).toString('hex');

    // Hash token and set it to user document alongside an expiration (30 minutes)
    user.resetPasswordToken = crypto.createHash('sha256').update(resetToken).digest('hex');
    user.resetPasswordExpire = Date.now() + 30 * 60 * 1000;
    await user.save();

    // Point reset URL to the live Vercel frontend (never import.meta.env on Node)
    const frontendUrl = process.env.FRONTEND_URL || 'https://matienzo-dental-clinic-system.vercel.app';
    const resetUrl = `${frontendUrl}/reset-password/${resetToken}`;

    // Respond immediately so the frontend never times out
    res.status(200).json({
      success: true,
      message: 'If an account with that email exists, a reset link has been sent.'
    });

    // Dispatch password reset email in the background via Brevo
    setImmediate(async () => {
      try {
        await sendBrevoEmail({
          to: user.email,
          subject: 'Password Reset Request - Matienzo Dental Clinic',
          html: `
            <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px;">
              <h3 style="color: #0f172a;">Hello ${user.firstName},</h3>
              <p style="color: #475569; line-height: 1.6;">You recently requested a password reset for your Patient Portal account.</p>
              <p style="color: #475569; line-height: 1.6;">Please click the button below to set a new password. This link will expire in 30 minutes.</p>
              <a href="${resetUrl}" style="background-color: #D4AF37; color: #1A1510; padding: 12px 24px; text-decoration: none; font-weight: bold; border-radius: 8px; display: inline-block; margin: 16px 0;">Reset My Password</a>
              <p style="color: #64748b; font-size: 13px;">If you did not request this, please ignore this email and your password will remain unchanged.</p>
            </div>
          `
        });
        console.log(`✅ Password reset email dispatched via Brevo to ${user.email}`);
      } catch (emailErr) {
        console.error('🚨 Brevo forgot-password email failed:', emailErr.message);
      }
    });
  } catch (error) {
    console.error('Forgot password error:', error);
    if (!res.headersSent) {
      res.status(500).json({ message: 'Email could not be sent. Please try again later.' });
    }
  }
};

export const resetPassword = async (req, res) => {
  try {
    // Hash the token from the URL to compare with the one saved in the database
    const hashedToken = crypto.createHash('sha256').update(req.params.token).digest('hex');

    const user = await User.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpire: { $gt: Date.now() }
    });

    if (!user) {
      return res.status(400).json({ message: 'Invalid or expired password reset token.' });
    }

    user.password = req.body.password;

    // Clear the reset token fields so they can't be reused
    user.resetPasswordToken = undefined;
    user.resetPasswordExpire = undefined;

    await user.save();

    res.status(200).json({ success: true, message: 'Password updated successfully! Redirecting to login...' });
  } catch (error) {
    console.error('Reset password error:', error);
    res.status(500).json({ message: 'Server error updating password.' });
  }
};

export const getAllUsers = async (req, res) => {
  try {
    const users = await User.find({ role: { $ne: 'admin' } })
      .select('-password -resetPasswordToken -resetPasswordExpire')
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      users
    });
  } catch (error) {
    console.error('Fetch users error:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error fetching users.'
    });
  }
};