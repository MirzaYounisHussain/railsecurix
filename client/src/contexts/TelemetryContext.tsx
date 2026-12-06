import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from '@/services/api';
import { useAuth } from '@/contexts/AuthContext';

interface BiometricSummary {
  keystrokeCount: number;
  mouseMoveCount: number;
  clickCount: number;
  formDwells: Record<string, number>;
}

interface TelemetryContextType {
  biometrics: BiometricSummary;
  riskScore: number;
  securityAction: string;
  isChallengeOpen: boolean;
  setChallengeOpen: (open: boolean) => void;
  recordFormDwell: (formName: string, dwellMs: number) => void;
  verifyAdaptiveChallenge: (answer: string) => Promise<boolean>;
  refreshRiskScore: () => Promise<void>;
  flushAndCheckBan: () => Promise<boolean>;
}

const TelemetryContext = createContext<TelemetryContextType | undefined>(undefined);

export const TelemetryProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { triggerBanAlert, user } = useAuth();
  const [riskScore, setRiskScore] = useState(14);
  const [securityAction, setSecurityAction] = useState('ALLOW (Normal Access)');
  const [isChallengeOpen, setChallengeOpen] = useState(false);

  const [biometrics, setBiometrics] = useState<BiometricSummary>({
    keystrokeCount: 0,
    mouseMoveCount: 0,
    clickCount: 0,
    formDwells: {},
  });

  // In-memory buffers to avoid React re-render overhead on every event
  const keyEventsBuffer = useRef<any[]>([]);
  const mouseEventsBuffer = useRef<any[]>([]);
  const clickEventsBuffer = useRef<any[]>([]);
  const scrollEventsBuffer = useRef<any[]>([]);

  const lastKeyTime = useRef<number>(performance.now());
  const lastMouseMoveTime = useRef<number>(0);
  const lastScrollTime = useRef<number>(0);
  const lastMoveCoords = useRef<{ x: number; y: number } | null>(null);

  // Per-click kinematic tracking counters
  const movesSinceLastClick = useRef<number>(0);
  const approachDistSinceLastClick = useRef<number>(0);
  const keysSinceLastClick = useRef<number>(0);
  const lastMouseDownTime = useRef<number>(0);
  const lastClickInfo = useRef<{ x: number; y: number; t: number } | null>(null);
  const totalPointerClicksRef = useRef<number>(0);
  const inFlightFlushRef = useRef<Promise<boolean> | null>(null);
  const triggerBanRef = useRef(triggerBanAlert);
  const userRef = useRef(user);

  useEffect(() => {
    triggerBanRef.current = triggerBanAlert;
  }, [triggerBanAlert]);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const handleVerdict = useCallback((res: any): boolean => {
    if (!res) return false;
    if (typeof res.riskScore === 'number') {
      setRiskScore(res.riskScore);
    }
    if (typeof res.securityAction === 'string') {
      setSecurityAction(res.securityAction);
    }
    if (res.banned) {
      setChallengeOpen(false);
      triggerBanRef.current(
        res.banInfo || {
          username: userRef.current?.username || 'user',
          reason: 'Automated mouse-clicking / script behavior detected.',
          score: res.riskScore || 92,
        }
      );
      return true;
    }
    return false;
  }, []);

  const sendBufferedTelemetry = useCallback((keepalive = false, enforceOverride?: boolean): Promise<boolean> | null => {
    const hasPending =
      keyEventsBuffer.current.length > 0 ||
      mouseEventsBuffer.current.length > 0 ||
      clickEventsBuffer.current.length > 0 ||
      scrollEventsBuffer.current.length > 0;

    if (!hasPending) return null;

    const onBookingStage = ['/search', '/passenger-details', '/payment'].some(p =>
      window.location.pathname.includes(p)
    );
    const enforce = typeof enforceOverride === 'boolean' ? enforceOverride : onBookingStage;

    const payload = {
      keystrokes: keyEventsBuffer.current.splice(0, 60),
      mouse: mouseEventsBuffer.current.splice(0, 60),
      clicks: clickEventsBuffer.current.splice(0, 40),
      scrolls: scrollEventsBuffer.current.splice(0, 30),
      enforce,
    };
    const p = api
      .sendTelemetry(payload, keepalive)
      .then(handleVerdict)
      .catch(() => false)
      .finally(() => {
        if (inFlightFlushRef.current === p) {
          inFlightFlushRef.current = null;
        }
      });
    inFlightFlushRef.current = p;
    return p;
  }, [handleVerdict]);

  const flushAndCheckBan = useCallback(async (): Promise<boolean> => {
    if (inFlightFlushRef.current) {
      await inFlightFlushRef.current;
    }

    const nextFlush = sendBufferedTelemetry(true, true);
    if (nextFlush) {
      const banned = await nextFlush;
      if (banned) return true;
    }

    try {
      const riskRes = await api.getRiskScore();
      return handleVerdict(riskRes);
    } catch {
      return false;
    }
  }, [handleVerdict, sendBufferedTelemetry]);

  useEffect(() => {
    const flushTelemetry = (keepalive = false) => {
      sendBufferedTelemetry(keepalive);
    };

    // ------------------------------------------------------------------------
    // 1. Keystroke Dynamics Listener (Timings only, no raw chars)
    // ------------------------------------------------------------------------
    const handleKeyDown = (e: KeyboardEvent) => {
      const now = performance.now();
      const target = e.target as HTMLElement;
      const isPassword = Boolean(
        target &&
          (target.getAttribute('type') === 'password' ||
            target.getAttribute('data-sensitive') === 'password' ||
            target.getAttribute('name') === 'password')
      );

      const flightTime = now - lastKeyTime.current;
      lastKeyTime.current = now;
      keysSinceLastClick.current += 1;

      keyEventsBuffer.current.push({
        type: 'keydown',
        t: Math.round(now),
        flightTime: Math.round(flightTime),
        isPassword,
      });

      setBiometrics(prev => ({ ...prev, keystrokeCount: prev.keystrokeCount + 1 }));
    };

    // ------------------------------------------------------------------------
    // 2. Mouse Kinematics Listener (Unthrottled approach count, 40ms buffer)
    // ------------------------------------------------------------------------
    const handleMouseMove = (e: MouseEvent) => {
      const now = performance.now();
      const cx = Math.round(e.clientX);
      const cy = Math.round(e.clientY);

      movesSinceLastClick.current += 1;
      if (lastMoveCoords.current) {
        const dx = cx - lastMoveCoords.current.x;
        const dy = cy - lastMoveCoords.current.y;
        approachDistSinceLastClick.current += Math.hypot(dx, dy);
      }
      lastMoveCoords.current = { x: cx, y: cy };

      if (now - lastMouseMoveTime.current < 40) return;
      lastMouseMoveTime.current = now;

      mouseEventsBuffer.current.push({
        x: cx,
        y: cy,
        t: Math.round(now),
      });

      setBiometrics(prev => ({ ...prev, mouseMoveCount: prev.mouseMoveCount + 1 }));
    };

    // ------------------------------------------------------------------------
    // 3. Mouse Press & Click Kinematics Listener (Capture phase runs before React)
    // ------------------------------------------------------------------------
    const handleMouseDown = () => {
      lastMouseDownTime.current = performance.now();
    };

    const handleClick = (e: MouseEvent) => {
      const now = performance.now();
      const cx = Math.round(e.clientX);
      const cy = Math.round(e.clientY);
      const target = (e.target as HTMLElement)?.tagName || 'UNKNOWN';
      const atOrigin = cx === 0 && cy === 0;
      const keyRecent = now - lastKeyTime.current < 250;

      let downToClickMs = -1;
      if (lastMouseDownTime.current > 0) {
        downToClickMs = Math.max(0, Math.round(now - lastMouseDownTime.current));
      } else if (!keyRecent) {
        downToClickMs = 0;
      }

      let jumpDistPx = 0;
      let interClickMs = 0;
      if (lastClickInfo.current) {
        jumpDistPx = Math.round(
          Math.hypot(cx - lastClickInfo.current.x, cy - lastClickInfo.current.y)
        );
        interClickMs = Math.round(now - lastClickInfo.current.t);
      }

      clickEventsBuffer.current.push({
        type: 'click',
        target,
        x: cx,
        y: cy,
        t: Math.round(now),
        atOrigin,
        keyRecent,
        movesBeforeClick: movesSinceLastClick.current,
        approachDistPx: Math.round(approachDistSinceLastClick.current),
        jumpDistPx,
        interClickMs,
        downToClickMs,
        keysSinceLastClick: keysSinceLastClick.current,
        path: window.location.pathname,
      });

      // Reset per-click approach counters
      movesSinceLastClick.current = 0;
      approachDistSinceLastClick.current = 0;
      keysSinceLastClick.current = 0;
      lastMouseDownTime.current = 0;
      lastClickInfo.current = { x: cx, y: cy, t: now };
      totalPointerClicksRef.current += 1;

      setBiometrics(prev => ({ ...prev, clickCount: prev.clickCount + 1 }));

      // Flush immediately once >= 3 total clicks or on booking/search flow pages
      const onBookingFlow = ['/search', '/passenger-details', '/payment'].some(p =>
        window.location.pathname.includes(p)
      );
      if (totalPointerClicksRef.current >= 3 || onBookingFlow || clickEventsBuffer.current.length >= 2 || target === 'BUTTON') {
        flushTelemetry(true);
      }
    };

    const handleScroll = () => {
      const now = performance.now();
      if (now - lastScrollTime.current < 150) return;
      lastScrollTime.current = now;
      scrollEventsBuffer.current.push({
        t: Math.round(now),
        scrollY: Math.round(window.scrollY),
      });
      if (window.location.pathname.includes('/search') || scrollEventsBuffer.current.length >= 2) {
        flushTelemetry(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true, passive: true });
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('mousedown', handleMouseDown, { capture: true, passive: true });
    window.addEventListener('click', handleClick, { capture: true, passive: true });
    window.addEventListener('scroll', handleScroll, { passive: true });

    const flushInterval = setInterval(() => flushTelemetry(false), 1200);

    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mousedown', handleMouseDown, { capture: true });
      window.removeEventListener('click', handleClick, { capture: true });
      window.removeEventListener('scroll', handleScroll);
      clearInterval(flushInterval);
    };
  }, [handleVerdict, sendBufferedTelemetry]);

  const recordFormDwell = (formName: string, dwellMs: number) => {
    setBiometrics(prev => ({
      ...prev,
      formDwells: { ...prev.formDwells, [formName]: dwellMs },
    }));
    api
      .sendTelemetry({ dwell: { form: formName, duration: dwellMs } })
      .then(handleVerdict)
      .catch(() => {});
  };

  const refreshRiskScore = async () => {
    try {
      const res = await api.getRiskScore();
      const banned = handleVerdict(res);
      if (banned) return;
      if (res.detectionEnabled !== false && res.riskScore >= 40 && res.riskScore <= 74) {
        setChallengeOpen(true);
      }
    } catch {
      // Graceful fallback
    }
  };

  const verifyAdaptiveChallenge = async (answer: string): Promise<boolean> => {
    try {
      const res = await api.verifyChallenge(answer);
      if (res.success) {
        setRiskScore(res.riskScore);
        setSecurityAction('CHALLENGE_PASSED (Low Risk)');
        setChallengeOpen(false);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  return (
    <TelemetryContext.Provider
      value={{
        biometrics,
        riskScore,
        securityAction,
        isChallengeOpen,
        setChallengeOpen,
        recordFormDwell,
        verifyAdaptiveChallenge,
        refreshRiskScore,
        flushAndCheckBan,
      }}
    >
      {children}
    </TelemetryContext.Provider>
  );
};

export const useTelemetry = () => {
  const context = useContext(TelemetryContext);
  if (!context) {
    throw new Error('useTelemetry must be used within a TelemetryProvider');
  }
  return context;
};
