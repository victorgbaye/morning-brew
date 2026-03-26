import axios from 'axios'

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8080'

export const api = axios.create({
  baseURL: BASE_URL,
  headers: { 'Content-Type': 'application/json' },
})

export function setAuthToken(token: string | null) {
  if (token) {
    api.defaults.headers.common['Authorization'] = `Bearer ${token}`
  } else {
    delete api.defaults.headers.common['Authorization']
  }
}

export const authAPI = {
  register: (email: string, password: string, name: string) =>
    api.post('/auth/register', { email, password, name }),
  login: (email: string, password: string) =>
    api.post('/auth/login', { email, password }),
  googleLoginURL: () => `${BASE_URL}/auth/google`,
}

export const interestsAPI = {
  list: () => api.get('/interests'),
  create: (name: string, type: string) => api.post('/interests', { name, type }),
  delete: (id: string) => api.delete(`/interests/${id}`),
  categorize: (q: string) => api.get<{ category: string }>(`/interests/categorize?q=${encodeURIComponent(q)}`),
}

export const podcastsAPI = {
  today: () => api.get('/podcasts/today'),
  history: () => api.get('/podcasts'),
  generate: () => api.post('/podcasts/generate'),
  generateCategory: (category: string) => api.post('/podcasts/generate-category', { category }),
  articles: (id: string) => api.get(`/podcasts/${id}/articles`),
  agentToken: () => api.get('/podcasts/agent-token'),
}

export const articlesAPI = {
  content: (id: string) => api.get(`/articles/${id}/content`),
  generateAudio: (id: string) => api.post<{ audio_url: string }>(`/articles/${id}/audio`),
}

export const usersAPI = {
  me: () => api.get('/me'),
  updateSettings: (s: { delivery_time?: string; timezone?: string; name?: string }) =>
    api.put('/me/settings', s),
}
