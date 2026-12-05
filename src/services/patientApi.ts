import { messageFromBody, request, type ApiResponse } from './api'

export type PatientUpdateRequest = {
  name: string
  email: string
  phone: string
  address: string
}

export type PatientRecord = {
  patientId: string
  userId: number
  username: string
  name: string
  email: string
  phone: string
  status: string
  gender: string
  dateOfBirth?: string | null
  address?: string | null
}

export const patientApi = {
  async update(patientId: string, payload: PatientUpdateRequest): Promise<PatientRecord> {
    const result = await request<ApiResponse<PatientRecord>>(`/api/Patient/${encodeURIComponent(patientId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }, true)
    if (!result.isSuccess || !result.data) {
      throw new Error(messageFromBody(result, 'Unable to update patient.'))
    }
    return result.data
  },

  async retrieveAll(): Promise<PatientRecord[]> {
    const result = await request<ApiResponse<PatientRecord[]>>('/api/Patient/Retrieve', {}, true)

    if (!result.isSuccess && result.respCode === 404 && result.respMessage?.toLowerCase().includes('no patients found')) {
      return []
    }

    if (!result.isSuccess || !Array.isArray(result.data)) {
      throw new Error(result.respMessage || 'Unable to load patient records.')
    }

    return result.data
  },
}
