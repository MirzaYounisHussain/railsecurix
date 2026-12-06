import React, { useState, useEffect } from "react";
import { QRCodeSVG } from "qrcode.react";
import { api } from "@/services/api";
import {
  ShieldCheck,
  Clock,
  Copy,
  Check,
  ExternalLink,
  RotateCw,
  X,
  AlertTriangle,
  Sparkles,
} from "lucide-react";

interface SecurixPayModalProps {
  isOpen: boolean;
  onClose: () => void;
  ticketAmount: number;
  onPaymentSuccess: (details: {
    transactionId: string;
    utr?: string;
    paidAmount: number;
    gateway: string;
  }) => Promise<void>;
  isProcessing: boolean;
  trainName?: string;
  trainNumber?: string;
}

// Center shield SVG data URI for QR Code center embedding (<= 18% area)
const RAILSECURIX_QR_CENTER_ICON = `data:image/svg+xml;utf8,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 36 36">
  <rect width="36" height="36" rx="8" fill="#0b2144"/>
  <path d="M18 6L8 10.5V17C8 23.5 12.3 29.5 18 31C23.7 29.5 28 23.5 28 17V10.5L18 6Z" fill="#1b439b"/>
  <path d="M13.5 18L16.5 21L22.5 14" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="24" cy="22" r="3" fill="#f95c19"/>
</svg>
`)}`;

export const RailSecurixUPILogo: React.FC<{ className?: string; size?: number }> = ({
  className = "",
  size = 32,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 40 40"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
  >
    <rect width="40" height="40" rx="10" fill="#0b2144" />
    <path
      d="M20 7L9 12V19C9 26.5 13.8 33.4 20 35C26.2 33.4 31 26.5 31 19V12L20 7Z"
      fill="url(#railSecShieldGrad)"
    />
    <path
      d="M15 20.5L18.5 24L25.5 16"
      stroke="#ffffff"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M23 25L27 21M27 21H23M27 21V25"
      stroke="#f95c19"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <defs>
      <linearGradient id="railSecShieldGrad" x1="9" y1="7" x2="31" y2="35" gradientUnits="userSpaceOnUse">
        <stop stopColor="#1b439b" />
        <stop offset="1" stopColor="#0b2144" />
      </linearGradient>
    </defs>
  </svg>
);

// Backward compatibility alias
export const SecurixPayLogo = RailSecurixUPILogo;

export const SecurixPayModal: React.FC<SecurixPayModalProps> = ({
  isOpen,
  onClose,
  ticketAmount,
  onPaymentSuccess,
  isProcessing,
  trainName,
  trainNumber,
}) => {
  const upiId =
    (import.meta.env.VITE_SECURIXPAY_UPI_ID as string) || "mirzayounishussain786-1@oksbi";
  const payeeName =
    (import.meta.env.VITE_SECURIXPAY_PAYEE_NAME as string) || "Mirza Younis Hussain";

  const [orderId, setOrderId] = useState<string>(() => generateOrderId());
  const [modalOpenedAt, setModalOpenedAt] = useState<number>(Date.now());
  const [timeLeft, setTimeLeft] = useState<number>(180); // 3 minutes = 180s
  const [qrAmount, setQrAmount] = useState<string>(ticketAmount.toFixed(2));
  const [copiedUpi, setCopiedUpi] = useState<boolean>(false);
  const [copiedOrder, setCopiedOrder] = useState<boolean>(false);
  const [utrNumber, setUtrNumber] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [verifying, setVerifying] = useState<boolean>(false);

  function generateOrderId() {
    return `RSX-${Date.now().toString(36).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;
  }

  // Synchronize when modal opens
  useEffect(() => {
    if (isOpen) {
      setQrAmount(ticketAmount.toFixed(2));
      setTimeLeft(180);
      setModalOpenedAt(Date.now());
      setOrderId(generateOrderId());
      setUtrNumber("");
      setErrorMessage("");
      setCopiedUpi(false);
      setCopiedOrder(false);
    }
  }, [isOpen, ticketAmount]);

  // Strict 3:00 countdown timer based on modalOpenedAt timestamp
  useEffect(() => {
    if (!isOpen) return;
    const interval = setInterval(() => {
      const elapsedSeconds = Math.floor((Date.now() - modalOpenedAt) / 1000);
      const remaining = Math.max(0, 180 - elapsedSeconds);
      setTimeLeft(remaining);
      if (remaining === 0) {
        clearInterval(interval);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [isOpen, modalOpenedAt]);

  if (!isOpen) return null;

  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;
  const formattedTime = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  const isExpired = timeLeft === 0 || Date.now() - modalOpenedAt > 180000;

  // Exact NPCI Standard UPI Intent URI (%20 percent encoding)
  const cleanPayee = encodeURIComponent(payeeName).replace(/\+/g, "%20");
  const cleanAmount = Number(qrAmount) > 0 ? Number(qrAmount).toFixed(2) : "1.00";
  const upiUri = `upi://pay?pa=${upiId}&pn=${cleanPayee}&am=${cleanAmount}&cu=INR&tn=${orderId}`;

  const handleCopyUpi = () => {
    navigator.clipboard.writeText(upiId);
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 2000);
  };

  const handleCopyOrder = () => {
    navigator.clipboard.writeText(orderId);
    setCopiedOrder(true);
    setTimeout(() => setCopiedOrder(false), 2000);
  };

  const handleRegenerateQR = () => {
    setOrderId(generateOrderId());
    setModalOpenedAt(Date.now());
    setTimeLeft(180);
    setErrorMessage("");
    setUtrNumber("");
  };

  const handleVerifyPayment = async () => {
    if (verifying || isProcessing) return;
    setErrorMessage("");

    // 1. Strict 3-Minute Timeout Check
    if (isExpired || Date.now() - modalOpenedAt > 180000) {
      setErrorMessage("Payment has not been completed successfully. Session exceeded the 3-minute window.");
      return;
    }

    // 2. Compulsory 12-Digit Numeric UTR Check
    const cleanUtr = utrNumber.trim();
    if (!cleanUtr || cleanUtr.length !== 12 || !/^\d{12}$/.test(cleanUtr) || new Set(cleanUtr).size <= 1) {
      setErrorMessage("Verification Rejected: A valid 12-digit UPI UTR / Reference number is required to confirm payment.");
      return;
    }

    setVerifying(true);
    try {
      // 3. Verify UTR with Authoritative Backend (anti-replay check & record)
      const verifyRes = await api.verifyUtr({
        utr: cleanUtr,
        orderId,
        amount: Number(qrAmount) || ticketAmount,
      });

      if (!verifyRes.success) {
        throw new Error(verifyRes.message || "Failed to verify UPI transaction.");
      }

      // 4. Complete booking with authoritative RailSecurix UPI gateway
      await onPaymentSuccess({
        transactionId: verifyRes.transactionId || `TXN-UPI-${cleanUtr}`,
        utr: cleanUtr,
        paidAmount: Number(qrAmount) || ticketAmount,
        gateway: "RailSecurix UPI",
      });
    } catch (err: any) {
      const msg = err.message || "Verification Rejected: A valid 12-digit UPI UTR / Reference number is required to confirm payment.";
      setErrorMessage(msg);
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-sm overflow-y-auto animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden my-auto">
        {/* Top Header Bar matching RailSecurix visual language */}
        <div className="bg-[#0b2144] px-5 sm:px-6 py-4 text-white flex items-center justify-between border-b border-blue-900/60">
          <div className="flex items-center gap-3">
            <RailSecurixUPILogo size={38} />
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-black tracking-tight text-white flex items-center gap-1.5">
                  RailSecurix <span className="text-[#f95c19]">UPI</span>
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                  Instant • 0% Fee
                </span>
              </div>
              <p className="text-[11px] text-slate-300 font-medium">
                Official RailSecurix Zero-Surcharge Gateway
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-slate-200 hover:text-white transition"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          {/* Timeout Exceeded Alert Banner */}
          {isExpired && (
            <div className="p-3.5 rounded-2xl border border-red-500 bg-red-50 dark:bg-red-950/60 text-red-800 dark:text-red-200 text-xs font-bold shadow-xs animate-in fade-in space-y-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                <span>Payment has not been completed successfully. Session exceeded the 3-minute window.</span>
              </div>
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={handleRegenerateQR}
                  className="px-4 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-black uppercase tracking-wider transition flex items-center gap-1.5 shadow-xs"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Generate Fresh QR</span>
                </button>
              </div>
            </div>
          )}

          {/* Validation or Replay Error Banner */}
          {errorMessage && !isExpired && (
            <div className="flex items-start gap-2.5 p-3 rounded-2xl border border-red-300 bg-red-50 dark:bg-red-950/50 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-bold animate-in fade-in">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div className="flex-1">
                <p>{errorMessage}</p>
              </div>
            </div>
          )}

          {/* Order ID & Strict 3-Minute Countdown Timer Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700/80">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <span>Order ID:</span>
              <span className="font-mono font-bold text-slate-900 dark:text-white">
                {orderId}
              </span>
              <button
                type="button"
                onClick={handleCopyOrder}
                className="p-1 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition"
                title="Copy Order ID"
              >
                {copiedOrder ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            <div
              className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black font-mono transition-colors ${
                isExpired
                  ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-300"
                  : timeLeft <= 60
                  ? "bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-300 border border-rose-300 animate-pulse"
                  : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300/80"
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{isExpired ? "00:00 (EXPIRED)" : `${formattedTime} (3m Limit)`}</span>
            </div>
          </div>

          {/* Payable QR Amount & Demo Override */}
          <div className="p-3.5 bg-blue-50/70 dark:bg-blue-950/40 rounded-2xl border border-blue-200 dark:border-blue-800/80 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                  Payable Ticket Fare
                </span>
                <span className="text-xl sm:text-2xl font-black text-blue-700 dark:text-blue-400">
                  ₹{Number(qrAmount || 0).toFixed(2)}
                </span>
              </div>

              {/* Quick ₹1.00 Test Button */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setQrAmount("1.00")}
                  className="px-3 py-1.5 rounded-xl text-xs font-black bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition flex items-center gap-1"
                  title="Override QR amount to ₹1.00 for live UPI scanning test"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  <span>Set ₹1.00 (Test)</span>
                </button>
                {qrAmount !== ticketAmount.toFixed(2) && (
                  <button
                    type="button"
                    onClick={() => setQrAmount(ticketAmount.toFixed(2))}
                    className="px-2 py-1.5 rounded-xl text-[11px] font-bold bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 text-slate-700 dark:text-slate-200 transition"
                    title="Reset to full ticket fare"
                  >
                    Reset Full
                  </button>
                )}
              </div>
            </div>

            {/* Editable Amount Input for Custom Testing */}
            <div className="flex items-center gap-2 pt-1 border-t border-blue-200/60 dark:border-blue-900/40">
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 shrink-0">
                Payable QR Amount (₹):
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                value={qrAmount}
                onChange={(e) => setQrAmount(e.target.value)}
                className="w-28 px-2 py-1 text-xs font-mono font-bold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-600"
              />
              <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                (QR test only; authoritative ticket fare on PNR &amp; ERS PDF remains ₹{ticketAmount.toFixed(2)})
              </span>
            </div>
          </div>

          {/* High-Contrast Scannable Vector QR Code (size={210}, level="H") */}
          <div className="relative flex flex-col items-center justify-center py-1">
            <div className="p-3.5 bg-white rounded-2xl shadow-md border-2 border-slate-200 dark:border-slate-700 inline-block relative">
              {isExpired ? (
                <div className="w-[210px] h-[210px] flex flex-col items-center justify-center text-center p-4 bg-slate-50 rounded-xl space-y-2">
                  <AlertTriangle className="w-10 h-10 text-red-500" />
                  <p className="text-xs font-black text-slate-900 uppercase tracking-tight">
                    QR Session Expired
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Session exceeded 3 minutes.
                  </p>
                  <button
                    type="button"
                    onClick={handleRegenerateQR}
                    className="px-4 py-1.5 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 transition shadow-xs"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    <span>Generate Fresh QR</span>
                  </button>
                </div>
              ) : (
                <QRCodeSVG
                  value={upiUri}
                  size={210}
                  level="H"
                  includeMargin={true}
                  imageSettings={{
                    src: RAILSECURIX_QR_CENTER_ICON,
                    x: undefined,
                    y: undefined,
                    height: 36,
                    width: 36,
                    excavate: true,
                  }}
                />
              )}
            </div>

            {/* Payee & Scan Subtitle */}
            <div className="mt-2.5 text-center space-y-0.5">
              <p className="text-sm font-black text-slate-900 dark:text-white">
                {payeeName}
              </p>
              <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                Scan to pay with any UPI app
              </p>

              {/* UPI ID Pill with Copy */}
              <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-100 dark:bg-slate-800 rounded-full border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold text-slate-800 dark:text-slate-200 mt-1">
                <span>UPI ID: {upiId}</span>
                <button
                  type="button"
                  onClick={handleCopyUpi}
                  className="p-0.5 hover:text-blue-600 transition"
                  title="Copy UPI ID"
                >
                  {copiedUpi ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>

            {/* Mobile Direct Deep-Link Button */}
            <div className="mt-2">
              <a
                href={upiUri}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline"
              >
                <span>Open in Installed UPI App</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            {/* Supported App Badges */}
            <div className="flex flex-wrap items-center justify-center gap-2 mt-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              {["GPay", "PhonePe", "Paytm", "BHIM", "Cred", "Any UPI"].map((app) => (
                <span
                  key={app}
                  className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700"
                >
                  {app}
                </span>
              ))}
            </div>
          </div>

          {/* Mandatory 12-Digit UTR Input & Complete Payment Section */}
          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-black text-slate-800 dark:text-slate-200">
                  12-Digit UPI Reference / UTR Number <span className="text-red-600 font-extrabold">* Required</span>
                </label>
                <span className="text-[10px] font-mono text-slate-400">
                  {utrNumber.length}/12 digits
                </span>
              </div>
              <input
                type="text"
                inputMode="numeric"
                maxLength={12}
                value={utrNumber}
                disabled={isExpired || verifying || isProcessing}
                onChange={(e) => {
                  setUtrNumber(e.target.value.replace(/\D/g, ""));
                  if (errorMessage) setErrorMessage("");
                }}
                placeholder="Enter 12-digit UPI UTR Number"
                className="w-full px-3.5 py-2.5 text-sm font-mono font-bold tracking-wider bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:opacity-50"
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                Enter the 12-digit UPI Ref / UTR number from your GPay, PhonePe, Paytm, or bank SMS receipt
              </p>
            </div>

            <button
              type="button"
              disabled={verifying || isProcessing || isExpired}
              onClick={handleVerifyPayment}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-blue-700 via-blue-600 to-[#0b2144] hover:from-blue-800 hover:to-blue-950 text-white font-black text-sm uppercase tracking-wider shadow-md hover:shadow-lg disabled:opacity-40 disabled:cursor-not-allowed transition flex items-center justify-center gap-2"
            >
              {verifying || isProcessing ? (
                <>
                  <RotateCw className="w-4 h-4 animate-spin text-white" />
                  <span>Verifying UTR with RailSecurix...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span>Verify &amp; Complete Payment</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SecurixPayModal;
