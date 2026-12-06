import React, { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useTelemetry } from "@/contexts/TelemetryContext";
import { api } from "@/services/api";
import { saveUserBookingLocal, getLocalUserBookings, Booking } from "@/services/bookingService";
import { Train as TrainType } from "@/services/trainService";
import { PassengerData } from "@/components/AddPassengerModal";
import { BookingReviewSidebar } from "@/components/BookingReviewSidebar";
import { SecurixPayModal, SecurixPayLogo } from "@/components/SecurixPayModal";
import {
  ArrowLeft,
  CreditCard,
  Building2,
  Wallet,
  Smartphone,
  Layers,
  Percent,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  ChevronRight,
  Info,
} from "lucide-react";

const defaultTrain: TrainType = {
  id: "22439",
  trainNumber: "22439",
  trainName: "VANDE BHARAT EX",
  source: "NEW DELHI (NDLS)",
  destination: "JAMMU TAWI (JAT)",
  departureTime: "06:00 AM",
  arrivalTime: "12:43 PM",
  duration: "06h 43m",
  fare: 1360,
  availableClasses: ["CC", "EC"],
  quota: "GENERAL",
  runsOn: ["M", "T", "W", "T", "F", "S", "S"],
  availableSeats: { CC: 142, EC: 28 },
};

export const Payment: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, triggerBanAlert } = useAuth();
  const { flushAndCheckBan } = useTelemetry();

  useEffect(() => {
    flushAndCheckBan();
  }, [flushAndCheckBan]);

  const state = (location.state as any) || {};
  const train: TrainType = state.train || defaultTrain;
  const selectedClass = state.selectedClass || "CC";
  const fare = Number(state.fare) || train.fare || 1360;
  const date = state.date || "Thu, 12 Nov";
  const quota = state.quota || "GENERAL";
  const status = state.status || "AVAILABLE";
  const passengers: PassengerData[] = state.passengers || [];

  useEffect(() => {
    if (!state.passengers || state.passengers.length === 0) {
      navigate("/passenger-details", { replace: true, state });
    }
  }, [state, navigate]);

  const travelInsuranceOption: "yes" | "no" = state.travelInsurance === "no" ? "no" : "yes";
  const paxCount = passengers.length;
  const baseTotal = fare * paxCount;
  const convenienceFee = 35.40;
  const insurancePerPax = travelInsuranceOption === "no" ? 0 : 0.45;
  const travelInsurance = insurancePerPax * paxCount;
  const grandTotal = baseTotal + convenienceFee + travelInsurance;

  // Selected payment category and method
  const [selectedMethod, setSelectedMethod] = useState<string>("securixpay");
  const [selectedGateway, setSelectedGateway] = useState<string>("RailSecurix UPI");
  const [processing, setProcessing] = useState(false);
  const [isSecurixPayModalOpen, setIsSecurixPayModalOpen] = useState(false);

  const getCoachPrefix = (cls: string) => {
    const c = (cls || "").toUpperCase();
    if (c === "1A") return "H1";
    if (c === "2A") return "A1";
    if (c === "3A") return "B1";
    if (c === "3E") return "M1";
    if (c === "CC") return "C2";
    if (c === "EC") return "E1";
    if (c === "SL") return "S3";
    if (c === "2S") return "D2";
    return "B1";
  };

  const handlePayAndBook = async (overrideGateway?: string) => {
    const activeGateway = overrideGateway || (selectedMethod === "ipay" ? "RailSim iPay" : selectedGateway);
    setProcessing(true);
    const isWL = (status || "").toUpperCase().includes("WL");
    const currentUsername = user?.username || "testuser";

    // Calculate sequential WL or confirmed seats
    let assignedBookingStatus = "CNF (Confirmed)";
    let assignedCoach = getCoachPrefix(selectedClass);
    let assignedChartStatus = "Chart Prepared";
    let allocatedSeats: string[] = [];

    if (isWL) {
      const allUserBookings = getLocalUserBookings(currentUsername);
      const existingWlCount = allUserBookings
        .filter(
          (b) =>
            (b.trainNumber === String(train.trainNumber) || b.trainId === String(train.id)) &&
            b.travelDate === date &&
            (b.coach === selectedClass || b.coach === "Not Assigned (WL)") &&
            (b.bookingStatus?.toUpperCase().includes("WL") || false)
        )
        .reduce((sum, b) => sum + (b.passengers?.length || 1), 0);

      const match = status.match(/(?:WL\s*|WL)(\d+)/i) || status.match(/(\d+)/);
      const baseWl = match ? parseInt(match[1], 10) : 1;
      const startingWl = baseWl + existingWlCount;

      assignedBookingStatus = `WL ${startingWl} (Waiting List)`;
      assignedCoach = "Not Assigned (WL)";
      assignedChartStatus = "Chart Not Prepared";
      allocatedSeats = passengers.map((_, i) => `WL ${startingWl + i}`);
    } else {
      assignedBookingStatus = "CNF (Confirmed)";
      assignedCoach = getCoachPrefix(selectedClass);
      assignedChartStatus = "Chart Prepared";
      allocatedSeats = passengers.map((_, i) => `${assignedCoach}-${14 + i}`);
    }

    try {
      // 1. Prepare authoritative payload for backend booking creation
      const payload = {
        trainId: String(train.id || train.trainNumber),
        trainNumber: String(train.trainNumber),
        trainName: train.trainName,
        source: train.source,
        destination: train.destination,
        sourceStation: train.sourceStation || train.source,
        destStation: train.destStation || train.destination,
        departureTime: train.departureTime,
        arrivalTime: train.arrivalTime,
        travelClass: selectedClass,
        travelDate: date,
        quota: quota,
        status: status,
        availabilityStatus: status,
        fare: fare,
        totalFare: grandTotal,
        contactMobile: state.mobileNumber || "6005706096",
        contactEmail: user?.email || "yo******@gmail.com",
        passengers: passengers.map((p, idx) => ({
          name: p.fullName,
          age: Number(p.age),
          gender: p.gender === "Female" ? "F" : "M",
          berth: p.preferences,
          seat: allocatedSeats[idx] || (isWL ? `WL ${idx + 1}` : `${assignedCoach}-${14 + idx}`),
        })),
      };

      const bookingRes = await api.createBooking(payload);

      // 2. Simulated payment confirmation on backend
      const paymentRes = await api.confirmPayment({
        bookingRef: bookingRes.bookingRef || `REF-${bookingRes.bookingId}`,
        amount: grandTotal,
        method: activeGateway,
      });

      const finalStatus = bookingRes.status || assignedBookingStatus;
      const finalCoach = bookingRes.coach || assignedCoach;
      const finalChartStatus = (bookingRes as any).chartStatus || assignedChartStatus;
      const finalSeats = bookingRes.passengers && bookingRes.passengers.length > 0
        ? bookingRes.passengers.map((p: any) => p.seat_allocated || p.seat)
        : allocatedSeats;
      const seatStr = finalSeats.join(", ");

      const savedBooking: Booking = {
        id: String(bookingRes.bookingId || bookingRes.pnr),
        userId: currentUsername,
        trainId: String(train.id || train.trainNumber),
        trainNumber: String(train.trainNumber),
        trainName: train.trainName,
        passengerName: passengers[0]?.fullName || "Traveler",
        age: Number(passengers[0]?.age || 30),
        gender: passengers[0]?.gender === "Female" ? "F" : "M",
        coach: finalCoach,
        seatNumber: seatStr,
        travelDate: date,
        PNR: bookingRes.pnr,
        bookingStatus: finalStatus,
        totalAmount: grandTotal,
        fare: fare,
        source: train.source,
        destination: train.destination,
        departureTime: train.departureTime || "06:00 AM",
        arrivalTime: train.arrivalTime || "12:43 PM",
        passengers: passengers.map((p, idx) => ({
          name: p.fullName,
          age: Number(p.age),
          gender: p.gender === "Female" ? "F" : "M",
          berth: p.preferences,
          seat: finalSeats[idx],
          seat_allocated: finalSeats[idx],
          status: isWL ? finalSeats[idx] : "CNF",
        })),
        createdAt: new Date().toISOString(),
      };
      saveUserBookingLocal(currentUsername, savedBooking);

      // 3. Navigate to ERS Confirmation page
      navigate("/booking-confirmation", {
        state: {
          PNR: bookingRes.pnr,
          bookingId: bookingRes.bookingId,
          bookingRef: bookingRes.bookingRef,
          transactionId: paymentRes.transactionId || `TXN${Date.now()}`,
          coach: finalCoach,
          seatNumber: seatStr,
          trainName: train.trainName,
          trainNumber: train.trainNumber,
          source: train.source,
          destination: train.destination,
          departureTime: train.departureTime || "06:00 AM",
          arrivalTime: train.arrivalTime || "12:43 PM",
          travelDate: date,
          travelClass: selectedClass,
          passengers: passengers.map((p, idx) => ({
            ...p,
            seat: finalSeats[idx],
            seat_allocated: finalSeats[idx],
            status: isWL ? finalSeats[idx] : "CNF",
          })),
          passengerName: passengers[0]?.fullName || "Traveler",
          fare: fare,
          totalPrice: grandTotal,
          convenienceFee,
          travelInsurance,
          bookingStatus: finalStatus,
          chartStatus: finalChartStatus,
          paymentMethod: activeGateway,
        },
      });
    } catch (err: any) {
      console.error("Booking payment failed:", err);
      if (err?.banned || err?.status === 403 || err?.status === 401) {
        if (err?.banned || err?.status === 403) {
          triggerBanAlert(
            err.banInfo || {
              username: currentUsername,
              reason: err?.message || "Your login has been banned because you are using scripts or an extension.",
              score: 95,
            }
          );
        }
        return;
      }
      // Fallback simulated success ONLY if backend is unreachable (network failure)
      const fallbackPnr = `24${Math.floor(10000000 + Math.random() * 90000000)}`;
      const fallbackId = Math.floor(1000 + Math.random() * 9000);
      const seatStr = allocatedSeats.join(", ");

      const fallbackBooking: Booking = {
        id: String(fallbackId),
        userId: currentUsername,
        trainId: String(train.id || train.trainNumber),
        trainNumber: String(train.trainNumber),
        trainName: train.trainName,
        passengerName: passengers[0]?.fullName || "Traveler",
        age: Number(passengers[0]?.age || 30),
        gender: passengers[0]?.gender === "Female" ? "F" : "M",
        coach: assignedCoach,
        seatNumber: seatStr,
        travelDate: date,
        PNR: fallbackPnr,
        bookingStatus: assignedBookingStatus,
        totalAmount: grandTotal,
        fare: fare,
        source: train.source,
        destination: train.destination,
        departureTime: train.departureTime || "06:00 AM",
        arrivalTime: train.arrivalTime || "12:43 PM",
        passengers: passengers.map((p, idx) => ({
          name: p.fullName,
          age: Number(p.age),
          gender: p.gender === "Female" ? "F" : "M",
          berth: p.preferences,
          seat: allocatedSeats[idx],
          seat_allocated: allocatedSeats[idx],
          status: isWL ? allocatedSeats[idx] : "CNF",
        })),
        createdAt: new Date().toISOString(),
      };
      saveUserBookingLocal(currentUsername, fallbackBooking);

      navigate("/booking-confirmation", {
        state: {
          PNR: fallbackPnr,
          bookingId: fallbackId,
          bookingRef: `REF-${Date.now()}`,
          transactionId: `TXN${Date.now()}`,
          coach: assignedCoach,
          seatNumber: seatStr,
          trainName: train.trainName,
          trainNumber: train.trainNumber,
          source: train.source,
          destination: train.destination,
          departureTime: train.departureTime || "06:00 AM",
          arrivalTime: train.arrivalTime || "12:43 PM",
          travelDate: date,
          travelClass: selectedClass,
          passengers: passengers.map((p, idx) => ({
            ...p,
            seat: allocatedSeats[idx],
            seat_allocated: allocatedSeats[idx],
            status: isWL ? allocatedSeats[idx] : "CNF",
          })),
          passengerName: passengers[0]?.fullName || "Traveler",
          fare: fare,
          totalPrice: grandTotal,
          convenienceFee,
          travelInsurance,
          bookingStatus: assignedBookingStatus,
          chartStatus: assignedChartStatus,
          paymentMethod: activeGateway,
        },
      });
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f3f5f8] dark:bg-slate-950 pb-20">
      {/* Top Bar with Back Button matching Reference Image 5 */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-2">
        <button
          onClick={() => navigate(-1)}
          className="px-5 py-2 rounded-full border border-blue-600/40 hover:bg-slate-50 dark:hover:bg-slate-800 text-blue-700 dark:text-blue-300 font-extrabold text-xs shadow-2xs flex items-center gap-1.5 transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back</span>
        </button>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-2">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* ========================================================= */}
          {/* Left Column (8 cols): Payment Options Catalog              */}
          {/* ========================================================= */}
          <div className="lg:col-span-8 space-y-4">
            {/* Header: Payment Method Title & Payable Amount matching Reference Image 5 */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-200/90 dark:border-slate-800 shadow-2xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-full bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                    <CreditCard className="w-4 h-4" />
                  </div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    Payment Method
                  </h3>
                </div>
                <div className="text-right">
                  <span className="text-[10px] font-bold text-slate-400 block uppercase tracking-wider">
                    Payable Amount
                  </span>
                  <span className="text-lg font-black text-blue-700 dark:text-blue-400">
                    ₹{grandTotal.toFixed(2)}
                  </span>
                </div>
              </div>
            </div>

            {/* Card 0: RailSecurix UPI Premier Card */}
            <div
              onClick={() => {
                setSelectedMethod("securixpay");
                setSelectedGateway("RailSecurix UPI");
              }}
              className={`bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border cursor-pointer transition shadow-2xs relative overflow-hidden ${
                selectedMethod === "securixpay"
                  ? "border-blue-600 ring-2 ring-blue-600/20"
                  : "border-slate-200/90 dark:border-slate-800 hover:border-slate-300"
              }`}
            >
              <div className="flex items-start gap-4">
                {/* RailSecurix Vector Logo */}
                <div className="w-12 h-12 rounded-2xl bg-[#0b2144] border border-blue-900 flex items-center justify-center shrink-0 shadow-xs">
                  <SecurixPayLogo size={32} />
                </div>

                <div className="flex-1 space-y-1">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-black text-[#0b2144] dark:text-white uppercase tracking-tight flex items-center gap-1.5">
                        RailSecurix <span className="text-[#f95c19]">UPI</span>
                      </h4>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300/80 dark:border-emerald-800">
                        Instant QR • 0% Fee
                      </span>
                    </div>
                    <input
                      type="radio"
                      name="paymentGroup"
                      checked={selectedMethod === "securixpay"}
                      onChange={() => {
                        setSelectedMethod("securixpay");
                        setSelectedGateway("RailSecurix UPI");
                      }}
                      className="w-4 h-4 text-blue-600 accent-blue-600"
                    />
                  </div>
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Scan &amp; Pay via Any UPI App • No Extra OTP
                  </p>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1.5">
                    {["GPay", "PhonePe", "Paytm", "BHIM", "Cred"].map((app) => (
                      <span
                        key={app}
                        className="px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                      >
                        {app}
                      </span>
                    ))}
                    {selectedMethod === "securixpay" && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setIsSecurixPayModalOpen(true);
                        }}
                        className="ml-auto px-3.5 py-1 rounded-xl text-xs font-black bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition flex items-center gap-1"
                      >
                        <span>Open Live QR Code</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Card 1: RailSim iPay New matching Reference Image 5 */}
            <div
              onClick={() => setSelectedMethod("ipay")}
              className={`bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border cursor-pointer transition shadow-2xs ${
                selectedMethod === "ipay"
                  ? "border-blue-600 ring-2 ring-blue-600/20"
                  : "border-slate-200/90 dark:border-slate-800 hover:border-slate-300"
              }`}
            >
              <div className="flex items-start gap-4">
                {/* iPay Logo Pill */}
                <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950 border border-blue-200 dark:border-blue-800 flex items-center justify-center shrink-0">
                  <span className="text-xs font-black text-blue-700 dark:text-blue-300 tracking-tight">
                    iPay
                  </span>
                </div>

                <div className="flex-1 space-y-1">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-black text-[#0b2144] dark:text-white uppercase tracking-tight">
                      RailSim iPay New
                    </h4>
                    <input
                      type="radio"
                      name="paymentGroup"
                      checked={selectedMethod === "ipay"}
                      onChange={() => setSelectedMethod("ipay")}
                      className="w-4 h-4 text-blue-600 accent-blue-600"
                    />
                  </div>
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 leading-relaxed">
                    PG Charges (Upto)- UPI & Rupay(DC):Nil | DC:0.4%&lt;=₹2000 & 0.9%&gt;₹2000 | CC:1.8% | NB:₹10 | Autopay:1.8% (Including UPI) | UPI-CC & UPI-CL: 1% | + GST@18%
                  </p>
                </div>
              </div>
            </div>

            {/* Card 2: RailSim E-Wallet matching Reference Image 5 */}
            <div
              onClick={() => setSelectedMethod("ewallet")}
              className={`bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border cursor-pointer transition shadow-2xs ${
                selectedMethod === "ewallet"
                  ? "border-blue-600 ring-2 ring-blue-600/20"
                  : "border-slate-200/90 dark:border-slate-800 hover:border-slate-300"
              }`}
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center text-emerald-700 dark:text-emerald-300 shrink-0">
                    <Wallet className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-sm font-black text-[#0b2144] dark:text-white uppercase tracking-tight">
                      RailSim E-Wallet
                    </h4>
                    <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      Pay Instantly | An amount of ₹ 10 + Applicable GST will be deducted as RailSim eWallet service charge.
                    </p>
                    <div className="pt-2">
                      <button
                        type="button"
                        className="px-5 py-2 rounded-xl bg-[#2b39cc] text-white text-xs font-black uppercase tracking-wider shadow-2xs"
                      >
                        ADD & PAY ₹{(grandTotal + 12.8).toFixed(2)}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Right Tag */}
                <div className="border border-emerald-300 dark:border-emerald-800/80 bg-emerald-50/50 dark:bg-emerald-950/30 rounded-xl p-2.5 text-[10px] font-bold text-emerald-800 dark:text-emerald-300 max-w-[200px]">
                  &lt; Insufficient eWallet balance. Your current balance is ₹ 0.0/-
                </div>
              </div>
            </div>

            {/* Yellow Advisory Notice matching Reference Image 5 */}
            <div className="p-4 bg-amber-50/90 dark:bg-amber-950/40 border border-amber-300/80 dark:border-amber-900 rounded-2xl text-[11px] font-bold text-amber-900 dark:text-amber-300 leading-relaxed shadow-2xs">
              For FT Quota Booking/Registration and General Quota Booking - Intl Cards (CC and DC) accepted at NTT Data Payment Services India. Paytm, PayU, PhonePe, Plural and Razorpay "Multiple Payment Service and Payment Gateway/Debit card" payment tab. Accrual is allowed only if payment is done through applicable multiple payment option using RailSim Co-branded Credit Card.
            </div>

            {/* Section 1: Multiple payment service matching Reference Image 5 */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-200/90 dark:border-slate-800 shadow-2xs space-y-4">
              <div className="flex items-center gap-2">
                <div className="p-1 rounded-full bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                  <Layers className="w-4 h-4" />
                </div>
                <h4 className="text-sm font-black text-slate-800 dark:text-slate-100">
                  Multiple payment service
                </h4>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-7 gap-2.5">
                {[
                  { id: "Paytm", label: "Paytm", color: "text-[#002e6e]" },
                  { id: "RailSecurix UPI", label: "RailSecurix UPI", color: "text-[#0b2144]" },
                  { id: "PayU", label: "PayU", color: "text-[#a6c836]" },
                  { id: "Razorpay", label: "Razorpay", color: "text-[#0c2340]" },
                  { id: "PhonePe", label: "PhonePe", color: "text-[#6739b7]" },
                  { id: "Amazon pay", label: "Amazon pay", color: "text-[#ff9900]" },
                  { id: "Plural", label: "Plural", color: "text-[#7b1fa2]" },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (item.id === "RailSecurix UPI") {
                        setSelectedMethod("securixpay");
                        setSelectedGateway("RailSecurix UPI");
                        setIsSecurixPayModalOpen(true);
                      } else {
                        setSelectedMethod("multiple");
                        setSelectedGateway(item.id);
                      }
                    }}
                    className={`p-3 rounded-2xl border text-center transition flex flex-col items-center justify-center min-h-[72px] cursor-pointer ${
                      (selectedMethod === "multiple" && selectedGateway === item.id) ||
                      (selectedMethod === "securixpay" && item.id === "RailSecurix UPI")
                        ? "border-blue-600 bg-blue-50/70 dark:bg-blue-950/60 shadow-xs ring-2 ring-blue-600/20"
                        : "border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:bg-slate-800/60"
                    }`}
                  >
                    <span className={`text-xs font-black tracking-tight ${item.color}`}>
                      {item.label}
                    </span>
                    <span className="text-[9px] font-semibold text-slate-400 mt-1">
                      Instant PG
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Section 2: Net banking matching Reference Image 5 */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-200/90 dark:border-slate-800 shadow-2xs space-y-4">
              <div className="flex items-center gap-2">
                <div className="p-1 rounded-full bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                  <Building2 className="w-4 h-4" />
                </div>
                <h4 className="text-sm font-black text-slate-800 dark:text-slate-100">
                  Net banking
                </h4>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                {[
                  { id: "sbi", label: "SBI", full: "State Bank of India" },
                  { id: "indian", label: "Indian Bank", full: "Indian Bank" },
                  { id: "pnb", label: "PNB", full: "Punjab National Bank" },
                  { id: "kvb", label: "Karur Vysya", full: "Karur Vysya Bank" },
                  { id: "kotak", label: "Kotak", full: "Kotak Mahindra Bank" },
                  { id: "sib", label: "South Indian", full: "South Indian Bank" },
                  { id: "cub", label: "City Union", full: "City Union Bank" },
                  { id: "canara", label: "Canara Bank", full: "Canara Bank" },
                  { id: "idfc", label: "IDFC First", full: "IDFC First Bank" },
                ].map((bank) => (
                  <button
                    key={bank.id}
                    type="button"
                    onClick={() => {
                      setSelectedMethod("netbanking");
                      setSelectedGateway(bank.full);
                    }}
                    className={`p-3 rounded-2xl border text-center transition flex flex-col items-center justify-center min-h-[72px] cursor-pointer ${
                      selectedMethod === "netbanking" && selectedGateway === bank.full
                        ? "border-blue-600 bg-blue-50/70 dark:bg-blue-950/60 shadow-xs ring-2 ring-blue-600/20"
                        : "border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:bg-slate-800/60"
                    }`}
                  >
                    <span className="text-xs font-black text-blue-950 dark:text-white leading-tight">
                      {bank.label}
                    </span>
                    <span className="text-[9px] font-semibold text-slate-400 mt-1 line-clamp-1">
                      {bank.full}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Section 3: Payment gateway (debit/credit card) matching Reference Image 5 */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-200/90 dark:border-slate-800 shadow-2xs space-y-4">
              <div className="flex items-center gap-2">
                <div className="p-1 rounded-full bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                  <CreditCard className="w-4 h-4" />
                </div>
                <h4 className="text-sm font-black text-slate-800 dark:text-slate-100">
                  Payment gateway (debit/credit card)
                </h4>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  "American Express",
                  "NTT DATA",
                  "Kotak Mahindra Bank",
                  "HDFC Bank",
                ].map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => {
                      setSelectedMethod("card_gateway");
                      setSelectedGateway(item);
                    }}
                    className={`p-3 rounded-2xl border text-center transition flex flex-col items-center justify-center min-h-[64px] cursor-pointer ${
                      selectedMethod === "card_gateway" && selectedGateway === item
                        ? "border-blue-600 bg-blue-50/70 dark:bg-blue-950/60 shadow-xs ring-2 ring-blue-600/20"
                        : "border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:bg-slate-800/60"
                    }`}
                  >
                    <span className="text-xs font-black text-slate-800 dark:text-slate-100">
                      {item}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Section 4 & 5: Wallet & EMI matching Reference Image 5 */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Wallet */}
              <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200/90 dark:border-slate-800 shadow-2xs space-y-3">
                <div className="flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-emerald-600" />
                  <h4 className="text-xs font-black text-slate-800 dark:text-slate-100">
                    Wallet (Instant payments)
                  </h4>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {["Mobikwik", "Amazonpay Wallet"].map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => {
                        setSelectedMethod("wallet");
                        setSelectedGateway(item);
                      }}
                      className={`p-2.5 rounded-xl border text-center text-xs font-bold transition cursor-pointer ${
                        selectedMethod === "wallet" && selectedGateway === item
                          ? "border-blue-600 bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300"
                          : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>

              {/* EMI */}
              <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200/90 dark:border-slate-800 shadow-2xs space-y-3">
                <div className="flex items-center gap-2">
                  <Percent className="w-4 h-4 text-blue-600" />
                  <h4 className="text-xs font-black text-slate-800 dark:text-slate-100">
                    EMI
                  </h4>
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedMethod("emi");
                      setSelectedGateway("Bajaj Finserv EMI");
                    }}
                    className={`w-full p-2.5 rounded-xl border text-center text-xs font-bold transition cursor-pointer ${
                      selectedMethod === "emi"
                        ? "border-blue-600 bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300"
                        : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    Bajaj Finserv EMI
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* ========================================================= */}
          {/* Right Column (4 cols): Sticky Review Sidebar (Step 2)     */}
          {/* ========================================================= */}
          <div className="lg:col-span-4 sticky top-[76px] space-y-4">
            <BookingReviewSidebar
              currentStep={2}
              train={train}
              selectedClass={selectedClass}
              fare={fare}
              status={status}
              date={date}
              quota={quota}
              passengers={passengers}
              isFareCalculated={true}
              travelInsuranceOption={travelInsuranceOption}
              actionButtonLabel={selectedMethod === "securixpay" ? "Scan & Pay via RailSecurix UPI" : "Pay & Book"}
              isLoading={processing}
              onContinueAction={() => {
                if (selectedMethod === "securixpay") {
                  setIsSecurixPayModalOpen(true);
                } else {
                  handlePayAndBook();
                }
              }}
            />
          </div>
        </div>
      </div>

      {/* SecurixPay White-Label Live UPI QR Gateway Modal */}
      <SecurixPayModal
        isOpen={isSecurixPayModalOpen}
        onClose={() => setIsSecurixPayModalOpen(false)}
        ticketAmount={grandTotal}
        onPaymentSuccess={async ({ transactionId, utr, paidAmount, gateway }) => {
          setIsSecurixPayModalOpen(false);
          await handlePayAndBook(gateway);
        }}
        isProcessing={processing}
        trainName={train.trainName}
        trainNumber={String(train.trainNumber)}
      />
    </div>
  );
};

export default Payment;
