import {
  AlertTriangle,
  Armchair,
  ArrowRightLeft,
  Award,
  Bell,
  CalendarCheck,
  CheckCircle2,
  Clock,
  CreditCard,
  RefreshCw,
  UserCheck,
  UserPlus,
  XCircle,
} from 'lucide-react';
import type { ComponentType } from 'react';

export function getNotificationVisual(type: string): {
  icon: ComponentType<{ className?: string }>;
  tone: string;
} {
  switch (type) {
    case 'STUDENT_REGISTERED':
    case 'NEW_STUDENT_REGISTERED':
      return { icon: UserPlus, tone: 'bg-[#E4EDFA] text-[#477BC4]' };
    case 'PROFILE_SAVED':
    case 'STUDENT_PROFILE_COMPLETED':
    case 'STUDENT_PROFILE_UPDATED':
      return { icon: UserCheck, tone: 'bg-[#DCFCE7] text-[#15803D]' };
    case 'ADMIN_ADDED':
      return { icon: UserPlus, tone: 'bg-[#E4EDFA] text-[#477BC4]' };
    case 'ADMIN_REMOVED':
      return { icon: XCircle, tone: 'bg-[#FEE2E2] text-[#DC2626]' };
    case 'CHECKOUT_HOLD':
    case 'NEW_BOOKING':
      return { icon: Armchair, tone: 'bg-[#E4EDFA] text-[#477BC4]' };
    case 'PAYMENT_PROOF_SUBMITTED':
    case 'CASH_PAYMENT_SUBMITTED':
    case 'NEW_PAYMENT_PROOF':
    case 'PAYMENT_INFO_REQUESTED':
      return { icon: CreditCard, tone: 'bg-[#FEF3C7] text-[#D97706]' };
    case 'PAYMENT_VERIFIED':
    case 'BOOKING_CONFIRMED':
    case 'CANCELLATION_APPROVED':
    case 'CABIN_RELEASED':
      return { icon: CheckCircle2, tone: 'bg-[#DCFCE7] text-[#15803D]' };
    case 'PAYMENT_REJECTED':
    case 'BOOKING_CANCELLED':
    case 'CANCELLATION_REQUEST':
    case 'CANCELLATION_REJECTED':
      return { icon: XCircle, tone: 'bg-[#FEE2E2] text-[#DC2626]' };
    case 'CANCELLATION_REQUEST_SUBMITTED':
    case 'NEW_CANCELLATION_REQUEST':
    case 'CANCELLATION_REQUEST_RESUBMITTED':
      return { icon: Clock, tone: 'bg-[#FEF3C7] text-[#D97706]' };
    case 'SEAT_TRANSFERRED':
      return { icon: ArrowRightLeft, tone: 'bg-[#E4EDFA] text-[#477BC4]' };
    case 'RENEWAL_REQUESTED':
    case 'REFUND_UPDATE':
      return { icon: RefreshCw, tone: 'bg-[#F1EDFA] text-[#5B4BB7]' };
    case 'MEMBERSHIP_EXPIRING_SOON':
    case 'ADMIN_MEMBERSHIP_EXPIRING':
    case 'CHECKOUT_EXPIRED':
    case 'RESERVATION_EXPIRED':
      return { icon: Clock, tone: 'bg-[#FEF3C7] text-[#D97706]' };
    case 'MEMBERSHIP_EXPIRED':
    case 'ADMIN_MEMBERSHIP_EXPIRED':
      return { icon: AlertTriangle, tone: 'bg-[#FEE2E2] text-[#DC2626]' };
    case 'MEMBERSHIP_ACTIVE':
      return { icon: Award, tone: 'bg-[#DCFCE7] text-[#15803D]' };
    case 'BOOKING':
      return { icon: CalendarCheck, tone: 'bg-[#E4EDFA] text-[#477BC4]' };
    default:
      return { icon: Bell, tone: 'bg-[#F4F8FF] text-[#477BC4]' };
  }
}

export function formatIstTimestamp(iso: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(iso));
}
