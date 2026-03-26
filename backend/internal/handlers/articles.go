package handlers

import (
	"context"
	"log"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/victorgbaye/morning-brief/internal/services/claude"
	"github.com/victorgbaye/morning-brief/internal/services/elevenlabs"
	"github.com/victorgbaye/morning-brief/internal/services/firecrawl"
	s3svc "github.com/victorgbaye/morning-brief/internal/services/s3"
)

type ArticlesHandler struct {
	db     *pgxpool.Pool
	fc     *firecrawl.Client
	claude *claude.Client
	eleven *elevenlabs.Client
	s3     *s3svc.Client
}

func NewArticlesHandler(db *pgxpool.Pool, fc *firecrawl.Client, cl *claude.Client, el *elevenlabs.Client, s3 *s3svc.Client) *ArticlesHandler {
	return &ArticlesHandler{db: db, fc: fc, claude: cl, eleven: el, s3: s3}
}

// GenerateAudio creates spoken audio for a single article on demand.
// Returns cached audio_url immediately if already generated.
func (h *ArticlesHandler) GenerateAudio(w http.ResponseWriter, r *http.Request) {
	articleID := chi.URLParam(r, "id")

	var title, snippet string
	var audioURL *string
	err := h.db.QueryRow(context.Background(),
		`SELECT title, COALESCE(snippet,''), audio_url FROM articles WHERE id = $1`,
		articleID,
	).Scan(&title, &snippet, &audioURL)
	if err != nil {
		writeError(w, http.StatusNotFound, "article not found")
		return
	}

	// Return cached audio immediately
	if audioURL != nil && *audioURL != "" {
		writeJSON(w, http.StatusOK, map[string]string{"audio_url": *audioURL})
		return
	}

	// Generate a spoken brief via Claude
	brief, err := h.claude.GenerateArticleBrief(r.Context(), title, snippet)
	if err != nil {
		log.Printf("GenerateAudio: claude brief failed for %s: %v", articleID, err)
		brief = snippet
		if len(brief) > 300 {
			brief = brief[:300]
		}
	}
	if brief == "" {
		writeError(w, http.StatusUnprocessableEntity, "no content to speak")
		return
	}

	// TTS
	audioData, err := h.eleven.TextToSpeech(brief)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "tts failed")
		return
	}

	// Upload to S3
	url, err := h.s3.UploadAudio(r.Context(), audioData)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "upload failed")
		return
	}

	// Cache in DB
	h.db.Exec(context.Background(), `UPDATE articles SET audio_url = $1 WHERE id = $2`, url, articleID)

	writeJSON(w, http.StatusOK, map[string]string{"audio_url": url})
}

// ReadContent returns cleaned article content, using a DB cache to avoid re-scraping.
func (h *ArticlesHandler) ReadContent(w http.ResponseWriter, r *http.Request) {
	articleID := chi.URLParam(r, "id")

	var url, title string
	var source, snippet, cleanedSummary, cleanedContent *string
	err := h.db.QueryRow(context.Background(),
		`SELECT url, title, source, snippet, cleaned_summary, cleaned_content FROM articles WHERE id = $1`,
		articleID,
	).Scan(&url, &title, &source, &snippet, &cleanedSummary, &cleanedContent)
	if err != nil {
		writeError(w, http.StatusNotFound, "article not found")
		return
	}

	// Return cached content immediately if available
	if cleanedContent != nil && len(*cleanedContent) > 0 {
		writeJSON(w, http.StatusOK, map[string]any{
			"title":   title,
			"summary": cleanedSummary,
			"content": cleanedContent,
			"source":  source,
			"url":     url,
		})
		return
	}

	// Cache miss — scrape and clean
	scraped, scrapeErr := h.fc.Scrape(url)
	if scrapeErr != nil {
		log.Printf("scrape failed for %s: %v", url, scrapeErr)
		writeJSON(w, http.StatusOK, map[string]any{
			"title":   title,
			"source":  source,
			"summary": snippet,
			"url":     url,
		})
		return
	}

	resolvedTitle := scraped.Metadata.Title
	if resolvedTitle == "" {
		resolvedTitle = title
	}

	summary, body, cleanErr := h.claude.CleanArticle(r.Context(), resolvedTitle, scraped.Markdown)
	if cleanErr != nil {
		log.Printf("claude clean failed for %s: %v", url, cleanErr)
		fallbackSummary := ""
		if snippet != nil {
			fallbackSummary = *snippet
		}
		writeJSON(w, http.StatusOK, map[string]any{
			"title":   resolvedTitle,
			"image":   scraped.Metadata.OgImage,
			"summary": fallbackSummary,
			"source":  source,
			"url":     url,
		})
		return
	}

	// Persist to cache so next load is instant
	h.db.Exec(context.Background(),
		`UPDATE articles SET cleaned_summary = $1, cleaned_content = $2 WHERE id = $3`,
		summary, body, articleID,
	)

	writeJSON(w, http.StatusOK, map[string]any{
		"title":   resolvedTitle,
		"image":   scraped.Metadata.OgImage,
		"summary": summary,
		"content": body,
		"source":  source,
		"url":     url,
	})
}
