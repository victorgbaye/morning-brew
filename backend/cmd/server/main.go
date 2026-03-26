package main

import (
	"log"
	"net/http"

	"github.com/go-chi/chi/v5"
	chimiddleware "github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"

	"github.com/victorgbaye/morning-brief/internal/config"
	"github.com/victorgbaye/morning-brief/internal/db"
	"github.com/victorgbaye/morning-brief/internal/handlers"
	appmiddleware "github.com/victorgbaye/morning-brief/internal/middleware"
	"github.com/victorgbaye/morning-brief/internal/services/claude"
	"github.com/victorgbaye/morning-brief/internal/services/elevenlabs"
	"github.com/victorgbaye/morning-brief/internal/services/firecrawl"
	s3svc "github.com/victorgbaye/morning-brief/internal/services/s3"
	"github.com/victorgbaye/morning-brief/internal/services/scheduler"
)

func main() {
	cfg := config.Load()

	pool, err := db.Connect(cfg.DatabaseURL)
	if err != nil {
		log.Fatalf("failed to connect to database: %v", err)
	}
	defer pool.Close()

	// Services
	fc := firecrawl.New(cfg.FirecrawlAPIKey)
	cl := claude.New(cfg.AnthropicAPIKey)
	el := elevenlabs.New(cfg.ElevenLabsAPIKey, cfg.ElevenLabsAgentID)
	s3, err := s3svc.New(cfg.AWSS3Bucket, cfg.AWSRegion, cfg.AWSAccessKeyID, cfg.AWSSecretKey)
	if err != nil {
		log.Fatalf("failed to init s3: %v", err)
	}

	sched := scheduler.New(pool, fc, cl, el, s3)
	sched.Start()
	defer sched.Stop()

	// Handlers
	authHandler := handlers.NewAuthHandler(pool, cfg.JWTSecret, cfg.GoogleClientID, cfg.GoogleClientSecret, cfg.GoogleRedirectURL, cfg.FrontendURL)
	usersHandler := handlers.NewUsersHandler(pool)
	interestsHandler := handlers.NewInterestsHandler(pool, cl)
	podcastsHandler := handlers.NewPodcastsHandler(pool, sched, el)
	searchHandler := handlers.NewSearchHandler(fc)
	articlesHandler := handlers.NewArticlesHandler(pool, fc, cl, el, s3)

	// Router
	r := chi.NewRouter()
	r.Use(chimiddleware.Logger)
	r.Use(chimiddleware.Recoverer)
	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   []string{cfg.FrontendURL, "http://localhost:3000", "http://localhost:8081"},
		AllowedMethods:   []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowedHeaders:   []string{"Authorization", "Content-Type"},
		AllowCredentials: true,
	}))

	// Auth routes (public)
	r.Post("/auth/register", authHandler.Register)
	r.Post("/auth/login", authHandler.Login)
	r.Get("/auth/google", authHandler.GoogleLogin)
	r.Get("/auth/google/callback", authHandler.GoogleCallback)

	// Protected routes
	r.Group(func(r chi.Router) {
		r.Use(appmiddleware.Auth(cfg.JWTSecret))

		r.Get("/me", usersHandler.Me)
		r.Put("/me/settings", usersHandler.UpdateSettings)

		r.Get("/interests", interestsHandler.List)
		r.Get("/interests/categorize", interestsHandler.Categorize)
		r.Post("/interests", interestsHandler.Create)
		r.Delete("/interests/{id}", interestsHandler.Delete)

		r.Get("/podcasts/today", podcastsHandler.Today)
		r.Get("/podcasts", podcastsHandler.History)
		r.Post("/podcasts/generate", podcastsHandler.Generate)
		r.Post("/podcasts/generate-category", podcastsHandler.GenerateCategory)
		r.Get("/podcasts/{id}/articles", podcastsHandler.GetArticles)
		r.Get("/podcasts/agent-token", podcastsHandler.AgentToken)

		r.Get("/search", searchHandler.Search)
		r.Get("/articles/{id}/content", articlesHandler.ReadContent)
		r.Post("/articles/{id}/audio", articlesHandler.GenerateAudio)
	})

	log.Printf("server listening on :%s", cfg.Port)
	if err := http.ListenAndServe(":"+cfg.Port, r); err != nil {
		log.Fatalf("server error: %v", err)
	}
}
