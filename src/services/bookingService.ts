import { apiClient } from "./apiClient";
import type { HumanReviewDto } from "./assessmentService";

export type BookingStatus = "Pending" | "Confirmed" | "InProgress" | "Completed" | "Cancelled";

export interface CreateExpertBookingRequest {
  reviewRequestId: number;
  scheduledStartTime?: string;
  scheduledEndTime?: string;
  learnerNote?: string;
}

export interface SendConsultationMessageRequest {
  content: string;
}

export interface UpdateBookingStatusRequest {
  status: BookingStatus;
  expertSummaryNote?: string;
}

export interface ConsultationMessageDto {
  id: number;
  bookingId: number;
  senderId: number;
  senderRole: string;
  content: string;
  sentAt: string;
  isRead: boolean;
}

export interface ExpertBookingDto {
  id: number;
  reviewRequestId: number;
  submissionId: number;
  learnerId: number;
  expertId: number;
  status: BookingStatus;
  scheduledStartTime?: string;
  scheduledEndTime?: string;
  actualStartTime?: string;
  actualEndTime?: string;
  learnerNote?: string;
  expertSummaryNote?: string;
  createdAt: string;
}

export interface BookingChatDossierDto {
  booking: ExpertBookingDto;
  reviewDossier?: HumanReviewDto;
  messages: ConsultationMessageDto[];
}

const STATUS_FROM_CODE: Record<number, BookingStatus> = {
  0: "Pending",
  1: "Confirmed",
  2: "InProgress",
  3: "Completed",
  4: "Cancelled",
};

const STATUS_TO_CODE: Record<BookingStatus, number> = {
  Pending: 0,
  Confirmed: 1,
  InProgress: 2,
  Completed: 3,
  Cancelled: 4,
};

function normalizeBooking(b: ExpertBookingDto): ExpertBookingDto {
  const raw = b.status as BookingStatus | number;
  return {
    ...b,
    status: typeof raw === "number" ? (STATUS_FROM_CODE[raw] ?? "Pending") : raw,
  };
}

function rethrowApiMessage(err: unknown): never {
  const apiErr = err as { data?: { message?: string }; message?: string };
  if (apiErr?.data?.message) {
    throw new Error(apiErr.data.message);
  }
  throw err;
}

export const bookingService = {
  // Tạo lịch hẹn mới (Tự động trừ 1 Consultation Credit)
  createBooking: async (request: CreateExpertBookingRequest): Promise<ExpertBookingDto> => {
    try {
      const res = await apiClient.post<ExpertBookingDto>("/api/assessment/bookings", request);
      return normalizeBooking(res);
    } catch (err) {
      rethrowApiMessage(err);
    }
  },

  // Danh sách lịch hẹn của học viên hiện tại
  getMyBookings: async (): Promise<ExpertBookingDto[]> => {
    const list = await apiClient.get<ExpertBookingDto[]>("/api/assessment/bookings/me");
    return list.map(normalizeBooking);
  },

  // Danh sách lịch hẹn cho Chuyên gia / Giảng viên
  getExpertBookings: async (): Promise<ExpertBookingDto[]> => {
    const list = await apiClient.get<ExpertBookingDto[]>("/api/assessment/bookings/expert");
    return list.map(normalizeBooking);
  },

  // Mở phòng chat trao đổi 1-on-1 kèm hồ sơ điểm rubric
  getBookingChatDossier: async (id: number): Promise<BookingChatDossierDto> => {
    const dossier = await apiClient.get<BookingChatDossierDto>(`/api/assessment/bookings/${id}/chat`);
    return { ...dossier, booking: normalizeBooking(dossier.booking) };
  },

  // Gửi tin nhắn mới trong phòng trao đổi 1-on-1
  sendMessage: async (id: number, content: string): Promise<ConsultationMessageDto> => {
    return apiClient.post<ConsultationMessageDto>(`/api/assessment/bookings/${id}/messages`, { content });
  },

  // Cập nhật trạng thái buổi hẹn (Confirmed, InProgress, Completed kèm ghi chú)
  updateBookingStatus: async (id: number, request: UpdateBookingStatusRequest): Promise<ExpertBookingDto> => {
    try {
      const payload = { ...request, status: typeof request.status === "string" ? STATUS_TO_CODE[request.status] : request.status };
      const res = await apiClient.put<ExpertBookingDto>(`/api/assessment/bookings/${id}/status`, payload);
      return normalizeBooking(res);
    } catch (err) {
      rethrowApiMessage(err);
    }
  },

  // Hủy lịch hẹn và tự động hoàn trả 1 Consultation Credit
  cancelBooking: async (id: number, reason?: string): Promise<ExpertBookingDto> => {
    try {
      const query = reason ? `?reason=${encodeURIComponent(reason)}` : "";
      const res = await apiClient.post<ExpertBookingDto>(`/api/assessment/bookings/${id}/cancel${query}`);
      return normalizeBooking(res);
    } catch (err) {
      rethrowApiMessage(err);
    }
  },
};
