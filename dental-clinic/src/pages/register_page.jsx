import React, { useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import logo_no_bg from '../assets/logo_no_bg.png';

const RegisterPage = () => {
  // Tracking the active step (1, 2, or 3)
  const [currentStep, setCurrentStep] = useState(1);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [middleName, setMiddleName] = useState('');
  const [lastName, setLastName] = useState('');
  const [birthdate, setBirthdate] = useState('');
  const [gender, setGender] = useState('Male');
  const [contactNumber, setContactNumber] = useState('');
  const [address, setAddress] = useState('');
  const [weight, setWeight] = useState('');
  const [patientStatus, setPatientStatus] = useState('new');
  const [medicalConditions, setMedicalConditions] = useState([]);
  const [allergies, setAllergies] = useState('');
  const [medications, setMedications] = useState('');
  const [emergencyName, setEmergencyName] = useState('');
  const [emergencyRelationship, setEmergencyRelationship] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [agreedToPrivacy, setAgreedToPrivacy] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Prevents accidental double-click/click-through right when transitioning to Step 3
  const step3EnteredAtRef = useRef(0);

  const handleMedicalConditionChange = (condition, isChecked) => {
    if (isChecked) {
      setMedicalConditions((prev) =>
        prev.includes(condition) ? prev : [...prev, condition]
      );
    } else {
      setMedicalConditions((prev) => prev.filter((item) => item !== condition));
    }
  };

  const handleFormKeyDown = (e) => {
    if (e.key === 'Enter' && currentStep < 3) {
      e.preventDefault();
    }
  };

  const HandleSubmitForm = async (e) => {
    e.preventDefault();

    // Block any submission unless explicitly on Step 3 and past transition cooldown
    if (currentStep !== 3 || isSubmitting) return;
    if (Date.now() - step3EnteredAtRef.current < 600) return;

    if (!agreedToPrivacy) {
      setErrorMessage('Please confirm the clinical data privacy agreement before completing registration.');
      return;
    }

    setErrorMessage('');
    setSuccessMessage('');
    setIsSubmitting(true);

    try {
      const response = await axios.post(`${import.meta.env.VITE_API_URL}/register`, {
        email,
        password,
        firstName,
        middleName,
        lastName,
        birthdate,
        gender,
        contactNumber,
        address,
        weight: weight === '' ? null : Number(weight),
        patientStatus,
        medicalConditions,
        allergies,
        medications,
        emergencyName,
        emergencyRelationship,
        emergencyContact,
      });

      if (response.data?.success) {
        const createdPatientId =
          response.data?.user?.patientId || response.data?.patientId;
        setSuccessMessage(
          createdPatientId
            ? `Registration successful! Patient ID: ${createdPatientId}`
            : 'Registration successful!'
        );
      }
    } catch (error) {
      console.error('Error during registration:', error);
      setErrorMessage(
        error.response?.data?.message || 'Server error during registration.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const nextStep = (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setErrorMessage('');

    if (currentStep === 1) {
      if (!email.trim() || !password || !firstName.trim() || !lastName.trim() || !birthdate) {
        setErrorMessage('Please fill out Email, Password, First Name, Last Name, and Birthdate first.');
        return;
      }
    }

    if (currentStep < 3) {
      const targetStep = currentStep + 1;
      if (targetStep === 3) {
        step3EnteredAtRef.current = Date.now();
      }
      setCurrentStep(targetStep);
    }
  };

  const prevStep = (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setErrorMessage('');
    if (currentStep > 1) {
      setCurrentStep((prev) => prev - 1);
    }
  };

  return (
    <div className="w-full min-h-screen bg-slate-50 flex flex-col justify-center items-center p-6 py-12 font-sans">
      {/* Top Back-to-Home link */}
      <div className="mb-6">
        <Link
          to="/"
          className="text-xs font-semibold text-slate-500 hover:text-[#D4AF37] transition-colors flex items-center gap-2"
        >
          ← Back to Homepage
        </Link>
      </div>

      {/* Main Registration Card Frame */}
      <div className="bg-white w-full max-w-2xl p-8 md:p-10 rounded-4xl shadow-xl border border-slate-100 flex flex-col items-center relative overflow-hidden">
        {/* Top accent border line in gold */}
        <div className="absolute top-0 left-0 right-0 h-1.5 bg-[#D4AF37]"></div>

        {/* Branding Logo Block */}
        <div className="w-24 h-24 flex items-center justify-center mb-2">
          <img
            src={logo_no_bg}
            alt="Matienzo Dental Clinic Logo"
            className="max-w-full max-h-full object-contain scale-110"
          />
        </div>

        {/* Heading Typography Area */}
        <div className="text-center mb-8">
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Create Patient Account
          </h1>
          <p className="text-xs font-medium text-slate-400 mt-1">
            Please fill out your credentials and brief medical background
          </p>
        </div>

        {/* Status Alerts Notification Ribbon */}
        {errorMessage && (
          <div className="w-full max-w-md bg-red-50 text-red-600 text-xs font-semibold rounded-xl p-3 mb-4 border border-red-100 text-center">
            {errorMessage}
          </div>
        )}
        {successMessage && (
          <div className="w-full max-w-md bg-green-50 text-green-700 text-xs font-semibold rounded-xl p-3 mb-4 border border-green-100 text-center">
            {successMessage}
          </div>
        )}

        {/* --- DYNAMIC STEP INDICATOR BAR --- */}
        <div className="w-full flex items-center justify-center gap-2 mb-8 max-w-md select-none">
          <div
            className={`flex items-center gap-2 text-xs font-bold transition-colors duration-300 ${
              currentStep >= 1 ? 'text-[#D4AF37]' : 'text-slate-400'
            }`}
          >
            <span
              className={`w-5 h-5 rounded-full border flex items-center justify-center text-[10px] transition-all duration-300 ${
                currentStep >= 1
                  ? 'bg-[#1A1510] border-[#D4AF37] text-white'
                  : 'bg-slate-100 border-slate-300 text-slate-500'
              }`}
            >
              1
            </span>
            <span>Personal</span>
          </div>

          <div
            className={`h-px grow transition-colors duration-500 ${
              currentStep >= 2 ? 'bg-[#D4AF37]' : 'bg-slate-200'
            }`}
          ></div>

          <div
            className={`flex items-center gap-2 text-xs font-bold transition-colors duration-300 ${
              currentStep >= 2 ? 'text-[#D4AF37]' : 'text-slate-400'
            }`}
          >
            <span
              className={`w-5 h-5 rounded-full border flex items-center justify-center text-[10px] transition-all duration-300 ${
                currentStep >= 2
                  ? 'bg-[#1A1510] border-[#D4AF37] text-white'
                  : 'bg-slate-100 border-slate-300 text-slate-500'
              }`}
            >
              2
            </span>
            <span>Medical History</span>
          </div>

          <div
            className={`h-px grow transition-colors duration-500 ${
              currentStep === 3 ? 'bg-[#D4AF37]' : 'bg-slate-200'
            }`}
          ></div>

          <div
            className={`flex items-center gap-2 text-xs font-bold transition-colors duration-300 ${
              currentStep === 3 ? 'text-[#D4AF37]' : 'text-slate-400'
            }`}
          >
            <span
              className={`w-5 h-5 rounded-full border flex items-center justify-center text-[10px] transition-all duration-300 ${
                currentStep === 3
                  ? 'bg-[#1A1510] border-[#D4AF37] text-white'
                  : 'bg-slate-100 border-slate-300 text-slate-500'
              }`}
            >
              3
            </span>
            <span>Emergency</span>
          </div>
        </div>

        {/* Form Fields Container */}
        <form
          onSubmit={HandleSubmitForm}
          onKeyDown={handleFormKeyDown}
          className="w-full space-y-6"
        >
          {/* ==============================================================
              STEP 1: Account Credentials & Demographics
              ============================================================== */}
          {currentStep === 1 && (
            <div className="space-y-5">
              <h3 className="text-xs font-bold text-[#D4AF37] tracking-widest uppercase border-b border-slate-100 pb-2">
                Step 1: Account & Demographic Details
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-800 block">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="name@example.com"
                    className="w-full border border-slate-300 rounded-xl px-4 py-2.5 text-sm bg-slate-50/50 focus:outline-none focus:border-[#D4AF37]"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-800 block">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    autoComplete="new-password"
                    placeholder="••••••••"
                    className="w-full border border-slate-300 rounded-xl px-4 py-2.5 text-sm bg-slate-50/50 focus:outline-none focus:border-[#D4AF37]"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-800 block">
                    First Name
                  </label>
                  <input
                    type="text"
                    required
                    autoComplete="given-name"
                    placeholder="John"
                    className="w-full border border-slate-300 rounded-xl px-4 py-2.5 text-sm bg-slate-50/50 focus:outline-none focus:border-[#D4AF37]"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-800 block">
                    Middle Name
                  </label>
                  <input
                    type="text"
                    autoComplete="additional-name"
                    placeholder="Santos"
                    className="w-full border border-slate-300 rounded-xl px-4 py-2.5 text-sm bg-slate-50/50 focus:outline-none focus:border-[#D4AF37]"
                    value={middleName}
                    onChange={(e) => setMiddleName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-800 block">
                    Last Name
                  </label>
                  <input
                    type="text"
                    required
                    autoComplete="family-name"
                    placeholder="Dela Cruz"
                    className="w-full border border-slate-300 rounded-xl px-4 py-2.5 text-sm bg-slate-50/50 focus:outline-none focus:border-[#D4AF37]"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-800 block">
                    Birthdate
                  </label>
                  <input
                    type="date"
                    required
                    autoComplete="bday"
                    className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm bg-slate-50/50 focus:outline-none focus:border-[#D4AF37] text-slate-600"
                    value={birthdate}
                    onChange={(e) => setBirthdate(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-800 block">
                    Weight (kg)
                  </label>
                  <input
                    type="number"
                    placeholder="60"
                    className="w-full border border-slate-300 rounded-xl px-4 py-2.5 text-sm bg-slate-50/50 focus:outline-none focus:border-[#D4AF37]"
                    value={weight}
                    onChange={(e) => {
                      const val = e.target.value;
                      setWeight(val === '' ? '' : Number(val));
                    }}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-800 block">
                    Gender
                  </label>
                  <select
                    className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm bg-slate-50/50 focus:outline-none focus:border-[#D4AF37] text-slate-700"
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Prefer not to say">Prefer not to say</option>
                  </select>
                </div>
                <div className="space-y-1.5 col-span-2 sm:col-span-1">
                  <label className="text-xs font-bold text-slate-800 block">
                    Contact Number
                  </label>
                  <input
                    type="tel"
                    autoComplete="tel"
                    placeholder="0917XXXXXXX"
                    className="w-full border border-slate-300 rounded-xl px-4 py-2.5 text-sm bg-slate-50/50 focus:outline-none focus:border-[#D4AF37]"
                    value={contactNumber}
                    onChange={(e) => setContactNumber(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-800 block">
                  Complete Address
                </label>
                <input
                  type="text"
                  autoComplete="street-address"
                  placeholder="House No., Street, Barangay, City, Province"
                  className="w-full border border-slate-300 rounded-xl px-4 py-2.5 text-sm bg-slate-50/50 focus:outline-none focus:border-[#D4AF37]"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
              </div>

              <div className="space-y-2 pt-2">
                <label className="text-xs font-bold text-slate-800 block">
                  Patient Status
                </label>
                <div className="flex gap-6 text-sm">
                  <label className="flex items-center gap-2 text-slate-600 font-medium cursor-pointer">
                    <input
                      type="radio"
                      name="patientStatus"
                      value="new"
                      checked={patientStatus === 'new'}
                      onChange={(e) => setPatientStatus(e.target.value)}
                      className="w-4 h-4 accent-[#1A1510]"
                    />{' '}
                    New Patient
                  </label>
                  <label className="flex items-center gap-2 text-slate-600 font-medium cursor-pointer">
                    <input
                      type="radio"
                      name="patientStatus"
                      value="returning"
                      checked={patientStatus === 'returning'}
                      onChange={(e) => setPatientStatus(e.target.value)}
                      className="w-4 h-4 accent-[#1A1510]"
                    />{' '}
                    Returning / Has Physical Record
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* ==============================================================
              STEP 2: Critical Medical Screening History
              ============================================================== */}
          {currentStep === 2 && (
            <div className="space-y-5">
              <h3 className="text-xs font-bold text-[#D4AF37] tracking-widest uppercase border-b border-slate-100 pb-2">
                Step 2: Medical Conditions & Safety Screen
              </h3>

              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-800 block">
                  Check any existing conditions that apply to you:
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-medium text-slate-600">
                  <label className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 bg-slate-50/30 hover:bg-slate-50 cursor-pointer">
                    <input
                      type="checkbox"
                      className="w-4 h-4 accent-[#1A1510] rounded"
                      checked={medicalConditions.includes('high-blood-pressure')}
                      onChange={(e) =>
                        handleMedicalConditionChange('high-blood-pressure', e.target.checked)
                      }
                    />{' '}
                    High Blood Pressure (Hypertension)
                  </label>
                  <label className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 bg-slate-50/30 hover:bg-slate-50 cursor-pointer">
                    <input
                      type="checkbox"
                      className="w-4 h-4 accent-[#1A1510] rounded"
                      checked={medicalConditions.includes('diabetes')}
                      onChange={(e) =>
                        handleMedicalConditionChange('diabetes', e.target.checked)
                      }
                    />{' '}
                    Diabetes / Delayed Healing
                  </label>
                  <label className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 bg-slate-50/30 hover:bg-slate-50 cursor-pointer">
                    <input
                      type="checkbox"
                      className="w-4 h-4 accent-[#1A1510] rounded"
                      checked={medicalConditions.includes('heart-condition')}
                      onChange={(e) =>
                        handleMedicalConditionChange('heart-condition', e.target.checked)
                      }
                    />{' '}
                    Heart Conditions / Pacemaker
                  </label>
                  <label className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 bg-slate-50/30 hover:bg-slate-50 cursor-pointer">
                    <input
                      type="checkbox"
                      className="w-4 h-4 accent-[#1A1510] rounded"
                      checked={medicalConditions.includes('asthma')}
                      onChange={(e) =>
                        handleMedicalConditionChange('asthma', e.target.checked)
                      }
                    />{' '}
                    Asthma / Respiratory Illness
                  </label>
                  <label className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 bg-slate-50/30 hover:bg-slate-50 cursor-pointer">
                    <input
                      type="checkbox"
                      className="w-4 h-4 accent-[#1A1510] rounded"
                      checked={medicalConditions.includes('bleeding-disorder')}
                      onChange={(e) =>
                        handleMedicalConditionChange('bleeding-disorder', e.target.checked)
                      }
                    />{' '}
                    Bleeding Disorders
                  </label>
                  <label className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 bg-slate-50/30 hover:bg-slate-50 cursor-pointer">
                    <input
                      type="checkbox"
                      className="w-4 h-4 accent-[#1A1510] rounded"
                      checked={medicalConditions.includes('pregnant-nursing')}
                      onChange={(e) =>
                        handleMedicalConditionChange('pregnant-nursing', e.target.checked)
                      }
                    />{' '}
                    Is pregnant or nursing (Females)
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-800 block">
                    Allergies (Antibiotics, Latex, Local Anesthetics)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g., Penicillin, Latex (Leave blank if none)"
                    className="w-full border border-slate-300 rounded-xl px-4 py-2.5 text-sm bg-slate-50/50 focus:outline-none focus:border-[#D4AF37]"
                    value={allergies}
                    onChange={(e) => setAllergies(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-800 block">
                    Current Maintenance Medications
                  </label>
                  <input
                    type="text"
                    placeholder="e.g., Blood thinners, Aspirin (Leave blank if none)"
                    className="w-full border border-slate-300 rounded-xl px-4 py-2.5 text-sm bg-slate-50/50 focus:outline-none focus:border-[#D4AF37]"
                    value={medications}
                    onChange={(e) => setMedications(e.target.value)}
                  />
                </div>
              </div>
            </div>
          )}

          {/* ==============================================================
              STEP 3: Emergency Contact Information
              ============================================================== */}
          {currentStep === 3 && (
            <div className="space-y-5">
              <h3 className="text-xs font-bold text-[#D4AF37] tracking-widest uppercase border-b border-slate-100 pb-2">
                Step 3: Emergency Contact Info
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-800 block">
                    Emergency Contact Name
                  </label>
                  <input
                    type="text"
                    placeholder="Full Name"
                    className="w-full border border-slate-300 rounded-xl px-4 py-2.5 text-sm bg-slate-50/50 focus:outline-none focus:border-[#D4AF37]"
                    value={emergencyName}
                    onChange={(e) => setEmergencyName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-800 block">
                    Relationship
                  </label>
                  <input
                    type="text"
                    placeholder="e.g., Parent, Spouse"
                    className="w-full border border-slate-300 rounded-xl px-4 py-2.5 text-sm bg-slate-50/50 focus:outline-none focus:border-[#D4AF37]"
                    value={emergencyRelationship}
                    onChange={(e) => setEmergencyRelationship(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-800 block">
                    Emergency Mobile No.
                  </label>
                  <input
                    type="tel"
                    placeholder="0917XXXXXXX"
                    className="w-full border border-slate-300 rounded-xl px-4 py-2.5 text-sm bg-slate-50/50 focus:outline-none focus:border-[#D4AF37]"
                    value={emergencyContact}
                    onChange={(e) => setEmergencyContact(e.target.value)}
                  />
                </div>
              </div>

              <label className="flex items-start gap-2.5 text-xs text-slate-600 font-medium cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={agreedToPrivacy}
                  onChange={(e) => setAgreedToPrivacy(e.target.checked)}
                  className="w-4 h-4 mt-0.5 accent-[#1A1510] rounded shrink-0"
                />
                <span>
                  I certify that the information provided is accurate to the best of my
                  knowledge and understand it will be handled under strict clinical data
                  privacy laws.
                </span>
              </label>
            </div>
          )}

          {/* Step Navigation & Submit Controls */}
          <div className="flex items-center justify-between pt-4 border-t border-slate-100">
            {currentStep > 1 ? (
              <button
                type="button"
                onClick={prevStep}
                className="px-5 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                ← Back
              </button>
            ) : (
              <div className="text-xs text-slate-400">
                Already have a patient profile account?{' '}
                <Link
                  to="/login"
                  className="font-bold text-[#D4AF37] hover:underline"
                >
                  Login here
                </Link>
              </div>
            )}

            {currentStep < 3 ? (
              <button
                key="next-step-btn"
                type="button"
                onClick={nextStep}
                className="px-6 py-2.5 rounded-xl bg-[#1A1510] text-white text-xs font-bold hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Next Step →
              </button>
            ) : (
              <button
                key="complete-registration-btn"
                type="submit"
                disabled={isSubmitting}
                className="px-6 py-2.5 rounded-xl bg-[#D4AF37] text-[#1A1510] text-xs font-black hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? 'Registering...' : 'Complete Registration'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};

export default RegisterPage;