import axios from 'axios'

const BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8080'

export const api = axios.create({
  baseURL: BASE_URL,
  headers: { 'Content-Type': 'application/json' },
})

// Auth
export const authAPI = {
  register: (email: string, password: string, name: string) =>
    api.post('/auth/register', { email, password, name }),
  login: (email: string, password: string) =>
    api.post('/auth/login', { email, password }),
  googleLogin: () => `${BASE_URL}/auth/google`,
}

// Interests
export const interestsAPI = {
  list: () => api.get('/interests'),
  create: (name: string, type: string) => api.post('/interests', { name, type }),
  delete: (id: string) => api.delete(`/interests/${id}`),
}

// Podcasts
export const podcastsAPI = {
  today: () => api.get('/podcasts/today'),
  history: () => api.get('/podcasts'),
  generate: () => api.post('/podcasts/generate'),
  articles: (id: string) => api.get(`/podcasts/${id}/articles`),
  agentToken: () => api.get('/podcasts/agent-token'),
}

// Users
export const usersAPI = {
  me: () => api.get('/me'),
  updateSettings: (settings: { delivery_time?: string; timezone?: string; name?: string }) =>
    api.put('/me/settings', settings),
}
