package handlers

import (
	"fmt"
	"net/http"
	"strings"

	"github.com/victorgbaye/morning-brief/internal/services/firecrawl"
)

type SearchHandler struct {
	fc *firecrawl.Client
}

func NewSearchHandler(fc *firecrawl.Client) *SearchHandler {
	return &SearchHandler{fc: fc}
}

func (h *SearchHandler) Search(w http.ResponseWriter, r *http.Request) {
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	if q == "" {
		writeError(w, http.StatusBadRequest, "q is required")
		return
	}

	results, err := h.fc.Search(fmt.Sprintf("latest news %s", q), 5)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "search failed")
		return
	}

	// Build a compact summary string the agent can read directly
	var sb strings.Builder
	for i, r := range results {
		if i >= 5 {
			break
		}
		sb.WriteString(fmt.Sprintf("%d. %s", i+1, r.Title))
		if r.Source != "" {
			sb.WriteString(fmt.Sprintf(" (%s)", r.Source))
		}
		if r.Description != "" {
			sb.WriteString(fmt.Sprintf(" — %s", r.Description))
		}
		sb.WriteString("\n")
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"query":   q,
		"summary": strings.TrimSpace(sb.String()),
		"count":   len(results),
	})
}
