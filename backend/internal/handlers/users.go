package handlers

import (
	"context"
	"encoding/json"
	"net/http"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/victorgbaye/morning-brief/internal/middleware"
	"github.com/victorgbaye/morning-brief/internal/models"
)

type UsersHandler struct {
	db *pgxpool.Pool
}

func NewUsersHandler(db *pgxpool.Pool) *UsersHandler {
	return &UsersHandler{db: db}
}

func (h *UsersHandler) Me(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.GetUserID(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	var user models.User
	err := h.db.QueryRow(context.Background(),
		`SELECT id, email, name, avatar_url, delivery_time::text, timezone, created_at, updated_at
		 FROM users WHERE id = $1`, userID,
	).Scan(&user.ID, &user.Email, &user.Name, &user.AvatarURL, &user.DeliveryTime, &user.Timezone, &user.CreatedAt, &user.UpdatedAt)
	if err != nil {
		writeError(w, http.StatusNotFound, "user not found")
		return
	}

	writeJSON(w, http.StatusOK, user)
}

type updateSettingsRequest struct {
	DeliveryTime string `json:"delivery_time"`
	Timezone     string `json:"timezone"`
	Name         string `json:"name"`
}

func (h *UsersHandler) UpdateSettings(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.GetUserID(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	var req updateSettingsRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	var user models.User
	err := h.db.QueryRow(context.Background(),
		`UPDATE users SET
			delivery_time = COALESCE(NULLIF($1, ''), delivery_time),
			timezone      = COALESCE(NULLIF($2, ''), timezone),
			name          = COALESCE(NULLIF($3, ''), name),
			updated_at    = NOW()
		 WHERE id = $4
		 RETURNING id, email, name, avatar_url, delivery_time::text, timezone, created_at, updated_at`,
		req.DeliveryTime, req.Timezone, req.Name, userID,
	).Scan(&user.ID, &user.Email, &user.Name, &user.AvatarURL, &user.DeliveryTime, &user.Timezone, &user.CreatedAt, &user.UpdatedAt)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to update settings")
		return
	}

	writeJSON(w, http.StatusOK, user)
}
