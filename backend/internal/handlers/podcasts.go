package handlers

import (
	"context"
	"encoding/json"
	"log"
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/victorgbaye/morning-brief/internal/middleware"
	"github.com/victorgbaye/morning-brief/internal/models"
	"github.com/victorgbaye/morning-brief/internal/services/claude"
	"github.com/victorgbaye/morning-brief/internal/services/elevenlabs"
	"github.com/victorgbaye/morning-brief/internal/services/scheduler"
)

type PodcastsHandler struct {
	db        *pgxpool.Pool
	scheduler *scheduler.Scheduler
	eleven    *elevenlabs.Client
}

func NewPodcastsHandler(db *pgxpool.Pool, sched *scheduler.Scheduler, eleven *elevenlabs.Client) *PodcastsHandler {
	return &PodcastsHandler{db: db, scheduler: sched, eleven: eleven}
}

// Today returns all of today's category podcasts as an array.
func (h *PodcastsHandler) Today(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.GetUserID(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	rows, err := h.db.Query(context.Background(),
		`SELECT id, user_id, title, audio_url, duration_s, status,
		        COALESCE(sections,''), COALESCE(category,''), COALESCE(interest_name,''), generated_at, created_at
		 FROM podcasts
		 WHERE user_id = $1
		   AND category != ''
		   AND created_at >= NOW() - INTERVAL '24 hours'
		 ORDER BY category ASC, created_at DESC`,
		userID,
	)
	if err != nil {
		writeJSON(w, http.StatusOK, []models.Podcast{})
		return
	}
	defer rows.Close()

	var podcasts []models.Podcast
	for rows.Next() {
		var p models.Podcast
		rows.Scan(&p.ID, &p.UserID, &p.Title, &p.AudioURL, &p.DurationS,
			&p.Status, &p.Sections, &p.Category, &p.InterestName, &p.GeneratedAt, &p.CreatedAt)
		if p.Status == models.PodcastStatusReady {
			p.Articles = h.fetchArticles(p.ID.String())
		}
		podcasts = append(podcasts, p)
	}

	if podcasts == nil {
		podcasts = []models.Podcast{}
	}
	writeJSON(w, http.StatusOK, podcasts)
}

func (h *PodcastsHandler) History(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.GetUserID(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	rows, err := h.db.Query(context.Background(),
		`SELECT id, user_id, COALESCE(category,'') as category,
		        title, audio_url, duration_s, status, generated_at, created_at
		 FROM podcasts
		 WHERE user_id = $1 AND category != ''
		 ORDER BY created_at DESC LIMIT 100`,
		userID,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to fetch podcasts")
		return
	}
	defer rows.Close()

	podcasts := []models.Podcast{}
	for rows.Next() {
		var p models.Podcast
		rows.Scan(&p.ID, &p.UserID, &p.Category, &p.Title, &p.AudioURL,
			&p.DurationS, &p.Status, &p.GeneratedAt, &p.CreatedAt)
		podcasts = append(podcasts, p)
	}

	writeJSON(w, http.StatusOK, podcasts)
}

func (h *PodcastsHandler) Generate(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.GetUserID(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	go func() {
		if err := h.scheduler.GeneratePodcast(context.Background(), userID.String()); err != nil {
			log.Printf("generate podcast error for user %s: %v", userID, err)
		}
	}()
	writeJSON(w, http.StatusAccepted, map[string]string{"message": "episode generation started"})
}

func (h *PodcastsHandler) GenerateCategory(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.GetUserID(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	var body struct {
		Category string `json:"category"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.Category == "" {
		writeError(w, http.StatusBadRequest, "category required")
		return
	}

	go func() {
		if err := h.scheduler.GenerateSingleCategory(context.Background(), userID.String(), body.Category); err != nil {
			log.Printf("generate category error for user %s: %v", userID, err)
		}
	}()
	writeJSON(w, http.StatusAccepted, map[string]string{"message": "category generation started"})
}

func (h *PodcastsHandler) GetArticles(w http.ResponseWriter, r *http.Request) {
	podcastID := chi.URLParam(r, "id")
	articles := h.fetchArticles(podcastID)
	writeJSON(w, http.StatusOK, articles)
}

func (h *PodcastsHandler) AgentToken(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.GetUserID(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	rows, _ := h.db.Query(context.Background(),
		`SELECT category, script FROM podcasts
		 WHERE user_id = $1
		   AND created_at >= NOW() - INTERVAL '24 hours'
		   AND status = 'ready'
		   AND category != ''
		 ORDER BY category ASC`,
		userID,
	)

	var sb strings.Builder
	sb.WriteString("Today's Morning Brief:\n\n")
	if rows != nil {
		defer rows.Close()
		for rows.Next() {
			var category, script string
			rows.Scan(&category, &script)
			sb.WriteString("## " + claude.CategoryTitle(category) + "\n")
			trimmed := script
			if len(trimmed) > 800 {
				trimmed = trimmed[:800] + "..."
			}
			sb.WriteString(trimmed + "\n\n")
		}
	}

	writeJSON(w, http.StatusOK, map[string]string{
		"agent_id":     h.eleven.AgentID(),
		"news_context": strings.TrimSpace(sb.String()),
	})
}

func (h *PodcastsHandler) fetchArticles(podcastID string) []models.Article {
	rows, _ := h.db.Query(context.Background(),
		`SELECT a.id, a.podcast_id, a.interest_id, i.name AS interest_name, i.type AS interest_type,
		        a.title, a.url, a.source, a.snippet, a.image_url, a.audio_url, a.published_at, a.created_at
		 FROM articles a
		 LEFT JOIN interests i ON i.id = a.interest_id
		 WHERE a.podcast_id = $1
		 ORDER BY a.created_at ASC`,
		podcastID,
	)
	if rows != nil {
		defer rows.Close()
	}

	articles := []models.Article{}
	if rows == nil {
		return articles
	}
	for rows.Next() {
		var a models.Article
		rows.Scan(&a.ID, &a.PodcastID, &a.InterestID, &a.InterestName, &a.InterestType,
			&a.Title, &a.URL, &a.Source, &a.Snippet, &a.ImageURL, &a.AudioURL, &a.PublishedAt, &a.CreatedAt)
		articles = append(articles, a)
	}
	return articles
}
