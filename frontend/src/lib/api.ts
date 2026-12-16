const API_BASE = ((import.meta.env.VITE_API_URL as string | undefined) || '/api').replace(/\/$/, '')
const TOKEN_KEY = 'ppo_token'

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token)
  else localStorage.removeItem(TOKEN_KEY)
}

function formatDetail(detail: unknown): string {
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    return detail
      .map((item) => {
        if (typeof item === 'string') return item
        if (item && typeof item === 'object') {
          const obj = item as { loc?: unknown[]; msg?: string }
          const field = Array.isArray(obj.loc) ? obj.loc.filter((part) => part !== 'body').join('.') : ''
          return `${field ? `${field}: ` : ''}${obj.msg || 'Invalid value'}`
        }
        return 'Invalid value'
      })
      .join('. ')
  }
  if (detail && typeof detail === 'object') return JSON.stringify(detail)
  return 'Request failed'
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken()
  const headers = new Headers(options.headers || {})
  if (token) headers.set('Authorization', `Bearer ${token}`)
  const isFormBody = options.body instanceof FormData || options.body instanceof URLSearchParams
  if (options.body && !isFormBody && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, { ...options, headers })
  } catch {
    throw new ApiError('Cannot reach the API server. Check that the backend is running.', 0)
  }
  if (response.status === 401) {
    setToken(null)
    window.dispatchEvent(new Event('ppo:unauthorized'))
  }
  if (!response.ok) {
    let message = `Request failed (${response.status})`
    try {
      const data = await response.json()
      if (data?.detail) message = formatDetail(data.detail)
      else if (data?.message) message = data.message
    } catch {
      // Keep the status message.
    }
    throw new ApiError(message, response.status)
  }
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

export const api = {
  get<T>(path: string): Promise<T> {
    return request<T>(path)
  },
  post<T>(path: string, body?: unknown): Promise<T> {
    const isForm = body instanceof FormData || body instanceof URLSearchParams
    return request<T>(path, { method: 'POST', body: body === undefined ? undefined : isForm ? (body as BodyInit) : JSON.stringify(body) })
  },
  put<T>(path: string, body?: unknown): Promise<T> {
    return request<T>(path, { method: 'PUT', body: body === undefined ? undefined : JSON.stringify(body) })
  },
  del<T>(path: string): Promise<T> {
    return request<T>(path, { method: 'DELETE' })
  },
  async download(path: string, filename: string): Promise<void> {
    const token = getToken()
    const response = await fetch(`${API_BASE}${path}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    })
    if (!response.ok) {
      let message = `Download failed (${response.status})`
      try {
        const data = await response.json()
        if (data?.detail) message = formatDetail(data.detail)
      } catch {
        // Keep default.
      }
      throw new ApiError(message, response.status)
    }
    const blob = await response.blob()
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  },
}
