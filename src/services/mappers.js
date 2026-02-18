function addMinutes(isoDateString, minutes) {
  const date = new Date(isoDateString);
  date.setMinutes(date.getMinutes() + minutes);
  return date.toISOString();
}

export function normalizeAppointment(appointment) {
  const startTime = appointment.startTime;
  const durationMinutes = appointment.durationMinutes ?? 30;
  const endTime = appointment.endTime ?? addMinutes(startTime, durationMinutes);

  return {
    ...appointment,
    startTime,
    endTime,
    durationMinutes,
  };
}

export function buildSkedAvailabilityRequest(args, clinicProfile) {
  const endDate =
    args.endDate ??
    addMinutes(args.startDate, 7 * 24 * 60);

  return {
    startDate: args.startDate,
    endDate,
    providerId: args.providerId,
    serviceId: args.serviceId,
    timezone: clinicProfile.timezone,
  };
}

export function buildSkedAppointmentPayload({ patient, appointment, call }, clinicProfile) {
  const normalizedAppointment = normalizeAppointment(appointment);

  return {
    location: {
      name: clinicProfile.publicName,
      timezone: clinicProfile.timezone,
    },
    patient: {
      first_name: patient.firstName,
      last_name: patient.lastName,
      phone: patient.phone,
      email: patient.email,
      date_of_birth: patient.dateOfBirth,
      notes: patient.notes,
      insurance_provider: patient.insuranceProvider,
      is_new_patient: patient.isNewPatient,
    },
    appointment: {
      start_time: normalizedAppointment.startTime,
      end_time: normalizedAppointment.endTime,
      duration_minutes: normalizedAppointment.durationMinutes,
      provider_id: normalizedAppointment.providerId,
      service_id: normalizedAppointment.serviceId,
      visit_type: normalizedAppointment.visitType,
      reason: normalizedAppointment.reason,
    },
    source: {
      channel: "retell_ai_receptionist",
      call_id: call?.callId,
      call_summary: call?.callSummary,
    },
  };
}

export function buildVerticlePatientPayload(patient, clinicProfile) {
  return {
    clinic_name: clinicProfile.publicName,
    first_name: patient.firstName,
    last_name: patient.lastName,
    mobile_phone: patient.phone,
    email: patient.email,
    date_of_birth: patient.dateOfBirth,
    insurance_provider: patient.insuranceProvider,
    notes: patient.notes,
    is_new_patient: patient.isNewPatient,
    source: "retell_ai_receptionist",
  };
}

export function buildVerticleAppointmentPayload({
  patient,
  appointment,
  skedAppointmentId,
  verticlePatientId,
  call,
}) {
  const normalizedAppointment = normalizeAppointment(appointment);

  return {
    patient_id: verticlePatientId,
    patient_name: `${patient.firstName} ${patient.lastName}`,
    sked_appointment_id: skedAppointmentId,
    start_time: normalizedAppointment.startTime,
    end_time: normalizedAppointment.endTime,
    duration_minutes: normalizedAppointment.durationMinutes,
    provider_id: normalizedAppointment.providerId,
    service_id: normalizedAppointment.serviceId,
    visit_type: normalizedAppointment.visitType,
    reason: normalizedAppointment.reason,
    source: {
      channel: "retell_ai_receptionist",
      call_id: call?.callId,
      call_summary: call?.callSummary,
    },
  };
}
