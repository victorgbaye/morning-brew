package handlers

import (
	"context"
	"encoding/json"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/victorgbaye/morning-brief/internal/middleware"
	"github.com/victorgbaye/morning-brief/internal/models"
	"github.com/victorgbaye/morning-brief/internal/services/claude"
)

type InterestsHandler struct {
	db     *pgxpool.Pool
	claude *claude.Client
}

func NewInterestsHandler(db *pgxpool.Pool, cl *claude.Client) *InterestsHandler {
	return &InterestsHandler{db: db, claude: cl}
}

// Categorize uses Claude to determine the best category for a typed interest.
func (h *InterestsHandler) Categorize(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query().Get("q")
	if q == "" {
		writeError(w, http.StatusBadRequest, "q is required")
		return
	}
	category, _ := h.claude.CategorizeInterest(r.Context(), q)
	writeJSON(w, http.StatusOK, map[string]string{"category": category})
}

func (h *InterestsHandler) List(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.GetUserID(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	rows, err := h.db.Query(context.Background(),
		`SELECT id, user_id, name, type, created_at FROM interests WHERE user_id = $1 ORDER BY created_at ASC`,
		userID,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to fetch interests")
		return
	}
	defer rows.Close()

	interests := []models.Interest{}
	for rows.Next() {
		var i models.Interest
		if err := rows.Scan(&i.ID, &i.UserID, &i.Name, &i.Type, &i.CreatedAt); err != nil {
			writeError(w, http.StatusInternalServerError, "failed to scan interest")
			return
		}
		interests = append(interests, i)
	}

	writeJSON(w, http.StatusOK, interests)
}

type createInterestRequest struct {
	Name string             `json:"name"`
	Type models.InterestType `json:"type"`
}

func (h *InterestsHandler) Create(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.GetUserID(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	var req createInterestRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	var interest models.Interest
	err := h.db.QueryRow(context.Background(),
		`INSERT INTO interests (user_id, name, type) VALUES ($1, $2, $3)
		 RETURNING id, user_id, name, type, created_at`,
		userID, req.Name, req.Type,
	).Scan(&interest.ID, &interest.UserID, &interest.Name, &interest.Type, &interest.CreatedAt)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to create interest")
		return
	}

	writeJSON(w, http.StatusCreated, interest)
}

func (h *InterestsHandler) Delete(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.GetUserID(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	interestID := chi.URLParam(r, "id")

	result, err := h.db.Exec(context.Background(),
		`DELETE FROM interests WHERE id = $1 AND user_id = $2`,
		interestID, userID,
	)
	if err != nil || result.RowsAffected() == 0 {
		writeError(w, http.StatusNotFound, "interest not found")
		return
	}

	w.WriteHeader(http.StatusNoContent)
}
