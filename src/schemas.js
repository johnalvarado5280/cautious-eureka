import { z } from "zod";

export const patientSchema = z
  .object({
    firstName: z.string().min(1),
    lastName: z.string().min(1),
    phone: z.string().min(7),
    email: z.string().email().optional(),
    dateOfBirth: z.string().optional(),
    isNewPatient: z.boolean().optional().default(true),
    insuranceProvider: z.string().optional(),
    notes: z.string().optional(),
  })
  .passthrough();

export const appointmentSchema = z
  .object({
    startTime: z.string().datetime(),
    endTime: z.string().datetime().optional(),
    durationMinutes: z.number().int().positive().optional().default(30),
    providerId: z.string().optional(),
    serviceId: z.string().optional(),
    visitType: z.string().optional().default("chiropractic_follow_up"),
    reason: z.string().optional(),
  })
  .passthrough();

export const checkAvailabilityArgsSchema = z
  .object({
    startDate: z.string().datetime(),
    endDate: z.string().datetime().optional(),
    providerId: z.string().optional(),
    serviceId: z.string().optional(),
  })
  .passthrough();

export const bookAppointmentArgsSchema = z
  .object({
    patient: patientSchema,
    appointment: appointmentSchema,
    call: z
      .object({
        callId: z.string().optional(),
        callSummary: z.string().optional(),
      })
      .optional(),
  })
  .passthrough();

export const rescheduleAppointmentArgsSchema = z
  .object({
    appointmentId: z.string().min(1),
    patient: patientSchema.optional(),
    newAppointment: appointmentSchema,
    reason: z.string().optional(),
  })
  .passthrough();

export const cancelAppointmentArgsSchema = z
  .object({
    appointmentId: z.string().min(1),
    reason: z.string().optional(),
    patient: patientSchema.optional(),
  })
  .passthrough();

export const captureMessageArgsSchema = z
  .object({
    patient: patientSchema.optional(),
    callSummary: z.string().min(1),
    priority: z.enum(["low", "normal", "high"]).optional().default("normal"),
  })
  .passthrough();

export const retellFunctionCallSchema = z
  .object({
    name: z.string().min(1),
    args: z.record(z.string(), z.unknown()).optional().default({}),
    call: z
      .object({
        call_id: z.string().optional(),
        from_number: z.string().optional(),
        to_number: z.string().optional(),
        agent_id: z.string().optional(),
      })
      .optional(),
    event_id: z.string().optional(),
  })
  .passthrough();

export const retellEventSchema = z
  .object({
    event: z.string().optional(),
    event_id: z.string().optional(),
    call: z
      .object({
        call_id: z.string().optional(),
        from_number: z.string().optional(),
        to_number: z.string().optional(),
      })
      .optional(),
    booking_request: z.unknown().optional(),
    analysis: z.unknown().optional(),
    data: z.unknown().optional(),
  })
  .passthrough();
