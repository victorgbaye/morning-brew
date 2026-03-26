package handlers

import (
	"context"
	"encoding/json"
	"log"
	"net/http"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/crypto/bcrypt"
	"golang.org/x/oauth2"
	"golang.org/x/oauth2/google"

	"github.com/victorgbaye/morning-brief/internal/models"
)

type AuthHandler struct {
	db           *pgxpool.Pool
	jwtSecret    string
	frontendURL  string
	googleConfig *oauth2.Config
}

func NewAuthHandler(db *pgxpool.Pool, jwtSecret, googleClientID, googleClientSecret, googleRedirectURL, frontendURL string) *AuthHandler {
	return &AuthHandler{
		db:          db,
		jwtSecret:   jwtSecret,
		frontendURL: frontendURL,
		googleConfig: &oauth2.Config{
			ClientID:     googleClientID,
			ClientSecret: googleClientSecret,
			RedirectURL:  googleRedirectURL,
			Scopes:       []string{"openid", "email", "profile"},
			Endpoint:     google.Endpoint,
		},
	}
}

type registerRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
	Name     string `json:"name"`
}

func (h *AuthHandler) Register(w http.ResponseWriter, r *http.Request) {
	var req registerRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to hash password")
		return
	}

	var user models.User
	err = h.db.QueryRow(context.Background(),
		`INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3)
		 RETURNING id, email, name, avatar_url, delivery_time::text, timezone, created_at, updated_at`,
		req.Email, req.Name, string(hash),
	).Scan(&user.ID, &user.Email, &user.Name, &user.AvatarURL, &user.DeliveryTime, &user.Timezone, &user.CreatedAt, &user.UpdatedAt)
	if err != nil {
		log.Printf("register error: %v", err)
		writeError(w, http.StatusConflict, "email already in use")
		return
	}

	token, err := h.signToken(user.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to sign token")
		return
	}

	writeJSON(w, http.StatusCreated, map[string]any{"token": token, "user": user})
}

type loginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

func (h *AuthHandler) Login(w http.ResponseWriter, r *http.Request) {
	var req loginRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	var user models.User
	var hash string
	err := h.db.QueryRow(context.Background(),
		`SELECT id, email, name, avatar_url, password_hash, delivery_time::text, timezone, created_at, updated_at
		 FROM users WHERE email = $1`, req.Email,
	).Scan(&user.ID, &user.Email, &user.Name, &user.AvatarURL, &hash, &user.DeliveryTime, &user.Timezone, &user.CreatedAt, &user.UpdatedAt)
	if err != nil {
		log.Printf("login scan error: %v", err)
		writeError(w, http.StatusUnauthorized, "invalid credentials")
		return
	}

	if err := bcrypt.CompareHashAndPassword([]byte(hash), []byte(req.Password)); err != nil {
		log.Printf("bcrypt error: %v", err)
		writeError(w, http.StatusUnauthorized, "invalid credentials")
		return
	}

	token, err := h.signToken(user.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to sign token")
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{"token": token, "user": user})
}

func (h *AuthHandler) GoogleLogin(w http.ResponseWriter, r *http.Request) {
	state := uuid.New().String()
	url := h.googleConfig.AuthCodeURL(state, oauth2.AccessTypeOffline)
	http.Redirect(w, r, url, http.StatusTemporaryRedirect)
}

func (h *AuthHandler) GoogleCallback(w http.ResponseWriter, r *http.Request) {
	code := r.URL.Query().Get("code")
	oauthToken, err := h.googleConfig.Exchange(context.Background(), code)
	if err != nil {
		writeError(w, http.StatusBadRequest, "failed to exchange code")
		return
	}

	client := h.googleConfig.Client(context.Background(), oauthToken)
	resp, err := client.Get("https://www.googleapis.com/oauth2/v2/userinfo")
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to get user info")
		return
	}
	defer resp.Body.Close()

	var info struct {
		ID      string `json:"id"`
		Email   string `json:"email"`
		Name    string `json:"name"`
		Picture string `json:"picture"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&info); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to decode user info")
		return
	}

	var user models.User
	err = h.db.QueryRow(context.Background(),
		`INSERT INTO users (email, name, avatar_url, google_id)
		 VALUES ($1, $2, $3, $4)
		 ON CONFLICT (email) DO UPDATE
		   SET google_id  = COALESCE(users.google_id, EXCLUDED.google_id),
		       name       = EXCLUDED.name,
		       avatar_url = EXCLUDED.avatar_url,
		       updated_at = NOW()
		 RETURNING id, email, name, avatar_url, delivery_time::text, timezone, created_at, updated_at`,
		info.Email, info.Name, info.Picture, info.ID,
	).Scan(&user.ID, &user.Email, &user.Name, &user.AvatarURL, &user.DeliveryTime, &user.Timezone, &user.CreatedAt, &user.UpdatedAt)
	if err != nil {
		log.Printf("google upsert error: %v", err)
		writeError(w, http.StatusInternalServerError, "failed to upsert user")
		return
	}

	token, err := h.signToken(user.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to sign token")
		return
	}

	// Redirect to frontend with token
	http.Redirect(w, r, h.frontendURL+"/?token="+token, http.StatusTemporaryRedirect)
}

func (h *AuthHandler) signToken(userID uuid.UUID) (string, error) {
	claims := jwt.MapClaims{
		"sub": userID.String(),
		"exp": time.Now().Add(30 * 24 * time.Hour).Unix(),
		"iat": time.Now().Unix(),
	}
	return jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString([]byte(h.jwtSecret))
}
