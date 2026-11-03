import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api',
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('bb_access')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

let refreshRequest

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const request = error.config
    if (error.response?.status !== 401 || !request || request.url?.includes('/auth/token/')) {
      return Promise.reject(error)
    }

    const expireSession = () => {
      localStorage.removeItem('bb_access')
      localStorage.removeItem('bb_refresh')
      window.dispatchEvent(new Event('bb:session-expired'))
    }

    if (request._retry) {
      expireSession()
      return Promise.reject(error)
    }

    request._retry = true
    const refresh = localStorage.getItem('bb_refresh')
    if (!refresh) {
      expireSession()
      return Promise.reject(error)
    }

    try {
      if (!refreshRequest) {
        refreshRequest = api.post('/auth/token/refresh/', { refresh })
          .then(({ data }) => {
            localStorage.setItem('bb_access', data.access)
            if (data.refresh) localStorage.setItem('bb_refresh', data.refresh)
            return data.access
          })
          .finally(() => {
            refreshRequest = null
          })
      }

      await refreshRequest
      return api(request)
    } catch (refreshError) {
      expireSession()
      return Promise.reject(refreshError)
    }
  },
)

export default api
