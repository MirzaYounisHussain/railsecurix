/**
 * RailSecurix - Authoritative Backend API Client
 * Connects React frontend directly to the Flask REST API.
 * Discards Firebase; uses server-side sessions and SQLite persistence.
 */

const API_BASE = (import.meta.env.VITE_API_URL ? (import.meta.env.VITE_API_URL as string).replace(/\/$/, '') : '') + '/api';

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const config: RequestInit = {
    cache: 'no-store',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      ...(options.headers || {}),
    },
    credentials: API_BASE.startsWith('http') ? 'include' : 'same-origin',
  };

  const response = await fetch(`${API_BASE}${endpoint}`, config);
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    let errorMsg = `Request failed with status ${response.status}`;
    if (typeof data.error === 'string' && data.error.trim()) {
      errorMsg = data.error;
    } else if (data.error && typeof data.error === 'object') {
      errorMsg = data.error.message || data.error.msg || data.error.error || JSON.stringify(data.error);
    } else if (typeof data.message === 'string' && data.message.trim()) {
      errorMsg = data.message;
    } else if (data.message && typeof data.message === 'object') {
      errorMsg = data.message.message || data.message.msg || JSON.stringify(data.message);
    } else if (response.status === 404) {
      errorMsg = `Service endpoint not found (${endpoint}).`;
    } else if (response.status === 401) {
      errorMsg = 'Invalid username or password. Please verify your credentials.';
    }
    const err: any = new Error(String(errorMsg));
    err.status = response.status;
    err.cooldownRemaining = data.cooldownRemaining;
    err.hasActiveOtp = data.hasActiveOtp;
    err.banned = Boolean(data.banned);
    err.banInfo = data.banInfo || (data.banned ? {
      username: data.username,
      reason: data.bannedReason || errorMsg,
      bannedAt: data.bannedAt,
    } : undefined);
    throw err;
  }

  return data as T;
}

// --------------------------------------------------------------------------
// Authentication
// --------------------------------------------------------------------------
export interface BanInfo {
  username: string;
  fullName?: string;
  reason: string;
  bannedAt?: string | null;
  score?: number;
  signals?: Array<{ feature: string; weight: number; verdict: string }>;
  stats?: Record<string, any>;
}

export interface UserProfile {
  id: number;
  username: string;
  fullName: string;
  email: string;
  role: 'user' | 'admin';
  isBanned?: boolean;
  createdAt?: string;
  created_at?: string;
  phone?: string;
  address?: string;
}

export const api = {
  // Auth
  async updateProfile(data: { phone?: string; address?: string; fullName?: string }): Promise<{ success: boolean; user: UserProfile; message?: string }> {
    return request('/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },
  async login(username: string, password: string): Promise<{ success: boolean; user: UserProfile }> {
    return request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
  },

  async checkAvailability(username?: string, email?: string): Promise<{
    success: boolean;
    usernameAvailable: boolean;
    usernameMessage: string;
    emailAvailable: boolean;
    emailMessage: string;
  }> {
    return request('/auth/check-availability', {
      method: 'POST',
      body: JSON.stringify({ username, email }),
    });
  },

  async sendOtp(username: string, email: string, password?: string): Promise<{
    success: boolean;
    message: string;
    delivered?: boolean;
    deliveryMethod?: string;
    devOtp?: string;
    cooldownSeconds?: number;
    expiresInSeconds?: number;
  }> {
    return request('/auth/send-otp', {
      method: 'POST',
      body: JSON.stringify({ username, email, password }),
    });
  },

  async resendOtp(username: string, email: string, password?: string): Promise<{
    success: boolean;
    message: string;
    delivered?: boolean;
    deliveryMethod?: string;
    devOtp?: string;
    cooldownSeconds?: number;
    expiresInSeconds?: number;
  }> {
    return request('/auth/resend-otp', {
      method: 'POST',
      body: JSON.stringify({ username, email, password }),
    });
  },

  async sendForgotPasswordOtp(email: string): Promise<{
    success: boolean;
    message: string;
    delivered?: boolean;
    deliveryMethod?: string;
    devOtp?: string;
    cooldownSeconds?: number;
    expiresInSeconds?: number;
  }> {
    return request('/auth/forgot-password/send-otp', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  async resetPasswordWithOtp(data: {
    email: string;
    otp: string;
    newPassword: string;
    confirmPassword?: string;
  }): Promise<{
    success: boolean;
    message: string;
  }> {
    return request('/auth/forgot-password/reset', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async verifyOtp(email: string, otp: string): Promise<{
    success: boolean;
    message: string;
    verificationToken: string;
  }> {
    return request('/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ email, otp }),
    });
  },

  async register(data: {
    username: string;
    password: string;
    fullName: string;
    email?: string;
    confirmPassword?: string;
    verificationToken?: string;
  }): Promise<{ success: boolean; user: UserProfile }> {
    return request('/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async logout(): Promise<{ success: boolean }> {
    return request('/auth/logout', { method: 'POST' });
  },

  async getMe(): Promise<{ authenticated: boolean; user: UserProfile | null; banned?: boolean; banInfo?: BanInfo | null }> {
    return request('/auth/me');
  },

  // Stations
  async getStations(query?: string): Promise<Array<{ id: string; stationCode: string; stationName: string; city: string; state: string }>> {
    const endpoint = query ? `/stations?q=${encodeURIComponent(query)}` : '/stations';
    return request(endpoint);
  },

  async addStation(data: { stationCode: string; stationName: string; city: string; state: string }): Promise<{ success: boolean; id: string }> {
    return request('/stations', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async deleteStation(id: string | number): Promise<{ success: boolean }> {
    return request(`/stations/${id}`, { method: 'DELETE' });
  },

  // Trains & Search
  async searchTrains(source: string, destination: string, date?: string, quota?: string): Promise<any[]> {
    const params = new URLSearchParams();
    if (source) params.append('source', source);
    if (destination) params.append('destination', destination);
    if (date) params.append('date', date);
    if (quota) params.append('quota', quota);
    return request(`/trains/search?${params.toString()}`);
  },

  async getTrain(id: string): Promise<any> {
    return request(`/trains/${id}`);
  },

  // Seat Layout & 5-Minute Locking
  async getTrainSeats(trainId: string, date: string, travelClass: string): Promise<{
    trainId: string;
    travelDate: string;
    classCode: string;
    seats: any[];
    bookedSeats: string[];
    lockedSeats: string[];
    totalSeats: number;
  }> {
    return request(`/trains/${trainId}/seats?date=${encodeURIComponent(date)}&class=${encodeURIComponent(travelClass)}`);
  },

  async lockSeats(trainId: string, date: string, travelClass: string, seats: string[]): Promise<{
    success: boolean;
    lockedSeats: string[];
    message: string;
    expiresIn: number;
  }> {
    return request('/seats/lock', {
      method: 'POST',
      body: JSON.stringify({ trainId, date, class: travelClass, seats }),
    });
  },

  // Authoritative Fare Calculation
  async calculateFare(trainId: string, travelClass: string, quota: string, numPassengers: number): Promise<{
    base_fare: number;
    travel_class: string;
    class_multiplier: number;
    quota: string;
    quota_surcharge_pct: number;
    fare_per_passenger: number;
    reservation_fee_per_pax: number;
    num_passengers: number;
    total_fare: number;
  }> {
    return request('/fare/calculate', {
      method: 'POST',
      body: JSON.stringify({ trainId, travelClass, quota, numPassengers }),
    });
  },

  // Bookings & Payment
  async createBooking(payload: {
    trainId: string;
    trainNumber?: string;
    trainName?: string;
    source?: string;
    destination?: string;
    sourceStation?: string;
    destStation?: string;
    departureTime?: string;
    arrivalTime?: string;
    travelClass: string;
    travelDate: string;
    quota: string;
    status?: string;
    availabilityStatus?: string;
    fare?: number;
    totalFare?: number;
    contactMobile?: string;
    contactEmail?: string;
    passengers: Array<{ name: string; age: number; gender: string; berth?: string; seat?: string }>;
  }): Promise<{
    success: boolean;
    pnr: string;
    bookingId: number;
    bookingRef: string;
    totalFare: number;
    coach?: string;
    status: string;
    chartStatus?: string;
    passengers: any[];
  }> {
    return request('/bookings/create', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async verifyUtr(payload: { utr: string; orderId?: string; amount?: number }): Promise<{
    success: boolean;
    transactionId: string;
    utr: string;
    orderId?: string;
    message?: string;
  }> {
    return request('/bookings/verify-utr', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async confirmPayment(payload: { bookingRef?: string; amount?: number; method: string }): Promise<{
    success: boolean;
    transactionId: string;
    status: string;
    gateway: string;
    timestamp: string;
  }> {
    return request('/bookings/confirm-payment', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async getMyBookings(): Promise<any[]> {
    return request(`/bookings/my-bookings?_t=${Date.now()}`);
  },

  async getPNRStatus(pnr: string): Promise<any> {
    return request(`/bookings/pnr/${encodeURIComponent(pnr)}`);
  },

  // Behavioral Telemetry & Adaptive Defense
  async sendTelemetry(
    events: { keystrokes?: any[]; mouse?: any[]; clicks?: any[]; scrolls?: any[]; dwell?: any; enforce?: boolean },
    keepalive = false
  ): Promise<{
    status: string;
    banned?: boolean;
    detectionEnabled?: boolean;
    riskScore?: number;
    securityAction?: string;
    banInfo?: BanInfo | null;
  }> {
    return request('/telemetry/event', {
      method: 'POST',
      body: JSON.stringify(events),
      ...(keepalive ? { keepalive: true } : {}),
    });
  },

  async getRiskScore(): Promise<{
    sessionToken: string;
    riskScore: number;
    securityAction: string;
    detectionEnabled?: boolean;
    banned?: boolean;
    banInfo?: BanInfo | null;
    telemetryStats: any;
    explainability: Array<{ feature: string; weight: number; verdict: string }>;
  }> {
    return request('/security/risk-score');
  },

  async verifyChallenge(answer: string): Promise<{ success: boolean; riskScore: number; message: string }> {
    return request('/security/verify-challenge', {
      method: 'POST',
      body: JSON.stringify({ answer }),
    });
  },

  // Admin Protected APIs
  async getAdminDashboard(): Promise<any> {
    return request('/admin/dashboard');
  },

  async getAdminUsers(): Promise<any[]> {
    return request(`/admin/users?_t=${Date.now()}`);
  },

  async getAdminDetectionStatus(): Promise<{
    enabled: boolean;
    updatedAt: string | null;
    updatedBy: string;
    bannedCount: number;
    bannedUsers: any[];
    users?: any[];
    logs: any[];
  }> {
    return request(`/admin/detection/status?_t=${Date.now()}`);
  },

  async toggleAdminDetection(enabled: boolean): Promise<{
    success: boolean;
    enabled: boolean;
    updatedAt: string | null;
    updatedBy: string;
    message: string;
  }> {
    return request('/admin/detection/toggle', {
      method: 'POST',
      body: JSON.stringify({ enabled }),
    });
  },

  async getAdminBannedUsers(): Promise<{ bannedUsers: any[]; logs: any[] }> {
    return request('/admin/detection/banned');
  },

  async unbanAdminUser(userId: number, username?: string): Promise<{ success: boolean; message: string; user: any }> {
    return request(`/admin/users/${userId}/unban`, {
      method: 'POST',
      body: JSON.stringify(username ? { username } : {}),
    });
  },

  async banAdminUser(userId: number, reason?: string): Promise<{ success: boolean; message: string; user: any }> {
    return request(`/admin/users/${userId}/ban`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  async getAdminBookings(): Promise<any[]> {
    return request(`/admin/bookings?_t=${Date.now()}`);
  },

  async getAdminSessions(): Promise<any[]> {
    return request('/admin/security/sessions');
  },

  async getAdminMlStats(): Promise<any> {
    return request('/admin/security/ml-stats');
  },

  // Supabase Connectivity Diagnostic
  async getSupabaseStatus(): Promise<{
    success: boolean;
    configured: boolean;
    projectUrl: string;
    status: string;
    latencyMs?: number;
    message: string;
  }> {
    return request('/system/supabase-status');
  },
};
