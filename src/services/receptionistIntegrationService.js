import {
  bookAppointmentArgsSchema,
  cancelAppointmentArgsSchema,
  captureMessageArgsSchema,
  checkAvailabilityArgsSchema,
  rescheduleAppointmentArgsSchema,
} from "../schemas.js";
import { IntegrationError } from "../utils/errors.js";
import {
  buildSkedAppointmentPayload,
  buildSkedAvailabilityRequest,
  buildVerticleAppointmentPayload,
  buildVerticlePatientPayload,
  normalizeAppointment,
} from "./mappers.js";

function normalizePatientInput(input = {}) {
  return {
    firstName: input.firstName ?? input.first_name,
    lastName: input.lastName ?? input.last_name,
    phone: input.phone ?? input.mobile_phone ?? input.phone_number,
    email: input.email,
    dateOfBirth: input.dateOfBirth ?? input.date_of_birth,
    isNewPatient:
      input.isNewPatient ??
      input.is_new_patient ??
      input.new_patient ??
      true,
    insuranceProvider:
      input.insuranceProvider ??
      input.insurance_provider ??
      input.insurance,
    notes: input.notes,
  };
}

function normalizeAppointmentInput(input = {}) {
  const startTime =
    input.startTime ?? input.start_time ?? input.datetime ?? input.start;
  const endTime = input.endTime ?? input.end_time ?? input.end;

  return {
    startTime,
    endTime,
    durationMinutes:
      input.durationMinutes ?? input.duration_minutes ?? input.duration ?? 30,
    providerId: input.providerId ?? input.provider_id,
    serviceId: input.serviceId ?? input.service_id,
    visitType:
      input.visitType ??
      input.visit_type ??
      input.appointment_type ??
      "chiropractic_follow_up",
    reason: input.reason ?? input.chief_complaint,
  };
}

function toIsoIfNeeded(value) {
  if (!value) {
    return value;
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }
  return parsed.toISOString();
}

function extractSkedAppointmentId(response) {
  return (
    response?.id ??
    response?.appointment_id ??
    response?.appointment?.id ??
    response?.data?.id ??
    null
  );
}

function extractVerticlePatientId(response) {
  return (
    response?.id ??
    response?.patient_id ??
    response?.patient?.id ??
    response?.data?.id ??
    null
  );
}

function extractSlots(response) {
  const slots =
    response?.slots ??
    response?.available_slots ??
    response?.data?.slots ??
    response?.data?.available_slots ??
    [];

  if (!Array.isArray(slots)) {
    return [];
  }
  return slots;
}

function parseSchema(schema, value, code) {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new IntegrationError("Invalid function arguments provided.", {
      statusCode: 400,
      code,
      context: {
        issues: parsed.error.issues,
      },
    });
  }
  return parsed.data;
}

export class ReceptionistIntegrationService {
  constructor({ skedClient, verticleClient, clinicProfile, logger, timezone }) {
    this.skedClient = skedClient;
    this.verticleClient = verticleClient;
    this.clinicProfile = clinicProfile;
    this.logger = logger;
    this.timezone = timezone;
  }

  formatDateForVoice(isoDateString) {
    const formatter = new Intl.DateTimeFormat("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone: this.timezone,
    });
    return formatter.format(new Date(isoDateString));
  }

  formatAvailabilityResponse(slots) {
    if (!slots.length) {
      return `I do not see open slots in that range yet. I can place a message for ${this.clinicProfile.publicName} to call you back with options.`;
    }

    const topSlots = slots.slice(0, 5).map((slot, index) => {
      const start =
        slot.start_time ?? slot.startTime ?? slot.start ?? slot.datetime;
      const provider = slot.provider_name ?? slot.providerName ?? "the doctor";
      if (!start) {
        return `${index + 1}) Next available with ${provider}`;
      }
      return `${index + 1}) ${this.formatDateForVoice(start)} with ${provider}`;
    });

    return `I found ${slots.length} available options. The soonest are: ${topSlots.join(
      "; ",
    )}.`;
  }

  async checkAvailability(rawArgs) {
    const normalizedArgs = {
      ...rawArgs,
      startDate: toIsoIfNeeded(rawArgs?.startDate ?? rawArgs?.start_date),
      endDate: toIsoIfNeeded(rawArgs?.endDate ?? rawArgs?.end_date),
      providerId: rawArgs?.providerId ?? rawArgs?.provider_id,
      serviceId: rawArgs?.serviceId ?? rawArgs?.service_id,
    };
    const args = parseSchema(
      checkAvailabilityArgsSchema,
      normalizedArgs,
      "INVALID_CHECK_AVAILABILITY_ARGS",
    );
    const request = buildSkedAvailabilityRequest(args, this.clinicProfile);
    const availabilityResponse = await this.skedClient.getAvailability(request);
    const slots = extractSlots(availabilityResponse);

    return {
      ok: true,
      action: "check_availability",
      spokenResponse: this.formatAvailabilityResponse(slots),
      data: {
        clinic: this.clinicProfile.publicName,
        timezone: this.timezone,
        slots,
        raw: availabilityResponse,
      },
    };
  }

  async bookAppointment(rawArgs, callContext = {}) {
    const normalizedArgs = {
      ...rawArgs,
      patient: normalizePatientInput(rawArgs?.patient),
      appointment: normalizeAppointmentInput(rawArgs?.appointment),
      call: {
        callId: rawArgs?.call?.callId ?? rawArgs?.call?.call_id ?? callContext.call_id,
        callSummary: rawArgs?.call?.callSummary ?? rawArgs?.call?.call_summary,
      },
    };

    normalizedArgs.appointment.startTime = toIsoIfNeeded(
      normalizedArgs.appointment.startTime,
    );
    normalizedArgs.appointment.endTime = toIsoIfNeeded(
      normalizedArgs.appointment.endTime,
    );

    const args = parseSchema(
      bookAppointmentArgsSchema,
      normalizedArgs,
      "INVALID_BOOK_APPOINTMENT_ARGS",
    );
    const skedPayload = buildSkedAppointmentPayload(args, this.clinicProfile);
    const skedResponse = await this.skedClient.createAppointment(skedPayload);

    const skedAppointmentId = extractSkedAppointmentId(skedResponse);
    if (!skedAppointmentId) {
      throw new IntegrationError(
        "Sked appointment was created but no appointment ID was returned.",
        {
          statusCode: 502,
          code: "SKED_RESPONSE_MISSING_APPOINTMENT_ID",
          context: { skedResponse },
        },
      );
    }

    let verticlePatientResponse = null;
    let verticleAppointmentResponse = null;
    let verticleSyncWarning = null;

    try {
      const verticlePatientPayload = buildVerticlePatientPayload(
        args.patient,
        this.clinicProfile,
      );
      verticlePatientResponse = await this.verticleClient.upsertPatient(
        verticlePatientPayload,
      );

      const verticlePatientId = extractVerticlePatientId(verticlePatientResponse);
      const verticleAppointmentPayload = buildVerticleAppointmentPayload({
        patient: args.patient,
        appointment: args.appointment,
        skedAppointmentId,
        verticlePatientId,
        call: args.call,
      });

      verticleAppointmentResponse = await this.verticleClient.createAppointment(
        verticleAppointmentPayload,
      );

      if (args.call?.callSummary) {
        await this.verticleClient.createCallLog({
          call_id: args.call.callId,
          summary: args.call.callSummary,
          patient_name: `${args.patient.firstName} ${args.patient.lastName}`,
          related_appointment_id: skedAppointmentId,
          source: "retell_ai_receptionist",
        });
      }
    } catch (error) {
      verticleSyncWarning =
        "Appointment was booked in Sked, but Verticle sync needs follow-up.";
      this.logger.error("Verticle sync failed after successful Sked booking.", {
        error: error?.message ?? String(error),
        skedAppointmentId,
      });
    }

    const normalizedAppointment = normalizeAppointment(args.appointment);
    const spokenResponse = verticleSyncWarning
      ? `You are booked for ${this.formatDateForVoice(
          normalizedAppointment.startTime,
        )}. I have flagged your intake for staff follow-up.`
      : `You're booked for ${this.formatDateForVoice(
          normalizedAppointment.startTime,
        )}. We look forward to seeing you at ${this.clinicProfile.publicName}.`;

    return {
      ok: true,
      action: "book_appointment",
      spokenResponse,
      data: {
        status: verticleSyncWarning
          ? "booked_in_sked_pending_verticle_sync"
          : "booked_and_synced",
        skedAppointmentId,
        skedResponse,
        verticlePatientResponse,
        verticleAppointmentResponse,
        warning: verticleSyncWarning,
      },
    };
  }

  async rescheduleAppointment(rawArgs) {
    const normalizedArgs = {
      ...rawArgs,
      patient: rawArgs?.patient ? normalizePatientInput(rawArgs.patient) : undefined,
      newAppointment: normalizeAppointmentInput(
        rawArgs?.newAppointment ?? rawArgs?.new_appointment,
      ),
      appointmentId: rawArgs?.appointmentId ?? rawArgs?.appointment_id,
    };

    normalizedArgs.newAppointment.startTime = toIsoIfNeeded(
      normalizedArgs.newAppointment.startTime,
    );
    normalizedArgs.newAppointment.endTime = toIsoIfNeeded(
      normalizedArgs.newAppointment.endTime,
    );

    const args = parseSchema(
      rescheduleAppointmentArgsSchema,
      normalizedArgs,
      "INVALID_RESCHEDULE_APPOINTMENT_ARGS",
    );

    const skedResponse = await this.skedClient.rescheduleAppointment({
      appointmentId: args.appointmentId,
      newAppointment: args.newAppointment,
      reason: args.reason,
    });

    let verticleResponse = null;
    let warning = null;
    try {
      verticleResponse = await this.verticleClient.rescheduleAppointment({
        appointmentId: args.appointmentId,
        newAppointment: args.newAppointment,
        reason: args.reason,
      });
    } catch (error) {
      warning = "Sked was updated but Verticle requires manual follow-up.";
      this.logger.error("Verticle reschedule failed.", {
        appointmentId: args.appointmentId,
        error: error?.message ?? String(error),
      });
    }

    return {
      ok: true,
      action: "reschedule_appointment",
      spokenResponse: `Your appointment has been moved to ${this.formatDateForVoice(
        args.newAppointment.startTime,
      )}.`,
      data: {
        appointmentId: args.appointmentId,
        skedResponse,
        verticleResponse,
        warning,
      },
    };
  }

  async cancelAppointment(rawArgs) {
    const normalizedArgs = {
      ...rawArgs,
      appointmentId: rawArgs?.appointmentId ?? rawArgs?.appointment_id,
      patient: rawArgs?.patient ? normalizePatientInput(rawArgs.patient) : undefined,
    };
    const args = parseSchema(
      cancelAppointmentArgsSchema,
      normalizedArgs,
      "INVALID_CANCEL_APPOINTMENT_ARGS",
    );

    const skedResponse = await this.skedClient.cancelAppointment({
      appointmentId: args.appointmentId,
      reason: args.reason,
    });

    let verticleResponse = null;
    let warning = null;
    try {
      verticleResponse = await this.verticleClient.cancelAppointment({
        appointmentId: args.appointmentId,
        reason: args.reason,
      });
    } catch (error) {
      warning = "Sked cancellation succeeded but Verticle requires manual follow-up.";
      this.logger.error("Verticle cancellation failed.", {
        appointmentId: args.appointmentId,
        error: error?.message ?? String(error),
      });
    }

    return {
      ok: true,
      action: "cancel_appointment",
      spokenResponse:
        "Your appointment is canceled. If you want, I can help find a new time right now.",
      data: {
        appointmentId: args.appointmentId,
        skedResponse,
        verticleResponse,
        warning,
      },
    };
  }

  async captureMessage(rawArgs, callContext = {}) {
    const normalizedArgs = {
      ...rawArgs,
      patient: rawArgs?.patient ? normalizePatientInput(rawArgs.patient) : undefined,
    };
    const args = parseSchema(
      captureMessageArgsSchema,
      normalizedArgs,
      "INVALID_CAPTURE_MESSAGE_ARGS",
    );

    const callLogResponse = await this.verticleClient.createCallLog({
      call_id: callContext.call_id,
      priority: args.priority,
      summary: args.callSummary,
      patient: args.patient
        ? {
            first_name: args.patient.firstName,
            last_name: args.patient.lastName,
            phone: args.patient.phone,
            email: args.patient.email,
          }
        : undefined,
      source: "retell_ai_receptionist",
    });

    return {
      ok: true,
      action: "capture_message",
      spokenResponse:
        "I shared that with the clinic team and asked them to follow up as soon as possible.",
      data: {
        callLogResponse,
      },
    };
  }

  async handleFunctionCall(name, args, callContext = {}) {
    const normalizedName = String(name ?? "").trim().toLowerCase();

    if (["check_availability", "checkavailability"].includes(normalizedName)) {
      return this.checkAvailability(args);
    }
    if (["book_appointment", "bookappointment"].includes(normalizedName)) {
      return this.bookAppointment(args, callContext);
    }
    if (
      ["reschedule_appointment", "rescheduleappointment"].includes(normalizedName)
    ) {
      return this.rescheduleAppointment(args);
    }
    if (["cancel_appointment", "cancelappointment"].includes(normalizedName)) {
      return this.cancelAppointment(args);
    }
    if (["capture_message", "capturemessage"].includes(normalizedName)) {
      return this.captureMessage(args, callContext);
    }

    throw new IntegrationError(`Unsupported Retell function: ${name}`, {
      statusCode: 400,
      code: "UNSUPPORTED_FUNCTION",
      context: {
        supportedFunctions: [
          "check_availability",
          "book_appointment",
          "reschedule_appointment",
          "cancel_appointment",
          "capture_message",
        ],
      },
    });
  }

  extractBookingRequestFromEvent(payload) {
    return (
      payload?.booking_request ??
      payload?.data?.booking_request ??
      payload?.analysis?.booking_request ??
      payload?.analysis?.structured_data?.booking_request ??
      payload?.analysis?.custom_data?.booking_request ??
      null
    );
  }

  extractCallSummaryFromEvent(payload) {
    return (
      payload?.analysis?.call_summary ??
      payload?.analysis?.summary ??
      payload?.call_summary ??
      payload?.data?.call_summary ??
      null
    );
  }

  async handleRetellEvent(payload) {
    const bookingRequest = this.extractBookingRequestFromEvent(payload);
    if (bookingRequest) {
      return this.bookAppointment(
        {
          ...bookingRequest,
          call: {
            callId: payload?.call?.call_id,
            callSummary: this.extractCallSummaryFromEvent(payload) ?? undefined,
          },
        },
        payload?.call ?? {},
      );
    }

    const callSummary = this.extractCallSummaryFromEvent(payload);
    if (callSummary) {
      return this.captureMessage(
        {
          callSummary,
          priority: "normal",
        },
        payload?.call ?? {},
      );
    }

    return {
      ok: true,
      action: "ignored_event",
      spokenResponse: "Event received.",
      data: {
        reason: "No booking request or summary payload found.",
      },
    };
  }
}
